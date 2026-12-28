// 📊 Robô Sabia Não? — MÉTRICAS (só leitura). Roda todo dia às 21h37, antes dos alertas da noite (rotina.js).
// Instagram e Facebook: API oficial da Meta. TikTok e YouTube: API do Buffer (04/12, como no Giro 60);
// YouTube com reserva direto na YouTube Data API (05/12, robo/youtube.js).
// Também grava os seguidores de cada rede (robo/seguidores.js → dados/seguidores.jsonl).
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
// 05/12: + reações por tipo e "ações sociais" (comentários e compartilhamentos). Só precisam de read_insights,
// que o token já tem; viram likes/comments/shares na linha (facebookSociais), nomes que a central entende.
const FB_METRICAS = ['blue_reels_play_count', 'fb_reels_total_plays', 'post_impressions_unique',
  'post_video_avg_time_watched', 'post_video_view_time', 'post_video_social_actions', 'post_video_likes_by_reaction_type'];

// Facebook: as duas métricas "de objeto" viram números simples (puro, testável).
// post_video_likes_by_reaction_type = { REACTION_LIKE: 3, REACTION_LOVE: 1 } → likes = 4
// post_video_social_actions = { SHARE: 2, COMMENT: 5 } → shares = 2, comments = 5 ({} = ninguém comentou nem compartilhou)
function facebookSociais(valores) {
  const out = {};
  const soma = (o, filtro) => Object.entries(o).filter(([k]) => filtro(k)).reduce((t, [, v]) => t + (Number(v) || 0), 0);
  const reacoes = valores && valores.post_video_likes_by_reaction_type;
  if (reacoes && typeof reacoes === 'object') out.likes = soma(reacoes, () => true);
  const acoes = valores && valores.post_video_social_actions;
  if (acoes && typeof acoes === 'object') {
    out.comments = soma(acoes, k => /comment/i.test(k));
    out.shares = soma(acoes, k => /share/i.test(k));
  }
  return out;
}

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

// posts agendados pelo Buffer (TikTok e YouTube) que já saíram há menos de DIAS dias (puro, testável)
function paraColetarBuffer(pautas, agora = new Date(), dias = DIAS) {
  const lista = [];
  for (const p of pautas) for (const [rede, b] of Object.entries(p.buffer_auto || {})) {
    if (!b || !b.id) continue;
    const quando = Date.parse(b.quando || b.criado_em || '');
    if (!quando || agora - quando > dias * 86400000 || quando > +agora) continue;
    lista.push({ pauta: p, rede, id: String(b.id), horas: Math.round((agora - quando) / 3600000), quando: new Date(quando).toISOString() });
  }
  // 28/12/2026: vídeo que subiu direto pela API do YouTube (não está no Buffer): números direto do YouTube
  for (const p of pautas) {
    const y = (p.redes || {}).youtube, quando = y && y.via === 'youtube' ? Date.parse(y.quando || '') : 0;
    if (!quando || agora - quando > dias * 86400000 || quando > +agora) continue;
    lista.push({ pauta: p, rede: 'youtube', id: String(y.id), horas: Math.round((agora - quando) / 3600000), quando: new Date(quando).toISOString(), direto: true });
  }
  return lista;
}

// Buffer: nomes "de tela" das métricas viram os nomes em português usados pela central (puro, testável)
const NOMES_BUFFER = { visualizacoes: ['views', 'video views', 'plays'], alcance: ['reach'], curtidas: ['reactions', 'likes'],
  comentarios: ['comments'], compartilhamentos: ['shares', 'reposts'], salvamentos: ['saves', 'favorites', 'bookmarks'] };
function numerosBuffer(metricas) {
  const bruto = {}, numeros = {};
  for (const m of metricas || []) {
    const nome = m && (m.name || m.type);
    if (nome != null && Number.isFinite(Number(m.value))) bruto[String(nome)] = Number(m.value);
  }
  for (const [nosso, nomes] of Object.entries(NOMES_BUFFER)) {
    const k = Object.keys(bruto).find(x => nomes.includes(x.toLowerCase()));
    if (k) numeros[nosso] = bruto[k];
  }
  const seg = Object.keys(bruto).find(x => /avg.*watch.*sec|averagetimewatched/i.test(x.replace(/[ ._()]/g, '')));
  if (seg && bruto[seg] > 0) numeros.tempo_medio_s = Math.round(bruto[seg] * 10) / 10;
  return { bruto, numeros };
}

