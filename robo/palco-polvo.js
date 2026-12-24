// 🐙 O polvo do Sabia Não? desenhado em partes, para cada parte se mexer sozinha (mesmo desenho de
// sabia-nao/ferramentas/polvo_lottie.js). Aqui ele tem 9 humores, pisca, mexe a boca na fala e olha para o que acontece.
// Roda na página, junto com palco-kit.js. Só depende do instante t: o render sai sempre igual. [motor] arquivo IGUAL na fábrica e no robô.
(() => {
const N = '#1B1446', C = '#FF5A6E', CL = '#FF8C9A', BO = '#FF8FA3', VE = '#FFD0D7';
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2;
// sob: altura da sobrancelha · ang: inclinação (+ = brava/séria, − = triste) · olho: abertura · pup: tamanho da pupila
// bE/bD: braço esquerdo/direito levantado (0 a 1) · tre: tremor · quica: pulinhos · incl: cabeça inclinada
const HUMOR = {
  curioso:    { sob: -10, ang: -4, torta: 1, olho: 1.04, pup: 1.06, boca: 'sorriso', bE: 0, bD: 0, tre: 0, quica: 0, incl: .07 },
  surpreso:   { sob: -28, ang: -8, torta: 0, olho: 1.2, pup: .72, boca: 'o', bE: .75, bD: .75, tre: 0, quica: .2, incl: 0 },
  rindo:      { sob: -10, ang: 0, torta: 0, olho: 1, pup: 1, boca: 'risada', bE: .25, bD: .25, tre: 0, quica: 1, incl: 0, feliz: 1 },
  animado:    { sob: -16, ang: 0, torta: 0, olho: 1.1, pup: 1.25, boca: 'risada', bE: 1, bD: 1, tre: 0, quica: .8, incl: 0, brilho: 1 },
  pensando:   { sob: -6, ang: 6, torta: 1.6, olho: .92, pup: .95, boca: 'torta', bE: 0, bD: 0, tre: 0, quica: 0, incl: -.09, cima: 1 },
  preocupado: { sob: -8, ang: -20, torta: 0, olho: 1.06, pup: .84, boca: 'ondinha', bE: 0, bD: 0, tre: .25, quica: 0, incl: 0, suor: 1 },
  triste:     { sob: -2, ang: -26, torta: 0, olho: .9, pup: 1.16, boca: 'baixa', bE: 0, bD: 0, tre: 0, quica: 0, incl: .1, lagrima: 1, baixo: 1 },
  assustado:  { sob: -30, ang: -16, torta: 0, olho: 1.26, pup: .5, boca: 'grito', bE: 1, bD: 1, tre: 1, quica: 0, incl: 0, suor: 1 },
  desconfiado:{ sob: 12, ang: 15, torta: .7, olho: .62, pup: .95, boca: 'torta', bE: 0, bD: 0, tre: 0, quica: 0, incl: -.05 },
};
const NUM = ['sob', 'ang', 'torta', 'olho', 'pup', 'bE', 'bD', 'tre', 'quica', 'incl', 'feliz', 'suor', 'lagrima', 'cima', 'baixo', 'brilho'];
function el(g, x, y, w, h, c, r = 0) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(.1, w / 2), Math.max(.1, h / 2), r, 0, 7); g.fill(); }
const tubo = (g, f) => { g.lineCap = g.lineJoin = 'round'; [[46, N], [30, C]].forEach(([w, c]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); f(g); g.stroke(); }); };

