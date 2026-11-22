// 📲 Buffer (API oficial nova, GraphQL, chave pessoal): agenda os vídeos nas redes que o robô não publica direto
// (TikTok agora; YouTube quando o canal existir). Endpoint único: https://api.buffer.com · Authorization: Bearer <chave>.
// O Buffer não recebe o arquivo: ele baixa o vídeo de um LINK PÚBLICO na hora de publicar. Esse link vem da
// recepção da Cloudflare (rota /midia/), que guarda o vídeo por 70 dias (dá para agendar até 60 dias à frente).
//
// Uso manual: node robo/buffer.js teste → lista organização e canais, mostra os campos que a API aceita e
// confere o link público. NÃO publica nada.
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const ENDPOINT = 'https://api.buffer.com';
const chave = () => c.segredo('BUFFER_API_KEY').trim();

async function api(query, variables) {
  const r = await c.buscar(ENDPOINT, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + chave(), 'content-type': 'application/json', 'user-agent': 'robo-sabia-nao' },
    body: JSON.stringify({ query, variables: variables || {} }),
  }, 60000);
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw new Error('Buffer: chave recusada (HTTP ' + r.status + ') → confira o segredo BUFFER_API_KEY');
  if (!r.ok || (j.errors && j.errors.length)) throw new Error('Buffer: ' + ((j.errors || []).map(e => e.message).join(' · ') || 'HTTP ' + r.status));
  return j.data;
}

// ------------------------------------------------------------------ link público do vídeo (recepção da Cloudflare)
const WORKER = () => String(process.env.SABIA_WORKER_URL ||
  (fs.existsSync(path.join(c.RAIZ, 'cloudflare', 'endereco.txt')) ? fs.readFileSync(path.join(c.RAIZ, 'cloudflare', 'endereco.txt'), 'utf8') : ''))
  .trim().replace(/\/+$/, '');

// guarda o arquivo no Worker e devolve o link público (o Buffer baixa dele na hora de publicar)
async function linkPublico(arquivo, nome) {
  const w = WORKER();
  if (!w) throw new Error('a recepção da Cloudflare não está instalada (falta cloudflare/endereco.txt)');
  const r = await c.buscar(w + '/robo/midia?nome=' + encodeURIComponent(nome), {
    method: 'POST', body: fs.readFileSync(arquivo),
    headers: { authorization: 'Bearer ' + c.segredo('SABIA_WORKER_SECRET').trim(), 'content-type': 'application/octet-stream' },
  }, 180000);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error('não consegui guardar o vídeo na Cloudflare: ' + (j.erro || 'HTTP ' + r.status) +
    (r.status === 404 ? ' → rode de novo "Instalar a recepção (Cloudflare)" para atualizar o Worker' : ''));
  return w + '/midia/' + encodeURIComponent(nome);
}

// ------------------------------------------------------------------ criar e apagar posts (nomes confirmados no Teste do Buffer, 22/11)
// Monta a entrada do createPost (pura, testável). quando = ISO (agendado) ou null (publica agora).
function montarEntrada({ canalId, servico, texto, titulo, videoUrl, quando }) {
  const entrada = { channelId: canalId, text: String(texto || ''), assets: [{ video: { url: videoUrl } }],
    schedulingType: 'automatic', mode: quando ? 'customScheduled' : 'shareNow', needsApproval: false, tagIds: [] };
  if (quando) entrada.dueAt = new Date(quando).toISOString();
  // marcação "conteúdo gerado por IA" da própria rede (regra do canal: sempre avisar que o vídeo é feito com IA)
  if (servico === 'tiktok') entrada.metadata = { tiktok: { isAiGenerated: true } };
  if (servico === 'youtube') entrada.metadata = { youtube: { title: String(titulo || '').slice(0, 100), isAiGenerated: true, madeForKids: false } };
  return entrada;
}
async function criarPost(dados) {
  const d = await api('mutation ($input: CreatePostInput!) { createPost(input: $input) { __typename ' +
    '... on PostActionSuccess { post { id dueAt status } } ... on InvalidInputError { message } ... on LimitReachedError { message } } }',
  { input: montarEntrada(dados) });
  const r = d.createPost || {};
  if (r.__typename !== 'PostActionSuccess') throw new Error('o Buffer recusou o post (' + r.__typename + ')' + (r.message ? ': ' + r.message : '') +
    (r.__typename === 'LimitReachedError' ? ' → a fila do plano grátis (10 por canal) está cheia' : ''));
  return r.post;
}
async function apagarPost(id) {
  const d = await api('mutation ($input: DeletePostInput!) { deletePost(input: $input) { __typename } }', { input: { id } });
  return (d.deletePost || {}).__typename;
}
// redes que o robô agenda sozinho pelo Buffer: config.yml → buffer_auto: { tiktok: "nome da conta" } (vazio = não)
const redesAutomaticas = cfg => Object.entries(cfg.buffer_auto || {}).filter(([, nome]) => String(nome || '').trim())
  .map(([servico, nome]) => ({ servico, nome: String(nome).trim() }));