// lê no Buffer os números de um post. Sem "metricsUpdatedAt" o Buffer ainda não recebeu nada da rede (até ~24 h)
async function lerBuffer(b, id) {
  // o id vai escrito na consulta (só letras e números: conferido antes) para não depender do nome do tipo do GraphQL
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('id de post do Buffer estranho: ' + id);
  const consulta = campos => 'query { post(input: { id: "' + id + '" }) { id status metricsUpdatedAt metrics { ' + campos + ' } } }';
  // nomes da documentação do Buffer; se a API recusar "type"/"unit", pede só o essencial (o que o Giro 60 já usa)
  const d = await b.api(consulta('type name value unit')).catch(e => {
    if (/Cannot query field/i.test(e.message)) return b.api(consulta('name value'));
    throw e;
  });
  const p = d.post;
  if (!p) throw new Error('o Buffer não achou o post ' + id);
  if (p.status && !/sent|published/i.test(String(p.status))) throw new Error('post ainda não saiu no Buffer (status ' + p.status + ')');
  if (!p.metricsUpdatedAt) throw new Error('o Buffer ainda não recebeu os números deste post');
  return Object.assign(numerosBuffer(p.metrics), { atualizado: p.metricsUpdatedAt });
}

// TikTok e YouTube: uma linha por post, no mesmo formato do Giro 60 ({ ..., numeros: {...}, bruto: {...} } ou { ..., erro })
// YouTube: se o Buffer falhar, pergunta direto ao YouTube (robo/youtube.js, 05/12) e marca fonte: "youtube"
async function coletarBuffer(pautas) {
  const itens = paraColetarBuffer(pautas);
  if (!itens.length) return 0;
  if (!process.env.BUFFER_API_KEY && !itens.some(it => it.direto)) { c.log('Buffer: sem BUFFER_API_KEY, TikTok e YouTube ficam de fora'); return 0; }
  const b = process.env.BUFFER_API_KEY ? require('./buffer') : null;
  const cfg = c.lerConfig();
  let gravados = 0;
  for (const it of itens) {
    const linha = registro(it, {});
    try {
      if (it.direto) throw new Error('subiu direto pelo YouTube');   // não está no Buffer: vai direto ao YouTube abaixo
      if (!b) throw new Error('sem BUFFER_API_KEY');
      const r = await lerBuffer(b, it.id);
      Object.assign(linha, { post: it.id, numeros: r.numeros, bruto: r.bruto, buffer_atualizado: r.atualizado });
      gravados++;
    } catch (e) {
      linha.erro = String(e.message).slice(0, 300);
      if (it.rede === 'youtube' && process.env.YOUTUBE_API_KEY) {
        try {
          const y = await require('./youtube').numerosDoVideo(cfg, it.quando);
          delete linha.erro;
          Object.assign(linha, { post: it.id, numeros: y.numeros, bruto: y.bruto, fonte: 'youtube', youtube_video: y.video });
          gravados++;
        } catch (e2) { linha.erro += ' | direto no YouTube: ' + String(e2.message).slice(0, 200); }
      }
    }
    c.log('  ' + it.pauta.id + ' ' + it.rede + ': ' + (linha.erro ? 'sem números (' + linha.erro + ')' : JSON.stringify(linha.numeros)));
    c.acrescentarJsonl(c.ARQ.metricas, linha);
  }
  return gravados;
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
function textoResumo(todos) {
  // só Instagram e Facebook (TikTok e YouTube vão para a aba Métricas da central) e sem as linhas de erro
  const registros = (todos || []).filter(r => !r.erro && (r.rede === 'instagram' || r.rede === 'facebook'));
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
  // TikTok e YouTube primeiro: um token da Meta vencido não pode impedir estes números
  try { c.log('Buffer: ' + await coletarBuffer(pautas) + ' leitura(s) gravada(s)'); }
  catch (e) { await c.avisarErro('métricas do Buffer (TikTok/YouTube)', e); }
  // seguidores de cada rede (1 linha por rede e por dia em dados/seguidores.jsonl)
  try {
    const sg = await require('./seguidores').coletar();
    const graves = sg.erros.filter(e => !/sem YOUTUBE_API_KEY/.test(e));   // chave do YouTube ainda não cadastrada: só no log
    if (graves.length) await c.avisarErro('seguidores', new Error(graves.join('; ')));
  } catch (e) { await c.avisarErro('seguidores', e); }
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
        Object.assign(valores, facebookSociais(valores));
      }
      if (semPermissao(falhas)) faltaPermissao = true;
      if (Object.keys(valores).length) { c.acrescentarJsonl(c.ARQ.metricas, registro(it, valores)); gravados++; }
    } catch (e) {
      if (e.codigo === 190) throw e;   // token vencido: vira aviso de erro (e os alertas da noite também avisam)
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
module.exports = { paraColetar, paraColetarBuffer, numerosBuffer, facebookSociais, juntar, lerInsights, registro, textoResumo, semPermissao, IG_METRICAS, FB_METRICAS };
