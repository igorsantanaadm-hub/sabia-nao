// 📄 O diorama de papel (roda no Chrome): a FOTO DA PAUTA de pé, como cartão recortado, num mundo de papel que se abre.
// O cenário em volta muda com o assunto (campo, cidade, mar, noite, neve, sertão, estádio, floresta...), escolhido em papel3d.js.
// Feito com o papercraft (MIT, pasta papercraft/). Tudo sai de uma semente: a mesma pauta dá sempre o mesmo mundo.
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { imageCard } from 'papercraft/lib/paperkit-3d.js';
import * as EX from 'papercraft/examples/countryside.js';
import { boxHouse } from 'papercraft/examples/built-ground.js';
import { createLife } from 'papercraft/lib/paper-life.js';
import { createHarness } from 'papercraft/templates/harness.js';

const { cenario, semente, foto } = window.PAPEL;
// cores e peças de cada mundo: perto = em volta da foto · fundo = atrás e nos lados
const MUNDOS = {
  campo:    { chao: '#cfc4a1', manchas: ['#a8ae84', '#d4cba6'], faixa: '#f3e6c6', perto: ['flores', 'moita', 'pedra', 'cerca'], fundo: ['arvore', 'arvore', 'casa', 'morro'], folha: ['#e0852c', '#c9542b', '#8a9c55'], cai: ['leaf', ['#e0852c', '#c9542b', '#d9a03a']] },
  floresta: { chao: '#8fa874', manchas: ['#6f8f5a', '#a9b98f'], faixa: '#d8c79a', perto: ['moita', 'cogumelo', 'pedra', 'flores'], fundo: ['pinheiro', 'arvore', 'pinheiro', 'morro'], folha: ['#3f7a4a', '#62803f', '#2f6a5a'], cai: ['leaf', ['#8fbf5a', '#3f7a4a', '#d9c23a']] },
  cidade:   { chao: '#c9c4bb', manchas: ['#b3aea6', '#d8d2c6'], faixa: '#8b8a8c', perto: ['poste', 'moita', 'banco', 'poste'], fundo: ['predio', 'predio', 'predio', 'arvore'], folha: ['#5f8a6a', '#7a9a52', '#4f7a70'], cai: null },
  mar:      { chao: '#5fb3b3', manchas: ['#3f9aa0', '#8fd0c8'], faixa: '#f0dfb4', perto: ['onda', 'barco', 'pedra', 'onda'], fundo: ['onda', 'barco', 'onda', 'morro'], folha: ['#2e8079', '#3f8a74', '#46aa9e'], cai: null },
  noite:    { chao: '#3a3f63', manchas: ['#2d3254', '#4b5180'], faixa: '#7b7fae', perto: ['pedra', 'estrela', 'moita', 'estrela'], fundo: ['estrela', 'morro', 'pinheiro', 'planeta'], folha: ['#4a5a8a', '#5a4a7a', '#3f5f7a'], cai: ['petal', ['#ffe08a', '#fff4d0']] },
  neve:     { chao: '#e4ebee', manchas: ['#cddbe2', '#f6f8f8'], faixa: '#bcd0da', perto: ['pedra', 'moita', 'cerca', 'pedra'], fundo: ['pinheiro', 'pinheiro', 'casa', 'morro'], folha: ['#7fa6a0', '#9dbcc0', '#5f8a8a'], cai: ['petal', ['#ffffff', '#eef6fa']] },
  sertao:   { chao: '#dfa566', manchas: ['#cf8a4a', '#ecc48a'], faixa: '#f2ddb0', perto: ['cacto', 'pedra', 'pedra', 'cerca'], fundo: ['cacto', 'morro', 'casa', 'cacto'], folha: ['#6f8a4a', '#5a7a4a', '#8a8a4a'], cai: null },
  dinheiro: { chao: '#a9c3a0', manchas: ['#8fb08a', '#c6d6b4'], faixa: '#f3e6c6', perto: ['moedas', 'moita', 'moedas', 'flores'], fundo: ['predio', 'moedas', 'arvore', 'predio'], folha: ['#3f8a5a', '#5f9a5a', '#2f7a5a'], cai: null },
  estadio:  { chao: '#6fa35a', manchas: ['#5f9450', '#83b56a'], faixa: '#f4f1e2', perto: ['bandeira', 'bola', 'bandeira', 'bola'], fundo: ['bandeira', 'holofote', 'arvore', 'holofote'], folha: ['#3f7a4a', '#5f8a4a', '#2f6a4a'], cai: ['petal', ['#f6c64a', '#3f9a5a', '#ffffff']] },
};
const M = MUNDOS[cenario] || MUNDOS.campo, D = P2.draw2, rnd = P2.rng(semente), entre = (a, b) => a + rnd() * (b - a), um = l => l[Math.floor(rnd() * l.length)];