// ------------------------------------------------------------------ contas e canais
async function canais() {
  const d = await api('query { account { organizations { id name } } }');
  const orgs = (d.account && d.account.organizations) || [];
  if (!orgs.length) throw new Error('Buffer: nenhuma organização nesta conta');
  const saida = [];
  for (const o of orgs) {
    const r = await api('query ($id: OrganizationId!) { channels(input: { organizationId: $id }) { id name service } }', { id: o.id });
    for (const ch of r.channels || []) saida.push(Object.assign({ organizacao: o.name, organizacaoId: o.id }, ch));
  }
  return saida;
}

// campos de um tipo do GraphQL (para confirmar os nomes exatos sem chutar)
async function campos(tipo) {
  try {
    const T = 'type { name kind ofType { name kind ofType { name kind ofType { name kind } } } }';
    const d = await api('query ($n: String!) { __type(name: $n) { name kind inputFields { name ' + T + ' } ' +
      'fields { name ' + T + ' } possibleTypes { name } enumValues { name } } }', { n: tipo });
    const t = d.__type;
    if (!t) return tipo + ': (não existe)';
    // desembrulha NON_NULL/LIST até achar o nome do tipo (ex.: [AssetInput!]!)
    const nome = ty => { let x = ty, marcas = ''; while (x && !x.name) { marcas += x.kind === 'LIST' ? '[]' : '!'; x = x.ofType; } return (x ? x.name : '?') + marcas; };
    const lista = (t.inputFields || t.fields || []).map(f => f.name + ':' + nome(f.type));
    const extra = (t.possibleTypes || []).map(x => x.name).concat((t.enumValues || []).map(x => x.name));
    return tipo + ' → ' + (lista.join(', ') || '') + (extra.length ? ' | ' + extra.join(', ') : '');
  } catch (e) { return tipo + ': ' + e.message.slice(0, 120); }
}

// ------------------------------------------------------------------ teste (não publica nada)
async function teste() {
  const linhas = ['🧪 Teste do Buffer (nada foi publicado)'];
  const lista = await canais();
  linhas.push('Canais conectados: ' + (lista.length ? '' : 'nenhum'));
  for (const ch of lista) linhas.push('• ' + ch.service + ' — ' + ch.name + ' (id ' + ch.id + ')');
  // nomes exatos dos campos (vão para o log do Actions; servem para ligar o agendamento automático sem chutar)
  for (const tipo of ['CreatePostInput', 'TikTokPostMetadataInput', 'PostActionSuccess', 'InvalidInputError', 'LimitReachedError',
    'Post', 'AssetInput', 'AssetsInput', 'VideoAssetInput', 'VideoMetadataInput', 'YoutubePostMetadataInput', 'Mutation'])
    c.log('esquema: ' + await campos(tipo));
  // link público: guarda um vídeo pequeno de teste e confere que dá para baixar sem senha
  try {
    const mp4 = path.join(c.RAIZ, 'assets', 'marca', 'logo-texto.png');   // qualquer arquivo serve para o teste
    const url = await linkPublico(mp4, 'teste-link.png');
    const r = await c.buscar(url, {}, 30000);
    linhas.push(r.ok ? '🔗 Link público do vídeo: funcionando' : '⚠️ Link público respondeu HTTP ' + r.status);
  } catch (e) { linhas.push('⚠️ Link público: ' + e.message); }
  const msg = linhas.join('\n');
  console.log(msg);
  await c.telegram(msg);
}

if (require.main === module) {
  if (process.argv[2] !== 'teste') { console.error('uso: node robo/buffer.js teste'); process.exit(1); }
  teste().catch(async e => { await c.avisarErro('teste do Buffer', e); process.exit(1); });
}
module.exports = { api, canais, linkPublico, campos, montarEntrada, criarPost, apagarPost, redesAutomaticas };
