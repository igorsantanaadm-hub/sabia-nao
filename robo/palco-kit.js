// 🎭 Palco 2D: desenha uma cena a partir de uma RECEITA (objetos, cenário, ações, efeitos, câmera). Roda na página.
// Regra de ouro: `desenhar(t)` depende só do instante t (nada de sorteio nem memória), então o render sai sempre igual.
(() => {
const L = 1080, A = 1920, CHAO = 1000, HORIZ = 860;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const p = (a, b, t) => lim((t - a) / (b - a || 1e-6)), sai = k => 1 - Math.pow(1 - k, 3), ei = k => k * k * (3 - 2 * k);
const mola = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.exp(-6.5 * k) * Math.cos(k * 11);
const ac = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const tela = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const cx = (a, k) => { const n = parseInt(a.slice(1), 16), f = s => Math.round(lim(((n >> s) & 255) * (k < 0 ? 1 + k : 1) + (k > 0 ? 255 - ((n >> s) & 255) : 0) * k, 0, 255)); return `rgb(${f(16)},${f(8)},${f(0)})`; };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const bola = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); };

// ------------------------------------------------------------------ cenários (céu, o que fica longe, chão, enfeites)
const CEN = {
  dia: { ceu: ['#22BFD6', '#C9F7EC'], astro: ['#FFE27A', 800, 520, 90], nuvens: 5, longe: 'colinas', cl: ['#8FE0AE', '#58C98B'], chao: ['#3DB372', '#1C7A55'], enf: 'grama' },
  por_do_sol: { ceu: ['#5B2A86', '#FF8A5C', '#FFD27A'], astro: ['#FFF0B8', 540, 760, 150], nuvens: 4, corNuvem: '#FFB49A', longe: 'montanhas', cl: ['#A8487F', '#6E2F73'], chao: ['#5A2B63', '#2B1440'], enf: 'grama' },
  noite: { ceu: ['#0D1038', '#3B3F8F'], estrelas: 90, astro: ['#FFF6D8', 820, 540, 70], longe: 'colinas', cl: ['#2B3077', '#20245F'], chao: ['#1C2F5E', '#0E1738'], enf: 'grama' },
  espaco: { ceu: ['#0B0724', '#2B1259', '#5B1F7A'], estrelas: 170, longe: 'crateras', cl: ['#6F62A8', '#574B8E'], chao: ['#8B80BF', '#3F3570'], enf: 'crateras' },
  fundo_mar: { ceu: ['#17B7C9', '#0B4C93'], raios: 1, bolhas: 1, longe: 'corais', cl: ['#0F6FA6', '#0A5588'], chao: ['#E8CF97', '#8C7A66'], enf: 'pedras' },
  floresta: { ceu: ['#5FD3B5', '#D9F7C8'], longe: 'arvores', cl: ['#54B68A', '#2E8F6B'], chao: ['#2C7F55', '#123F35'], enf: 'folhas', raios: 1 },
  neve: { ceu: ['#6E9FD6', '#DDEEFB'], nuvens: 4, longe: 'pinheiros', cl: ['#A9C9E8', '#7FA8D3'], chao: ['#FFFFFF', '#A9C6E6'], enf: 'montes', neve: 1 },
  deserto: { ceu: ['#38B6D8', '#FFE6AE'], astro: ['#FFF3B0', 260, 520, 95], longe: 'dunas', cl: ['#F2B968', '#E09C4C'], chao: ['#F0BE73', '#B0743A'], enf: 'pedras' },
  montanhas: { ceu: ['#4BA3E3', '#E2F4FF'], nuvens: 6, longe: 'montanhas', cl: ['#8FA7CF', '#5F7CB0'], chao: ['#5BAF7A', '#24644F'], enf: 'pedras' },
  cidade: { ceu: ['#4CC4E8', '#FCEBC5'], nuvens: 4, longe: 'predios', cl: ['#8CB6D9', '#5E8CC0'], chao: ['#7D8797', '#3D4556'], enf: 'rua' },
  cozinha: { ceu: ['#FFE0B0', '#FFC98A'], longe: 'azulejos', cl: ['#FFD9A0', '#F2A65E'], chao: ['#C9824E', '#7A4526'], enf: 'mesa' },
  laboratorio: { ceu: ['#CFF5F0', '#8EDBD6'], longe: 'prateleiras', cl: ['#6CC5C2', '#3E9C9E'], chao: ['#F4FBFB', '#8FBFC4'], enf: 'mesa' },
  sala: { ceu: ['#7F6BD6', '#B9A8F5'], longe: 'janela', cl: ['#9C89E6', '#6A57C2'], chao: ['#E0A26A', '#8E5B3A'], enf: 'mesa' },
  raios: { ceu: ['#19B5A9', '#0F7F86'], longe: 'raiosol', cl: ['#2ED3C6', '#FFCB3D'], chao: ['#1B1446', '#0F0A2C'], enf: 'pontos' },
  quadro: { ceu: ['#2B1F6B', '#1B1446'], longe: 'grade', cl: ['#4B3CA0', '#FFCB3D'], chao: ['#FF5A6E', '#B5304A'], enf: 'pontos' },
};
function onda(g, base, amp, n, s, cor) { g.fillStyle = cor; g.beginPath(); g.moveTo(-200, A); for (let x = -200; x <= L + 200; x += 20) g.lineTo(x, base - amp * (.5 + .5 * Math.sin(x / L * n + s) * Math.cos(x / L * n * .37 + s * 2))); g.lineTo(L + 200, A); g.fill(); }
const LONGE = {
  colinas(g, c) { onda(g, HORIZ - 10, 170, 7, 1, c[0]); onda(g, HORIZ + 30, 120, 9, 4, c[1]); },
  dunas(g, c) { onda(g, HORIZ - 20, 150, 5, 2, c[0]); onda(g, HORIZ + 20, 110, 7, 5, c[1]); },
  montanhas(g, c) { [0, 1].forEach(k => { for (let i = -1; i < 5; i++) { const x = i * 290 + k * 140, h = 260 + ac(i + k * 9) * 190 - k * 110, y = HORIZ + 40; g.fillStyle = c[k]; g.beginPath(); g.moveTo(x - 210, y); g.lineTo(x, y - h); g.lineTo(x + 210, y); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x - 52, y - h + 65); g.lineTo(x - 18, y - h + 52); g.lineTo(x + 8, y - h + 78); g.lineTo(x + 52, y - h + 65); g.fill(); g.fillStyle = 'rgba(0,0,40,.1)'; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + 210, y); g.lineTo(x + 25, y); g.fill(); } }); },
  arvores(g, c) { [0, 1].forEach(k => { for (let i = -1; i < 9; i++) { const x = i * 150 + k * 70 + ac(i + k * 5) * 50, h = 420 + ac(i * 3 + k) * 170 - k * 130; g.fillStyle = cx(c[k], -.25); g.fillRect(x - 13, HORIZ - h + 90, 26, h); g.fillStyle = c[k]; [[0, 0, 95], [-65, 55, 72], [65, 50, 76], [0, 85, 88]].forEach(b => bola(g, x + b[0], HORIZ - h + b[1], b[2], c[k])); } }); },
  pinheiros(g, c) { onda(g, HORIZ + 10, 130, 6, 2, '#C9DFF3'); [0, 1].forEach(k => { for (let i = -1; i < 10; i++) { const x = i * 135 + k * 60, h = 210 + ac(i * 7 + k) * 110; [0, 1, 2].forEach(j => { const y = HORIZ + 30 - h + j * h * .27, w = 42 + j * 22; g.fillStyle = c[k]; g.beginPath(); g.moveTo(x, y); g.lineTo(x - w, y + h * .42); g.lineTo(x + w, y + h * .42); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - w * .35, y + h * .15); g.lineTo(x + w * .35, y + h * .15); g.fill(); }); } }); },
  predios(g, c) { [0, 1].forEach(k => { for (let i = -1; i < 9; i++) { const w = 120 + ac(i + k * 4) * 50, x = i * 145 + k * 60, h = 250 + ac(i * 5 + k * 3) * 260 - k * 90; g.fillStyle = c[k]; g.fillRect(x, HORIZ + 40 - h, w, h); g.fillStyle = 'rgba(255,240,190,.55)'; for (let a = 0; a < 3; a++) for (let b = 0; b < h / 62 - 1; b++) if (ac(a + b * 3 + i * 11) > .35) g.fillRect(x + 18 + a * (w - 36) / 3, HORIZ + 62 - h + b * 60, 20, 30); } }); },
  corais(g, c) { onda(g, HORIZ + 30, 130, 8, 3, c[1]); for (let i = 0; i < 11; i++) { const x = i * 112 - 20, h = 90 + ac(i) * 170; g.strokeStyle = [c[0], '#E8668A', '#F6A04D'][i % 3]; g.globalAlpha = .65; g.lineWidth = 20; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, HORIZ + 50); g.lineTo(x, HORIZ + 50 - h); g.moveTo(x, HORIZ - h * .3); g.quadraticCurveTo(x + 46, HORIZ - h * .4, x + 44, HORIZ - h * .8); g.moveTo(x, HORIZ - h * .1); g.quadraticCurveTo(x - 46, HORIZ - h * .2, x - 42, HORIZ - h * .6); g.stroke(); g.globalAlpha = 1; } },
  crateras(g, c) { onda(g, HORIZ + 10, 90, 6, 2, c[0]); onda(g, HORIZ + 40, 60, 9, 5, c[1]); bola(g, 200, 560, 105, '#F2995C'); g.strokeStyle = '#FFD9A8'; g.lineWidth = 16; g.beginPath(); g.ellipse(200, 560, 180, 38, -.3, 0, 7); g.stroke(); g.save(); g.beginPath(); g.arc(200, 560, 105, 2.8, 5.95); g.clip(); bola(g, 200, 560, 105, '#F2995C'); g.restore(); },
  azulejos(g, c) { for (let y = 0; y < HORIZ + 60; y += 108) for (let x = -216; x < L + 216; x += 108) { g.fillStyle = ((x + y) / 108) & 1 ? c[0] : '#FFE9CB'; rr(g, x + 4, y + 4, 100, 100, 12); g.fill(); } g.fillStyle = c[1]; g.fillRect(-200, 612, L + 400, 26); ['#FF5A6E', '#19B5A9', '#FFCB3D', '#7F6BD6', '#FF5A6E', '#19B5A9'].forEach((k, i) => { g.globalAlpha = .55; g.fillStyle = k; rr(g, 40 + i * 180, 520, 82, 92, 16); g.fill(); g.globalAlpha = 1; }); },
  prateleiras(g, c) { [560, 760].forEach((y, k) => { g.fillStyle = c[1]; g.fillRect(-200, y, L + 400, 20); for (let i = -1; i < 9; i++) { const x = i * 140 + k * 60, h = 70 + ac(i + k * 7) * 60; g.globalAlpha = .6; g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(x + 22, y - h); g.lineTo(x + 44, y - h); g.lineTo(x + 44, y - h * .6); g.lineTo(x + 74, y); g.lineTo(x - 8, y); g.lineTo(x + 22, y - h * .6); g.fill(); g.fillStyle = ['#FF5A6E', '#FFCB3D', '#7F6BD6', '#2ED3C6'][(i + 8) % 4]; g.beginPath(); g.moveTo(x + 10, y - h * .36); g.lineTo(x + 57, y - h * .36); g.lineTo(x + 74, y); g.lineTo(x - 8, y); g.fill(); g.globalAlpha = 1; } }); },
  janela(g, c) { for (let x = -200; x < L + 200; x += 90) { g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x, 0, 45, HORIZ + 60); } g.fillStyle = '#FFF3DC'; rr(g, 330, 450, 420, 330, 24); g.fill(); const s = g.createLinearGradient(0, 470, 0, 760); s.addColorStop(0, '#48C4E6'); s.addColorStop(1, '#D8F6EE'); g.fillStyle = s; rr(g, 352, 472, 376, 286, 12); g.fill(); g.fillStyle = '#FFF3DC'; g.fillRect(532, 472, 16, 286); g.fillRect(352, 606, 376, 16); g.fillStyle = c[1]; [[250, 1], [730, -1]].forEach(([x]) => { rr(g, x, 430, 110, 390, 20); g.fill(); }); },
  raiosol(g, c) { g.save(); g.translate(540, 760); for (let i = 0; i < 18; i++) { g.rotate(Math.PI / 9); g.fillStyle = c[0]; g.globalAlpha = .55; g.beginPath(); g.moveTo(0, 0); g.lineTo(-130, -1500); g.lineTo(130, -1500); g.fill(); } g.restore(); g.globalAlpha = 1; bola(g, 540, 760, 330, c[1]); },
  grade(g, c) { g.strokeStyle = c[0]; g.lineWidth = 3; g.globalAlpha = .6; for (let x = -240; x < L + 240; x += 72) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, HORIZ + 60); g.stroke(); } for (let y = 0; y < HORIZ + 60; y += 72) { g.beginPath(); g.moveTo(-240, y); g.lineTo(L + 240, y); g.stroke(); } g.globalAlpha = 1; },
};
let FOLGA = 200;   // sobra em volta, para a câmera poder andar
// Tela DEITADA (1920×1080, vídeo longo): o mundo é o mesmo; a janela mostra mais dos lados e menos em cima e embaixo.
// A página chama PALCO.deitar() antes de criar as cenas. OX e OY = onde o mundo de 1080×1920 entra na tela deitada.
let DEITADO = false; const OX = 420, OY = -270;
const deitar = () => { DEITADO = true; FOLGA = 640; };
function pintarCenario(nome, semAstro) {
  const k = Object.assign({}, CEN[nome] || CEN.raios, semAstro ? { astro: null } : {}), W = L + FOLGA * 2;
  const lg = f => tela(W, A, g => { g.translate(FOLGA, 0); f(g); });
  const ceu = lg(g => { const s = g.createLinearGradient(0, 0, 0, HORIZ + 60); k.ceu.forEach((c, i) => s.addColorStop(i / (k.ceu.length - 1), c)); g.fillStyle = s; g.fillRect(-FOLGA, 0, W, A);
    for (let i = 0; i < (k.estrelas || 0); i++) { g.globalAlpha = .35 + ac(i) * .65; bola(g, ac(i + 1) * W - FOLGA, ac(i + 50) * HORIZ, 1.5 + ac(i + 9) * 4, '#fff'); } g.globalAlpha = 1;
    if (k.astro) { const [c, x, y, r] = k.astro, h = g.createRadialGradient(x, y, r * .5, x, y, r * 3.4); h.addColorStop(0, c); h.addColorStop(1, 'rgba(255,255,255,0)'); g.globalAlpha = .6; g.fillStyle = h; g.fillRect(-FOLGA, 0, W, HORIZ + 60); g.globalAlpha = 1; bola(g, x, y, r, c); } });
  // deitado: o que fica longe é espelhado para os dois lados (a emenda não aparece); os raios já alcançam tudo
  const meio = !DEITADO || k.longe === 'raiosol' ? null : tela(L + 400, A, g => { g.translate(200, 0); LONGE[k.longe](g, k.cl); });
  const longe = !meio ? lg(g => LONGE[k.longe](g, k.cl)) : tela(W, A, g => { const x = FOLGA - 200, w = L + 400; g.drawImage(meio, x, 0); [x, x + w * 2].forEach(q => { g.save(); g.translate(q, 0); g.scale(-1, 1); g.drawImage(meio, 0, 0); g.restore(); }); });
  const perto = lg(g => { const s = g.createLinearGradient(0, HORIZ, 0, A); s.addColorStop(0, k.chao[0]); s.addColorStop(1, k.chao[1]); g.fillStyle = s; g.beginPath(); g.moveTo(-FOLGA, A);
      const reto = k.enf === 'mesa' || k.enf === 'rua' || k.enf === 'pontos'; for (let x = -FOLGA; x <= L + FOLGA; x += 20) g.lineTo(x, HORIZ + 40 - (reto ? 0 : 14 * Math.sin(x / 130))); g.lineTo(L + FOLGA, A); g.fill();
      g.fillStyle = 'rgba(255,255,255,.28)'; if (reto) g.fillRect(-FOLGA, HORIZ + 40, W, 14);
      for (let i = 0; i < (DEITADO ? 78 : 46); i++) { const x = ac(i) * W - FOLGA, y = HORIZ + 90 + ac(i + 77) * (A - HORIZ - 120), z = .6 + (y - HORIZ) / 900; g.globalAlpha = .5;
        if (k.enf === 'grama' || k.enf === 'folhas') { g.strokeStyle = cx(k.chao[0], .25); g.lineWidth = 6 * z; g.lineCap = 'round'; [-1, 0, 1].forEach(j => { g.beginPath(); g.moveTo(x + j * 8 * z, y); g.quadraticCurveTo(x + j * 12 * z, y - 20 * z, x + j * 24 * z, y - 34 * z); g.stroke(); }); if (i % 5 === 0) { g.globalAlpha = .9; const f = ['#FFCB3D', '#FF5A6E', '#fff'][i % 3]; for (let q = 0; q < 5; q++) bola(g, x + Math.cos(q * 1.257) * 11 * z, y - 40 * z + Math.sin(q * 1.257) * 11 * z, 8 * z, f); bola(g, x, y - 40 * z, 7 * z, '#1B1446'); } }
        else if (k.enf === 'pedras' && i % 2) { g.fillStyle = cx(k.chao[1], .15); g.beginPath(); g.ellipse(x, y, 34 * z, 18 * z, 0, 0, 7); g.fill(); }
        else if (k.enf === 'crateras' && i % 3 === 0) { g.fillStyle = cx(k.chao[1], -.05); g.beginPath(); g.ellipse(x, y, 80 * z, 24 * z, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(x, y + 7 * z, 74 * z, 20 * z, 0, 0, 3.14); g.fill(); }
        else if (k.enf === 'montes' && i % 4 === 0) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, 130 * z, 30 * z, 0, 0, 7); g.fill(); }
        else if (k.enf === 'pontos') { g.globalAlpha = .16; const n = DEITADO ? 13 : 8; bola(g, (i % n) * 190 - FOLGA + (Math.floor(i / n) % 2) * 95, HORIZ + 150 + Math.floor(i / n) * 150, 26, '#fff'); }
        g.globalAlpha = 1; }
      if (k.enf === 'mesa') { g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 7; for (let y = HORIZ + 170; y < A; y += 170) { g.beginPath(); g.moveTo(-FOLGA, y); g.lineTo(L + FOLGA, y); g.stroke(); } }
      if (k.enf === 'rua') { g.fillStyle = '#FFE08A'; for (let x = -FOLGA; x < L + FOLGA; x += 210) { rr(g, x, 1290, 120, 20, 10); g.fill(); } } });
  return { k, ceu, longe, perto };
}

