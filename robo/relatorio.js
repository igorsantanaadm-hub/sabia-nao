// 📊 Robô Sabia Não? — RELATÓRIO DA SEMANA (domingo, 20h07)
// Junta as métricas (dados/metricas.jsonl) com as pautas e responde: que vídeos foram melhor, que formato, que horário
// (12h × 19h), que duração e que categoria. Tudo calculado por código, sem IA.
// Para comparar de forma justa, só entram nas comparações os vídeos com 2 dias ou mais no ar.
const fs = require('fs');
const path = require('path');
const c = require('./comum');
const F = require('./formatos');

const DIA = 86400000;
const media = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const mil = n => n >= 1000 ? (Math.round(n / 100) / 10).toLocaleString('pt-BR') + ' mil' : String(Math.round(n));

// Número mais recente de cada vídeo em cada rede → { video_id: { instagram: {...}, facebook: {...} } }
function ultimas(metricas) {
  const saida = {};
  for (const m of metricas) {
    if (m.tipo !== 'video') continue;
    const v = saida[m.video_id] = saida[m.video_id] || {};
    if (!v[m.rede] || m.data > v[m.rede].data) v[m.rede] = m;
  }
  return saida;
}
// seguidores de uma conta mais perto de uma data (antes dela)
function seguidoresEm(metricas, rede, ateMs) {
  const xs = metricas.filter(m => m.tipo === 'conta' && m.rede === rede && Date.parse(m.data) <= ateMs && m.seguidores != null);
  return xs.length ? xs[xs.length - 1].seguidores : null;
}

// Uma linha por vídeo publicado nos últimos 7 dias (ou nos últimos 28, para as comparações)
function videosDoPeriodo(pautas, metricas, agora, dias) {
  const ult = ultimas(metricas);
  const lista = [];
  for (const p of pautas) {
    const pub = p.redes && (p.redes.instagram || p.redes.facebook);
    if (!pub || !pub.quando) continue;
    const idade = (agora - Date.parse(pub.quando)) / DIA;
    if (idade < 0 || idade > dias) continue;
    const m = ult[p.id] || {};
    const ig = m.instagram || {}, fb = m.facebook || {};
    const hora = c.partesBR(new Date(pub.quando)).hora;
    const dur = (p.video && p.video.duracao) || 0;
    lista.push({
      id: p.id, titulo: (p.roteiro && p.roteiro.titulo) || p.tema, gancho: (p.roteiro && p.roteiro.gancho_fala) || '',
      formato: (p.roteiro && p.roteiro.formato) || 'fato', categoria: p.categoria, idade,
      horario: hora < 15 ? '12h' : '19h', duracao: dur, faixa: dur < 20 ? 'menos de 20 s' : dur <= 30 ? '20 a 30 s' : 'mais de 30 s',
      views: (ig.views || 0) + (fb.views || 0), interacoes: (ig.curtidas || 0) + (ig.comentarios || 0) + (ig.salvos || 0) + (ig.compartilhamentos || 0) +
        (fb.curtidas || 0) + (fb.comentarios || 0),
      comentarios: (ig.comentarios || 0) + (fb.comentarios || 0),
      // quanto do vídeo a pessoa viu, em média (tempo médio ÷ duração), pelo Instagram
      retencao: ig.tempo_medio_s && dur ? Math.min(1.5, ig.tempo_medio_s / dur) : null,
      temViews: ig.views != null || fb.views != null,
    });
  }
  return lista;
}

// Compara grupos (formato, horário…): média de visualizações e de retenção. Só grupos com vídeo.
function comparar(lista, campo, nomes = {}) {
  const grupos = {};
  for (const v of lista) (grupos[v[campo]] = grupos[v[campo]] || []).push(v);
  return Object.entries(grupos).map(([g, vs]) => {
    const ret = vs.map(v => v.retencao).filter(x => x != null);
    return { grupo: nomes[g] || g, n: vs.length, views: media(vs.map(v => v.views)), retencao: ret.length ? media(ret) : null,
      comentarios: media(vs.map(v => v.comentarios)) };
  }).sort((a, b) => b.views - a.views);
}
const linhaGrupo = g => '• ' + g.grupo + ': ' + mil(g.views) + ' views em média' + (g.retencao != null ? ' · viram ' + Math.round(g.retencao * 100) + '% do vídeo' : '') +
  ' · ' + g.comentarios.toFixed(1).replace('.', ',') + ' coment. (' + g.n + ' vídeo' + (g.n > 1 ? 's' : '') + ')';

