// 📈 Robô Sabia Não? — MÉTRICAS (Etapa 6)
// Todo dia (junto do resumo das 21h37) lê, pela API oficial da Meta, os números de cada Reel publicado
// no Instagram e no Facebook e grava uma linha por vídeo e rede em dados/metricas.jsonl (só acrescenta).
// Também guarda os seguidores das duas contas, para o relatório de domingo mostrar quanto o canal cresceu.
// Só LÊ: nada é publicado nem apagado.
//
// Permissões do token (docs/meta.md): curtidas e comentários vêm com as que o robô já tem. Visualizações, alcance,
// salvamentos e tempo assistido precisam de "instagram_manage_insights" e "read_insights". Sem elas, o robô grava
// o básico e avisa no resumo.
const path = require('path');
const fs = require('fs');
const c = require('./comum');

// Que vídeos ler hoje: todo dia até 14 dias depois de publicado; depois, uma vez por semana até 60 dias.
function precisaLer(quandoIso, agora = new Date()) {
  const idade = Math.floor((agora - Date.parse(quandoIso)) / 86400000);
  if (!(idade >= 0) || idade > 60) return false;
  return idade <= 14 || idade % 7 === 0;
}

// Lê a resposta de /insights da Meta → { nome: valor }
function lerInsights(resp) {
  const saida = {};
  for (const m of (resp && resp.data) || []) {
    const v = m.values && m.values.length ? m.values[m.values.length - 1].value : m.total_value ? m.total_value.value : undefined;
    if (typeof v === 'number') saida[m.name] = v;
  }
  return saida;
}

// Nomes da Meta → nomes do robô (iguais nas duas redes, para comparar)
const IG = { views: 'views', reach: 'alcance', saved: 'salvos', shares: 'compartilhamentos', total_interactions: 'interacoes',
  ig_reels_avg_watch_time: 'tempo_medio_ms', ig_reels_video_view_total_time: 'tempo_total_ms' };
const FB = { blue_reels_play_count: 'views', post_impressions_unique: 'alcance', post_video_avg_time_watched: 'tempo_medio_ms',
  post_video_followers: 'seguidores_ganhos' };
function traduzir(valores, mapa) {
  const saida = {};
  for (const [de, para] of Object.entries(mapa)) if (valores[de] != null) saida[para] = valores[de];
  if (saida.tempo_medio_ms != null) saida.tempo_medio_s = Math.round(saida.tempo_medio_ms / 100) / 10;
  delete saida.tempo_medio_ms;
  return saida;
}

const SEM_PERMISSAO = e => [10, 200, 3].includes(e && e.codigo) || /permission|insufficient/i.test(String(e && e.message));

// Pede as métricas todas de uma vez; se a Meta recusar o NOME de alguma (código 100), pede uma por uma e pula as recusadas.
async function insights(api, caminho, nomes, extra = {}) {
  try { return lerInsights(await api(caminho, Object.assign({ metric: nomes.join(',') }, extra))); }
  catch (e) {
    if (SEM_PERMISSAO(e) || e.codigo !== 100) throw e;
    const saida = {};
    for (const n of nomes) {
      try { Object.assign(saida, lerInsights(await api(caminho, Object.assign({ metric: n }, extra)))); }
      catch (e2) { if (SEM_PERMISSAO(e2)) throw e2; }
    }
    return saida;
  }
}

