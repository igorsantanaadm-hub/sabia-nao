// 🏭 Proteções da fábrica no vídeo pronto — [motor] arquivo IGUAL em todos os canais (21/12/2026).
// Olha só o MP4 (não depende de como o canal desenha as telas) e devolve AVISOS. Não barra, não refaz, não reprova:
// nesta fase é só para medir. Nunca lança erro: se a medição falhar, o vídeo segue como se ela não existisse.
//   1. primeiro quadro não pode ser preto (vira a capa nas redes antes do play); o último também não
//   2. nenhum trecho de 5 s ou mais com a imagem parada (a faixa da legenda não conta: ela muda sempre)
//   3. volume perto de −14 LUFS (±1) e pico até −1 dBTP
// À parte:  node robo/fabrica.js video.mp4
const { spawnSync } = require('child_process');
const LIMITES = { brilho_max: 100, brilho_medio: 20, parado_seg: 5, lufs: -14, lufs_folga: 1, pico: -1, altura_util: 0.68 };

function ff(args, tempo = 90000) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats'].concat(args), { encoding: 'utf8', timeout: tempo, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error('ffmpeg saiu com ' + r.status + ': ' + String(r.stderr).slice(-200));
  return String(r.stdout) + '\n' + String(r.stderr);
}
const ultimo = (txt, re) => { const m = [...txt.matchAll(re)].pop(); return m ? Number(m[1]) : NaN; };

// brilho (16 = preto, 235 = branco) do último quadro lido com estas opções de entrada
function brilho(mp4, entrada, saida) {
  const t = ff([...entrada, '-i', mp4, '-an', ...saida, '-vf', 'scale=270:-2,signalstats,metadata=print:file=-', '-f', 'null', '-']);
  return { medio: ultimo(t, /signalstats\.YAVG=([\d.]+)/g), max: ultimo(t, /signalstats\.YMAX=([\d.]+)/g) };
}
// trechos parados, a partir do que o ffmpeg escreve (puro, testável). Parado até o fim vem sem "duration": usa a duração do vídeo.
function lerParados(txt, duracao) {
  const inicios = [...txt.matchAll(/freeze_start: ([\d.]+)/g)].map(m => Number(m[1]));
  const duracoes = [...txt.matchAll(/freeze_duration: ([\d.]+)/g)].map(m => Number(m[1]));
  return inicios.map((inicio, i) => ({ inicio, duracao: duracoes[i] != null ? duracoes[i] : Math.max(0, duracao - inicio) }))
    .filter(p => p.duracao >= LIMITES.parado_seg);
}
function medir(mp4) {
  const L = LIMITES;
  const t = ff(['-i', mp4, '-filter_complex',
    '[0:v]fps=6,crop=iw:ih*' + L.altura_util + ':0:0,scale=270:-2,freezedetect=n=0.001:d=' + L.parado_seg + '[v];[0:a]ebur128=peak=true:framelog=quiet[a]',
    '-map', '[v]', '-map', '[a]', '-f', 'null', '-'], 180000);
  const d = t.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const duracao = d ? d[1] * 3600 + d[2] * 60 + Number(d[3]) : 0;
  return { duracao, inicio: brilho(mp4, [], ['-frames:v', '1']), fim: brilho(mp4, ['-sseof', '-0.5'], []),
    parados: lerParados(t, duracao), lufs: ultimo(t, /I:\s+(-?[\d.]+) LUFS/g), pico: ultimo(t, /Peak:\s+(-?[\d.]+) dBFS/g) };
}
// medidas → frases em português (puro, testável)
function frases(m) {
  const L = LIMITES, l = [], v = (n, casas = 1) => n.toFixed(casas).replace('.', ',');
  const preto = b => b && (b.max < L.brilho_max || b.medio < L.brilho_medio);
  if (preto(m.inicio)) l.push('começa com a tela preta');
  if (preto(m.fim)) l.push('termina com a tela preta');
  for (const p of m.parados || []) l.push('imagem parada por ' + v(p.duracao) + ' s (a partir de ' + v(p.inicio) + ' s)');
  if (Math.abs(m.lufs - L.lufs) > L.lufs_folga) l.push('volume em ' + v(m.lufs) + ' LUFS (o certo é ' + L.lufs + ')');
  if (m.pico > L.pico) l.push('som estourando: pico em ' + v(m.pico) + ' dB (máximo ' + L.pico + ')');
  return l;
}
function avisos(mp4) {
  try { const l = frases(medir(mp4)); console.log('fábrica (só aviso): ' + (l.length ? l.join(' · ') : 'tudo certo')); return l; }
  catch (e) { console.log('fábrica: não consegui medir (' + String(e.message).slice(0, 160) + '); o vídeo segue normal'); return []; }
}
module.exports = { avisos, medir, frases, lerParados, LIMITES };
if (require.main === module) { const m = medir(process.argv[2]); console.log(JSON.stringify(m)); console.log(frases(m).join('\n') || 'tudo certo'); }
