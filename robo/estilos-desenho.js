// 🎨 Estilos visuais (24/12/2026, [motor]): o DESENHO, que roda dentro do Chrome (quem chama é robo/estilos.js).
// Recebe a imagem da própria pauta e devolve a mesma imagem em outro estilo, num instante da animação:
//   ESTILOS.quadro(imagem, estilo, L, A, p, v, semente) → canvas
//     p = 0 a 1: a entrada (a imagem "se desenha"); 1 = pronta · v = 0 a 3: variação do traço (o desenho "vibra")
// Tudo é calculado (sem Math.random nem relógio): a mesma pauta sai sempre igual. Código próprio; as ideias vieram de
// mg-styles-15 (MIT), anidoodle (Apache 2.0) e papercraft (MIT).
(function () {
  const lim = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const suave = x => { x = lim(x); return x * x * (3 - 2 * x); };
  const sai = x => 1 - Math.pow(1 - lim(x), 3);
  const trecho = (p, a, b) => lim((p - a) / (b - a));
  const sorte = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // ruído suave numa grade (0 a 1), para textura de papel, borda rasgada e ordem em que o desenho aparece
  function ruido(w, h, passo, semente) {
    const r = sorte(semente), gw = Math.ceil(w / passo) + 2, gh = Math.ceil(h / passo) + 2;
    const g = new Float32Array(gw * gh); for (let i = 0; i < g.length; i++) g[i] = r();
    const o = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { const fy = y / passo, iy = fy | 0, ty = suave(fy - iy);
      for (let x = 0; x < w; x++) { const fx = x / passo, ix = fx | 0, tx = suave(fx - ix), k = iy * gw + ix;
        o[y * w + x] = (g[k] * (1 - tx) + g[k + 1] * tx) * (1 - ty) + (g[k + gw] * (1 - tx) + g[k + gw + 1] * tx) * ty; } }
    return o;
  }
  function borrar(a, w, h, r) {   // média em caixa, 2 passadas
    let e = a; const n = 2 * r + 1;
    for (let k = 0; k < 2; k++) {
      const t = new Float32Array(w * h), s = new Float32Array(w * h);
      for (let y = 0; y < h; y++) { let q = 0; for (let i = -r; i <= r; i++) q += e[y * w + lim(i, 0, w - 1)];
        for (let x = 0; x < w; x++) { t[y * w + x] = q / n; q += e[y * w + Math.min(w - 1, x + r + 1)] - e[y * w + Math.max(0, x - r)]; } }
      for (let x = 0; x < w; x++) { let q = 0; for (let i = -r; i <= r; i++) q += t[lim(i, 0, h - 1) * w + x];
        for (let y = 0; y < h; y++) { s[y * w + x] = q / n; q += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
      e = s;
    }
    return e;
  }

  // leitura da imagem (guardada): recorte no tamanho do vídeo, luz com contraste esticado, contornos e ruídos
  const guardadas = new Map();
  function ler(img, L, A, semente) {
    const chave = (img.src || '') + L + 'x' + A; if (guardadas.has(chave)) return guardadas.get(chave);
    const c = tela(L, A), g = c.getContext('2d', { willReadFrequently: true });
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.max(L / iw, A / ih);
    g.imageSmoothingQuality = 'high'; g.drawImage(img, (L - iw * k) / 2, (A - ih * k) / 2, iw * k, ih * k);
    const d = g.getImageData(0, 0, L, A).data, n = L * A, luz0 = new Float32Array(n);
    for (let i = 0; i < n; i++) luz0[i] = (d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114) / 255;
    const am = []; for (let i = 0; i < n; i += 97) am.push(luz0[i]); am.sort((a, b) => a - b);
    const lo = am[am.length * .02 | 0], hi = Math.max(lo + .15, am[am.length * .98 | 0]);
    for (let i = 0; i < n; i++) luz0[i] = lim((luz0[i] - lo) / (hi - lo));
    // foto escura demais vira borrão de tinta: puxa o meio-tom para perto de 0,5
    const meio = lim((am[am.length >> 1] - lo) / (hi - lo), .12, .88), gama = lim(Math.log(.5) / Math.log(meio), .55, 1.6);
    for (let i = 0; i < n; i++) luz0[i] = Math.pow(luz0[i], gama);
    const luz = borrar(luz0, L, A, 2), a1 = borrar(luz0, L, A, 3), a2 = borrar(luz0, L, A, 7), traco = new Float32Array(n);
    for (let i = 0; i < n; i++) traco[i] = lim((a2[i] - a1[i]) * 16 - .28);   // contorno: onde escurece de repente
    const cores = [0, 1, 2].map(j => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = d[i * 4 + j] / 255; return borrar(o, L, A, 4); });
    const o = { c, luz, traco, cores, n, grao: ruido(L, A, 3, semente + 1), nuvem: ruido(L, A, 90, semente + 2), fibra: ruido(L, A, 14, semente + 3) };
    guardadas.clear(); guardadas.set(chave, o);   // uma imagem por vez: não enche a memória
    return o;
  }

  // pinta ponto a ponto: cor(i, x, y, saida) escreve [r, g, b] de 0 a 255
  function pintar(L, A, cor) {
    const c = tela(L, A), g = c.getContext('2d'), im = g.createImageData(L, A), d = im.data, o = [0, 0, 0];
    for (let y = 0, i = 0; y < A; y++) for (let x = 0; x < L; x++, i++) { cor(i, x, y, o); d[i * 4] = o[0]; d[i * 4 + 1] = o[1]; d[i * 4 + 2] = o[2]; d[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); return c;
  }
  // o traço "vibra": lê a imagem um pouquinho deslocada, diferente em cada variação
  const tremer = (L, A, v, forca = 1.6) => (x, y) => {
    const dx = Math.round(Math.sin(y * .021 + v * 2.1) * forca + Math.sin(x * .013 + v) * forca), dy = Math.round(Math.sin(x * .019 + v * 1.7) * forca);
    return lim(y + dy, 0, A - 1) * L + lim(x + dx, 0, L - 1); };
  const reticula = (x, y, ang, passo) => { const c = Math.cos(ang), s = Math.sin(ang), k = Math.PI / passo;
    return .5 + .25 * (Math.cos((x * c + y * s) * 2 * k) + Math.cos((-x * s + y * c) * 2 * k)); };   // 0 a 1: ponto cheio no centro
  const mistura = (o, c, k) => { o[0] += (c[0] - o[0]) * k; o[1] += (c[1] - o[1]) * k; o[2] += (c[2] - o[2]) * k; };
  const vezes = (o, c, k) => { for (let j = 0; j < 3; j++) o[j] *= 1 - k + k * c[j] / 255; };
  const papel = (o, base, b, i, forca = 16) => { const q = (b.grao[i] - .5) * forca + (b.fibra[i] - .5) * forca * .6; o[0] = base[0] + q; o[1] = base[1] + q; o[2] = base[2] + q; };
  // ordem em que o desenho aparece: de cima para baixo, com borda irregular
  const chegou = (b, i, y, A, p) => p >= 1 ? 1 : lim((p * 1.5 - (y / A * .8 + b.nuvem[i] * .35 + b.grao[i] * .1)) * 9);
  const escolha = (lista, semente) => lista[Math.abs(semente) % lista.length];

  const D = {};

  // 1. JORNAL: retícula preta em papel de jornal, com uma cor de destaque
  D.jornal = (b, L, A, p, v, s) => { const tinta = [26, 24, 24], pop = rgb(escolha(['#E4572E', '#D9A21B', '#2C7DA0', '#C1292E'], s)), t = tremer(L, A, v, .8);
    const p1 = suave(trecho(p, 0, .55)), p2 = suave(trecho(p, .45, 1));
    return pintar(L, A, (i, x, y, o) => { papel(o, [233, 224, 203], b, i);
      const j = t(x, y), l = b.luz[j], c = b.nuvem[i];
      if (p2 > 0) { const m = lim((.78 - l) * 1.5); if (reticula(x + 3, y + 2, .26, 11) < m * .9 && l > .22) vezes(o, pop, .85 * lim(p2 * 2 - c)); }
      if (p1 > 0 && reticula(x, y, .785, 9) < (1 - l) * 1.12 - .06) vezes(o, tinta, .92 * lim(p1 * 2 - c)); }); };

  // 2. RISOGRAFIA: três tintas impressas uma por cima da outra, com o registro levemente torto
  D.risografia = (b, L, A, p, v, s) => { const T = escolha([['#FF4C65', '#0078BF', '#FFD23F'], ['#F15060', '#00838A', '#FFB511'], ['#FF6C2F', '#3D5588', '#F7D34A']], s).map(rgb);
    const des = [[4, -3], [-4, 3], [0, 5]].map(([x, y], k) => [x + (v + k) % 2, y - (v + k) % 2]);
    const q = [0, 1, 2].map(k => suave(trecho(p, k * .3, k * .3 + .4)));
    return pintar(L, A, (i, x, y, o) => { papel(o, [245, 239, 225], b, i, 12);
      for (let k = 2; k >= 0; k--) { if (!q[k]) continue;
        const j = lim(y + des[k][1], 0, A - 1) * L + lim(x + des[k][0], 0, L - 1), l = b.luz[j];
        const quente = lim((b.cores[0][j] - b.cores[2][j]) * 1.8 + .5);
        const m = k === 0 ? lim(1.05 - l * 1.25) * (.45 + .55 * quente) : k === 1 ? lim(1.1 - l * 1.7) + (1 - quente) * .3 * (1 - l) : lim(1 - l * .75) * (.35 + .5 * quente);
        if (reticula(x, y, [.26, 1.31, .785][k], 8) < m) vezes(o, T[k], .88 * (y / A < q[k] * 1.02 ? 1 : 0) * (.86 + .14 * b.grao[i])); } }); };

  // 3. PIXEL ART: grade grossa, 16 cores e pontilhado; entra em blocos grandes que vão afinando
  const P16 = ['#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86', '#333c57'].map(rgb);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(x => x / 16 - .47);
  D.pixel = (b, L, A, p, v) => { const base = Math.round(L / 135), lado = p >= 1 ? base : base * [16, 10, 6, 4, 2, 1][Math.min(5, p * 6 | 0)];
    const w = Math.ceil(L / lado), h = Math.ceil(A / lado), m = tela(w, h), g = m.getContext('2d'), im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = Math.min(A - 1, (y * lado + lado / 2) | 0) * L + Math.min(L - 1, (x * lado + lado / 2) | 0), z = BAYER[(y & 3) * 4 + ((x + (v >> 1)) & 3)] * 46;
      const l0 = b.cores[0][j] * .3 + b.cores[1][j] * .59 + b.cores[2][j] * .11, ga = (b.luz[j] * .75 + .16 + .02) / (l0 + .06);
      const c = [0, 1, 2].map(k => { const q = b.cores[k][j]; return lim((l0 + (q - l0) * 1.45) * lim(ga, .5, 2.2)) * 255 + z; });
      let mel = 0, md = 1e9; for (let k = 0; k < 16; k++) { const e = P16[k], dd = (c[0] - e[0]) ** 2 * .3 + (c[1] - e[1]) ** 2 * .59 + (c[2] - e[2]) ** 2 * .11; if (dd < md) { md = dd; mel = k; } }
      const e = P16[mel], q = (y * w + x) * 4; im.data[q] = e[0]; im.data[q + 1] = e[1]; im.data[q + 2] = e[2]; im.data[q + 3] = 255; }
    g.putImageData(im, 0, 0);
    const c = tela(L, A), f = c.getContext('2d'); f.imageSmoothingEnabled = false; f.drawImage(m, 0, 0, w * lado, h * lado); return c; };

  // 4. CORDEL: xilogravura nordestina, tinta preta entalhada sobre papel colorido
  D.cordel = (b, L, A, p, v, s) => { const fundo = rgb(escolha(['#E9B44C', '#E8D8B4', '#D98E73', '#A9C0A6'], s)), t = tremer(L, A, v, 1.4);
    return pintar(L, A, (i, x, y, o) => { papel(o, fundo, b, i, 18); const j = t(x, y), l = b.luz[j];
      const onda = Math.sin((y + Math.sin(x * .012 + b.nuvem[i] * 7) * 16 + x * .22) * .42) * .5 + .5;     // cortes da goiva
      const tinta = l < .27 ? (onda < .1 && l > .12 ? 0 : 1) : l < .66 ? (onda > (l - .27) / .39 * .9 + .06 ? 1 : 0) : 0;
      const k = Math.max(tinta, b.traco[j] > .35 ? 1 : 0) * chegou(b, i, y, A, p);
      if (k > 0) mistura(o, [27, 22, 20], k * (b.grao[i] < .1 ? .5 : .95)); }); };

  // 5. GIZ NA LOUSA: contorno em giz branco e cor esfregada
  D.giz = (b, L, A, p, v) => { const t = tremer(L, A, v, 1.8), p1 = trecho(p, 0, .7), p2 = suave(trecho(p, .5, 1));
    return pintar(L, A, (i, x, y, o) => { const po = b.nuvem[i] * 14 + b.fibra[i] * 7; o[0] = 34 + po; o[1] = 47 + po; o[2] = 43 + po;
      const j = t(x, y), l = b.luz[j], risco = Math.sin((x * .8 + y) * .33 + b.fibra[i] * 5) * .5 + .5, falha = b.grao[(i + v * 37) % b.n];
      if (p2 > 0) { const c = [0, 1, 2].map(k => lim(b.cores[k][j] * .7 + .35) * 255); mistura(o, c, p2 * lim(l * 1.15 - .12) * (falha > .42 ? .72 : .18) * (.55 + .45 * risco)); }
      const e = lim(b.traco[j] * 1.8) * chegou(b, i, y, A, p1); if (e > 0 && falha > .22) mistura(o, [246, 243, 232], e * .95); }); };

  // 6. QUADRINHO: cor chapada, pontinhos na sombra e contorno grosso
  D.quadrinho = (b, L, A, p, v) => { const t = tremer(L, A, v, 1.3), p2 = suave(trecho(p, .4, 1)), niv = q => Math.round(lim(q) * 4) / 4;
    return pintar(L, A, (i, x, y, o) => { papel(o, [250, 244, 230], b, i, 8); const j = t(x, y), l = b.luz[j];
      if (p2 > 0) { const m = b.cores[0][j] * .3 + b.cores[1][j] * .59 + b.cores[2][j] * .11 + .03, alvo = .22 + niv(l) * .78;
        const c = [0, 1, 2].map(k => lim(alvo * (1 + (b.cores[k][j] / m - 1) * 1.7)) * 255);
        if (l < .52 && reticula(x, y, .785, 10) < (.52 - l) * 1.5) { c[0] *= .55; c[1] *= .5; c[2] *= .62; }
        mistura(o, c, lim(p2 * 2.2 - b.nuvem[i] * 1.1)); }
      const e = Math.max(b.traco[j] > .22 ? 1 : 0, l < .1 ? 1 : 0) * chegou(b, i, y, A, trecho(p, 0, .6)); if (e) mistura(o, [22, 18, 30], e); }); };

  // 7. PLANTA TÉCNICA: linha branca em papel azul quadriculado
  D.planta = (b, L, A, p, v) => { const t = tremer(L, A, v, .7);
    return pintar(L, A, (i, x, y, o) => { const po = b.nuvem[i] * 16 + b.grao[i] * 6; o[0] = 18 + po; o[1] = 62 + po; o[2] = 118 + po;
      const gx = x % 180 < 2 || y % 180 < 2, gm = x % 36 < 1 || y % 36 < 1; if (gx || gm) mistura(o, [150, 195, 230], gx ? .34 : .14);
      const j = t(x, y), l = b.luz[j], k = chegou(b, i, y, A, p); if (!k) return;
      const h = l > .5 && (x + y) % 14 < (l - .5) * 13 ? .5 : 0;
      mistura(o, [235, 245, 255], Math.max(lim(b.traco[j] * 2), h) * k * .95); }); };

  // 8. GRAVURA DE CÉDULA: só linhas, mais grossas onde é escuro
  D.gravura = (b, L, A, p, v, s) => { const tinta = rgb(escolha(['#1F3B2D', '#3A2718', '#22304F'], s)), t = tremer(L, A, v, .8);
    return pintar(L, A, (i, x, y, o) => { papel(o, [240, 233, 214], b, i, 10); const j = t(x, y), l = b.luz[j];
      const f1 = Math.abs(((y + Math.sin(x * .011) * 14 + (1 - l) * 9) / 9 % 1 + 1) % 1 - .5) * 2, f2 = Math.abs((((x + y) * .7 + Math.sin(y * .01) * 12) / 9 % 1 + 1) % 1 - .5) * 2;
      const a = lim(((1 - l) * 1.05 - f1) * 4 + .2), c = l < .42 ? lim(((.42 - l) * 2 - f2) * 4) : 0;
      mistura(o, tinta, Math.max(a, c, lim(b.traco[j] * 1.3)) * .92 * chegou(b, i, y, A, p)); }); };

  // 9. AQUARELA: manchas de cor que se espalham e secam mais escuras na borda
  D.aquarela = (b, L, A, p, v) => { const t = tremer(L, A, v, 1.6), p2 = suave(trecho(p, .25, 1)), niv = q => { q *= 5; const i = q | 0; return (i + suave((q - i - .32) * 2.8)) / 5; };
    return pintar(L, A, (i, x, y, o) => { papel(o, [249, 245, 235], b, i, 13); const j = t(x, y), l = lim(b.luz[j] + (b.fibra[i] - .5) * .12), q = l * 5, bo = 1 - lim(Math.abs(q - (q | 0) - .5) * 5);
      if (p2 > 0) { const m = b.cores[0][j] * .3 + b.cores[1][j] * .59 + b.cores[2][j] * .11 + .04, alvo = .34 + niv(l) * .66;
        const c = [0, 1, 2].map(k => lim(alvo * (1 + (b.cores[k][j] / m - 1) * 1.35) * (1 - bo * .13)) * 255), k = lim(p2 * 2.6 - b.nuvem[i] * 1.6);
        const mg = Math.min(x, y, L - 1 - x, A - 1 - y) + (b.fibra[i] - .5) * 46; vezes(o, c, k * lim((mg - 6) / 14) * (.9 + .1 * b.grao[i])); }
      const e = lim(b.traco[j] * 1.2 - .1) * chegou(b, i, y, A, trecho(p, 0, .5)); if (e) mistura(o, [70, 62, 66], e * .75); }); };

  // sombra e colagem usam o canvas normal
  function mascara(L, A, f) { const c = tela(L, A), g = c.getContext('2d'), im = g.createImageData(L, A); for (let i = 0; i < L * A; i++) im.data[i * 4 + 3] = 255 * f(i); g.putImageData(im, 0, 0); return c; }
  const texPapel = (b, L, A, cor, forca) => pintar(L, A, (i, x, y, o) => papel(o, cor, b, i, forca));

  // 10. PAPEL EM CAMADAS: folhas recortadas, uma sobre a outra, cada uma com a sua sombra
  D.camadas = (b, L, A, p, v, s) => { const pal = escolha([['#F6E7C8', '#F2B880', '#E07A5F', '#A8505A', '#5B3A5E', '#2B2140'], ['#E8F1EA', '#A8D5BA', '#5FB49C', '#2D7F86', '#1F4E6B', '#142B45'], ['#FFF1D6', '#FFD07B', '#F79F4B', '#D9593D', '#8C2F39', '#3D1C2E']], s).map(rgb);
    const w = L >> 1, h = A >> 1, l2 = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) l2[y * w + x] = b.luz[y * 2 * L + x * 2];
    const lb = borrar(l2, w, h, 4), c = texPapel(b, L, A, pal[0], 14), g = c.getContext('2d');
    for (let k = 1; k < 6; k++) { const q = sai(trecho(p, (k - 1) * .15, (k - 1) * .15 + .4)); if (!q) break;
      const lm = .86 - k * .145, m = mascara(w, h, i => lim((lm - lb[i]) * 60 + .5)), f = tela(L, A), fg = f.getContext('2d');
      fg.imageSmoothingQuality = 'high'; fg.drawImage(m, 0, 0, L, A); fg.globalCompositeOperation = 'source-in';
      fg.fillStyle = `rgb(${pal[k]})`; fg.fillRect(0, 0, L, A); fg.globalAlpha = .12; fg.globalCompositeOperation = 'source-atop'; fg.drawImage(b.c, 0, 0);
      const bal = Math.sin(v * Math.PI / 2 + k) * 1.5;
      g.save(); g.shadowColor = 'rgba(20,10,25,.5)'; g.shadowBlur = 22; g.shadowOffsetY = 10 + k; g.shadowOffsetX = 5; g.drawImage(f, bal, (1 - q) * A * .9); g.restore(); }
    return c; };

  // 11. COLAGEM: foto em preto e branco rasgada, cola, fita e formas de cor
  D.colagem = (b, L, A, p, v, s) => { const r = sorte(s + 5), cor = escolha(['#E4FF3A', '#FF5A36', '#FFC917', '#4CC9F0'], s), kraft = escolha([[201, 170, 128], [226, 217, 198], [58, 56, 60]], s >> 2);
    const c = texPapel(b, L, A, kraft, 26), g = c.getContext('2d');
    const rasgo = (x, y, w, h, am, sm) => { const q = sorte(sm), pts = [], passo = 26, lado = (x0, y0, x1, y1) => { const n = Math.max(2, Math.hypot(x1 - x0, y1 - y0) / passo | 0); for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n + (q() - .5) * am, y0 + (y1 - y0) * i / n + (q() - .5) * am]); };
      lado(x, y, x + w, y); lado(x + w, y, x + w, y + h); lado(x + w, y + h, x, y + h); lado(x, y + h, x, y); return pts; };
    const tracar = pts => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
    const pb = b.pb || (b.pb = pintar(L, A, (i, x, y, o) => { const l = b.luz[i], k = reticula(x, y, .785, 7) < (1 - l) * 1.05 ? 34 : 238; o[0] = o[1] = o[2] = k * .62 + l * 255 * .38; }));
    const peca = (q, dx, dy, ang, f) => { if (!q) return; g.save(); g.translate(L / 2 + dx * (1 - q), A / 2 + dy * (1 - q)); g.rotate(ang + (1 - q) * .3 + Math.sin(v * 1.6 + ang * 9) * .0025); g.translate(-L / 2, -A / 2); f(); g.restore(); };
    // formas de cor atrás
    peca(sai(trecho(p, 0, .35)), -L, 0, -.05, () => { g.fillStyle = cor; g.beginPath(); g.arc(L * (.25 + r() * .5), A * .3, L * .42, 0, 7); g.fill(); g.fillStyle = '#D7261E'; g.fillRect(L * .1, A * .74, L * .9, A * .05); });
    // a foto em 2 pedaços rasgados que se encontram
    const meio = A * (.46 + r() * .1);
    [[0, .04, meio + 18, .15, L * 1.2, -.018], [1, meio / A - .012, A * .965 - meio, .35, -L * 1.2, .012]].forEach(([k, y0, h, t0, dx, ang]) => peca(sai(trecho(p, t0, t0 + .4)), dx, 0, ang, () => {
      const y = y0 * A, hh = k ? h : h - y0 * A;
      g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 26; g.shadowOffsetY = 12; tracar(rasgo(L * .045, y, L * .91, hh, 18, s + 20 + k)); g.fillStyle = '#F7F3EA'; g.fill();
      g.shadowColor = 'transparent'; tracar(rasgo(L * .06, y + 14, L * .88, hh - 28, 14, s + 30 + k)); g.clip(); g.drawImage(pb, 0, 0); }));
    // fita adesiva
    [[.12, .045, -.5], [.8, .05, .45], [.78, .93, -.4]].forEach(([x, y, a], k) => { const q = sai(trecho(p, .7 + k * .08, .86 + k * .05)); if (!q) return; g.save(); g.globalAlpha = .82 * q; g.translate(L * x, A * y); g.rotate(a); g.fillStyle = k === 1 ? cor : '#EFE3B8'; g.fillRect(-95, -26, 190, 52); g.restore(); });
    return c; };

  window.ESTILOS = {
    nomes: Object.keys(D),
    quadro(img, estilo, L, A, p, v, semente) { if (!D[estilo]) throw new Error('estilo desconhecido: ' + estilo); return D[estilo](ler(img, L, A, semente || 1), L, A, lim(p), v | 0, Math.abs(semente | 0) || 1); },
  };
})();