const H = createHarness({ ground: M.chao, view: { pitch: 25, dist: 53, target: [0, 6.2, 0] }, bounds: { x0: -46, x1: 46, z0: -60, z1: 36 }, play: false, mood: cenario === 'noite' ? 'dusk' : 'day' });
const caminho = z => Math.sin(z * 0.13 + semente % 6) * 4 + Math.sin(z * 0.3) * 1.2;
H.printGround(({ washes, torn, band, ribbon, drifts }) => {
  washes([M.manchas[0], M.manchas[0], M.manchas[1], M.manchas[1]]);
  torn(band(caminho, z => 2.4 + Math.sin(z * 0.5) * 0.2), M.faixa);
  ribbon(caminho, 1.2, P2.rgba(P2.shade(M.faixa, 0.2), 0.45), undefined, undefined, 0.2);
});

// ---- as peças: silhueta + impressão. Desenhos próprios (predio, onda, cacto...) e os do exemplo do papercraft (árvore, casa)
const liso = cor => P => { P.gradient(P2.shade(cor, 0.12), P2.shade(cor, -0.12), 0.4); P.felt(); P.innerShade(P2.shade(cor, -0.6), { alpha: 0.3, blurPx: 8 }); };
const monte = (w, h, n = 6, d = 0.16) => P2.shape.mound(rnd, { w, h, lobes: n, depth: d });
const peca = (f, w, h, name) => P2.drawnPiece(f, { w, h, name });
const PECAS = {
  arvore: () => { const h = entre(8, 11), w = h * 0.8; return [P2.roughen(EX.shape.tree(rnd, { w, h, lobes: 8, canopy: 0.76, trunk: 0.26 }), rnd), EX.paintTree({ leaf: um(M.folha), trunk: '#74452a', ink: '#3a2412' }), { cross: true, sway: 0.8 }]; },
  pinheiro: () => { const h = entre(8, 12); return [P2.roughen(EX.shape.pine(rnd, { w: h * 0.6, h }), rnd), EX.paintPine({ leaf: um(M.folha), trunk: '#74452a', ink: '#3a2412' }), { cross: true, sway: 0.5 }]; },
  moita: () => { const w = entre(4, 6); return [P2.roughen(monte(w, w * 0.5, 8, 0.14), rnd), EX.paintBush({ leaf: um(M.folha) }, { bands: 2 }), { sway: 0.5 }]; },
  flores: () => [P2.roughen(monte(5, 1.9, 11, 0.25), rnd), EX.paintBush({ leaf: '#6f8f5a' }, { bands: 0, flowers: true, motifs: false }), { sway: 0.6 }],
  pedra: () => { const w = entre(3, 4.6); return [P2.roughen(monte(w, w * 0.55, 4, 0.1), rnd), EX.paintRock({ stone: P2.mix('#b7a386', M.chao, 0.35), ink: '#3a2412' })]; },
  cogumelo: () => [EX.props.mushroom(entre(2, 2.8)), EX.paintMushroom()],
  cerca: () => [EX.shape.fence({ w: 5.4, h: 2, pickets: 6 }), EX.paintWood({ wood: '#b07a48' }, { planks: 1 })],
  banco: () => [EX.props.bench(2), EX.paintWood({ wood: '#a8683a' })],
  morro: () => { const w = entre(12, 17), h = w * 0.55; return [P2.roughen(monte(w, h, 5, 0.06), rnd), EX.paintHill({ ground: P2.mix(um(M.manchas), um(M.folha), 0.3), accent: '#f3e6c8', ink: '#3a2412' })]; },
  poste: () => peca((g, ink) => { g.fillStyle = ink('#4a4550'); D.rect(g, -0.12, 0, 0.24, 5); D.rect(g, -0.4, 0, 0.8, 0.3, 0.08); D.rect(g, -0.1, 4.7, 1.5, 0.2); g.fillStyle = ink('#ffd27a'); D.rect(g, 0.8, 4.1, 0.8, 0.66, 0.2); }, 3.6, 5.2, 'poste'),
  predio: () => { const w = entre(4.5, 6.5), h = entre(9, 16), cor = um(['#d98a6a', '#8fa6b8', '#e3c07a', '#b08aa0', '#7fa08f', '#e8d8b8']), luz = P2.mix('#ffe08a', '#fff6d8', rnd()), col = Math.round(w / 1.4), lin = Math.round(h / 1.7), topo = rnd() < 0.5;
    return peca((g, ink) => { g.fillStyle = ink(cor); D.rect(g, -w / 2, 0, w, h); if (topo) D.rect(g, -w * 0.2, h - 0.1, w * 0.4, 1.2);
      g.fillStyle = ink(P2.shade(cor, -0.25)); D.rect(g, -w / 2, h - 0.5, w, 0.5); D.rect(g, -0.6, 0, 1.2, 1.5, 0.1);
      for (let i = 0; i < col; i++) for (let j = 1; j < lin; j++) { g.fillStyle = ink((i * 7 + j * 3) % 5 ? luz : P2.shade(cor, -0.4), 'print'); D.rect(g, -w / 2 + (i + 0.27) * w / col, (j + 0.25) * (h - 0.8) / lin, w / col * 0.48, 0.85, 0.06); } }, w + 0.4, h + 1.6, 'predio'); },
  casa: () => null,   // montada à parte (caixa dobrada)
  onda: () => { const w = entre(7, 11), n = Math.round(w / 1.8); return peca((g, ink) => { const c = um(['#3f9aa0', '#2e8079', '#5fb3b3']); g.fillStyle = ink(c); D.rect(g, -w / 2, 0, w, 1.1); for (let i = 0; i < n; i++) D.ell(g, -w / 2 + (i + 0.5) * w / n, 1.1, w / n * 0.56, 0.95);
      g.fillStyle = ink('#f6ecd4', 'print'); for (let i = 0; i < n; i++) D.ell(g, -w / 2 + (i + 0.5) * w / n, 1.72, w / n * 0.3, 0.14); }, w + 0.6, 2.4, 'onda'); },
  barco: () => peca((g, ink) => { g.fillStyle = ink('#a8432e'); D.poly(g, [[-2.4, 1], [2.4, 1], [1.6, 0], [-1.6, 0]]); g.fillStyle = ink('#74452a'); D.rect(g, -0.1, 0.9, 0.2, 4.2); g.fillStyle = ink('#f3e6c8'); D.poly(g, [[0.05, 1.3], [0.05, 5], [2.2, 1.5]]); g.fillStyle = ink('#e3b04b'); D.poly(g, [[-0.05, 1.6], [-0.05, 4.3], [-1.6, 1.7]]); }, 5.2, 5.4, 'barco'),
  estrela: () => { const r = entre(1, 1.7), a = entre(5, 9); return peca((g, ink) => { g.fillStyle = ink('#8a86a8'); D.rect(g, -0.06, 0, 0.12, a); g.fillStyle = ink('#ffd76a'); D.poly(g, Array.from({ length: 10 }, (_, i) => { const k = i % 2 ? r * 0.45 : r, t = Math.PI / 2 + i * Math.PI / 5; return [Math.cos(t) * k, a + Math.sin(t) * k]; })); }, 4, a + 2, 'estrela'); },
  planeta: () => peca((g, ink) => { g.fillStyle = ink('#8a86a8'); D.rect(g, -0.08, 0, 0.16, 9); g.fillStyle = ink('#d98a6a'); D.ell(g, 0, 10, 2.1, 2.1); g.fillStyle = ink('#f3d9a0'); D.ell(g, 0, 10, 3.6, 0.5, 0.25); }, 7.6, 12.6, 'planeta'),
  cacto: () => { const h = entre(5, 8); return peca((g, ink) => { const c = um(M.folha); g.fillStyle = ink(c); D.rect(g, -0.6, 0, 1.2, h, 0.6); D.rect(g, -2, h * 0.42, 1.8, 0.8, 0.4); D.rect(g, -2, h * 0.42, 0.8, h * 0.3, 0.4); D.rect(g, 0.3, h * 0.55, 1.7, 0.8, 0.4); D.rect(g, 1.2, h * 0.55, 0.8, h * 0.27, 0.4);
      g.fillStyle = ink(P2.shade(c, 0.35), 'print'); for (let i = 1; i < h - 0.6; i++) D.rect(g, -0.06 + (i % 2 ? -0.25 : 0.2), i, 0.12, 0.45); g.fillStyle = ink('#e0567a'); D.ell(g, 0, h, 0.35, 0.28); }, 4.6, h + 0.6, 'cacto'); },
  moedas: () => { const n = 3 + Math.floor(rnd() * 5); return peca((g, ink) => { for (let i = 0; i < n; i++) { g.fillStyle = ink(i % 2 ? '#e3b04b' : '#f0c860'); D.rect(g, -1.4 + Math.sin(i * 2) * 0.14, i * 0.62, 2.8, 0.66, 0.2); } g.fillStyle = ink('#f0c860'); D.ell(g, 0, n * 0.62 + 1.15, 1.25, 1.25); g.fillStyle = ink('#b8862e', 'print'); D.rect(g, -0.14, n * 0.62 + 0.5, 0.28, 1.3, 0.05); }, 3.6, n * 0.62 + 2.6, 'moedas'); },
  bandeira: () => { const c = um(['#f6c64a', '#3f9a5a', '#d9593d', '#4a7ab0']), h = entre(5, 8); return [...peca((g, ink) => { g.fillStyle = ink('#f4f1e2'); D.rect(g, -0.1, 0, 0.2, h); g.fillStyle = ink(c); D.poly(g, [[0.05, h], [3, h - 0.9], [0.05, h - 1.9]]); }, 6.3, h + 0.2, 'bandeira'), { sway: 0.7 }]; },
  bola: () => peca((g, ink) => { g.fillStyle = ink('#f6f1e6'); D.ell(g, 0, 1.2, 1.2, 1.2); g.fillStyle = ink('#3a3540', 'print'); D.poly(g, Array.from({ length: 5 }, (_, i) => { const t = Math.PI / 2 + i * Math.PI * 0.4; return [Math.cos(t) * 0.42, 1.2 + Math.sin(t) * 0.42]; })); for (let i = 0; i < 5; i++) { const t = Math.PI / 2 + i * Math.PI * 0.4; D.ell(g, Math.cos(t) * 0.98, 1.2 + Math.sin(t) * 0.98, 0.2, 0.2); } }, 2.6, 2.5, 'bola'),
  holofote: () => peca((g, ink) => { g.fillStyle = ink('#6a6a72'); D.rect(g, -0.22, 0, 0.44, 12); g.fillStyle = ink('#4a4a52'); D.rect(g, -2, 11.4, 4, 2.6, 0.2); g.fillStyle = ink('#fff0b0', 'print'); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) D.ell(g, -1.25 + i * 1.25, 12.1 + j * 1.15, 0.44, 0.44); }, 4.4, 14.2, 'holofote'),
};
const chamines = [];
function por(nome, x, z, escala = 1, extra = {}) {
  if (nome === 'casa') {
    const node = boxHouse({ w: 5.2, d: 4, wallH: 3.6, roofH: 2.6, colors: { wall: '#ecd4b0', roof: um(['#c8513b', '#9c5636', '#b5683a']), window: '#ffc45a', door: '#3f7a70', ink: '#3a2412' }, paper: H.paper, seed: Math.floor(rnd() * 999), print: H.cardOpts(x, z) });
    H.popup(null, null, { node, height: 6.2, x, z, yaw: x > 0 ? -0.35 : 0.35, scale: escala }); if (node.userData.chimneyTop) chamines.push(node.userData.chimneyTop); return;
  }
  const [pts, tinta, o] = PECAS[nome](); H.popup(pts, tinta, { x, z, scale: escala, yaw: (rnd() - 0.5) * 0.5, ...(o || {}), ...extra });
}

