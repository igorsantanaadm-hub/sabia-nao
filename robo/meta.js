// 📲 Publicação de Reels no Instagram e na Página do Facebook (API oficial da Meta).
// Nada aqui publica sozinho: quem chama é o seu clique no Telegram (📤 Publicar agora ou 🕗 Agendar).
// Token: o "token de Página" do Sabia Não? (começa com EAA, não expira e serve para as duas redes).
// Segredos: META_TOKEN (obrigatório) · IG_USER_ID e FB_PAGE_ID (opcionais, são descobertos pelo token).
//
// Uso manual: node robo/meta.js teste → diz se o token vale e que contas ele enxerga (NÃO publica nada).
const fs = require('fs');
const c = require('./comum');

const VERSAO = 'v23.0';
const HOST = 'https://graph.facebook.com/' + VERSAO;
const token = () => c.segredo('META_TOKEN').trim();

// chamada à API Graph. Erro da Meta vira mensagem em português com o código (190 = token vencido/revogado).
async function api(caminho, params, metodo = 'GET', tk = token()) {
  const corpo = new URLSearchParams(Object.assign({ access_token: tk }, params || {}));
  const r = await c.buscar(metodo === 'POST' ? HOST + caminho : HOST + caminho + '?' + corpo,
    metodo === 'POST' ? { method: 'POST', body: corpo } : {}, 60000);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = j.error || {};
    throw Object.assign(new Error('Meta: ' + (e.message || 'HTTP ' + r.status) + (e.code ? ' (código ' + e.code + ')' : '') +
      (e.code === 190 ? ' → o META_TOKEN venceu ou foi revogado; gere outro (docs/meta.md)' : '')), { codigo: e.code });
  }
  return j;
}

// envia o MP4 inteiro para o endereço de upload da Meta (rupload.facebook.com)
async function enviarArquivo(url, arquivo, tk) {
  const dados = fs.readFileSync(arquivo);
  const r = await c.buscar(url, { method: 'POST', body: dados,
    headers: { authorization: 'OAuth ' + tk, offset: '0', file_size: String(dados.length), 'content-type': 'application/octet-stream' } }, 300000);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error || j.debug_info) throw new Error(erroDoEnvio(j, r.status));
  return j;
}

// texto do erro do envio do MP4 (pura, testável). O rupload da Meta responde num formato próprio:
// { debug_info: { type: 'ProcessingFailedError', message: 'Request processing failed', retriable: false } }
// O tipo e o "retriable" vão para a mensagem: ajudam a descobrir a causa no log (nunca leva o token).
function erroDoEnvio(j, status) {
  const d = (j && j.debug_info) || {}, e = (j && j.error) || {};
  const extra = [d.type, d.retriable === false ? 'sem repetição' : d.retriable === true ? 'pode repetir' : '', 'HTTP ' + status].filter(Boolean).join(', ');
  return 'Meta (envio do vídeo): ' + (e.message || d.message || 'falhou') + ' (' + extra + ')';
}

// ------------------------------------------------------------------ contas
let memoria = null;
// Com token de Página, /me já é a Página, e a conta do Instagram vem pendurada nela.
async function contas() {
  if (memoria) return memoria;
  const eu = await api('/me', { fields: 'id,name,instagram_business_account{id,username}' });
  if (!eu.instagram_business_account && !process.env.IG_USER_ID)
    throw new Error('o META_TOKEN não é um token de Página com Instagram ligado (veja docs/meta.md, passo 4)');
  if (process.env.FB_PAGE_ID && String(eu.id) !== String(process.env.FB_PAGE_ID).trim())
    throw new Error('o token é da Página ' + eu.id + ', diferente do FB_PAGE_ID cadastrado');
  const ig = eu.instagram_business_account || {};
  return (memoria = { pagina: String(eu.id), nomePagina: eu.name || '', ig: String(process.env.IG_USER_ID || ig.id).trim(), usuarioIg: ig.username || '' });
}

// ------------------------------------------------------------------ Instagram Reels
const normalizar = t => String(t || '').replace(/\s+/g, ' ').trim();
const mesmaLegenda = (a, b) => !!normalizar(a) && normalizar(a).slice(0, 300) === normalizar(b).slice(0, 300);