// tentáculo pendurado (ergue = 0) ou levantado ao lado da cabeça (ergue = 1)
function tentaculo(g, x, lado, comp, abre, t, fase, amp, ergue) {
  const o = Math.sin(TAU * (t + fase)), en = .5 + .5 * o;
  if (ergue > .02) {   // braço erguido: sai do lado da cabeça, sobe e acena
    const k = ergue, ac = Math.sin(t * 9 + fase * 6) * 12 * k, X = x + lado * mix(30, 92, k), Y = 292 + mix(comp, -118, k), mx = x + lado * mix(-6, 104, k), my = 292 + mix(comp * .5, 30, k);
    const f = q => { q.moveTo(x, 292); q.quadraticCurveTo(mx, my, X + ac, Y); q.quadraticCurveTo(X + ac + lado * 8, Y - 26, X + ac - lado * 16, Y - 26); };
    tubo(g, f); [.3, .5, .7].forEach(u => { const v = 1 - u; el(g, v * v * x + 2 * v * u * mx + u * u * (X + ac), v * v * 292 + 2 * v * u * my + u * u * Y, 9, 9, VE); }); return;
  }
  g.save(); g.translate(x, 292); g.rotate((abre + amp * o) * Math.PI / 180);
  const px = lado * (20 + 14 * en), py = comp - 6 * en, tx = px + lado * 16, ty = py - 22 - 8 * en;
  tubo(g, q => { q.moveTo(0, 0); q.bezierCurveTo(0, 30, -lado * 6, comp * .55 - 30, -lado * 6, comp * .55); q.bezierCurveTo(-lado * 6, comp * .55 + 34, px - lado * 18, py, px, py); q.bezierCurveTo(px + lado * 14, py, tx, ty + 10, tx, ty); });
  [.3, .45, .6].forEach(f => el(g, -lado * 4 - lado * 4 * f, comp * f, 9, 9, VE)); g.restore();
}
function boca(g, tipo, t, fala) {
  const x = 256, y = 268; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = N; g.fillStyle = N; g.lineWidth = 8;
  const arco = (dy, w = 26, y0 = 0) => { g.beginPath(); g.moveTo(x - w, y + y0); g.quadraticCurveTo(x, y + y0 + dy, x + w, y + y0); g.stroke(); };
  const D = (w, h, lingua) => { g.lineWidth = 6; g.beginPath(); g.moveTo(x - w, y - 8); g.lineTo(x + w, y - 8); g.bezierCurveTo(x + w, y - 8 + h * .75, x + w * .7, y - 8 + h, x, y - 8 + h); g.bezierCurveTo(x - w * .7, y - 8 + h, x - w, y - 8 + h * .75, x - w, y - 8); g.closePath(); g.fill(); g.stroke(); if (lingua && h > 14) { g.save(); g.clip(); el(g, x, y - 8 + h * .82, w * 1.05, h * .5, CL); g.restore(); } };
  if (fala > .05 && tipo !== 'risada' && tipo !== 'grito') { const m = tipo === 'baixa' || tipo === 'ondinha'; if (tipo === 'o') { el(g, x, y, 26 + fala * 10, 18 + fala * 30, N); return; } D(m ? 18 : 24, 6 + fala * (m ? 20 : 28), true); return; }
  if (tipo === 'sorriso') arco(24, 26, -4); else if (tipo === 'baixa') arco(-24, 24, 10); else if (tipo === 'o') { el(g, x, y, 36, 46, N); el(g, x, y + 12, 18, 12, CL); }
  else if (tipo === 'grito') { const h = 50 + Math.sin(t * 22) * 5; el(g, x, y + 4, 56, h, N); el(g, x, y + 18, 32, 18, CL); }
  else if (tipo === 'risada') D(34, 40 * (.86 + .14 * Math.abs(Math.sin(t * 9))), true);
  else if (tipo === 'ondinha') { g.beginPath(); for (let i = 0; i <= 20; i++) g.lineTo(x - 28 + i * 2.8, y + Math.sin(i * .95 + t * 5) * 5); g.stroke(); }
  else { g.beginPath(); g.moveTo(x - 20, y + 4); g.quadraticCurveTo(x + 6, y + 6, x + 24, y - 8); g.stroke(); }
}
// momentos = [{ humor, em }] em ordem · fala(t) = quanto a boca abre (0 a 1) · olhar = [dx, dy] de −1 a 1. Desenha com os pés em (0,0), largura w.
function desenhar(g, w, t, momentos, fala, olhar) {
  let i = 0; momentos.forEach((m, k) => { if (t >= m.em) i = k; });
  const m = momentos[i], q = t - m.em, B = HUMOR[m.humor] || HUMOR.curioso, An = i ? HUMOR[momentos[i - 1].humor] || HUMOR.curioso : B, k = i ? lim(q / .22) : 1, z = 1 - Math.pow(1 - k, 3), h = {};
  NUM.forEach(n => { h[n] = mix(An[n] || 0, B[n] || 0, z); });
  const susto = i && q < .9 ? Math.exp(-q * 5) * Math.sin(q * 13) : 0;                                            // mola quando o humor muda
  const quica = h.quica * Math.abs(Math.sin(t * 6.3)) * 16, treme = h.tre * Math.sin(t * 55) * 4, resp = Math.sin(t * 3) * .016;
  g.save(); g.fillStyle = 'rgba(11,6,48,.26)'; g.beginPath(); g.ellipse(0, 4, w * .36, w * .05, 0, 0, 7); g.fill();
  const e = w / 400; g.scale(e, e); g.translate(treme, -quica - Math.max(0, susto) * 46); g.scale(1 - resp - susto * .09, 1 + resp + susto * .13); g.rotate(h.incl * .5 + Math.sin(t * 1.6) * .025); g.translate(-256, -440);
  const amp = 6 + h.quica * 5, T = (x, l, c, f, a, erg) => tentaculo(g, x, l, c, a, t, f, amp, erg);
  T(256, 1, 145, .4, 0, 0); T(312, 1, 135, .6, -9, 0); T(200, -1, 135, .2, 9, 0); T(366, 1, 115, .8, -22, h.bD); T(146, -1, 115, 0, 22, h.bE);
  // cabeça
  g.beginPath(); g.moveTo(256, 70); g.bezierCurveTo(340, 70, 404, 136, 404, 228); g.bezierCurveTo(404, 282, 356, 318, 256, 318); g.bezierCurveTo(156, 318, 108, 282, 108, 228); g.bezierCurveTo(108, 136, 172, 70, 256, 70); g.closePath();
  g.fillStyle = C; g.fill(); g.strokeStyle = N; g.lineWidth = 10; g.stroke();
  el(g, 180, 122, 70, 36, CL, -.52); el(g, 232, 98, 16, 12, CL);
  g.globalAlpha = .75; el(g, 158, 258, 46, 24, BO); el(g, 354, 258, 46, 24, BO); g.globalAlpha = 1;
  // olhos: piscam de tempos em tempos; a pupila acompanha a ação
  const pis = (t * .37 + .55) % 1, pisca = pis > .955 ? Math.abs((pis - .9775) / .0225) : 1, trocou = i && q < .16 ? .15 + .85 * Math.abs(q / .08 - 1) : 1;
  const ox = lim(olhar[0] * .9 + (h.cima ? .35 : 0) * h.cima, -1, 1) * 13, oy = lim(olhar[1] - h.cima * .5 + h.baixo * .5, -1, 1) * 15;
  [206, 306].forEach(x => { const y = 200;
    if (h.feliz > .5) { g.strokeStyle = N; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 26, y + 10); g.quadraticCurveTo(x, y - 34, x + 26, y + 10); g.stroke(); return; }
    const a = h.olho * Math.min(pisca, trocou), R = 94 * lim(a, .06, 1.3), W = 80 * mix(1, h.olho, .5);
    g.save(); g.beginPath(); g.ellipse(x, y, W / 2, R / 2, 0, 0, 7); g.fillStyle = '#fff'; g.fill(); g.save(); g.clip(); el(g, x + ox, y + oy, 44 * h.pup, 52 * h.pup, N); el(g, x + ox + 8 * h.pup, y + oy - 11 * h.pup, 16 * h.pup, 18 * h.pup, '#fff'); el(g, x + ox - 9 * h.pup, y + oy + 10 * h.pup, 8 * h.pup, 8 * h.pup, '#fff'); if (h.brilho > .5) el(g, x + ox - 8, y + oy - 6, 11, 11, '#fff'); g.restore();
    g.beginPath(); g.ellipse(x, y, W / 2, R / 2, 0, 0, 7); g.strokeStyle = N; g.lineWidth = 8; g.stroke(); g.restore(); });
  // sobrancelhas
  g.strokeStyle = N; g.lineWidth = 10; g.lineCap = 'round';
  [[206, 1], [306, -1]].forEach(([x, l]) => { const y = 138 + h.sob - (l < 0 ? h.torta * 9 : 0), r = l * h.ang * Math.PI / 180; g.save(); g.translate(x, y); g.rotate(r - l * .1); g.beginPath(); g.moveTo(-24, 5); g.quadraticCurveTo(0, -9, 24, 5); g.stroke(); g.restore(); });
  boca(g, (k > .5 ? B : An).boca, t, fala);
  // gota de suor e lágrima
  if (h.suor > .5) { const u = (t * .8) % 1, y = 118 + u * 62; g.globalAlpha = 1 - u * u; g.fillStyle = '#8FE3FF'; g.strokeStyle = N; g.lineWidth = 5; g.beginPath(); g.moveTo(392, y - 26); g.quadraticCurveTo(414, y + 4, 392, y + 12); g.quadraticCurveTo(370, y + 4, 392, y - 26); g.stroke(); g.fill(); g.globalAlpha = 1; }
  if (h.lagrima > .5) { const u = (t * .55) % 1, y = 246 + u * 64; g.globalAlpha = 1 - u * u * u; g.fillStyle = '#8FE3FF'; g.beginPath(); g.moveTo(182, y - 18); g.quadraticCurveTo(198, y + 6, 182, y + 11); g.quadraticCurveTo(166, y + 6, 182, y - 18); g.fill(); g.globalAlpha = 1; }
  g.restore();
}
window.PALCO_MASCOTES = Object.assign(window.PALCO_MASCOTES || {}, { polvo: { desenhar, HUMOR } });
})();