// ---- a foto: um cartão com margem de papel, de pé no meio, com um apoio atrás
const img = new Image(); img.src = foto; await img.decode();
const ALT = 15.5, LARG = 11.6, px = 72, q = document.createElement('canvas'); q.width = LARG * px; q.height = ALT * px;
{ const g = q.getContext('2d'), b = 0.5 * px, w = q.width - 2 * b, h = q.height - 2 * b, k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  g.fillStyle = '#fbf5e6'; g.fillRect(0, 0, q.width, q.height); g.save(); g.beginPath(); g.rect(b, b, w, h); g.clip();
  g.filter = 'brightness(1.3) contrast(0.88)';   // a luz da cena escurece a foto: compensa aqui
  g.drawImage(img, b + (w - img.naturalWidth * k) / 2, b + (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k); g.restore(); }
const cartao = imageCard(q, { height: ALT, paper: H.paper, thickness: 0.18, contact: 0.05, tooth: 0.28, maxPx: 1400 });
H.popup(null, null, { node: cartao, height: ALT, x: 0, z: 0, yaw: 0, sway: 0.15, order: 0 });

// ---- o mundo em volta: atrás (alto), dos lados e um pouco na frente (baixo, sem tapar a foto)
M.fundo.concat(M.fundo).forEach((n, i) => { const lado = i % 2 ? 1 : -1; por(n, lado * (4 + Math.floor(i / 2) * 3.6 + entre(0, 1.6)), -5.5 - (i % 3) * 3.4 - rnd() * 2, 1.12); });
for (let i = 0; i < 14; i++) { const lado = i % 2 ? 1 : -1; por(um(M.fundo), lado * entre(9, 24), -12 - rnd() * 24, 1.15); }
M.perto.concat(M.perto, M.perto).forEach((n, i) => { const lado = i % 2 ? 1 : -1; por(n, lado * (6.8 + rnd() * 2.6 + (i > 5 ? 2 : 0)), 1 - rnd() * 3 + (i % 4) * 2.6, 0.95); });
[[-3.4, 5], [3.2, 5.8], [0.4, 9.5], [-6.5, 11], [6.4, 12], [-2.6, 13.5], [3, 15.5], [-6, 17], [7, 18.5]].forEach(([x, z], i) => { const baixas = M.perto.filter(n => !['poste', 'bandeira', 'barco', 'estrela', 'cacto', 'moedas'].includes(n)); por(um(baixas.length ? baixas : ['pedra']), x, z, 0.62 + 0.1 * (i > 2)); });

const vida = createLife({ scene: H.scene, camera: H.camera, heroHeight: 3.6, seed: semente % 97, wind: [0.94, 0.34] });
if (M.cai) vida.fallers({ count: 46, cut: M.cai[0], colors: M.cai[1], size: [0.24, 0.4], land: 9 });
if (cenario !== 'noite') vida.flock({ size: 5, height: 4, colors: ['#f6f1e6', '#e9e2d4'] });
if (chamines.length) vida.puffs({ at: chamines, perEmitter: 3, life: 4.5, rise: 0.45, size: [0.2, 0.45], colors: ['#f3e8d2', '#ece0c8'] });
vida.reset(H.target);
H.onStep((t, dt) => vida.update(dt, H.target));
H.onRestart(() => vida.reset(H.target));

// ---- câmera: um passeio lento de um lado ao outro (o robô repete a filmagem de ida e volta, sem emenda)
window.PAPEL_CAMERA = k => { const e = k * k * (3 - 2 * k), v = H.view; v.yaw = v.tyaw = -0.17 + 0.34 * e; v.dist = 53 - 5 * e; };
window.PAPEL_CAMERA(0);
H.start();
window.PAPEL_H = H;