// ------------------------------------------------------------------ objetos: figura com contorno branco de adesivo
// algumas figuras têm um brilho borrado em volta; sem isto o contorno branco vira um clarão (o crocodilo, em 25/12)
function semNevoa(q, W, H) { const im = q.getImageData(0, 0, W, H), d = im.data; for (let i = 3; i < d.length; i += 4) d[i] = d[i] < 90 ? 0 : Math.min(255, (d[i] - 90) * 3); q.putImageData(im, 0, 0); }
function adesivo(img, larg, contorno, cor) {
  const R = 2, w = Math.min(1500, larg * R), prop = img.naturalHeight / img.naturalWidth, h = w * prop, m = contorno * R + 4;
  return tela(w + m * 2, h + m * 2, (g, W, H) => {
    if (contorno) { const s = tela(W, H, q => { q.drawImage(img, m, m, w, h); semNevoa(q, W, H); q.globalCompositeOperation = 'source-in'; q.fillStyle = cor; q.fillRect(0, 0, W, H); }); for (let i = 0; i < 28; i++) g.drawImage(s, Math.cos(i / 28 * 6.283) * contorno * R, Math.sin(i / 28 * 6.283) * contorno * R); }
    g.drawImage(img, m, m, w, h);
  });
}
function letra(g, txt, x, y, larg, tam, cor, fonte, contorno) { g.font = `800 ${tam}px '${fonte}',sans-serif`; const w = g.measureText(txt).width; if (w > larg) { tam *= larg / w; g.font = `800 ${tam}px '${fonte}',sans-serif`; } g.textAlign = 'center'; g.textBaseline = 'middle'; if (contorno) { g.lineJoin = 'round'; g.strokeStyle = contorno; g.lineWidth = tam * .2; g.strokeText(txt, x, y); } g.fillStyle = cor; g.fillText(txt, x, y); }