// já está no ar? (resposta da Meta perdida ou pauta não salva). Compara a legenda com os 25 posts recentes.
async function jaNoInstagram(legenda) {
  const { ig } = await contas();
  const r = await api('/' + ig + '/media', { fields: 'id,caption,permalink,timestamp', limit: '25' });
  const achado = (r.data || []).find(m => mesmaLegenda(m.caption, legenda));
  return achado ? { id: achado.id, permalink: achado.permalink || '', quando: achado.timestamp || '' } : null;
}

async function publicarInstagram(arquivo, legenda) {
  const { ig } = await contas();
  const ja = await jaNoInstagram(legenda);
  if (ja) { c.log('Instagram: já estava no ar (' + ja.permalink + ')'); return Object.assign(ja, { repetido: true }); }
  const cont = await api('/' + ig + '/media', { media_type: 'REELS', upload_type: 'resumable', caption: legenda, share_to_feed: 'true' }, 'POST');
  try {
    await enviarArquivo(cont.uri || 'https://rupload.facebook.com/ig-api-upload/' + VERSAO + '/' + cont.id, arquivo, token());
  } catch (e) {
    // o status do contêiner às vezes explica melhor o motivo da recusa: vai junto para o log
    const s = await api('/' + cont.id, { fields: 'status_code,status' }).catch(() => ({}));
    if (s.status) e.message += ' · contêiner: ' + s.status;
    throw e;
  }
  return esperarEPublicar(cont.id);
}

// Plano B (10/12): o envio do arquivo ao Instagram falhou, mas o vídeo já está no Facebook.
// O Instagram baixa o MESMO vídeo pelo link oficial do Reel da Página (campo "source" da API) — sem reenviar nada.
async function publicarInstagramPorLink(url, legenda) {
  const { ig } = await contas();
  const ja = await jaNoInstagram(legenda);
  if (ja) return Object.assign(ja, { repetido: true });
  const cont = await api('/' + ig + '/media', { media_type: 'REELS', video_url: url, caption: legenda, share_to_feed: 'true' }, 'POST');
  return esperarEPublicar(cont.id);
}

// link do arquivo MP4 de um vídeo da Página (endereço temporário da Meta, serve para o Instagram baixar)
async function linkDoVideoFacebook(videoId) {
  const r = await api('/' + videoId, { fields: 'source' });
  if (!r.source) throw new Error('a Meta não devolveu o link do vídeo do Facebook');
  return r.source;
}

// a Meta processa o vídeo (1 a 3 minutos) e só então publica
async function esperarEPublicar(contId) {
  const { ig } = await contas();
  for (let i = 1; ; i++) {
    const s = await api('/' + contId, { fields: 'status_code,status' });
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('o Instagram recusou o vídeo: ' + (s.status || s.status_code));
    if (i >= 60) throw new Error('o Instagram não terminou de processar o vídeo em 5 minutos');
    await c.dormir(5000);
  }
  const pub = await api('/' + ig + '/media_publish', { creation_id: contId }, 'POST');
  const d = await api('/' + pub.id, { fields: 'permalink,timestamp' }).catch(() => ({}));
  c.log('Instagram publicado: ' + pub.id + ' ' + (d.permalink || ''));
  return { id: pub.id, permalink: d.permalink || '', quando: d.timestamp || new Date().toISOString() };
}

// ------------------------------------------------------------------ Facebook Reels
// já está na Página? (mesma ideia do Instagram: compara a descrição dos Reels recentes)
async function jaNoFacebook(legenda) {
  const { pagina } = await contas();
  try {
    const r = await api('/' + pagina + '/video_reels', { fields: 'id,description,permalink_url', limit: '15' });
    const achado = (r.data || []).find(v => mesmaLegenda(v.description, legenda));
    return achado ? { id: achado.id, permalink: achado.permalink_url || '' } : null;
  } catch (e) { return null; }   // sem a lista, segue (a pauta já guarda o que foi publicado)
}

