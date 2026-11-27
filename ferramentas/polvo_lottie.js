// 🐙 Gerador do polvo animado do Sabia Não? (Lottie, 512×512, 30 quadros por segundo).
// O polvo é desenhado em partes (cabeça, olhos, pupilas, sobrancelhas, bochechas, bocas e 5 tentáculos),
// para cada parte se mexer sozinha. Rodar: node ferramentas/polvo_lottie.js → assets/marca/polvo-animado.json
//
// Animações (marcadores dentro do arquivo, cada uma fecha o próprio loop):
//   parado   0–89   balança, tentáculos ondulam, olha para o lado e pisca
//   falando  90–179 boca abre e fecha (para usar durante a narração)
//   surpreso 180–239 pula, arregala os olhos, sobrancelhas sobem, boca em "O"
//   rindo    240–299 quica, risada aberta, olhos apertados de alegria
const fs = require('fs');
const path = require('path');

const FPS = 30, TOTAL = 300, L = 512;
const SEG = { parado: [0, 90], falando: [90, 180], surpreso: [180, 240], rindo: [240, 300] };
const noSeg = (t, nome) => t >= SEG[nome][0] && t < SEG[nome][1];
const segDe = t => Object.keys(SEG).find(n => noSeg(t, n)) || 'rindo';

// cores do kit da marca (assets/marca/LEIA-ME.md), em 0–1 como o Lottie pede
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).concat(1);
const COR = { coral: hex('#FF5A6E'), coralClaro: hex('#FF8C9A'), noite: hex('#1B1446'), branco: hex('#FFFFFF'),
  bochecha: hex('#FF8FA3'), ventosa: hex('#FFD0D7'), lingua: hex('#FF8C9A') };

// ------------------------------------------------------------------ peças do formato Lottie
const fixo = k => ({ a: 0, k });
const SUAVE = { i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } };
const LINEAR = { i: { x: [1], y: [1] }, o: { x: [0], y: [0] } };
// animado a partir de uma função f(t) → valor, amostrada a cada "passo" quadros (movimento contínuo)
function curva(f, passo = 3) {
  const k = [];
  for (let t = 0; t <= TOTAL; t += passo) k.push(Object.assign({ t, s: [].concat(f(t)) }, LINEAR));
  return { a: 1, k };
}
// animado em degraus (troca seca: bocas aparecendo e sumindo)
function degraus(f) {
  const k = []; let ant;
  for (let t = 0; t <= TOTAL; t++) { const v = f(t); if (v !== ant) { k.push({ t, s: [v], h: 1 }); ant = v; } }
  return k.length === 1 ? fixo(k[0].s[0]) : { a: 1, k };
}
const tr = (o = {}) => Object.assign({ ty: 'tr', p: fixo([0, 0]), a: fixo([0, 0]), s: fixo([100, 100]), r: fixo(0), o: fixo(100),
  sk: fixo(0), sa: fixo(0) }, o);
const elipse = (x, y, w, h) => ({ ty: 'el', p: fixo([x, y]), s: fixo([w, h]), d: 1 });
const caminho = (v, i, o, fechado = false) => ({ ty: 'sh', ks: fixo({ v, i, o, c: fechado }) });
const caminhoAnimado = ks => ({ ty: 'sh', ks });
const preenche = c => ({ ty: 'fl', c: fixo(c), o: fixo(100), r: 1 });
const contorno = (c, w) => ({ ty: 'st', c: fixo(c), o: fixo(100), w: fixo(w), lc: 2, lj: 2 });
const grupo = (nome, itens, transform) => ({ ty: 'gr', nm: nome, it: itens.concat([transform || tr()]) });

let ind = 0;
const camada = (nome, shapes, ks = {}, pai) => Object.assign({
  ddd: 0, ind: ++ind, ty: 4, nm: nome, sr: 1, ao: 0, ip: 0, op: TOTAL, st: 0, bm: 0, shapes,
  ks: Object.assign({ o: fixo(100), r: fixo(0), p: fixo([0, 0, 0]), a: fixo([0, 0, 0]), s: fixo([100, 100, 100]) }, ks),
}, pai ? { parent: pai } : {});
const nulo = (nome, ks) => ({ ddd: 0, ind: ++ind, ty: 3, nm: nome, sr: 1, ao: 0, ip: 0, op: TOTAL, st: 0, bm: 0,
  ks: Object.assign({ o: fixo(0), r: fixo(0), p: fixo([0, 0, 0]), a: fixo([0, 0, 0]), s: fixo([100, 100, 100]) }, ks) });