// peças especiais (desenhadas, não são figura): cada uma recebe largura w e o progresso k (0→1 desde que entrou)
const ESPECIAIS = {
  calendario: { prop: 1.05, d(g, w, e, s) { const h = w * 1.05, k = p(.25, .75, s); g.fillStyle = '#fff'; rr(g, -w / 2, -h, w, h, w * .09); g.fill(); g.fillStyle = e.est.lacre; g.beginPath(); g.roundRect(-w / 2, -h, w, h * .26, [w * .09, w * .09, 0, 0]); g.fill(); [-.25, .25].forEach(x => { g.fillStyle = e.est.escuro; rr(g, x * w - w * .03, -h - w * .06, w * .06, w * .17, w * .03); g.fill(); }); letra(g, e.texto || '', 0, -h * .37, w * .84, w * .34, e.est.escuro, e.est.fonte_titulo); if (k < 1) { g.save(); g.translate(0, -h * .74); g.globalAlpha *= 1 - p(.6, 1, k); g.scale(1, Math.max(-.3, Math.cos(k * Math.PI * .95))); g.fillStyle = k > .5 ? '#E6E1D2' : '#FFFDF4'; g.beginPath(); g.roundRect(-w / 2, 0, w, h * .74, [0, 0, w * .09, w * .09]); g.fill(); g.restore(); } } },
  balao: { prop: .62, d(g, w, e) { const h = w * .5; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-w * .2, -h * .3); g.lineTo(-w * .3, 0); g.lineTo(-w * .02, -h * .3); g.fill(); rr(g, -w / 2, -w * .62, w, h * .98, h * .3); g.fill(); letra(g, e.texto || '', 0, -w * .62 + h * .5, w * .86, w * .22, e.est.escuro, e.est.fonte_titulo); } },
  selo: { prop: .42, d(g, w, e) { const h = w * .42; g.save(); g.translate(0, -h / 2); g.rotate(-.09); const c = e.tom === 'bom' ? '#1FA971' : e.est.lacre; g.fillStyle = '#fff'; rr(g, -w / 2 - 9, -h / 2 - 9, w + 18, h + 18, h * .28); g.fill(); g.fillStyle = c; rr(g, -w / 2, -h / 2, w, h, h * .24); g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 6; rr(g, -w / 2 + 13, -h / 2 + 13, w - 26, h - 26, h * .16); g.stroke(); letra(g, e.texto || '', 0, 4, w * .82, h * .56, '#fff', e.est.fonte_titulo); g.restore(); } },
  contador: { prop: .4, d(g, w, e, s) { const h = w * .4, a = +e.de || 0, b = +e.ate || 0, k = sai(p(.1, 1.3, s)); g.fillStyle = e.est.escuro; rr(g, -w / 2, -h, w, h, h * .28); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 8; g.stroke(); letra(g, Math.round(mix(a, b, k)).toLocaleString('pt-BR') + (e.sufixo || ''), 0, -h / 2 + 4, w * .86, h * .66, e.est.ouro, e.est.fonte_titulo); } },
  grafico: { prop: .8, d(g, w, e, s) { const h = w * .8, k = ei(p(.15, 1.3, s)), up = e.sentido === 'sobe', c = up ? '#3E7BFA' : e.est.lacre; g.fillStyle = '#fff'; rr(g, -w / 2, -h, w, h, w * .07); g.fill(); g.strokeStyle = '#D9DDEA'; g.lineWidth = 4; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(-w * .42, -h * i / 4); g.lineTo(w * .42, -h * i / 4); g.stroke(); } g.strokeStyle = c; g.lineWidth = w * .045; g.lineCap = g.lineJoin = 'round'; g.beginPath(); let X = 0, Y = 0; for (let i = 0; i <= 40; i++) { const u = i / 40; if (u > k) break; X = (-.4 + u * .8) * w; const v = up ? u * u : 1 - u * u; Y = -h * (.18 + .6 * v + .05 * Math.sin(u * 16)); i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); bola(g, X, Y, w * .05, c); bola(g, X, Y, w * .022, '#fff'); } },
  termometro: { prop: 2.1, d(g, w, e, s) { const h = w * 2.1, r = w * .34, k = mix((+e.de || 0) / 100, (+e.ate || 0) / 100, ei(p(.3, 1.6, s))), c = k > .5 ? '#FF5A4E' : '#3E9BFF'; g.fillStyle = '#fff'; rr(g, -w * .24, -h, w * .48, h - r, w * .24); g.fill(); bola(g, 0, -r, r + w * .07, '#fff'); g.fillStyle = '#DCE6F2'; rr(g, -w * .13, -h + w * .11, w * .26, h - r * 1.6, w * .13); g.fill(); bola(g, 0, -r, r * .84, c); const top = h * .72 * lim(k, .04, 1); g.fillStyle = c; rr(g, -w * .13, -r - top, w * .26, top, w * .13); g.fill(); g.fillStyle = 'rgba(27,20,70,.5)'; for (let i = 0; i < 6; i++) g.fillRect(w * .02, -h * .9 + i * h * .11, w * .11, 5); } },
  barras: { prop: .8, d(g, w, e, s) { const h = w * .8, it = (e.itens || []).slice(0, 4), mx = Math.max(...it.map(i => +i.valor || 0), 1), bw = w * .8 / it.length; g.fillStyle = '#fff'; rr(g, -w / 2, -h, w, h, w * .07); g.fill(); it.forEach((i, j) => { const k = mola(p(.15 + j * .25, 1.1 + j * .25, s)), b = (+i.valor || 0) / mx * h * .62 * k, x = -w * .4 + j * bw; g.fillStyle = [e.est.ouro, e.est.lacre, e.est.agua, e.est.escuro][j]; rr(g, x + bw * .12, -h * .2 - b, bw * .76, b, 14); g.fill(); letra(g, i.rotulo || '', x + bw / 2, -h * .1, bw * .92, w * .075, e.est.escuro, e.est.fonte_titulo); }); } },
  multidao: { prop: .8, d(g, w, e, s) { const n = 10, im = e.fig, cw = w / 5; for (let i = 0; i < n; i++) { const k = mola(p(i * .05, .5 + i * .05, s)), on = i < (+e.destaque || 0), q = on ? p(.9 + i * .1, 1.1 + i * .1, s) : 0, x = (i % 5 - 2) * cw, y = -(1 - Math.floor(i / 5)) * w * .4, z = cw * .92 * k * (1 + .12 * Math.sin(q * 3.14)); if (on && q > 0) bola(g, x, y - cw * .5, cw * .5 * q, e.est.ouro); g.globalAlpha *= on ? 1 : mix(1, .38, p(.9, 1.4, s)); if (im) g.drawImage(im, x - z / 2, y - cw * .5 - z / 2, z, z * im.height / im.width); g.globalAlpha = e.alfa; } } },
  // gás: nuvenzinha que borbulha, com a fórmula quando a fala diz o nome
  gas: { prop: .72, d(g, w, e, s, t) { const h = w * .72, c = e.cor || '#A79FC8'; [1.09, 1].forEach((m, j) => [[-.27, -.34, .2], [.27, -.33, .21], [0, -.46, .25], [-.13, -.22, .2], [.15, -.21, .2], [0, -.32, .26]].forEach((b, i) => { const r = w * b[2] * (1 + .05 * Math.sin(t * 2.6 + i * 1.9)); bola(g, w * b[0], w * b[1] * 1.02, j ? r : r + w * .03 * m, j ? c : '#fff'); })); g.globalAlpha *= .35; bola(g, -w * .1, -w * .52, w * .08, '#fff'); bola(g, w * .24, -w * .42, w * .05, '#fff'); g.globalAlpha = e.alfa == null ? 1 : e.alfa; if (e.texto) letra(g, e.texto, 0, -h * .47, w * .8, w * .25, '#fff', e.est.fonte_titulo, e.est.escuro); } },
  // lupa: círculo que se abre e mostra o "muito pequeno" por dentro
  lupa: { prop: 1.05, d(g, w, e, s, t) { const r = w * .42, k = mola(p(0, .55, s)); g.save(); g.translate(0, -w * .6); g.scale(k, k); g.strokeStyle = '#8C5A2E'; g.lineWidth = w * .1; g.lineCap = 'round'; g.beginPath(); g.moveTo(r * .74, r * .74); g.lineTo(r * 1.22, r * 1.22); g.stroke(); bola(g, 0, 0, r + w * .055, '#fff'); bola(g, 0, 0, r + w * .035, e.est.escuro); g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip(); DENTRO[e.dentro] ? DENTRO[e.dentro](g, r, t, e) : DENTRO.moleculas(g, r, t, e); if (e.figs) e.figs.forEach((im, i) => { const a = i / e.figs.length * 6.28 + t * .35, z = r * .72, q = mola(p(.35 + i * .15, .9 + i * .15, s)); if (e.figs.length > 1) g.drawImage(im, Math.cos(a) * r * .42 - z * q / 2, Math.sin(a) * r * .42 - z * q / 2, z * q, z * q * im.height / im.width); else g.drawImage(im, -z * q * .75, -z * q * .75, z * 1.5 * q, z * 1.5 * q * im.height / im.width); }); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(-r * .4, -r * .5, r * .34, r * .16, -.7, 0, 7); g.fill(); g.restore(); } },
};
const DENTRO = {
  poros(g, r, t) { bola(g, 0, 0, r, '#F1BE8C'); for (let i = 0; i < 22; i++) { const x = (ac(i) * 2 - 1) * r, y = (ac(i + 40) * 2 - 1) * r, z = r * (.06 + ac(i + 9) * .07) * (1 + .1 * Math.sin(t * 3 + i)); bola(g, x, y - 3, z * 1.25, '#FFDDB8'); bola(g, x, y, z, '#7A3F22'); } },
  moleculas(g, r, t, e) { bola(g, 0, 0, r, '#D8F7F2'); for (let i = 0; i < 9; i++) { const x = Math.sin(t * .8 + i * 2.1) * r * .75 * ac(i + 3), y = Math.cos(t * .7 + i * 1.7) * r * .8, z = r * .12, a = t + i; g.strokeStyle = e.est.escuro; g.lineWidth = 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * z * 1.7, y + Math.sin(a) * z * 1.7); g.stroke(); bola(g, x, y, z, e.est.lacre); bola(g, x + Math.cos(a) * z * 1.7, y + Math.sin(a) * z * 1.7, z * .75, e.est.ouro); } },
  celulas(g, r, t) { bola(g, 0, 0, r, '#FFD0DA'); for (let i = 0; i < 12; i++) { const x = (i % 4 - 1.5) * r * .62 + (Math.floor(i / 4) % 2) * r * .3, y = (Math.floor(i / 4) - 1) * r * .62, z = r * .29 * (1 + .04 * Math.sin(t * 2.5 + i)); bola(g, x, y, z, '#FF9CB0'); bola(g, x, y, z * .82, '#FFB9C8'); bola(g, x + 4, y, z * .34, '#B5304A'); } },
  graos(g, r, t) { bola(g, 0, 0, r, '#F6E3B4'); for (let i = 0; i < 34; i++) { const x = (ac(i) * 2 - 1) * r, y = (ac(i + 5) * 2 - 1) * r + Math.sin(t * 2 + i) * 4; bola(g, x, y, r * (.07 + ac(i + 2) * .06), ['#E09C4C', '#C97F35', '#F2C879'][i % 3]); } },
  gelo(g, r, t) { bola(g, 0, 0, r, '#CBE9FF'); g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let i = 0; i < 7; i++) { const x = (ac(i) * 2 - 1) * r * .8, y = (ac(i + 5) * 2 - 1) * r * .8, z = r * .2; g.lineWidth = 7; for (let j = 0; j < 3; j++) { const a = j * 1.047 + t * .3 + i; g.beginPath(); g.moveTo(x - Math.cos(a) * z, y - Math.sin(a) * z); g.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z); g.stroke(); } } },
  fibras(g, r, t) { bola(g, 0, 0, r, '#C98A55'); for (let i = -5; i < 6; i++) { g.strokeStyle = i & 1 ? '#8F5630' : '#E3B07C'; g.lineWidth = r * .12; g.beginPath(); for (let y = -r; y <= r; y += 14) { const x = i * r * .2 + Math.sin(y / 60 + i + t) * 13; y === -r ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); } },
  bacterias(g, r, t) { bola(g, 0, 0, r, '#D9F5C9'); for (let i = 0; i < 12; i++) { const x = (ac(i) * 2 - 1) * r * .85, y = (ac(i + 5) * 2 - 1) * r * .85; g.save(); g.translate(x + Math.sin(t * 2 + i) * 9, y); g.rotate(ac(i + 8) * 6 + Math.sin(t * 3 + i) * .3); g.fillStyle = ['#3DB372', '#7F6BD6', '#FF8A5C'][i % 3]; rr(g, -r * .16, -r * .07, r * .32, r * .14, r * .07); g.fill(); g.restore(); } },
};