function relatorio(pautas, metricas, agora = new Date()) {
  const semana = videosDoPeriodo(pautas, metricas, agora, 7);
  const l = ['📊 Relatório da semana — ' + c.dataBR(new Date(agora - 6 * DIA)) + ' a ' + c.dataBR(agora)];
  if (!metricas.length) return l.concat(['', 'Ainda não há métricas gravadas. Elas começam a chegar no resumo das 21h37 depois que houver vídeo publicado no Instagram ou no Facebook.']).join('\n');
  // seguidores
  for (const rede of ['instagram', 'facebook']) {
    const agoraS = seguidoresEm(metricas, rede, agora.getTime()), antes = seguidoresEm(metricas, rede, agora - 7 * DIA);
    if (agoraS != null) l.push((rede === 'instagram' ? '📸 Instagram: ' : '📘 Facebook: ') + agoraS + ' seguidores' +
      (antes != null ? ' (' + (agoraS - antes >= 0 ? '+' : '') + (agoraS - antes) + ' na semana)' : ''));
  }
  l.push('🎬 ' + semana.length + ' vídeo(s) publicados · ' + mil(semana.reduce((a, v) => a + v.views, 0)) + ' visualizações somadas (Instagram + Facebook)');
  if (semana.length && !semana.some(v => v.temViews)) l.push('⚠️ Sem visualizações: falta a permissão de métricas no META_TOKEN (docs/meta.md, passo 3).');
  const top = semana.slice().sort((a, b) => b.views - a.views).slice(0, 3);
  if (top.length) {
    l.push('', '🏆 Melhores da semana:');
    top.forEach((v, i) => l.push((i + 1) + '. ' + v.id + ' · ' + mil(v.views) + ' views · ' + v.titulo + '\n   gancho: "' + v.gancho + '" · ' + F.FORMATOS[v.formato].nome));
  }
  // comparações: últimos 28 dias, só vídeos com 2+ dias no ar
  const base = videosDoPeriodo(pautas, metricas, agora, 28).filter(v => v.idade >= 2);
  if (base.length >= 2) {
    const nomesFormato = {}; for (const [k, f] of Object.entries(F.FORMATOS)) nomesFormato[k] = f.nome;
    l.push('', '🔎 Comparações (últimos 28 dias, ' + base.length + ' vídeos com 2+ dias no ar):');
    l.push('Formato:'); comparar(base, 'formato', nomesFormato).forEach(g => l.push(linhaGrupo(g)));
    l.push('Horário:'); comparar(base, 'horario').forEach(g => l.push(linhaGrupo(g)));
    l.push('Duração:'); comparar(base, 'faixa').forEach(g => l.push(linhaGrupo(g)));
    l.push('Categoria:'); comparar(base, 'categoria').slice(0, 5).forEach(g => l.push(linhaGrupo(g)));
    const fmts = comparar(base, 'formato', nomesFormato).filter(g => g.n >= 2);
    if (fmts.length >= 2) l.push('', '💡 ' + fmts[0].grupo + ' está na frente. Se continuar assim por 2 semanas, vale subir a meta dele em config.yml → formatos.');
    if (base.length < 8) l.push('ℹ️ Amostra ainda pequena: trate as comparações como pista, não como regra.');
  } else l.push('', 'ℹ️ As comparações (formato, horário, duração) aparecem quando houver 2 ou mais vídeos com 2 dias no ar.');
  return l.join('\n');
}

async function principal() {
  try {
    const pautas = fs.existsSync(c.ARQ.pautas)
      ? fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean) : [];
    await c.telegram(relatorio(pautas, c.lerJsonl(c.ARQ.metricas)));
  } catch (e) {
    await c.avisarErro('relatório da semana', e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { relatorio, ultimas, videosDoPeriodo, comparar };