const onda = (t, periodo, fase = 0) => Math.sin(2 * Math.PI * (t / periodo + fase));
const pulo = (t, ini, dur, alt) => { const u = (t - ini) / dur; return u > 0 && u < 1 ? -alt * Math.sin(Math.PI * u) : 0; };

// ------------------------------------------------------------------ corpo (nulo que carrega tudo)
// balanço suave; pulo no surpreso; quiques na risada
const CENTRO = [256, 300];
const corpo = nulo('corpo', {
  a: fixo([256, 300, 0]),
  p: curva(t => {
    let y = 300 + 6 * onda(t, 45);
    if (noSeg(t, 'falando')) y = 300 + 3 * onda(t, 30);
    if (noSeg(t, 'surpreso')) y = 300 + pulo(t, 183, 18, 46) + 2 * onda(t, 30);
    if (noSeg(t, 'rindo')) y = 300 + pulo((t - 240) % 15 + 240, 240, 15, 14);
    return [CENTRO[0], y, 0];
  }, 1),
  s: curva(t => {
    let sx = 100, sy = 100;
    if (noSeg(t, 'surpreso')) { const u = t - 180; if (u < 3) { sx = 106; sy = 94; } else if (u > 20 && u < 24) { sx = 105; sy = 95; } }
    if (noSeg(t, 'rindo')) { const u = (t - 240) % 15; if (u < 2 || u > 13) { sx = 104; sy = 96; } }
    return [sx, sy, 100];
  }, 1),
});

// ------------------------------------------------------------------ rosto (de cima para baixo: o 1º desenha por cima)
const OLHO_E = [205, 205], OLHO_D = [307, 205];
// piscadas: quadros em que o olho fecha
const PISCA = [52, 53, 54, 150, 151, 152];
const escalaOlho = t => {
  if (PISCA.includes(t)) return 10;
  if (noSeg(t, 'surpreso')) return t - 180 < 4 ? 100 + (t - 180) * 4 : 116;
  return 100;
};
// para onde as pupilas olham (desloca dentro do olho)
const olhar = t => {
  if (t >= 18 && t < 40) return [9, 0];
  if (t >= 40 && t < 46) return [9 - (t - 40) * 1.5, 0];
  if (noSeg(t, 'surpreso')) return [0, -4];
  if (noSeg(t, 'falando')) return [2 * onda(t, 60), 2];
  return [0, 2];
};
function olho(nome, [x, y]) {
  const pupila = grupo('pupila', [
    elipse(-8, -10, 14, 14), preenche(COR.branco),       // brilho
    elipse(10, 8, 7, 7), preenche(COR.branco),          // brilho pequeno
    elipse(0, 0, 44, 52), preenche(COR.noite),
  ], tr({ p: curva(olhar, 1) }));
  const branco = grupo('branco', [elipse(0, 0, 80, 94), contorno(COR.noite, 8), preenche(COR.branco)]);
  return camada(nome, [pupila, branco], {
    p: fixo([x, y, 0]), a: fixo([0, 0, 0]),
    o: degraus(t => (noSeg(t, 'rindo') ? 0 : 100)),   // na risada, dão lugar aos olhinhos "^ ^"
    s: curva(t => { const s = escalaOlho(t); return [noSeg(t, 'surpreso') ? s : 100, s, 100]; }, 1),
  }, corpo.ind);
}
// olhinhos de alegria "^ ^" (só na risada)
const arcoFeliz = () => caminho([[-26, 10], [26, 10]], [[0, 0], [-14, -40]], [[14, -40], [0, 0]]);
const olhosFelizes = camada('olhos felizes', [
  grupo('esquerdo', [arcoFeliz(), contorno(COR.noite, 10)], tr({ p: fixo(OLHO_E) })),
  grupo('direito', [arcoFeliz(), contorno(COR.noite, 10)], tr({ p: fixo(OLHO_D) })),
], { o: degraus(t => (noSeg(t, 'rindo') ? 100 : 0)) }, corpo.ind);

const sobrancelha = (nome, [x, y], lado) => camada(nome, [grupo('arco', [
  caminho([[-20, 4 * lado], [20, -4 * lado]].map(([a, b]) => [a, b]), [[0, 0], [-10, -8]], [[10, -8], [0, 0]]),
  contorno(COR.noite, 8)])], {
  p: curva(t => {
    let dy = 0;
    if (noSeg(t, 'surpreso')) dy = -16;
    if (noSeg(t, 'rindo')) dy = -6;
    if (noSeg(t, 'falando')) dy = -3 * Math.max(0, onda(t, 45));
    return [x, y + dy, 0];
  }, 1),
  r: curva(t => (noSeg(t, 'surpreso') ? -8 * lado : 0), 1),
}, corpo.ind);