// ------------------------------------------------------------------ movimento de cada objeto: posição, escala, giro e opacidade no instante t
const alt = a => mix(CHAO, 470, lim(a / 100));
function estado(e, t, dur) {
  const s = t - e.em, w = e.tam * 10.8, h = w * e.prop, ar = e.apoio === 'ar';
  let x = e.x * 10.8, y = ar ? alt(e.altura) + h / 2 : CHAO + (e.frente || 0), sx = 1, sy = 1, r = 0, a = 1;
  const o = e.entra, f = ac(e.n + 2) * 6;
  if (o !== 'ja_esta') {
    if (s < 0) return null;
    if (o === 'cai') { const k = p(0, .38, s); y -= (1 - k * k) * 1100; const q = s - .38; if (q > 0) { const b = Math.exp(-q * 7) * Math.cos(q * 20) * .24; sy = 1 - b; sx = 1 + b * .8; } else { sy = 1.12; sx = .92; } }
    else if (o === 'esquerda' || o === 'direita') { const d = o === 'esquerda' ? -1 : 1, k = sai(p(0, .55, s)); x += d * (1 - k) * 1000; r = -d * (1 - k) * .28 + d * Math.exp(-Math.max(0, s - .35) * 6) * Math.sin(Math.max(0, s - .35) * 16) * .1; }
    else if (o === 'brota') { const k = mola(p(0, .7, s)); sy = k; sx = mix(.55, 1, Math.min(1, k)); }
    else { const k = mola(p(0, .55, s)); sx = sy = k; r = (1 - Math.min(1, p(0, .45, s))) * -.4; }
  }
  // respira sempre um pouquinho: nada fica congelado
  const b = Math.sin(t * 2.3 + f) * .013; sy *= 1 + b; sx *= 1 - b; if (ar) y += Math.sin(t * 1.7 + f) * 10;
  for (const c of e.acoes || []) { const q = t - c.em; if (q <= 0) continue; const D = c.dura || Math.max(.9, dur - c.em), k = ei(p(0, D, q));
    switch (c.faz) {
      case 'flutua': y += Math.sin(q * 2.4) * 24 * p(0, .4, q); r += Math.sin(q * 1.9) * .06; break;
      case 'treme': { const z = Math.min(1, q * 5) * (q < 1.6 ? 1 : Math.exp(-(q - 1.6) * 3)); x += Math.sin(q * 61) * 9 * z; r += Math.sin(q * 47) * .035 * z; break; }
      case 'pula': { const u = q % .62, n = q / .62; if (n < 4) { const m = Math.sin(u / .62 * Math.PI); y -= m * 105 * (1 - n * .2); sy *= 1 + (m - .5) * .12; sx *= 1 - (m - .5) * .1; } break; }
      case 'anda': { x = mix(x, c.para_x * 10.8, k); if (k < 1) { y -= Math.abs(Math.sin(q * 9)) * 16; r += Math.sin(q * 9) * .055; } break; }
      case 'sobe': case 'desce': y = mix(y, (c.para_altura <= 2 ? CHAO : alt(c.para_altura) + h / 2), k); r += Math.sin(q * 5) * .03 * (1 - k); break;
      case 'cresce': { const z = 1 + (c.quanto || .35) * mola(p(0, .7, q)); sx *= z; sy *= z; break; }
      case 'encolhe': { const z = 1 - (c.quanto || .45) * mola(p(0, .7, q)); sx *= z; sy *= z; break; }
      case 'gira': r += q * 1.6; break;
      case 'balanca': r += Math.sin(q * 4.2) * .16 * p(0, .3, q); break;
      case 'tomba': { const z = Math.min(1, q / .5); r += z * z * 1.45 + (q > .5 ? Math.exp(-(q - .5) * 8) * Math.sin((q - .5) * 24) * .09 : 0); break; }
      case 'quique': { const z = p(0, .62, q); if (z < 1) { const m = Math.sin(z * Math.PI); y -= m * 62; sy *= 1 + Math.sin(z * 6.283) * .09; sx *= 1 - Math.sin(z * 6.283) * .07; r += Math.sin(z * 6.283) * .07; } break; }   // pulinho curto que o motor põe nos trechos calmos
      case 'some': { const z = 1 - p(0, .3, q); sx *= z * (1 + .5 * Math.sin(z * 3.14)); sy *= z; if (z <= 0) return null; break; }
      case 'foge': x += (c.para_x < 50 ? -1 : 1) * Math.pow(p(0, .9, q), 2) * 1300; y -= Math.abs(Math.sin(q * 16)) * 40; break;
    } }
  // deitado sobra menos altura: o objeto desce ou diminui para não cobrir o título
  if (DEITADO) { const base = ar ? alt(e.altura) + h / 2 : CHAO + (e.frente || 0), desce = ar ? Math.max(0, 455 - (base - h)) : 0, cabe = Math.min(1, (base + desce - 455) / (h * Math.max(1, Math.abs(sy)))); y += desce; sx *= cabe; sy *= cabe; }
  return { x, y, sx, sy, r, a, w, h, ar };
}
const FILA = (e, i) => { const n = e.quantos, m = e.forma; if (n < 2) return [0, 0, 1]; const c = i - (n - 1) / 2; if (m === 'nuvem') return [(ac(i + 3) - .5) * 9.5, -ac(i + 31) * 4.4, .55 + ac(i + 7) * .5]; if (m === 'circulo') { const a = i / n * 6.283 - 1.57; return [Math.cos(a) * 1.5, Math.sin(a) * 1.25, .75]; } if (m === 'pilha') { const l = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2); return [0, 0, 1, l]; } return [c * .92, (i % 2) * -.12, .95]; };