async function publicarFacebook(arquivo, legenda) {
  const { pagina } = await contas();
  const ja = await jaNoFacebook(legenda);
  if (ja) { c.log('Facebook: já estava no ar'); return Object.assign(ja, { repetido: true }); }
  const inicio = await api('/' + pagina + '/video_reels', { upload_phase: 'start' }, 'POST');
  await enviarArquivo(inicio.upload_url || 'https://rupload.facebook.com/video-upload/' + VERSAO + '/' + inicio.video_id, arquivo, token());
  await api('/' + pagina + '/video_reels', { upload_phase: 'finish', video_id: inicio.video_id, video_state: 'PUBLISHED', description: legenda }, 'POST');
  let link = '';
  try { link = (await api('/' + inicio.video_id, { fields: 'permalink_url' })).permalink_url || ''; } catch (e) { /* o link é só conforto */ }
  if (link && !/^https?:/.test(link)) link = 'https://www.facebook.com' + link;
  c.log('Facebook publicado: ' + inicio.video_id + ' ' + link);
  return { id: inicio.video_id, permalink: link, quando: new Date().toISOString() };
}

// ------------------------------------------------------------------ legenda
// A mesma no Instagram e no Facebook, montada pelo código (regras.js → legendaRede): fontes só com o nome do site,
// porque link na legenda não abre nessas redes.
function legendaDaPauta(pauta) {
  return require('./regras').legendaRede(pauta, 'instagram');
}

// ------------------------------------------------------------------ validade do token
// Token de Página certo "nunca expira". Se tiver data, foi tirado de um token curto (passo 2 do docs/meta.md pulado).
// Devolve { valido, nunca, vence_em (ISO) , erro }
async function validadeToken() {
  try {
    const r = await api('/debug_token', { input_token: token() });
    const d = r.data || {};
    if (d.is_valid === false) return { valido: false, erro: (d.error && d.error.message) || 'token inválido' };
    const exp = Number(d.expires_at || 0), dexp = Number(d.data_access_expires_at || 0);
    return { valido: true, nunca: exp === 0, vence_em: exp ? new Date(exp * 1000).toISOString() : null,
      dados_vencem_em: dexp ? new Date(dexp * 1000).toISOString() : null };
  } catch (e) { return { valido: false, erro: e.message }; }
}

// ------------------------------------------------------------------ teste de conexão
async function teste() {
  const k = await contas();
  const conta = await api('/' + k.ig, { fields: 'username,followers_count,media_count' }).catch(() => ({}));
  const limite = await api('/' + k.ig + '/content_publishing_limit', { fields: 'config,quota_usage' }).catch(() => null);
  const q = limite && (limite.data || [])[0];
  const msg = ['✅ Meta conectada (nada foi publicado)',
    'Facebook: Página "' + k.nomePagina + '" (id ' + k.pagina + ')',
    'Instagram: @' + (conta.username || k.usuarioIg || '?') + ' (id ' + k.ig + ')' + (conta.followers_count != null ? ' · ' + conta.followers_count + ' seguidores' : ''),
    q ? 'Cota do Instagram: ' + q.quota_usage + ' de ' + ((q.config || {}).quota_total || '?') + ' publicações nas últimas 24 h' : '',
    textoValidade(await validadeToken())].filter(Boolean).join('\n');
  console.log(msg);
  await c.telegram(msg);
}

if (require.main === module) {
  if (process.argv[2] !== 'teste') { console.error('uso: node robo/meta.js teste'); process.exit(1); }
  teste().catch(async e => { await c.avisarErro('teste da Meta', e); process.exit(1); });
}
// frase para o Telegram sobre a validade (pura, testável)
function textoValidade(v) {
  if (!v || !v.valido) return '⚠️ META_TOKEN inválido ou vencido' + (v && v.erro ? ' (' + String(v.erro).slice(0, 120) + ')' : '') + ': gere outro (docs/meta.md).';
  if (v.nunca) return '🔑 Token: nunca expira ✅';
  const dias = Math.round((Date.parse(v.vence_em) - Date.now()) / 86400000);
  return '⚠️ Token VENCE em ' + new Date(v.vence_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + ' (~' + dias + ' dia(s)). ' +
    'Ele foi tirado de um token curto: refaça a partir do passo "Estender token de acesso" (docs/meta.md) e confira que fique "Nunca".';
}

module.exports = { api, validadeToken, textoValidade, publicarInstagram, publicarInstagramPorLink, linkDoVideoFacebook, erroDoEnvio, publicarFacebook, jaNoInstagram, legendaDaPauta, mesmaLegenda, contas };
