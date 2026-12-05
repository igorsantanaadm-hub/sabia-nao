// 👥 SEGUIDORES DE CADA REDE — 1 vez por dia (roda junto com o coletor de métricas, às 22h17)
// Só LÊ números: não publica nem muda nada. Grava UMA linha por rede e por dia em dados/seguidores.jsonl:
//   { "data": "2026-12-04T01:17:00.000Z", "dia": "2026-12-03", "rede": "instagram", "n": 1234 }
// (dia = data de Brasília; se rodar duas vezes no mesmo dia, a 2ª não grava de novo)
// De onde vem cada número:
//   Instagram e Facebook → API da Meta, com o META_TOKEN que o robô já tem (followers_count)
//   YouTube              → YouTube Data API (chave grátis do Google, segredo YOUTUBE_API_KEY). O id do canal
//                          vem do Buffer (o canal já está conectado lá) ou de config.yml → youtube_canal_id
//   TikTok               → ainda sem fonte grátis (o Buffer não informa seguidores)
// Uso manual: node robo/seguidores.js
const path = require('path');
const c = require('./comum');

const ARQ = path.join(c.RAIZ, 'dados', 'seguidores.jsonl');

// ================================================================== regras puras (testáveis sem internet)

// data de Brasília no formato AAAA-MM-DD
function diaBR(data = new Date()) {
  const p = c.partesBR(data);
  return p.ano + '-' + String(p.mes).padStart(2, '0') + '-' + String(p.dia).padStart(2, '0');
}

// redes que já têm número gravado neste dia (para não gravar duas vezes)
function jaGravadas(linhas, dia) {
  return new Set((linhas || []).filter(l => l && l.dia === dia && Number.isFinite(l.n)).map(l => l.rede));
}

// número de seguidores vindo de uma API: só aceita número inteiro >= 0 (texto "123" também vale)
function numero(v) {
  const n = Number(v);
  return v !== null && v !== '' && v !== undefined && Number.isInteger(n) && n >= 0 ? n : null;
}

// acha o id do canal do YouTube na lista de canais do Buffer (pelo nome que está em config.yml → buffer_auto.youtube)
function canalYoutube(canais, nome) {
  const yt = (canais || []).filter(ch => ch.service === 'youtube' && ch.serviceId);
  const ch = yt.find(x => x.name === nome) || (yt.length === 1 ? yt[0] : null);
  return ch ? String(ch.serviceId) : '';
}

// ================================================================== leitura (internet)

async function instagramEFacebook() {
  const meta = require('./meta');
  const k = await meta.contas();
  const out = {};
  const ig = await meta.api('/' + k.ig, { fields: 'followers_count' });
  out.instagram = numero(ig.followers_count);
  // Página do Facebook: "followers_count" (seguidores); páginas antigas às vezes só têm "fan_count" (curtidas da página)
  const fb = await meta.api('/' + k.pagina, { fields: 'followers_count,fan_count' });
  out.facebook = numero(fb.followers_count) != null ? numero(fb.followers_count) : numero(fb.fan_count);
  return out;
}

// id do canal do YouTube: config.yml → youtube_canal_id ou, sem ele, pelo nome do canal no Buffer
// (também usado pelas métricas por vídeo: robo/youtube.js)
async function idCanalYoutube(cfg) {
  let id = String(cfg.youtube_canal_id || '').trim();
  if (!id) {
    const nome = String((cfg.buffer_auto || {}).youtube || '').trim();
    if (!nome) throw new Error('o canal do YouTube não está no config.yml (buffer_auto.youtube ou youtube_canal_id)');
    const b = require('./buffer');
    const lista = [];
    const d = await b.api('query { account { organizations { id } } }');
    for (const o of (d.account && d.account.organizations) || []) {
      const r = await b.api('query ($id: OrganizationId!) { channels(input: { organizationId: $id }) { name service serviceId } }', { id: o.id });
      lista.push(...(r.channels || []));
    }
    id = canalYoutube(lista, nome);
    if (!id) throw new Error('não achei o canal "' + nome + '" do YouTube no Buffer');
  }
  return id;
}

async function youtube(cfg) {
  const chave = String(process.env.YOUTUBE_API_KEY || '').trim();
  if (!chave) throw new Error('sem YOUTUBE_API_KEY (chave grátis da YouTube Data API; veja docs/youtube.md)');
  const id = await idCanalYoutube(cfg);
  const url = 'https://www.googleapis.com/youtube/v3/channels?part=statistics&id=' + encodeURIComponent(id) + '&key=' + encodeURIComponent(chave);
  const r = await c.buscar(url, {}, 30000);
  const j = await r.json().catch(() => ({}));
  // a mensagem de erro do Google não traz a chave; mesmo assim, nunca colocamos a URL no log
  if (!r.ok) throw new Error('YouTube: ' + ((j.error && j.error.message) || 'HTTP ' + r.status));
  const it = (j.items || [])[0];
  if (!it) throw new Error('YouTube: canal ' + id + ' não encontrado');
  if (it.statistics && it.statistics.hiddenSubscriberCount) throw new Error('YouTube: o canal esconde o número de inscritos');
  return numero(it.statistics && it.statistics.subscriberCount);
}

// Lê e grava. Devolve { gravadas: [...], erros: [...] }. Uma rede que falha não impede as outras.
async function coletar(agora = new Date()) {
  const dia = diaBR(agora);
  const ja = jaGravadas(c.lerJsonl(ARQ), dia);
  const cfg = c.lerConfig();
  const numeros = {}, erros = [];
  if (!ja.has('instagram') || !ja.has('facebook')) {
    try {
      if (!process.env.META_TOKEN) throw new Error('sem META_TOKEN');
      Object.assign(numeros, await instagramEFacebook());
    } catch (e) { erros.push('Instagram/Facebook: ' + e.message); }
  }
  if (!ja.has('youtube') && ((cfg.buffer_auto || {}).youtube || cfg.youtube_canal_id)) {
    try { numeros.youtube = await youtube(cfg); } catch (e) { erros.push(e.message); }
  }
  const gravadas = [];
  for (const [rede, n] of Object.entries(numeros)) {
    if (n == null || ja.has(rede)) continue;
    c.acrescentarJsonl(ARQ, { data: agora.toISOString(), dia, rede, n });
    gravadas.push(rede + ' ' + n);
  }
  c.log('Seguidores: ' + (gravadas.join(' · ') || 'nada novo') + (erros.length ? ' | sem número: ' + erros.join('; ') : ''));
  return { gravadas, erros };
}

if (require.main === module) {
  coletar().then(r => { if (!r.gravadas.length && r.erros.length) throw new Error(r.erros.join('; ')); })
    .catch(async e => { await c.avisarErro('seguidores', e); process.exit(1); });
}
module.exports = { coletar, diaBR, jaGravadas, numero, canalYoutube, idCanalYoutube, ARQ };