// ------------------------------------------------------------------ efeitos de partículas: cada partícula é uma conta com o tempo
function efeito(g, ef, t, onde, est) {
  const q = t - ef.em; if (q <= 0) return; const f = lim(q / .5), o = onde || { x: 540, y: 700, w: 500, h: 400 };
  const rep = (n, vida, fn) => { for (let i = 0; i < n; i++) { const nasc = ac(i + 11) * vida, u = q - nasc; if (u < 0) continue; const v = Math.floor(u / vida); fn(i + v * 37, (u % vida) / vida, i); } };
  g.save();
  switch (ef.tipo) {
    case 'fumaca': case 'cinzas': rep(26, 2.4, (i, u) => { const x = o.x + (ac(i) - .5) * o.w * .22 + Math.sin(u * 4 + i) * 40 * u + u * 90 * (ac(i + 4) - .3), y = o.y - o.h - u * 420; g.globalAlpha = (1 - u) * .75 * Math.min(1, u * 8); bola(g, x, y, 22 + u * 88, ef.tipo === 'cinzas' ? ['#5B5470', '#7A7390', '#453F58'][i % 3] : '#F3F0FA'); }); break;
    case 'faiscas': case 'lava': rep(30, 1.2, (i, u) => { const a = -1.57 + (ac(i) - .5) * 1.5, v = 480 + ac(i + 2) * 420; g.globalAlpha = 1 - u * u; bola(g, o.x + Math.cos(a) * v * u, o.y - o.h + Math.sin(a) * v * u + 760 * u * u, (ef.tipo === 'lava' ? 15 : 8) * (1.1 - u), ['#FFCB3D', '#FF7A3D', '#FF4A3D'][i % 3]); }); break;
    case 'neve': case 'chuva': { const nv = ef.tipo === 'neve'; g.globalAlpha = .9 * f; rep(nv ? 80 : 90, nv ? 4.2 : .8, (i, u) => { const x = ac(i) * 1240 - 80 + (nv ? Math.sin(u * 7 + i) * 38 : -u * 90), y = -40 + u * 2000; if (nv) bola(g, x, y, 5 + ac(i + 5) * 10, '#fff'); else { g.strokeStyle = '#BFE6FF'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 9, y + 60); g.stroke(); } }); break; }
    case 'bolhas': rep(26, 3, (i, u) => { const x = o.x + (ac(i) - .5) * Math.max(o.w, 500) + Math.sin(u * 8 + i) * 22, y = o.y - u * 760; g.globalAlpha = Math.min(1, u * 6) * (1 - u); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 9 + ac(i + 3) * 24, 0, 7); g.stroke(); }); break;
    case 'folhas': rep(20, 3.4, (i, u) => { g.save(); g.translate(ac(i) * 1200 - 60 + Math.sin(u * 6 + i) * 90, u * 1300); g.rotate(u * 7 + i); g.globalAlpha = f; g.fillStyle = ['#6CC56B', '#FFCB3D', '#F0884A'][i % 3]; g.beginPath(); g.ellipse(0, 0, 22, 10, 0, 0, 7); g.fill(); g.restore(); }); break;
    case 'confete': for (let i = 0; i < 80; i++) { const a = -1.57 + (ac(i) - .5) * 2.2, v = 700 + ac(i + 2) * 900, u = q; const y = 900 + Math.sin(a) * v * u + 700 * u * u; if (y > A) continue; g.save(); g.translate(540 + Math.cos(a) * v * u * .8, y); g.rotate(u * 8 + i); g.scale(1, Math.cos(u * 11 + i)); g.fillStyle = [est.ouro, est.lacre, est.agua, '#fff'][i % 4]; g.fillRect(-12, -8, 24, 16); g.restore(); } break;
    case 'estrelas': case 'brilhos': rep(12, 1.5, (i, u) => { const a = ac(i) * 6.28, R = .55 + ac(i + 6) * .35, x = o.x + Math.cos(a) * o.w * R, y = o.y - o.h / 2 + Math.sin(a) * o.h * R, z = 34 * Math.sin(u * 3.14); g.fillStyle = est.ouro; g.beginPath(); for (let k = 0; k < 8; k++) { const b = k * .785, m = k & 1 ? z * .3 : z; g.lineTo(x + Math.cos(b) * m, y + Math.sin(b) * m); } g.fill(); }); break;
    case 'poeira': for (let i = 0; i < 16; i++) { const u = p(0, .8, q), d = i % 2 ? 1 : -1; g.globalAlpha = (1 - u) * .7; bola(g, o.x + d * (o.w * .3 + sai(u) * 190 * ac(i)), o.y - ac(i + 3) * 60 * u, 12 + 40 * ac(i + 7) * sai(u), '#fff'); } break;
    case 'ondas': for (let i = 0; i < 4; i++) { const u = ((q * .8 + i / 4) % 1); if (q * .8 < u - 0 && q < 1) continue; g.globalAlpha = 1 - u; g.strokeStyle = est.ouro; g.lineWidth = 12 * (1 - u) + 3; g.beginPath(); g.arc(o.x, o.y - o.h / 2, o.w * .4 + u * 340, 0, 7); g.stroke(); } break;
    case 'perigo': g.globalAlpha = (.24 + .16 * Math.sin(q * 7)) * f; { const d = g.createRadialGradient(540, 800, 380, 540, 800, 1150); d.addColorStop(0, 'rgba(255,40,60,0)'); d.addColorStop(1, 'rgba(255,30,50,1)'); g.fillStyle = d; g.fillRect(0, 0, L, A); } break;
    case 'escurece': g.globalAlpha = .55 * ei(p(0, 1, q)); g.fillStyle = '#120C33'; g.fillRect(0, 0, L, A); break;
    case 'gela': { const k = ei(p(0, 1.2, q)); g.globalAlpha = .3 * k; g.fillStyle = '#7CC4FF'; g.fillRect(0, 0, L, A); g.globalAlpha = .85 * k; g.fillStyle = '#EAF7FF'; for (let i = 0; i < 26; i++) { const b = i % 2, x = b ? L : 0, y = i * 78, c = (90 + ac(i) * 130) * k; g.beginPath(); g.moveTo(x, y - 60); g.lineTo(x + (b ? -c : c), y); g.lineTo(x, y + 60); g.fill(); } break; }
    case 'esquenta': g.globalAlpha = .3 * ei(p(0, 1, q)); g.fillStyle = '#FF7A2E'; g.fillRect(0, 0, L, A); break;
  }
  g.restore();
}