// Um vídeo numa rede → registro para o metricas.jsonl. avisos: lista onde cai "sem permissão".
async function lerVideo(api, rede, id, avisos) {
  const r = {};
  if (rede === 'instagram') {
    const b = await api('/' + id, { fields: 'like_count,comments_count' });
    r.curtidas = b.like_count; r.comentarios = b.comments_count;
    try { Object.assign(r, traduzir(await insights(api, '/' + id + '/insights', Object.keys(IG)), IG)); }
    catch (e) { if (SEM_PERMISSAO(e)) avisos.add('instagram_manage_insights'); else throw e; }
  } else {
    const b = await api('/' + id, { fields: 'likes.summary(true).limit(0),comments.summary(true).limit(0)' }).catch(() => ({}));
    r.curtidas = b.likes && b.likes.summary ? b.likes.summary.total_count : undefined;
    r.comentarios = b.comments && b.comments.summary ? b.comments.summary.total_count : undefined;
    try { Object.assign(r, traduzir(await insights(api, '/' + id + '/video_insights', Object.keys(FB)), FB)); }
    catch (e) { if (SEM_PERMISSAO(e)) avisos.add('read_insights'); else throw e; }
  }
  return r;
}

function lerPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}

// Lê tudo e grava. Devolve { lidos, erros, avisos } (o resumo diário mostra).
async function coletar(agora = new Date()) {
  const meta = require('./meta');
  const api = meta.api;
  const k = await meta.contas();
  const avisos = new Set(), erros = [];
  let lidos = 0;
  const data = agora.toISOString();
  for (const p of lerPautas()) {
    for (const rede of ['instagram', 'facebook']) {
      const pub = p.redes && p.redes[rede];
      if (!pub || !pub.id || !precisaLer(pub.quando, agora)) continue;
      try {
        const valores = await lerVideo(api, rede, pub.id, avisos);
        c.acrescentarJsonl(c.ARQ.metricas, Object.assign({ tipo: 'video', video_id: p.id, rede, data, publicado_em: pub.quando,
          idade_dias: Math.round((agora - Date.parse(pub.quando)) / 864e5 * 10) / 10 }, valores));
        lidos++;
      } catch (e) { erros.push(p.id + ' ' + rede + ': ' + e.message.slice(0, 120)); }
    }
  }
  // seguidores das contas
  try {
    const ig = await api('/' + k.ig, { fields: 'followers_count,media_count' });
    c.acrescentarJsonl(c.ARQ.metricas, { tipo: 'conta', rede: 'instagram', data, seguidores: ig.followers_count, posts: ig.media_count });
  } catch (e) { erros.push('seguidores do Instagram: ' + e.message.slice(0, 120)); }
  try {
    const fb = await api('/' + k.pagina, { fields: 'followers_count,fan_count' });
    c.acrescentarJsonl(c.ARQ.metricas, { tipo: 'conta', rede: 'facebook', data, seguidores: fb.followers_count != null ? fb.followers_count : fb.fan_count });
  } catch (e) { erros.push('seguidores do Facebook: ' + e.message.slice(0, 120)); }
  return { lidos, erros, avisos: [...avisos] };
}

// Frase do aviso de permissão (pura, testável)
function textoPermissao(avisos) {
  if (!avisos || !avisos.length) return '';
  return '📈 Métricas: só curtidas e comentários por enquanto. Para ver visualizações, alcance e tempo assistido, gere o ' +
    'META_TOKEN de novo marcando também ' + avisos.join(' e ') + ' (docs/meta.md, Parte 1, passo 3).';
}

async function principal() {
  if (!process.env.META_TOKEN) { c.log('sem META_TOKEN: métricas puladas'); return; }
  try {
    const r = await coletar();
    c.log('métricas: ' + r.lidos + ' leitura(s)' + (r.erros.length ? ', ' + r.erros.length + ' erro(s)' : ''));
    // o resumo das 21h37 lê este arquivo para contar o que aconteceu
    c.salvarJson(path.join(c.RAIZ, '.metricas-hoje.json'), r);
    if (r.erros.length && !r.lidos) throw new Error(r.erros.slice(0, 3).join(' · '));
  } catch (e) {
    await c.avisarErro('métricas', e);
    process.exitCode = 1;
  }
}

if (require.main === module) principal();
module.exports = { precisaLer, lerInsights, traduzir, insights, lerVideo, coletar, textoPermissao };
