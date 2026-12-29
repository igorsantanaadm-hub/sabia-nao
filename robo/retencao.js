// 📈 Retenção no YouTube (28/12/2026). [motor] O mesmo arquivo nos cinco canais.
// Só LÊ: pergunta ao YouTube (API oficial YouTube Analytics, grátis) quanto de cada vídeo as pessoas assistem.
//   node robo/retencao.js            → guarda os números em dados/retencao.jsonl (roda junto das métricas de todo dia)
//   node robo/retencao.js relatorio  → manda no Telegram as aberturas que mais seguraram e as que mais perderam gente
// Precisa dos 3 segredos YOUTUBE_* e de uma permissão a mais (docs/youtube-automatico.md → "Medir a retenção").
// Sem a permissão ou sem os segredos, avisa no registro e sai sem erro: o resto das métricas não depende disto.
const fs = require('fs');
const path = require('path');

const ARQ = path.join(__dirname, '..', 'dados', 'retencao.jsonl');
const DIAS = 28;            // vídeos com visualização nos últimos X dias
const CURVAS = 15;          // de quantos vídeos busca a curva segundo a segundo (1 pergunta por vídeo)
const log = (...a) => console.log(new Date().toISOString(), ...a);
const dia = d => new Date(d).toISOString().slice(0, 10);

// ================================================================== regras puras (testáveis sem internet)
// "PT1M5S" → 65
function segundos(iso) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(iso || ''));
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : null;
}
// tabela do YouTube ({ columnHeaders, rows }) → lista de objetos
const tabela = r => ((r && r.rows) || []).map(l => Object.fromEntries(l.map((v, i) => [((r.columnHeaders || [])[i] || {}).name, v])));
// curva = [{ elapsedVideoTimeRatio, audienceWatchRatio }] · devolve % de gente assistindo aos 3 s, na metade e no fim
function pontos(curva, duracao) {
  const c = (curva || []).slice().sort((a, b) => a.elapsedVideoTimeRatio - b.elapsedVideoTimeRatio);
  if (!c.length || !duracao) return {};
  const em = x => { const p = c.find(q => q.elapsedVideoTimeRatio >= x - 1e-9) || c[c.length - 1]; return Math.round(p.audienceWatchRatio * 100); };
  return { aos_3s: duracao > 3 ? em(3 / duracao) : null, metade: em(0.5), fim: em(0.95) };
}
// falta a permissão nova ou a API desligada no Google Cloud: não é defeito do robô
const faltaPermissao = m => /insufficient|accessNotConfigured|has not been used|is disabled|SERVICE_DISABLED|\b403\b/i.test(String(m));
// só a leitura mais nova de cada vídeo
function ultimas(linhas) {
  const m = new Map();
  for (const l of linhas || []) if (l && l.video && (!m.has(l.video) || String(l.data) > String(m.get(l.video).data))) m.set(l.video, l);
  return [...m.values()];
}
// Vídeo com pouca visualização engana (1 pessoa = 100%): só entra a partir de "minimo".
function relatorio(linhas, minimo = 30) {
  const us = ultimas(linhas), bons = us.filter(x => x.aos_3s != null && x.views >= minimo).sort((a, b) => b.aos_3s - a.aos_3s);
  if (!bons.length) return '📈 Retenção no YouTube: ainda não há vídeo com ' + minimo + ' visualizações ou mais para comparar.';
  const linha = x => '• ' + x.aos_3s + '% ficam aos 3 s · assistem ' + x.assistido_pct + '% · ' + x.views + ' views — ' + x.titulo;
  const l = ['📈 Retenção no YouTube (' + bons.length + ' vídeos com ' + minimo + ' views ou mais)', '', '🏆 Aberturas que mais seguraram:'].concat(bons.slice(0, 3).map(linha));
  if (bons.length > 3) l.push('', '🔻 Aberturas que mais perderam gente:', ...bons.slice(3).slice(-3).reverse().map(linha));
  return l.concat('', 'Passa de 100% quando a pessoa vê de novo (o Short repete sozinho).').join('\n');
}

// ================================================================== internet
async function pedir(url, token, buscar = fetch) {
  const r = await buscar(url, { headers: { authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(30000) });
  const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) { /* não é JSON */ }
  if (!r.ok) throw new Error('YouTube Analytics: ' + r.status + ' ' + String((j.error && j.error.message) || t).slice(0, 250));
  return j;
}
async function coletar({ token, buscar = fetch, agora = Date.now(), salvar } = {}) {
  const base = { ids: 'channel==MINE', startDate: dia(agora - DIAS * 86400000), endDate: dia(agora) };
  const consulta = x => pedir('https://youtubeanalytics.googleapis.com/v2/reports?' + new URLSearchParams(Object.assign({}, base, x)), token, buscar).then(tabela);
  const nums = await consulta({ dimensions: 'video', metrics: 'views,averageViewDuration,averageViewPercentage', sort: '-views', maxResults: '50' });
  if (!nums.length) return [];
  const info = await pedir('https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=' + nums.map(x => x.video).join(','), token, buscar);
  const de = new Map((info.items || []).map(v => [v.id, v])), linhas = [];
  for (const [i, x] of nums.entries()) {
    const v = de.get(x.video); if (!v) continue;   // apagado ou privado
    const duracao = segundos((v.contentDetails || {}).duration);
    const l = { data: new Date(agora).toISOString(), video: x.video, titulo: (v.snippet || {}).title || '', publicado: (v.snippet || {}).publishedAt || '', duracao,
      views: x.views, tempo_medio_s: x.averageViewDuration, assistido_pct: Math.round(x.averageViewPercentage) };
    if (i < CURVAS) {
      try { Object.assign(l, pontos(await consulta({ dimensions: 'elapsedVideoTimeRatio', metrics: 'audienceWatchRatio', filters: 'video==' + x.video }), duracao)); }
      catch (e) { log('retenção: sem a curva de ' + x.video + ' (' + e.message.slice(0, 120) + ')'); }
    }
    linhas.push(l);
  }
  if (salvar) for (const l of linhas) salvar(l);
  return linhas;
}

async function telegram(texto) {
  const r = await fetch('https://api.telegram.org/bot' + process.env.TELEGRAM_TOKEN + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: texto }) });
  if (!r.ok) throw new Error('Telegram: ' + r.status);
}

async function principal() {
  if (process.argv[2] === 'relatorio') {
    const linhas = fs.existsSync(ARQ) ? fs.readFileSync(ARQ, 'utf8').split('\n').filter(Boolean).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }) : [];
    return telegram(relatorio(linhas));
  }
  const y = require('./youtube_envio');
  if (!y.configurado()) return log('retenção: sem os segredos YOUTUBE_*; pulando');
  try {
    fs.mkdirSync(path.dirname(ARQ), { recursive: true });
    const linhas = await coletar({ token: await y.tokenDeAcesso(), salvar: l => fs.appendFileSync(ARQ, JSON.stringify(l) + '\n') });
    log('retenção: ' + linhas.length + ' vídeo(s) medidos');
  } catch (e) {
    if (faltaPermissao(e.message)) return log('retenção: falta a permissão nova ou ligar a API (docs/youtube-automatico.md → "Medir a retenção"). ' + e.message);
    log('retenção: falhou (' + e.message + ')'); process.exitCode = 1;
  }
}

module.exports = { segundos, tabela, pontos, faltaPermissao, ultimas, relatorio, coletar };
if (require.main === module) principal().catch(e => { log('retenção: ' + e.message); process.exitCode = 1; });