// ------------------------------------------------------------------ passagem de uma cena para outra (k: 0 = aberto, 1 = tela coberta)
const cor3 = est => [est.lacre, est.ouro, est.escuro];
const PASSA = {
  circulo(g, k, est, ab) { cor3(est).forEach((c, i) => { const R = 1250 * lim(k * 1.2 - i * .1); if (ab) { g.fillStyle = c; g.beginPath(); g.rect(0, 0, L, A); g.moveTo(540 + 1250 - R, 800); g.arc(540, 800, 1250 - R + .01, 0, Math.PI * 2, true); g.closePath(); g.fill('evenodd'); } else bola(g, 540, 800, R, c); }); },
  faixas(g, k, est, ab) { for (let i = 0; i < 8; i++) { const h = A / 8, z = ei(lim(k * 1.6 - i * .075)), w = L * z; g.fillStyle = cor3(est)[i % 3]; g.fillRect(((i % 2) ^ (ab ? 1 : 0)) ? L - w : 0, i * h - 1, w, h + 2); } },
  onda(g, k, est, ab) { cor3(est).forEach((c, i) => { const z = lim(k * 1.3 - i * .12), y = ab ? -200 + (A + 300) * z : A + 200 - (A + 400) * z; if (z <= 0) return; g.fillStyle = c; g.beginPath(); g.moveTo(0, ab ? -300 : A + 300); for (let x = 0; x <= L; x += 30) g.lineTo(x, y + Math.sin(x / 110 + k * 7 + i) * 55); g.lineTo(L, ab ? -300 : A + 300); g.fill(); }); },
  tentaculos(g, k, est, ab) { for (let i = 0; i < 6; i++) { const e = i % 2, z = ei(lim(k * 1.25 - (i % 3) * .06)), y0 = 160 + i * 320, X = q => e ? L + 160 - q : -160 + q; if (z <= 0) continue; const len = 1420 * z; [[0, '#B5304A', 215], [0, est.lacre, 190]].forEach(([, c, lw]) => { g.strokeStyle = c; g.lineCap = 'round'; for (let q = 0; q < len; q += 26) { const u = q / 1420; g.lineWidth = lw * (1.75 - u * .5); g.beginPath(); g.moveTo(X(q), y0 + Math.sin(u * 5 + i + k * 2) * 60); g.lineTo(X(q + 27), y0 + Math.sin((u + .019) * 5 + i + k * 2) * 60); g.stroke(); } }); for (let q = 90; q < len; q += 105) { const u = q / 1420; bola(g, X(q), y0 + 70 + Math.sin(u * 5 + i + k * 2) * 60, 27, '#FFC2CC'); bola(g, X(q), y0 + 70 + Math.sin(u * 5 + i + k * 2) * 60, 13, '#E0495F'); } } if (k > .97) { g.fillStyle = est.lacre; g.globalCompositeOperation = 'destination-over'; g.fillRect(0, 0, L, A); g.globalCompositeOperation = 'source-over'; } void ab; },
  bolhas(g, k, est) { for (let i = 0; i < 54; i++) { const x = (i % 6) * 210 + (Math.floor(i / 6) % 2) * 100 - 30, y = A - Math.floor(i / 6) * 235, z = lim(k * 1.9 - (Math.floor(i / 6)) * .1); bola(g, x, y, 215 * ei(z), cor3(est)[(i * 7) % 3]); } },
};

