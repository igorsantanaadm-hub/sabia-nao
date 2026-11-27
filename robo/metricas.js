// 📊 Robô Sabia Não? — MÉTRICAS (só leitura, API oficial da Meta). Roda todo dia antes do resumo das 21h37.
// Para cada vídeo publicado no Instagram/Facebook nos últimos 30 dias, lê os números e acrescenta
// UMA linha por vídeo e por rede em dados/metricas.jsonl (só acrescenta, nunca apaga).
// Cada linha leva também categoria, duração, modelo e série do roteiro, para comparar depois o que prende mais.
//
// Permissões: curtidas e comentários saem com o token atual. Visualizações, alcance e tempo assistido
// precisam de instagram_manage_insights e read_insights no META_TOKEN (docs/meta.md, passo 3).
// Sem elas, grava o que dá e avisa no resumo qual permissão falta.
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const DIAS = 30;   // depois de 30 dias o número quase não muda: para de ler
const IG_METRICAS = ['views', 'reach', 'likes', 'comments', 'shares', 'saved', 'total_interactions',
  'ig_reels_avg_watch_time', 'ig_reels_video_view_total_time'];
const FB_METRICAS = ['blue_reels_play_count', 'fb_reels_total_plays', 'post_impressions_unique',
  'post_video_avg_time_watched', 'post_video_view_time', 'post_video_social_actions'];

// pautas com post no Instagram/Facebook publicado há menos de DIAS dias (puro, testável)
function paraColetar(pautas, agora = new Date(), dias = DIAS) {
  const lista = [];
  for (const p of pautas) for (const rede of ['instagram', 'facebook']) {
    const post = p.redes && p.redes[rede];
    if (!post || !post.id) continue;
    const quando = Date.parse(post.quando || '');
    if (!quando || agora - quando > dias * 86400000 || quando > +agora) continue;
    lista.push({ pauta: p, rede, id: post.id, horas: Math.round((agora - quando) / 3600000) });
  }
  return lista;
}

// resposta de /insights → { metrica: valor }
function juntar(resposta, valores) {
  for (const d of (resposta && resposta.data) || []) {
    const v = d.values && d.values[0] ? d.values[0].value : d.total_value && d.total_value.value;
    if (v !== undefined) valores[d.name] = v;
  }
}

// tenta todas as métricas de uma vez; se a Meta recusar alguma, tenta uma por uma e guarda as que funcionaram
async function lerInsights(api, caminho, metricas) {
  const valores = {}, falhas = [];
  try { juntar(await api(caminho, { metric: metricas.join(',') }), valores); return { valores, falhas }; }
  catch (e) { if (e.codigo === 190) throw e; }
  for (const m of metricas) {
    try { juntar(await api(caminho, { metric: m }), valores); }
    catch (e) { if (e.codigo === 190) throw e; falhas.push({ metrica: m, erro: String(e.message).slice(0, 120), codigo: e.codigo }); }
  }
  return { valores, falhas };
}

// registro gravado no jsonl (puro, testável)
function registro(item, valores, agora = new Date()) {
  const p = item.pauta, k = p.roteiro || {};
  return Object.assign({ data: agora.toISOString(), video_id: p.id, rede: item.rede, idade_horas: item.horas,
    categoria: p.categoria || null, duracao: (p.video && p.video.duracao) || null,
    modelo: k.modelo || null, serie: k.serie || null, titulo: k.titulo || '' }, valores);
}

// permissão faltando? (código 10 ou 200 da Meta = sem permissão)
const semPermissao = falhas => falhas.some(f => f.codigo === 10 || f.codigo === 200 || /permission/i.test(f.erro));

// texto para o resumo diário: os 3 vídeos mais recentes, com a leitura mais nova de cada rede (puro, testável)
function textoResumo(registros) {
  if (!registros.length) return '';
  const ultimo = new Map();   // video|rede → registro mais novo
  for (const r of registros) {
    const ch = r.video_id + '|' + r.rede, ant = ultimo.get(ch);
    if (!ant || String(r.data) > String(ant.data)) ultimo.set(ch, r);
  }
  const videos = [...new Set([...ultimo.values()].sort((a, b) => a.idade_horas - b.idade_horas).map(r => r.video_id))].slice(0, 3);
  const seg = ms => (Number(ms) > 0 ? ' · ' + (Number(ms) / 1000).toFixed(1).replace('.', ',') + ' s assistidos em média' : '');
  const l = ['📊 Métricas (Instagram / Facebook):'];
  for (const v of videos) {
    const ig = ultimo.get(v + '|instagram'), fb = ultimo.get(v + '|facebook');
    const partes = [];
    if (ig) partes.push('IG ' + (ig.views != null ? ig.views + ' views' : (ig.likes != null ? ig.likes : ig.like_count || 0) + ' curtidas') + seg(ig.ig_reels_avg_watch_time));
    if (fb) partes.push('FB ' + (fb.fb_reels_total_plays != null ? fb.fb_reels_total_plays : fb.blue_reels_play_count != null ? fb.blue_reels_play_count : '?') + ' plays' + seg(fb.post_video_avg_time_watched));
    l.push('• ' + v + ': ' + partes.join(' | '));
  }
  return l.join('\n');
}

async function principal() {
  const meta = require('./meta');
  const pautas = fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json'))
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
  const itens = paraColetar(pautas);
  c.log('Métricas: ' + itens.length + ' post(s) para ler');
  let faltaPermissao = false, gravados = 0;
  for (const it of itens) {
    try {
      let valores = {}, falhas = [];
      if (it.rede === 'instagram') {
        // básico (funciona com instagram_basic)
        const b = await meta.api('/' + it.id, { fields: 'like_count,comments_count' }).catch(() => ({}));
        if (b.like_count != null) valores.like_count = b.like_count;
        if (b.comments_count != null) valores.comments_count = b.comments_count;
        const r = await lerInsights(meta.api, '/' + it.id + '/insights', IG_METRICAS);
        Object.assign(valores, r.valores);
        falhas = r.falhas;
      } else {
        ({ valores, falhas } = await lerInsights(meta.api, '/' + it.id + '/video_insights', FB_METRICAS));
      }
      if (semPermissao(falhas)) faltaPermissao = true;
      if (Object.keys(valores).length) { c.acrescentarJsonl(c.ARQ.metricas, registro(it, valores)); gravados++; }
    } catch (e) {
      if (e.codigo === 190) throw e;   // token vencido: o resumo diário já avisa; aqui para
      c.log('  ' + it.pauta.id + ' ' + it.rede + ': ' + e.message);
    }
  }
  c.log('Métricas gravadas: ' + gravados);
  // nunca falhar em silêncio: tinha post para ler e nada foi gravado (foi assim de 25 a 27/11, por um erro no código)
  if (itens.length && !gravados) await c.avisarErro('métricas', new Error('havia ' + itens.length + ' post(s) para ler e nenhum número foi gravado. Veja o log do passo "Ler métricas" no Actions.'));
  // o resumo das 21h37 lê este arquivo para avisar que falta permissão
  c.salvarJson(path.join(c.RAIZ, 'dados', 'metricas_aviso.json'), { data: new Date().toISOString(), falta_permissao: faltaPermissao });
}

if (require.main === module) principal().catch(async e => { await c.avisarErro('métricas', e); process.exit(1); });
module.exports = { paraColetar, juntar, lerInsights, registro, textoResumo, semPermissao, IG_METRICAS, FB_METRICAS };
