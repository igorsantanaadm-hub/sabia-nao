// ▶️ YOUTUBE DIRETO — números de cada vídeo pela YouTube Data API (05/12/2026, [motor])
// Só LÊ números públicos (visualizações, curtidas, comentários). Usa a MESMA chave grátis dos seguidores
// (segredo YOUTUBE_API_KEY; cota grátis de 10 mil unidades por dia, aqui gastamos 3 por rodada).
// Para que serve: reserva do Buffer. Quando o Buffer não devolve os números de um vídeo do YouTube
// ("post não encontrado", ainda sem números…), o coletor de métricas pergunta direto ao YouTube.
// Como o robô não guarda o id do vídeo no YouTube (quem publica é o Buffer), o vídeo é achado na lista
// de envios do canal pelo HORÁRIO de publicação (o mais perto, até 3 h de diferença).
const c = require('./comum');

const JANELA_H = 3;   // diferença máxima entre o horário agendado no Buffer e o horário em que o vídeo saiu

// ================================================================== regras puras (testáveis sem internet)

// estatísticas do YouTube → nomes em português usados pela central
function numerosYoutube(st) {
  const n = {};
  const num = v => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  if (num(st && st.viewCount) != null) n.visualizacoes = num(st.viewCount);
  if (num(st && st.likeCount) != null) n.curtidas = num(st.likeCount);
  if (num(st && st.commentCount) != null) n.comentarios = num(st.commentCount);
  return n;
}

// entre os vídeos do canal ({ id, publicado, titulo }), o que saiu mais perto do horário "quando"
function escolherVideo(videos, quando, janelaH = JANELA_H) {
  const alvo = Date.parse(quando || '');
  if (!alvo) return null;
  let melhor = null, dif = janelaH * 3600000;
  for (const v of videos || []) {
    const d = Math.abs(Date.parse(v.publicado || '') - alvo);
    if (Number.isFinite(d) && d <= dif) { melhor = v; dif = d; }
  }
  return melhor;
}

// ================================================================== leitura (internet)

async function pedir(caminho, params) {
  const chave = String(process.env.YOUTUBE_API_KEY || '').trim();
  if (!chave) throw new Error('sem YOUTUBE_API_KEY');
  const q = new URLSearchParams(Object.assign({}, params, { key: chave }));
  const r = await c.buscar('https://www.googleapis.com/youtube/v3/' + caminho + '?' + q, {}, 30000);
  const j = await r.json().catch(() => ({}));
  // nunca colocamos a URL no log (ela leva a chave)
  if (!r.ok) throw new Error('YouTube: ' + ((j.error && j.error.message) || 'HTTP ' + r.status));
  return j;
}

// últimos 50 vídeos do canal, com os números (lido 1 vez por rodada: 3 unidades da cota)
let cache = null;
async function videosDoCanal(cfg) {
  if (cache) return cache;
  const id = await require('./seguidores').idCanalYoutube(cfg);
  const canal = ((await pedir('channels', { part: 'contentDetails', id })).items || [])[0];
  const envios = canal && canal.contentDetails && canal.contentDetails.relatedPlaylists && canal.contentDetails.relatedPlaylists.uploads;
  if (!envios) throw new Error('YouTube: canal ' + id + ' não encontrado');
  const lista = await pedir('playlistItems', { part: 'contentDetails', playlistId: envios, maxResults: '50' });
  const ids = (lista.items || []).map(i => i.contentDetails && i.contentDetails.videoId).filter(Boolean);
  if (!ids.length) { cache = []; return cache; }
  const v = await pedir('videos', { part: 'snippet,statistics', id: ids.join(',') });
  cache = (v.items || []).map(x => ({ id: x.id, publicado: x.snippet && x.snippet.publishedAt,
    titulo: (x.snippet && x.snippet.title) || '', estatisticas: x.statistics || {} }));
  return cache;
}

// números do vídeo que saiu perto de "quando" → { numeros, bruto, video } (ou erro)
async function numerosDoVideo(cfg, quando) {
  const v = escolherVideo(await videosDoCanal(cfg), quando);
  if (!v) throw new Error('YouTube: nenhum vídeo do canal saiu até ' + JANELA_H + ' h do horário agendado');
  return { numeros: numerosYoutube(v.estatisticas), bruto: v.estatisticas, video: v.id };
}

module.exports = { numerosYoutube, escolherVideo, numerosDoVideo, JANELA_H };