// efeito que ocupa a tela toda. Deitado: chuva, neve e folhas se repetem dos lados; cor e gelo esticam até as bordas
function cheio(g, ef, t, onde, est) {
  if (!DEITADO) return efeito(g, ef, t, onde, est);
  if (['neve', 'chuva', 'folhas'].includes(ef.tipo)) { [-1080, 0, 1080].forEach(x => { g.save(); g.translate(x, 0); efeito(g, ef, t, onde, est); g.restore(); }); return; }
  if (!['perigo', 'escurece', 'gela', 'esquenta'].includes(ef.tipo)) return efeito(g, ef, t, onde, est);
  g.save(); g.setTransform(1920 / L, 0, 0, 1080 / A, 0, 0); efeito(g, ef, t, onde, est); g.restore();
}
function passar(g, nome, k, est, ab) {
  if (!DEITADO) return PASSA[nome](g, k, est, ab);
  const z = 1920 / L, redondo = nome === 'circulo' || nome === 'bolhas';   // círculo e bolha não podem virar ovo
  g.save(); if (redondo) g.setTransform(z, 0, 0, z, 0, 540 - 800 * z); else g.setTransform(z, 0, 0, 1080 / A, 0, 0); PASSA[nome](g, k, est, ab); g.restore();
}

// ------------------------------------------------------------------ monta a cena
function criar(canvas, est, r, dur, fig) {
  const g = canvas.getContext('2d'), E = {}, cor = est.contorno || '#FFFFFF';
  // deitado: os objetos se abrem um pouco para os lados e deixam a direita livre para o mascote
  if (DEITADO) { const abre = x => 50 + (x - 50) * 1.25 - 8; r.elementos.forEach(e => { e.x = abre(e.x); (e.acoes || []).forEach(a => { if (a.para_x != null) a.para_x = abre(a.para_x); }); }); }
  const temAstro = r.elementos.some(e => /^(sun|full-moon|crescent|.*-moon|globe|glowing-star)/.test(e.peca || ''));   // sol na receita = sem sol no fundo (senão saem dois)
  const cen = pintarCenario(r.cenario, temAstro), cen2 = r.cenario_depois ? pintarCenario(r.cenario_depois.qual, temAstro) : null;
  const lista = r.elementos.map((e, n) => { const sp = ESPECIAIS[e.especial], o = Object.assign({}, e, { n, est }); if (sp) { o.prop = sp.prop; o.esp = sp; if (e.peca) o.fig = adesivo(fig(e.peca), 160, 0, cor); if (e.pecas) o.figs = e.pecas.map(x => adesivo(fig(x), 220, 5, cor)); } else { const im = fig(e.peca); o.prop = im.naturalHeight / im.naturalWidth; o.im = adesivo(im, e.tam * 10.8, est.borda === undefined ? 7 : est.borda, cor); } return E[e.id] = o; });
  // mascote: desenhado em partes (palco-polvo.js) ou, se o canal só tem figura parada, a imagem do humor pedido
  const vivo = r.mascote && (window.PALCO_MASCOTES || {})[r.mascote.desenho], mas = r.mascote && !vivo ? { im: fig('@' + r.mascote.humor) } : null;
  if (mas) mas.ad = adesivo(mas.im, 520, 0, cor);
  const boca = t => { const f = (r.falas || []).find(q => t >= q[0] - .03 && t < q[1]); return f ? (.35 + .65 * Math.abs(Math.sin((t - f[0]) * 15))) * Math.min(1, (f[1] - t) / .06) : 0; };
  // para onde o mascote olha: o último objeto que entrou ou fez alguma coisa
  const fatos = lista.flatMap(e => [[e.em, e]].concat((e.acoes || []).map(a => [a.em, e]))).sort((a, b) => a[0] - b[0]);
  const alvo = (t, mx) => { let e = null; for (const f of fatos) if (f[0] <= t && f[1].cx) e = f[1]; if (e && DEITADO) return [lim((e.cx.x - mx) / 600, -1, 1), lim((e.cx.y - e.cx.h / 2 - 1130) / 420, -1, .2)]; return e ? [lim((e.cx.x - mx) / 420, -1, 1), lim((e.cx.y - e.cx.h / 2 - 1400) / 620, -1, .2)] : [0, -.5]; };
  function objeto(e, t) {
    const s = estado(e, t, dur); if (!s) { e.cx = null; return; }
    e.cx = { x: s.x, y: s.y, w: s.w * Math.abs(s.sx), h: s.h * s.sy };
    for (let i = 0; i < e.quantos; i++) { const q = FILA(e, i), at = e.quantos > 1 && e.entra !== 'ja_esta' ? mola(p(i * .05, .45 + i * .05, t - e.em)) : 1, w = s.w * (e.quantos > 1 ? q[2] : 1); if (!at) continue; const x = s.x + q[0] * s.w, y = s.y + q[1] * s.h + (e.quantos > 1 ? Math.sin(t * 2.2 + i * 1.7) * 7 : 0);
      g.save(); g.translate(x, s.ar ? CHAO + 6 : y); g.globalAlpha = s.ar ? .1 : .24; g.fillStyle = '#0B0630'; g.beginPath(); g.ellipse(0, 0, w * .42 * Math.abs(s.sx), w * .07, 0, 0, 7); if (!s.ar || (e.altura < 45 && !e.esp)) g.fill(); g.restore();
      g.save(); g.translate(x, y); g.globalAlpha = e.alfa = s.a; g.scale(s.sx * at, s.sy * at);
      const piv = s.ar || (e.acoes || []).some(c => c.faz === 'gira') ? s.h / 2 : 0; g.translate(0, -piv); g.rotate(s.r + (e.quantos > 1 ? Math.sin(t * 2 + i) * .05 : 0)); g.translate(0, piv);
      if (e.vira) g.scale(-1, 1);
      if (e.esp) { g.shadowColor = 'rgba(11,6,48,.28)'; g.shadowBlur = 0; g.shadowOffsetY = 10; e.esp.d(g, w, e, e.entra === 'ja_esta' ? t + .3 : t - e.em, t); }
      else { const m = 7 * 2 + 4, z = w / (e.im.width - m * 2), W = e.im.width * z, H = e.im.height * z; g.drawImage(e.im, -W / 2, -H + m * z, W, H); }
      g.restore(); }
  }
  function fluxo(f, t) { const a = E[f.de] && E[f.de].cx, b = E[f.para] && E[f.para].cx, q = t - f.em; if (!a || !b || q <= 0) return; const im = f.im, x0 = a.x, y0 = a.y - a.h / 2, x1 = b.x, y1 = b.y - b.h / 2, mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 130 * (f.curva === 'baixo' ? -1 : 1);
    for (let i = 0; i < 6; i++) { const nasc = i * .28, u = q - nasc; if (u < 0) continue; const k = (u % 1.68) / 1.68, v = 1 - k, x = v * v * x0 + 2 * v * k * mx + k * k * x1, y = v * v * y0 + 2 * v * k * my + k * k * y1, z = Math.sin(k * 3.14); if (im) g.drawImage(im, x - 46 * z, y - 46 * z, 92 * z, 92 * z); else { bola(g, x, y, 27 * z, '#fff'); bola(g, x, y, 20 * z, f.cor || est.ouro); if (f.rotulo) { bola(g, x, y, 50 * z, '#fff'); bola(g, x, y, 43 * z, f.cor || est.ouro); letra(g, f.rotulo, x, y + 2, 76 * z, Math.max(1, 40 * z), '#fff', est.fonte_titulo, est.escuro); } } } }
  (r.fluxos || []).forEach(f => { if (f.peca) f.im = adesivo(fig(f.peca), 92, 4, cor); });

  function fundo(c, t, cam) { const X = f => -FOLGA - cam.dx * f; g.drawImage(c.ceu, X(.15), 0); const k = c.k;
    for (let i = 0; i < (k.nuvens || 0) * (DEITADO ? 1.6 : 1); i++) { const V = DEITADO ? 2300 : 1560, x = ((ac(i) * V * .96 + t * (14 + (i % 6) * 5)) % V) - (DEITADO ? 610 : 240), y = 330 + ac(i + 6) * 330, z = .6 + ac(i + 2) * .7; g.globalAlpha = .85; const q = k.corNuvem || '#fff'; [[0, 0, 52], [52, 8, 42], [-52, 10, 38], [20, -26, 42]].forEach(b => bola(g, x + b[0] * z, y + b[1] * z, b[2] * z, q)); g.globalAlpha = 1; }
    if (k.raios) for (let i = 0; i < (DEITADO ? 10 : 6); i++) { g.save(); g.translate(i * 230 - (DEITADO ? 500 : 40), -60); g.rotate(.22 + Math.sin(t * .5 + i) * .05); const d = g.createLinearGradient(0, 0, 0, 1000); d.addColorStop(0, 'rgba(255,255,255,.26)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(-45, 0, 90 + i * 14, 1000); g.restore(); }
    g.drawImage(c.longe, X(.45), 0); g.drawImage(c.perto, X(1), 0); if (k.bolhas) efeito(g, { tipo: 'bolhas', em: -3 }, t, { x: 540, y: 1200, w: DEITADO ? 1900 : 1000, h: 0 }, est); if (k.neve) cheio(g, { tipo: 'neve', em: -5 }, t, null, est); }
  const ORDEM = lista.slice().sort((a, b) => (a.camada || 0) - (b.camada || 0));
  return t => {
    t = lim(t, 0, dur); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, canvas.width, canvas.height); if (DEITADO) g.translate(OX, OY);
    // câmera: empurrão lento o tempo todo + movimentos pedidos na receita
    let z = 1 + .035 * t / dur, fx = 540, fy = 760, dx = Math.sin(t * .5) * 10;
    const c = r.camera; if (c && t > c.em) { const q = t - c.em, k = ei(p(0, c.faz === 'treme' ? .1 : .8, q)), al = E[c.em_quem], o = al && al.cx; if (c.faz === 'aproxima') { z = mix(z, 1.22, k); if (o) { fx = mix(540, lim(o.x, 480, 600), k); fy = mix(760, lim(o.y - o.h / 2, 560, 900), k); } } else if (c.faz === 'afasta') z = mix(1.25, 1, k); else if (c.faz === 'treme') { const m = Math.exp(-q * 2.4) * 26; dx += Math.sin(q * 70) * m; fy += Math.cos(q * 63) * m; } else if (c.faz === 'segue' && o) dx += (o.x - 540) * .35 * k; }
    else if (c && c.faz === 'afasta') z = 1.25;
    const cam = { dx }; g.save(); g.translate(540, 760); g.scale(z, z); g.translate(-fx - dx * .0, -fy); fundo(cen, t, cam);
    if (cen2 && t > r.cenario_depois.em) { const k = ei(p(0, .7, t - r.cenario_depois.em)); g.save(); g.beginPath(); g.arc(540, 800, 1500 * k, 0, 7); g.clip(); fundo(cen2, t, cam); g.restore(); if (k < 1) { g.strokeStyle = '#fff'; g.lineWidth = 22; g.beginPath(); g.arc(540, 800, 1500 * k, 0, 7); g.stroke(); } }
    g.translate(-dx, 0); const atras = new Set(['fumaca', 'cinzas', 'brilhos', 'ondas']);
    lista.forEach(e => { const s = estado(e, t, dur); e.cx = s && { x: s.x, y: s.y, w: s.w * Math.abs(s.sx), h: s.h * s.sy }; });
    (r.efeitos || []).filter(f => atras.has(f.tipo)).forEach(f => { const o = E[f.em_quem]; if (!f.em_quem || (o && o.cx)) efeito(g, f, t, o && o.cx, est); });
    ORDEM.forEach(e => objeto(e, t)); (r.fluxos || []).forEach(f => fluxo(f, t)); g.restore();
    (r.efeitos || []).filter(f => !atras.has(f.tipo)).forEach(f => { const o = E[f.em_quem]; cheio(g, f, t, o && o.cx, est); });
    // mascote embaixo, reagindo (a parte de baixo pode ser coberta pelos botões da rede: nada importante mora aqui)
    if (mas) { const m = r.mascote, k = r.primeira ? 1 : mola(p(.12, .75, t)), w = 430, h = w * mas.im.naturalHeight / mas.im.naturalWidth, q = m.em != null ? t - m.em : -1, pul = q > 0 && q < 1.2 ? Math.abs(Math.sin(q * 5.2)) * 70 * (1 - q / 1.2) : 0, b = Math.sin(t * 3) * .018; g.save(); g.translate({ esquerda: 300, direita: 760, centro: 540 }[m.lugar] || 540, 1800 + (1 - k) * 600 - pul); g.fillStyle = 'rgba(11,6,48,.28)'; g.beginPath(); g.ellipse(0, pul + 4, w * .42, 26, 0, 0, 7); g.fill(); g.rotate(Math.sin(t * 1.6) * .03); g.scale(1 - b, 1 + b); const W = w * mas.ad.width / (mas.ad.width - 8); g.drawImage(mas.ad, -W / 2, -W * mas.ad.height / mas.ad.width, W, W * mas.ad.height / mas.ad.width); g.restore(); }
    if (vivo) { const m = r.mascote, k = r.primeira ? 1 : mola(p(.12, .75, t)), mx = DEITADO ? 1275 : { esquerda: 300, direita: 760, centro: 540 }[m.lugar] || 540, a = alvo(t, mx), b = alvo(t - .22, mx), z = .5; g.save(); g.translate(mx, (DEITADO ? 1300 : 1790) + (1 - k) * 640); vivo.desenhar(g, DEITADO ? 400 : 470, t, m.momentos, boca(t), [mix(b[0], a[0], z), mix(b[1], a[1], z)]); g.restore(); }
    // passagens: abre no começo, cobre no fim
    // fecha acelerando e abre freando: a tela fica coberta só um instante, sem parecer piscada
    if (!r.primeira && t < .3) passar(g, r.passagem_antes || 'circulo', Math.pow(1 - p(-.02, .3, t), 2), est, true);
    if (!r.ultima && t > dur - .26) passar(g, r.passagem || 'circulo', Math.pow(p(dur - .26, dur, t), 1.6), est, false);
  };
}
window.PALCO = { criar, deitar, CEN, ESPECIAIS, PASSA };
})();