const BOCA = [256, 268];
const bocaOpaca = qual => degraus(t => {
  const s = segDe(t);
  const ativa = s === 'falando' ? 'aberta' : s === 'surpreso' ? 'o' : s === 'rindo' ? 'risada' : 'sorriso';
  return ativa === qual ? 100 : 0;
});
const bocaSorriso = camada('boca sorriso', [grupo('sorriso', [
  caminho([[-26, -4], [26, -4]], [[0, 0], [0, 22]], [[0, 22], [0, 0]]), contorno(COR.noite, 8)])],
{ p: fixo([...BOCA, 0]), o: bocaOpaca('sorriso') }, corpo.ind);
// boca de falar: "D" deitado com língua; abre e fecha mexendo a altura
const formaD = (w, h) => caminho([[-w, 0], [w, 0], [0, h]], [[0, 0], [0, 0], [w * 0.8, 0]], [[0, 0], [0, h * 0.75], [-w * 0.8, 0]], true);
const bocaAberta = camada('boca falando', [
  grupo('lingua', [elipse(0, 16, 26, 14), preenche(COR.lingua)]),
  grupo('boca', [formaD(24, 30), contorno(COR.noite, 6), preenche(COR.noite)]),
], {
  p: fixo([BOCA[0], BOCA[1] - 6, 0]), o: bocaOpaca('aberta'),
  // abre e fecha num ritmo de fala (sílabas de tamanhos diferentes)
  s: curva(t => [100, 25 + 75 * Math.abs(Math.sin(t * 0.9) * (0.6 + 0.4 * Math.sin(t * 0.37))), 100], 1),
}, corpo.ind);
const bocaO = camada('boca O', [grupo('o', [elipse(0, 0, 30, 38), contorno(COR.noite, 6), preenche(COR.noite)])],
  { p: fixo([...BOCA, 0]), o: bocaOpaca('o'), s: curva(t => { const u = t - 180; const k = u < 5 ? 40 + u * 12 : 100; return [k, k, 100]; }, 1) }, corpo.ind);
const bocaRisada = camada('boca risada', [
  grupo('lingua', [elipse(0, 24, 34, 18), preenche(COR.lingua)]),
  grupo('boca', [formaD(34, 42), contorno(COR.noite, 6), preenche(COR.noite)]),
], { p: fixo([BOCA[0], BOCA[1] - 8, 0]), o: bocaOpaca('risada'),
  s: curva(t => [100, 88 + 12 * Math.abs(onda(t, 15)), 100], 1) }, corpo.ind);

const bochechas = camada('bochechas', [
  grupo('esquerda', [elipse(158, 258, 46, 24), preenche(COR.bochecha)]),
  grupo('direita', [elipse(354, 258, 46, 24), preenche(COR.bochecha)]),
], { o: curva(t => (noSeg(t, 'rindo') ? 95 : 70), 1) }, corpo.ind);

// ------------------------------------------------------------------ cabeça (domo)
const cabeca = camada('cabeça', [
  grupo('brilho pequeno', [elipse(232, 98, 16, 12), preenche(COR.coralClaro)]),
  grupo('brilho', [elipse(0, 0, 70, 36), preenche(COR.coralClaro)], tr({ p: fixo([180, 122]), r: fixo(-30) })),
  grupo('domo', [
    caminho([[256, 70], [404, 228], [256, 318], [108, 228]],
      [[-84, 0], [0, -92], [100, 0], [0, 54]],
      [[84, 0], [0, 54], [-100, 0], [0, -92]], true),
    contorno(COR.noite, 10), preenche(COR.coral)]),
], {}, corpo.ind);

