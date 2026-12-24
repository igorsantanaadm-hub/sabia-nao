// ⏱️ Em que instante cada palavra é falada (usado pela montagem "palco"). Sem IA e sem pacote novo.
// A voz (Gemini ou Kokoro) não informa o horário das palavras. Aqui o robô OUVE o arquivo: acha as pausas pelo volume e
// encaixa cada pausa entre duas palavras (de preferência onde há ponto ou vírgula). Entre uma pausa e outra, reparte o
// tempo pelas sílabas. Antes era só pelo número de letras, sem olhar o áudio, e a legenda escorregava.
const { execFileSync } = require('child_process');
const TAXA = 16000, PASSO = 0.01;   // mede o volume a cada 10 milésimos de segundo

function volumes(wav) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', wav, '-af', 'highpass=f=120,lowpass=f=5000', '-ac', '1', '-ar', String(TAXA), '-f', 's16le', '-'], { maxBuffer: 1 << 28 });
  const n = TAXA * PASSO, v = [];
  for (let i = 0; i + n * 2 <= b.length; i += n * 2) { let s = 0; for (let k = 0; k < n; k++) { const x = b.readInt16LE(i + k * 2) / 32768; s += x * x; } v.push(Math.sqrt(s / n)); }
  return v;
}
// volumes → { ini, fim, pausas: [{ a, b }] } em segundos (puro, testável)
function acharPausas(v, minimo = 0.09) {
  const o = v.slice().sort((a, b) => a - b), alto = o[Math.floor(o.length * 0.85)] || 0;
  const corte = alto * 0.15;   // abaixo de 15% do volume da fala = pausa
  const suave = v.map((_, i) => { const j = v.slice(Math.max(0, i - 1), i + 2); return j.reduce((a, b) => a + b, 0) / j.length; });
  const falando = suave.map(x => x > corte), pri = falando.indexOf(true), ult = falando.lastIndexOf(true);
  if (pri < 0) return { ini: 0, fim: v.length * PASSO, pausas: [] };
  const pausas = [];
  for (let i = pri, a = -1; i <= ult; i++) { if (!falando[i]) { if (a < 0) a = i; } else if (a >= 0) { if ((i - a) * PASSO >= minimo) pausas.push({ a: a * PASSO, b: i * PASSO }); a = -1; } }
  return { ini: pri * PASSO, fim: (ult + 1) * PASSO, pausas };
}
// quanto tempo a palavra pede (sílabas pesam mais do que letras)
const peso = p => { const s = String(p).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return (s.match(/[aeiouy]+/g) || ['']).length + 0.09 * s.replace(/[^a-z0-9]/g, '').length + 0.15; };
const espera = p => (/[.!?…:]["”)]?$/.test(p) ? 2 : /[,;]["”)]?$/.test(p) ? 1 : 0);   // 2 = ponto, 1 = vírgula

// palavras + pausas → horários (puro, testável). Escolhe o encaixe em que o ritmo da fala fica mais parecido o vídeo todo.
function encaixar(palavras, som) {
  const n = palavras.length; if (!n) return [];
  const ps = som.pausas, m = ps.length, W = [0]; palavras.forEach(p => W.push(W[W.length - 1] + peso(p)));
  const mudo = ps.reduce((a, q) => a + (q.b - q.a > 0.15 ? q.b - q.a : 0), 0), ritmo = Math.max(0.05, (som.fim - som.ini - mudo) / W[n]);
  const fala = (i, j, a, b) => { const e = (W[j] - W[i]) * ritmo, d = (b - a) - e; return d * d / (0.05 * e + 0.02); };
  const semPausa = (i, j) => { let c = 0; for (let k = i; k < j - 1; k++) c += [0, 0.5, 3][espera(palavras[k])]; return c; };   // ponto sem pausa é raro
  const pulou = (a, b) => { let c = 0; for (let k = a; k < b; k++) c += Math.max(0, ps[k].b - ps[k].a - 0.08) * 14; return c; };        // pausa longa ignorada é estranho
  const fora = (i, q) => [Math.max(0, q.b - q.a - 0.05) * 9 + 0.25, 0, 0][espera(palavras[i - 1])];                                     // pausa no meio da frase
  // melhor[j][s] = custo de "a pausa s fica logo antes da palavra j"
  const memo = new Map();
  const ate = (j, s) => {                       // até o começo da palavra j, entrando depois da pausa s
    const ch = j * 1000 + s; if (memo.has(ch)) return memo.get(ch);
    let r = { c: fala(0, j, som.ini, ps[s].a) + semPausa(0, j) + pulou(0, s) + fora(j, ps[s]), de: null };
    for (let k = 0; k < s; k++) for (let i = 1; i < j; i++) { const q = ate(i, k), c = q.c + fala(i, j, ps[k].b, ps[s].a) + semPausa(i, j) + pulou(k + 1, s) + fora(j, ps[s]); if (c < r.c) r = { c, de: [i, k] }; }
    memo.set(ch, r); return r;
  };
  let fim = { c: fala(0, n, som.ini, som.fim) + semPausa(0, n) + pulou(0, m), de: null };
  for (let s = 0; s < m; s++) for (let j = 1; j < n; j++) { const q = ate(j, s), c = q.c + fala(j, n, ps[s].b, som.fim) + semPausa(j, n) + pulou(s + 1, m); if (c < fim.c) fim = { c, de: [j, s] }; }
  const cortes = []; for (let q = fim.de; q; q = ate(q[0], q[1]).de) cortes.unshift(q);
  const saida = []; let i = 0, a = som.ini;
  for (const [j, s] of cortes.concat([[n, -1]])) { const b = s < 0 ? som.fim : ps[s].a, u = (b - a) / (W[j] - W[i]);
    for (let k = i; k < j; k++) saida.push({ p: palavras[k], ini: +(a + (W[k] - W[i]) * u).toFixed(3), fim: +(a + (W[k + 1] - W[i]) * u).toFixed(3) });
    i = j; if (s >= 0) a = ps[s].b; }
  return saida;
}
const horarios = (texto, wav) => encaixar(String(texto).trim().split(/\s+/).filter(Boolean), acharPausas(volumes(wav)));
module.exports = { horarios, encaixar, acharPausas, volumes, peso };