// ------------------------------------------------------------------ tentáculos
// cada um: um tubo (contorno azul-noite largo + coral por cima), preso embaixo da cabeça,
// gira em volta do ponto de encaixe e a ponta enrola e desenrola. lado: -1 enrola para a esquerda, 1 para a direita
// abre: inclinação fixa (graus) para os tentáculos ficarem em leque
function tentaculo(nome, x, lado, comp, fase, abre = 0) {
  // forma do tubo em coordenadas locais (0,0 = encaixe); "enrola" 0..1 muda a curva da ponta
  const forma = enrola => {
    const pontaX = lado * (20 + 14 * enrola), pontaY = comp - 6 * enrola;
    return {
      v: [[0, 0], [-lado * 6, comp * 0.55], [pontaX, pontaY], [pontaX + lado * 16, pontaY - 22 - 8 * enrola]],
      i: [[0, 0], [0, -30], [-lado * 18, 0], [0, 10]],
      o: [[0, 30], [0, 34], [lado * 14, 0], [0, -6]],
      c: false,
    };
  };
  const ks = { a: 1, k: [] };
  for (let t = 0; t <= TOTAL; t += 3) ks.k.push(Object.assign({ t, s: [forma(0.5 + 0.5 * onda(t, 30, fase))] }, LINEAR));
  // ventosas por dentro do tubo, perto da curva interna (ficam por cima do coral)
  const ventosas = [0.3, 0.45, 0.6].map(f => grupo('ventosa', [elipse(-lado * 4 - lado * 4 * f, comp * f, 9, 9), preenche(COR.ventosa)]));
  return camada(nome, ventosas.concat([grupo('tubo', [caminhoAnimado(ks), contorno(COR.coral, 30), contorno(COR.noite, 46)])]), {
    p: fixo([x, 292, 0]),
    r: curva(t => {
      const amp = noSeg(t, 'rindo') ? 10 : noSeg(t, 'surpreso') ? 4 : 6;
      return [abre + amp * onda(t, 30, fase)];
    }, 2),
  }, corpo.ind);
}
const tentaculos = [
  tentaculo('tentáculo 1', 146, -1, 115, 0, 22),
  tentaculo('tentáculo 2', 200, -1, 135, 0.2, 9),
  tentaculo('tentáculo 3', 256, 1, 145, 0.4, 0),
  tentaculo('tentáculo 4', 312, 1, 135, 0.6, -9),
  tentaculo('tentáculo 5', 366, 1, 115, 0.8, -22),
];

// ------------------------------------------------------------------ arquivo
// ordem: o primeiro da lista fica por cima
const camadas = [
  olho('olho esquerdo', OLHO_E), olho('olho direito', OLHO_D), olhosFelizes,
  sobrancelha('sobrancelha esquerda', [OLHO_E[0], 138], 1), sobrancelha('sobrancelha direita', [OLHO_D[0], 138], -1),
  bocaSorriso, bocaAberta, bocaO, bocaRisada, bochechas, cabeca,
  ...tentaculos, corpo,
];
const lottie = {
  v: '5.7.4', fr: FPS, ip: 0, op: TOTAL, w: L, h: L, nm: 'polvo Sabia Não?', ddd: 0, assets: [],
  markers: Object.entries(SEG).map(([cm, [a, b]]) => ({ tm: a, cm, dr: b - a })),
  layers: camadas,
};

if (require.main === module) {
  const destino = path.join(__dirname, '..', 'assets', 'marca', 'polvo-animado.json');
  fs.writeFileSync(destino, JSON.stringify(lottie));
  console.log('polvo animado: ' + destino + ' (' + (fs.statSync(destino).size / 1024).toFixed(0) + ' KB, ' + camadas.length + ' camadas)');
  // página de prévia: abra no navegador e toque cada animação (usa o lottie-web do cdnjs, licença MIT)
  const previa = path.join(__dirname, 'previa-polvo.html');
  fs.writeFileSync(previa, `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Polvo animado</title>
<style>body{margin:0;background:#19B5A9;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;padding:16px}
#a{width:min(90vw,420px);height:min(90vw,420px)}
button{font:600 16px sans-serif;margin:4px;padding:10px 16px;border:0;border-radius:999px;background:#1B1446;color:#fff;cursor:pointer}
button.on{background:#FF5A6E}</style></head><body>
<h2 style="color:#fff;margin:4px">Polvo do Sabia Não? (Lottie)</h2><div id="a"></div><div id="b"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js"></script>
<script>
const data = ${JSON.stringify(lottie)};
const an = lottie.loadAnimation({ container: document.getElementById('a'), renderer: 'svg', loop: true, autoplay: true, animationData: data });
const b = document.getElementById('b');
data.markers.forEach(m => { const x = document.createElement('button'); x.textContent = m.cm;
  x.onclick = () => { [...b.children].forEach(c => c.className = ''); x.className = 'on'; an.playSegments([m.tm, m.tm + m.dr], true); };
  b.appendChild(x); });
b.children[0].click();
</script></body></html>`);
  console.log('prévia: ' + previa);
}
module.exports = { lottie, SEG, FPS };
