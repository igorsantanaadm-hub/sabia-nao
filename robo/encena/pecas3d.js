// Veio do repositório fabrica (motor/variacoes-kit.js, 24/12/2026). Mudança: "foco" = faixa da tela livre de texto, que muda em cada canal.
// 🎨 Kit de variações visuais (roda no NAVEGADOR, dentro do HyperFrames). Cenas 3D feitas só com código e Three.js.
// Regra de ouro: tudo é função do tempo t (segundos desde o começo da cena). Nada de sorteio solto nem de física que
// "lembra" o quadro anterior: o renderizador pode pular para qualquer quadro e a imagem sai sempre igual.
// Nenhuma cena sabe de qual canal é: cores e fontes chegam em `est`, textos em `d` (dados da ficha).
/* global THREE */
window.PECAS3D = (function () {
  const L = 1080, A = 1920;
  const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const p = (a, b, t) => lim((t - a) / (b - a));
  const mix = (a, b, k) => a + (b - a) * k;
  const suave = k => k * k * (3 - 2 * k);
  const sai = k => 1 - Math.pow(1 - k, 3);
  const mola = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 + Math.pow(2, -9 * k) * Math.sin((k * 9 - 0.75) * 2.0944) * 1;
  const quica = x => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
  // "acaso" fixo: o mesmo número de entrada dá sempre o mesmo resultado
  const acaso = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ------------------------------------------------ um renderizador só, usado por todas as cenas do vídeo
  let R = null, ambiente = null;
  function renderizador() {
    if (R) return R;
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(2 / 3); R.setSize(L, A, false);
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.outputColorSpace = THREE.SRGBColorSpace;
    // estúdio de luz (caixas acesas em volta): é o que dá reflexo de verdade em metal e plástico
    const s = new THREE.Scene(); s.background = new THREE.Color('#15171c');
    [[0, 9, 0, 9, .2, 9, 5], [-9, 3, 2, .2, 7, 5, 7], [9, 2, -2, .2, 6, 4, 4], [0, 2, 9, 5, 4, .2, 2.5], [0, -6, 0, 20, .2, 20, .25]].forEach(([x, y, z, a, b, c, f]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), new THREE.MeshBasicMaterial({ color: new THREE.Color(f, f, f) })); m.position.set(x, y, z); s.add(m); });
    const g = new THREE.PMREMGenerator(R); ambiente = g.fromScene(s, 0.03).texture; g.dispose();
    return R;
  }

  // ------------------------------------------------ peças comuns
  function palco(est, { fundo, neblina = [16, 60], luz = 2.6, reflexo = .55, fov = 36, zoom = 1, desce = 0 } = {}) {
    renderizador();
    const cena = new THREE.Scene(), cor = new THREE.Color(fundo || est.fundo);
    cena.background = cor; cena.environment = ambiente; cena.environmentIntensity = reflexo;
    if (neblina) cena.fog = new THREE.Fog(cor, neblina[0], neblina[1]);
    const cam = new THREE.PerspectiveCamera(fov, L / A, .1, 200);
    // o centro da câmera cai no meio da ÁREA SEGURA do 9:16 (e não no meio da tela, que as redes cobrem)
    const F = Object.assign({ x0: 60, x1: 1020, y0: 400, y1: 1120 }, est.foco);   // robôs: o centro cai no meio da faixa livre de texto
    cam.zoom = zoom * lim((F.y1 - F.y0) / 800, .62, 1.05); cam.setViewOffset(L, A, 540 - (F.x0 + F.x1) / 2, 960 - desce * .6 - (F.y0 + F.y1) / 2, L, A);
    const sol = new THREE.DirectionalLight('#fff3df', luz); sol.position.set(5, 11, 7); sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -.0006; sol.shadow.normalBias = .02; sol.shadow.radius = 5;
    Object.assign(sol.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
    cena.add(sol, sol.target);
    return { cena, cam, sol };
  }
  const mat = (color, rough = .5, metal = 0, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));
  function peca(geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; }
  // caixa de cantos arredondados (o canto pega luz: é o que tira a cara de "bloco de computador")
  function caixa(w, h, d, r = .06) {
    r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
    const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r;
    s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, 1.5 * Math.PI); s.absarc(a, -b, r, 1.5 * Math.PI, 2 * Math.PI);
    const be = Math.min(r * .5, d / 4), g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * be, bevelEnabled: true, bevelSize: be, bevelThickness: be, bevelOffset: -be, bevelSegments: 3, curveSegments: 6 });
    g.translate(0, 0, -d / 2 + be); return g;
  }
  function tela(w, h, desenha) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); desenha(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { g, c }; return t;
  }
  function escrever(g, txt, x, y, larg, tam, cor, fonte, peso = 800) {
    const f = n => `${peso} ${n}px '${fonte}', sans-serif`; g.font = f(tam);
    while (tam > 12 && g.measureText(txt).width > larg) { tam -= 3; g.font = f(tam); }
    g.fillStyle = cor; g.textAlign = 'center'; g.textBaseline = 'middle';
    const m = g.measureText(txt); g.fillText(txt, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); // centro óptico
  }
  function adesivo(txt, w, h, cor, fonte, peso) {
    const e = 1024 / Math.max(w, h), t = tela(Math.round(w * e), Math.round(h * e), (g, W, H) => escrever(g, txt, W / 2, H / 2, W * .88, H * .8, cor, fonte, peso));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false })); return m;
  }
  // brilho macio (luz acesa, poeira, bolha)
  const texBrilho = () => tela(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  function brilho(cor, tam, op = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBrilho(), color: cor, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.scale.setScalar(tam); return s; }
  function poeira(n, cor, tam, area, op = .5) {
    const pos = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: cor, size: tam, map: texBrilho(), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false;
    pts.userData.mover = (t, vy = .15) => { for (let i = 0; i < n; i++) {
      const h = area[1], y = ((acaso(i + 300) * h + t * vy * (.5 + acaso(i))) % h + h) % h;
      pos[i * 3] = (acaso(i + 1) - .5) * area[0] + Math.sin(t * .6 + i) * .15; pos[i * 3 + 1] = y - h / 2; pos[i * 3 + 2] = (acaso(i + 77) - .5) * area[2]; } g.attributes.position.needsUpdate = true; };
    return pts;
  }
  function chao(cor, rough = .55, y = 0) { const c = peca(new THREE.PlaneGeometry(120, 120), mat(cor, rough, 0), 0, y, 0); c.rotation.x = -Math.PI / 2; c.castShadow = false; return c; }
  const escurecer = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

  const CENAS = {};

  // ================================================== 1. PAINEL de aeroporto (palhetas que viram até formar a frase)
  // d.antes (o que já está no painel no quadro 0) · d.linhas [até 6 linhas de até 9 letras] · d.destaque (nº da linha em cor)
  CENAS.painel = (est, d) => {
    const { cena, cam } = palco(est, { fundo: escurecer(est.fundo, .7), reflexo: .7, zoom: .69, desce: 75 });
    const CO = 9, linhas = d.linhas, LI = linhas.length, cw = .62, ch = .98, gx = .07, gy = .14;
    const AB = ' ABCDEFGHIJKLMNOPQRSTUVWXYZÁÂÃÇÉÊÍÓÔÕÚ0123456789$%,.:?!+-';
    const meio = s => { s = String(s || '').toUpperCase().slice(0, CO); const e = Math.floor((CO - s.length) / 2); return (' '.repeat(e) + s).padEnd(CO); };
    // cada letra vira duas texturas: metade de cima e metade de baixo
    const cache = {};
    const metade = (l, cima, cor) => cache[l + cima + cor] || (cache[l + cima + cor] = mat('#fff', .62, 0, { map: tela(124, 98, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 98); gr.addColorStop(0, cima ? '#2b2e35' : '#1c1e23'); gr.addColorStop(1, cima ? '#202329' : '#26282e'); g.fillStyle = gr; g.fillRect(0, 0, 124, 98);
      g.save(); g.translate(0, cima ? 0 : -98); g.fillStyle = cor; g.font = `800 158px '${est.fonte_painel || est.fonte_titulo}', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const w = g.measureText(l).width; g.translate(62, 152); if (w > 106) g.scale(106 / w, 1); g.fillText(l, 0, 0); g.restore(); }) }));
    const gM = new THREE.PlaneGeometry(cw, ch / 2), cel = [];
    const W = CO * (cw + gx) + .5, H = LI * (ch + gy) + .5;
    const caixaP = new THREE.Group(); cena.add(caixaP);
    caixaP.add(peca(caixa(W + .3, H + .3, .5, .12), mat('#0c0d10', .35, .6), 0, 0, -.36));
    [[0, H / 2 + .1, W + .3, .1], [0, -H / 2 - .1, W + .3, .1]].forEach(([x, y, w, h]) => caixaP.add(peca(caixa(w, h, .62, .04), mat(est.ouro, .3, .85), x, y, -.3)));
    for (let l = 0; l < LI; l++) for (let c = 0; c < CO; c++) {
      const g = new THREE.Group(); g.position.set((c - (CO - 1) / 2) * (cw + gx), ((LI - 1) / 2 - l) * (ch + gy), 0); caixaP.add(g);
      const m = () => { const o = new THREE.Mesh(gM); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
      const cima = m(), baixo = m(); cima.position.y = ch / 4; baixo.position.y = -ch / 4;
      const eixo = new THREE.Group(); g.add(eixo); const fr = new THREE.Mesh(gM), tr = new THREE.Mesh(gM); fr.position.set(0, ch / 4, .012); tr.position.set(0, ch / 4, .008); tr.rotation.set(Math.PI, 0, 0); fr.castShadow = true; eixo.add(fr, tr);
      const de = meio((d.antes || [])[l])[c], para = meio(linhas[l])[c], n = de === para && para === ' ' ? 0 : 5 + Math.floor(acaso(l * 31 + c) * 6);
      const seq = [de]; for (let i = 1; i < n; i++) seq.push(AB[1 + Math.floor(acaso(l * 97 + c * 13 + i) * (AB.length - 1))]); if (n) seq.push(para);
      cel.push({ l, c, cima, baixo, eixo, fr, tr, seq, ini: .55 + l * .2 + c * .045 });
    }
    cena.add(chao(escurecer(est.fundo, .5), .35, -H / 2 - 1.5));
    const lz = new THREE.SpotLight(est.ouro, 90, 30, .7, .8, 1.6); lz.position.set(-6, 5, 7); cena.add(lz);
    const PASSO = .085;
    return { cena, cam, draw(t, dur) {
      for (const k of cel) {
        const cor = k.l === (d.destaque ?? -1) ? est.ouro : '#f4f1e8', u = (t - k.ini) / PASSO, n = k.seq.length - 1, i = lim(Math.floor(u), 0, n), f = u <= 0 || i >= n ? 0 : u - Math.floor(u);
        const at = k.seq[i], pr = k.seq[Math.min(n, i + 1)];
        k.cima.material = metade(f ? pr : at, true, cor); k.baixo.material = metade(at, false, cor);
        k.eixo.visible = f > 0; if (f) { k.fr.material = metade(at, true, cor); k.tr.material = metade(pr, false, cor); k.eixo.rotation.x = f * f * Math.PI * .995; }
      }
      const z = suave(p(0, dur, t)); caixaP.rotation.y = mix(-.42, .12, z); caixaP.rotation.x = -.05;
      cam.position.set(0, mix(.2, .5, z), mix(17.4, 15.6, z)); cam.lookAt(0, 0, 0);
    } };
  };

  // ================================================== 2. DOMINÓ (uma coisa derruba a outra até chegar em alguém)
  // d.etiquetas ["IMPOSTO","FRETE",…] (vão nas peças da frente) · d.fim (texto da peça grande)
  CENAS.domino = (est, d) => {
    const { cena, cam } = palco(est, { fundo: est.fundo, neblina: [18, 44], luz: 3, zoom: .66, desce: 150 });
    cena.add(chao(est.piso || escurecer(est.fundo, 1.6), .32));
    const N = 10, h = 2, w = 1.7, e = .3, s = 1.02, et = d.etiquetas || [];
    const caminho = i => { const z = -i * s; return { x: Math.sin(i * .36) * 1.15 * (i / N), z }; };   // i = 0 é a mais perto da peça final
    const pe = [], geo = caixa(w, h, e, .09); geo.translate(0, h / 2, -e / 2);   // gira na quina da frente
    for (let i = 0; i < N; i++) {
      const a = caminho(i), b = caminho(i + 1), g = new THREE.Group(); g.position.set(a.x, 0, a.z); g.rotation.y = Math.atan2(a.x - b.x, a.z - b.z);
      const eixo = new THREE.Group(); g.add(eixo); const claro = i % 2 === 0;
      eixo.add(peca(geo, mat(claro ? est.ouro : est.peca2 || '#1b1b1d', .3, .05)));
      const txt = et[et.length - 1 - i]; if (txt) { const q = adesivo(txt, w * .92, .6, claro ? est.escuro || '#111' : est.sobre_peca2 || est.ouro, est.fonte_titulo); q.position.set(0, h * .79, .012); eixo.add(q); }
      cena.add(g); pe.push(eixo);
    }
    const fim = new THREE.Group(); fim.position.set(0, 0, 1.75); const gF = caixa(3.1, 2.5, .55, .14); gF.translate(0, 1.25, 0); fim.add(peca(gF, mat(est.lacre, .35, .05)));
    const q = adesivo(d.fim || 'VOCÊ', 2.9, 1.7, est.sobre_lacre || '#fff', est.fonte_titulo); q.position.set(0, 1.25, .285); fim.add(q); cena.add(fim);
    // queda: cada peça começa quando a de trás encosta nela; nenhuma atravessa a da frente (conta feita quadro a quadro)
    const T0 = .7, contato = Math.asin((s - e) / h), Tq = .5, dt = Tq * Math.pow(contato / (Math.PI / 2), 1 / 2.2), tFim = T0 + N * dt + .02;
    const ang = new Array(N);
    return { cena, cam, draw(t, dur) {
      for (let i = 0; i < N; i++) {                                        // da frente para trás
        const ord = N - 1 - i; let a = Math.pow(p(0, Tq, t - T0 - ord * dt), 2.2) * Math.PI / 2;
        const S = i === 0 ? { s: 1.48, a: 0, e: 0 } : { s, a: ang[i - 1], e };   // i = 0 encosta na peça final, que fica em pé
        const bx = S.s - S.e * Math.cos(S.a), by = S.e * Math.sin(S.a), passa = x => (h * Math.sin(x) - bx) * Math.cos(S.a) - (h * Math.cos(x) - by) * Math.sin(S.a) > 0;
        if (passa(a)) { let lo = 0, hi = a; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; passa(m) ? hi = m : lo = m; } a = lo; }
        ang[i] = a; pe[i].rotation.x = a;
      }
      const b = t - tFim; fim.rotation.x = b > 0 ? Math.exp(-b * 2.6) * Math.sin(b * 11) * .13 : 0; fim.position.z = 1.75 + (b > 0 ? sai(p(0, .4, b)) * .14 : 0);
      const treme = b > 0 ? Math.exp(-b * 7) * .09 : 0, z = suave(p(.3, tFim, t));
      cam.position.set(mix(4.6, 3.4, z) + Math.sin(b * 60) * treme, mix(10.6, 7.4, z) + Math.cos(b * 53) * treme, mix(9.6, 11.8, z) - p(tFim, dur, t) * .9);
      cam.lookAt(mix(-.55, .1, z), mix(.4, .8, z), mix(-1.9, -.6, z));
    } };
  };

  // ================================================== 3. PLACAR de estádio (painel de LED e refletores)
  // d.linha1 · d.casa, d.fora (siglas) · d.gols [[tempo, casa, fora], …] · d.linha3
  CENAS.placar = (est, d) => {
    const { cena, cam } = palco(est, { fundo: escurecer(est.fundo, .55), neblina: [20, 60], luz: 1.1, reflexo: .3, zoom: .64, desce: 115 });
    // gramado com faixas e linhas de cal
    const gr = tela(1024, 1024, g => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#1f7a37' : '#196a2e'; g.fillRect(0, i * 64, 1024, 64); } for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(${acaso(i) > .5 ? '255,255,255' : '0,0,0'},.05)`; g.fillRect(acaso(i + 5) * 1024, acaso(i + 9) * 1024, 2, 5); }
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 7; g.beginPath(); g.arc(512, 512, 170, 0, 7); g.moveTo(0, 512); g.lineTo(1024, 512); g.stroke(); });
    const cp = peca(new THREE.PlaneGeometry(40, 40), mat('#fff', .95, 0, { map: gr })); cp.rotation.x = -Math.PI / 2; cp.position.set(0, -3.6, 0); cena.add(cp);
    // arquibancada: milhares de pontinhos que piscam (celulares)
    const arq = new THREE.Group(); for (let i = 0; i < 9; i++) arq.add(peca(new THREE.BoxGeometry(70, .9, 1.4), mat(escurecer(est.fundo, i % 2 ? .9 : .6), .9), 0, -2.6 + i * .85, -13 - i * 1.4)); cena.add(arq);
    const luzinhas = []; for (let i = 0; i < 110; i++) { const f = Math.floor(acaso(i) * 9), b = brilho('#ffffff', .35); b.position.set((acaso(i + 40) - .5) * 26, -2 + f * .85, -12.2 - f * 1.4); cena.add(b); luzinhas.push(b); }
    // refletores
    [-1, 1].forEach(l => { const g = new THREE.Group(); g.position.set(l * 5.1, 6.6, -9); for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const b = brilho('#fff6d8', 1.5, .95); b.position.set((x - 1) * .62, (y - 1) * .62, .3); g.add(b); } g.add(brilho('#dfffe6', 9, .32)); g.add(peca(caixa(2.1, 2.1, .3, .08), mat('#22262a', .5, .6))); cena.add(g);
      const s = new THREE.SpotLight('#f4ffe9', 420, 40, .55, .8, 1.7); s.position.set(l * 7, 9, 2); s.target.position.set(-l * 1, -3.6, 0); cena.add(s, s.target); });
    // painel de LED: o texto é desenhado pequeno e cada ponto vira uma lâmpada
    const PX = 88, PY = 74, LAMP = 12, mini = document.createElement('canvas'); mini.width = PX; mini.height = PY; const mg = mini.getContext('2d', { willReadFrequently: true });
    const led = tela(PX * LAMP, PY * LAMP, () => { }); const W = 7, H = W * PY / PX;
    const pn = new THREE.Group(); pn.add(peca(caixa(W + .5, H + .5, .6, .15), mat('#111417', .4, .7), 0, 0, -.33)); const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: led, toneMapped: false })); pn.add(face);
    [-1, 1].forEach(l => pn.add(peca(new THREE.CylinderGeometry(.13, .13, 5), mat('#30363b', .4, .8), l * 2.6, -H / 2 - 2.4, -.4))); pn.position.y = .75; cena.add(pn);
    const clarao = brilho(est.ouro, 15, .2); clarao.position.set(0, .75, -1.5); cena.add(clarao);
    // bola (gomos desenhados, sem marca)
    const bola = peca(new THREE.SphereGeometry(.8, 48, 32), mat('#fff', .35, 0, { map: tela(1024, 512, g => { g.fillStyle = '#f5f5f2'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#17191c'; for (let l = 0; l < 4; l++) for (let c = 0; c < (l === 0 || l === 3 ? 3 : 6); c++) { const n = l === 0 || l === 3 ? 3 : 6, x = (c + (l % 2) * .5 + .25) / n * 1024, y = 64 + l * 128, k = 1 / Math.max(.35, Math.sin(y / 512 * Math.PI)); g.beginPath(); for (let i = 0; i < 5; i++) g.lineTo(x + Math.sin(i * 1.2566) * 42 * k, y - Math.cos(i * 1.2566) * 42); g.fill(); } }) })); cena.add(bola);
    let ult = '';
    const fTx = (s, y, tam, cor, x = PX / 2, larg = PX - 4) => { escrever(mg, s, x, y, larg, tam, cor, est.fonte_painel || est.fonte_titulo, 800); };
    return { cena, cam, draw(t, dur) {
      const gols = d.gols || [[0, 0, 0]]; let at = gols[0], des = 9; gols.forEach(g => { if (t >= g[0]) { at = g; des = t - g[0]; } });
      const festa = at !== gols[0] && des < 1.1, pisca = festa && Math.floor(des * 9) % 2 === 0, chave = [at, pisca, festa].join();
      if (chave !== ult) { ult = chave; mg.fillStyle = '#000'; mg.fillRect(0, 0, PX, PY);
        if (pisca) { mg.fillStyle = est.lacre; mg.fillRect(0, 0, PX, PY); }
        fTx(d.linha1 || '', 9, 13, est.ouro); fTx(d.casa || 'CASA', 25, 12, '#fff', 21, 38); fTx(d.fora || 'FORA', 25, 12, '#fff', 67, 38);
        fTx(String(at[1]), 46, 34, '#fff', 21, 38); fTx(String(at[2]), 46, 34, '#fff', 67, 38); fTx('x', 45, 13, est.ouro, 44, 12); fTx(festa ? 'GOOOL!' : d.linha3 || '', 67, 12, festa ? '#fff' : est.ouro);
        const im = mg.getImageData(0, 0, PX, PY).data, g = led.userData.g; g.fillStyle = '#050607'; g.fillRect(0, 0, PX * LAMP, PY * LAMP);
        for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) { const i = (y * PX + x) * 4, on = im[i] + im[i + 1] + im[i + 2] > 90; g.fillStyle = on ? `rgb(${im[i]},${im[i + 1]},${im[i + 2]})` : '#14181a'; g.beginPath(); g.arc((x + .5) * LAMP, (y + .5) * LAMP, on ? LAMP * .46 : LAMP * .3, 0, 7); g.fill(); } led.needsUpdate = true; }
      luzinhas.forEach((b, i) => { b.material.opacity = Math.pow(Math.max(0, Math.sin(t * (1.5 + acaso(i) * 3) + i * 7)), 8) * (festa ? 1 : .7); }); clarao.material.opacity = festa ? .5 : .2;
      const u = t * 1.05, q = u % 1, alt = 1.05 * 4 * q * (1 - q); bola.position.set(mix(-2.3, 1.9, p(0, dur, t)), -2.8 + alt, 3.4); bola.scale.set(1, 1 - Math.max(0, .12 - alt) * .9, 1); bola.rotation.set(t * 2.4, t * .8, -t * 2);
      const z = suave(p(0, dur, t)); cam.position.set(mix(-3.4, 1.6, z), mix(-1.8, -.6, z), mix(17.5, 16, z)); cam.lookAt(0, .15, 0);
    } };
  };

  // ================================================== 4. BALANÇA (por padrão os dois lados têm o mesmo peso e ela termina equilibrada: regra do E Você?)
  // d.lado_a, d.lado_b (rótulos) · d.pesos: blocos de cada lado (3) ou [a, b] para pender de propósito
  CENAS.balanca = (est, d) => {
    const { cena, cam } = palco(est, { fundo: est.fundo, neblina: [20, 46], luz: 2.8, reflexo: .7, zoom: .56, desce: 75 });
    cena.add(chao(est.piso || escurecer(est.fundo, 1.5), .4)); const met = mat(est.metal || '#e9dcc3', .22, .9), PS = Array.isArray(d.pesos) ? d.pesos : [d.pesos || 3, d.pesos || 3];
    cena.add(peca(new THREE.CylinderGeometry(1.25, 1.5, .35, 64), met, 0, .175)); cena.add(peca(new THREE.CylinderGeometry(.13, .2, 5.3, 32), met, 0, 2.9)); cena.add(peca(new THREE.SphereGeometry(.32, 32, 24), mat(est.texto_claro || '#fff', .15, .6), 0, 5.65));
    const viga = new THREE.Group(); viga.position.y = 5.35; cena.add(viga); viga.add(peca(caixa(5.3, .2, .22, .09), met));
    const lados = [-1, 1].map((l, k) => { const cor = k ? est.ouro : est.lado_a || est.lacre, g = new THREE.Group(); cena.add(g);
      const fio = mat(est.metal || '#e9dcc3', .3, .9); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5, de = V(0, 0, 0), ate = V(Math.cos(a) * 1.15, -2.3, Math.sin(a) * 1.15), dir = ate.clone().sub(de), c = peca(new THREE.CylinderGeometry(.022, .022, dir.length()), fio); c.position.copy(de.clone().add(ate).multiplyScalar(.5)); c.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize()); g.add(c); }
      const pr = peca(new THREE.CylinderGeometry(1.3, 1.05, .22, 64), mat(cor, .35, .15), 0, -2.4); g.add(pr);
      const bl = []; for (let i = 0; i < PS[k]; i++) { const b = peca(caixa(1.25 - i * .12, .52, 1.05 - i * .1, .1), mat(cor, .4, .02)); g.add(b); bl.push(b); }
      const rot = (k ? d.lado_b : d.lado_a) || (k ? 'NÃO' : 'SIM'); const pl = new THREE.Group(), tx = adesivo(rot, 2.2, .8, k ? est.escuro || '#1E1035' : est.sobre_lado_a || '#fff', est.fonte_titulo); tx.position.z = .09; pl.add(peca(caixa(2.35, .8, .15, .2), mat(cor, .45)), tx); pl.position.set(0, -3.05, 1.25); g.add(pl);
      return { l, g, bl }; });
    // cada bloco que cai empurra o prato; a soma das molas dá a inclinação, que volta a zero quando os lados se igualam
    const cai = (k, i) => .35 + (i * 2 + k) * .5, bate = .3, tilt = t => { let a = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < PS[k]; i++) { const x = t - cai(k, i) - bate; if (x > 0) a += (k ? -1 : 1) * .13 * (1 - Math.exp(-x * 3.2) * Math.cos(x * 7)); } return lim(a, -.34, .34); };
    return { cena, cam, draw(t, dur) {
      const a = tilt(t); viga.rotation.z = a;
      lados.forEach(({ l, g, bl }, k) => { g.position.set(l * 2.55 * Math.cos(a), 5.35 + l * 2.55 * Math.sin(a) - .05, 0); g.rotation.z = Math.sin(t * 5) * a * .12;
        bl.forEach((b, i) => { const x = p(cai(k, i), cai(k, i) + bate, t); b.visible = t >= cai(k, i); b.position.y = -2.02 + i * .53 + (1 - x * x) * 5; b.rotation.y = (acaso(i + k * 9) - .5) * .5; }); });
      const z = suave(p(0, dur, t)); cam.position.set(mix(-4.4, 2.2, z), mix(5.4, 4.2, z), mix(14.6, 14.2, z)); cam.lookAt(0, 3.15, 0);
    } };
  };

  // ================================================== 5. MERGULHO (a câmera desce e o marcador conta a profundidade)
  // d.numero (número final) · d.unidade · d.imagem (mascote, opcional: src já pronto)
  CENAS.mergulho = (est, d) => {
    const { cena, cam } = palco(est, { fundo: est.ouro, neblina: [5, 24], luz: 2, reflexo: .45, fov: 46 });
    const raso = new THREE.Color(est.agua || est.fundo), fundoC = new THREE.Color(est.abismo || est.escuro || '#1B1446'), corAg = new THREE.Color(), PROF = 26;
    const raios = []; for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1 + acaso(i) * 1.3, 26), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, color: '#fff', map: tela(64, 256, g => { const a = g.createLinearGradient(0, 0, 0, 256); a.addColorStop(0, 'rgba(255,255,255,.8)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 64, 256); g.globalCompositeOperation = 'destination-in'; const b = g.createLinearGradient(0, 0, 64, 0); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(.5, '#000'); b.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = b; g.fillRect(0, 0, 64, 256); }) })); m.position.set((i - 3) * 1.9, -5, -5 - acaso(i + 3) * 3); m.rotation.z = -.22; cena.add(m); raios.push(m); }
    const peixe = cor => { const g = new THREE.Group(), m = mat(cor, .55), c = peca(new THREE.SphereGeometry(.5, 24, 16), m); c.scale.set(1.25, .78, .42); g.add(c); const r = peca(new THREE.ConeGeometry(.42, .6, 4), m, -.82, 0, 0); r.rotation.z = -Math.PI / 2; r.scale.z = .3; g.add(r); g.userData.rabo = r; const n = peca(new THREE.ConeGeometry(.24, .4, 4), m, -.05, .46, 0); n.scale.z = .3; g.add(n); [-1, 1].forEach(l => { g.add(peca(new THREE.SphereGeometry(.13, 16, 12), mat('#fff', .2), .36, .1, l * .17)); g.add(peca(new THREE.SphereGeometry(.07, 12, 8), mat('#111', .1), .43, .1, l * .25)); }); return g; };
    const px = []; for (let i = 0; i < 22; i++) { const f = peixe([est.lacre, est.peca2 || '#FFCB3D', '#ffffff', est.ouro][i % 4]), k = .55 + acaso(i) * .8; f.scale.setScalar(k); f.userData.y = -1 - i / 22 * (PROF * .72) ; f.userData.z = -1 - acaso(i + 8) * 5; cena.add(f); px.push(f); }
    // no escuro só se vê quem brilha: águas-vivas
    const ag = []; for (let i = 0; i < 9; i++) { const g = new THREE.Group(), cor = i % 2 ? est.lacre : '#7ff5ff', c = new THREE.Mesh(new THREE.SphereGeometry(.6, 28, 16, 0, 7, 0, 1.7), mat(cor, .3, 0, { emissive: cor, emissiveIntensity: .9, transparent: true, opacity: .75, side: THREE.DoubleSide, fog: false })); g.add(c); const fios = []; for (let j = 0; j < 7; j++) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.025, .008, 1.5), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: .6 })); const a = j * .9; f.position.set(Math.cos(a) * .32, -.75, Math.sin(a) * .32); g.add(f); fios.push(f); } const b = brilho(cor, 3.6, .4); g.add(b); g.position.set((acaso(i + 2) - .5) * 6.4, -PROF * .74 - acaso(i + 20) * 9, -1 - acaso(i + 5) * 5); g.userData = { c, y0: g.position.y, i }; cena.add(g); ag.push(g); }
    const texBolha = tela(128, 128, g => { g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.75)'; g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.stroke(); g.lineWidth = 9; g.lineCap = 'round'; g.strokeStyle = '#fff'; g.beginPath(); g.arc(64, 64, 40, 3.5, 4.5); g.stroke(); });
    const bol = []; for (let i = 0; i < 46; i++) { const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBolha, transparent: true, opacity: .8, depthWrite: false })); b.scale.setScalar(.12 + acaso(i) * .34); cena.add(b); bol.push(b); }
    const neve = poeira(160, '#dffcff', .09, [9, 14, 8], .6); cena.add(neve);
    let mas = null; if (d.imagem) { const im = document.getElementById(d.imagem); const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; mas = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, fog: false, toneMapped: false })); mas.userData.prop = im.naturalWidth / im.naturalHeight; cena.add(mas); }
    return { cena, cam, hud: t => p(.45, Math.max(2.6, d.chega || 3.2), t), draw(t, dur) {
      const k = suave(p(.45, d.chega || 3.2, t)), y = -k * PROF; corAg.copy(raso).lerp(fundoC, Math.pow(k, .8)); cena.background = corAg; cena.fog.color.copy(corAg); cena.environmentIntensity = mix(.7, .12, k);
      cam.position.set(Math.sin(t * .8) * .25, y + .3, 9); cam.lookAt(0, y - .3, 0); cam.rotation.z += Math.sin(t * .9) * .012;
      raios.forEach((r, i) => { r.position.y = y * .75 - 1; r.material.opacity = (.16 + .1 * Math.sin(t * 1.3 + i * 2)) * (1 - k); });
      px.forEach((f, i) => { const s = i % 2 ? 1 : -1, x = ((acaso(i + 60) * 14 + t * (1 + acaso(i) * 1.1)) % 14) - 7; f.position.set(x * s, f.userData.y + Math.sin(t * 2 + i) * .14, f.userData.z); f.rotation.y = s > 0 ? 0 : Math.PI; f.userData.rabo.rotation.y = Math.sin(t * 13 + i) * .5; });
      ag.forEach(g => { const q = Math.sin(t * 2.6 + g.userData.i * 1.4); g.position.y = g.userData.y0 + q * .16 + t * .1; g.userData.c.scale.set(1 + q * .09, .85 - q * .12, 1 + q * .09); g.rotation.z = Math.sin(t + g.userData.i) * .15; });
      bol.forEach((b, i) => { b.position.set((acaso(i + 9) - .5) * 7 + Math.sin(t * 3 + i) * .1, y - 7 + ((acaso(i + 4) * 14 + t * (1.2 + acaso(i) * 1.6)) % 14), 1 - acaso(i + 7) * 5); });
      neve.position.y = y; neve.userData.mover(t, .3); neve.material.opacity = .15 + k * .5;
      if (mas) { const e = mola(p(.05, .9, t)); mas.scale.set(2.5 * mas.userData.prop, 2.5, 1); mas.position.set(mix(1.15, .95, e) + Math.sin(t * 1.4) * .1, y - 1.75 + Math.sin(t * 2.2) * .13, 2.2); mas.material.rotation = Math.sin(t * 1.7) * .07; }
    } };
  };

  // ================================================== 7. ASTROLÁBIO (anéis girando e o ano que rola até a data)
  // d.de, d.ano (anos de 4 dígitos)
  CENAS.astrolabio = (est, d) => {
    const { cena, cam } = palco(est, { fundo: est.fundo, neblina: null, luz: 2.6, reflexo: .8, zoom: .6, desce: 185 }); const ouro = mat(est.ouro, .24, .95), velho = mat(escurecer(est.ouro, .55), .4, .9);
    const halo = brilho(est.ouro, 15, .2); halo.position.z = -5; cena.add(halo); const po = poeira(220, est.ouro, .1, [13, 20, 9], .65); cena.add(po);
    const an = [3.35, 2.95, 2.55].map((r, k) => { const g = new THREE.Group(); const t = peca(new THREE.TorusGeometry(r, .085, 18, 140), k % 2 ? velho : ouro); g.add(t); const n = [72, 36, 24][k], m = new THREE.InstancedMesh(new THREE.BoxGeometry(.035, .16, .2), ouro, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; q.setFromAxisAngle(V(0, 0, 1), a - Math.PI / 2); M.compose(V(Math.cos(a) * r, Math.sin(a) * r, 0), q, V(1, i % (n / 12) ? 1 : 1.9, 1)); m.setMatrixAt(i, M); } m.castShadow = true; g.add(m); for (let i = 0; i < 2 + k; i++) { const a = i / (2 + k) * 6.283; g.add(peca(new THREE.SphereGeometry(.17, 28, 20), i ? velho : mat(est.lacre, .25, .3), Math.cos(a) * r, Math.sin(a) * r, 0)); } cena.add(g); return g; });
    // quatro tambores com os algarismos de 0 a 9
    const raio = 1.12, larg = 1.02, dig = tela(256, 2560, (g, W, H) => { g.fillStyle = est.tambor || '#efe2c2'; g.fillRect(0, 0, W, H); for (let i = 0; i < 10; i++) { const y = H - (i + .5) * 256; escrever(g, String(i), W / 2, y, 210, 236, est.escuro || '#2B2118', est.fonte_titulo, 900); g.fillStyle = 'rgba(60,40,10,.35)'; g.fillRect(0, y + 126, W, 3); } });
    dig.wrapT = THREE.RepeatWrapping; const tb = [0, 1, 2, 3].map(i => { const tx = dig.clone(); tx.needsUpdate = true; tx.wrapS = THREE.RepeatWrapping; tx.rotation = 0; const g = new THREE.CylinderGeometry(raio, raio, larg, 80, 1, true), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) { const u = uv.getX(k), v = uv.getY(k); uv.setXY(k, 1 - v, u); } const m = peca(g, mat('#fff', .55, 0, { map: tx })); m.rotation.z = Math.PI / 2; const c = new THREE.Group(); c.add(m); c.position.x = (i - 1.5) * (larg + .07); cena.add(c); return c; });
    [-1, 1].forEach(l => { const t = peca(new THREE.CylinderGeometry(raio + .1, raio + .1, .16, 64), ouro, l * (2 * larg + .2), 0, 0); t.rotation.z = Math.PI / 2; cena.add(t); });
    // moldura da janela que deixa ver só uma linha de algarismos
    [-1, 1].forEach(l => cena.add(peca(caixa(4.65, .13, .2, .05), ouro, 0, l * .43, raio + .03))); const de = String(d.de || d.ano), ate = String(d.ano), CH = d.chega || 2.6;
    return { cena, cam, draw(t, dur) {
      tb.forEach((c, i) => { const a = +de[i], b = +ate[i], dist = ((b - a + 10) % 10) + (de === ate ? 0 : 10 * (i === 0 ? 0 : i)), k = p(.3, CH - (3 - i) * .22, t), e = k >= 1 ? 1 : 1 - Math.pow(1 - k, 3.2), n = a + dist * e; c.rotation.x = est.__giro(n); });
      const v = 1 + 2.2 * (1 - sai(p(.3, CH, t))); const r = 1 - sai(p(0, CH + .4, t)), o = Math.sin(t * 1.1) * .07; /* os anéis pousam sem tapar o ano */ an[0].rotation.set(.2 + o, .3 - r * 2.6 + o, t * .25); an[1].rotation.set(1.2 - r * 1.5 + o, .16, -t * .35); an[2].rotation.set(-1.12 + r * 2.1 - o, -.16 + r, t * .4); halo.material.opacity = .16 + .3 * Math.exp(-Math.pow((t - CH) * 3, 2)); po.userData.mover(t, .22);
      const z = suave(p(0, dur, t)); cam.position.set(mix(-2.6, .9, z), mix(1.6, .3, z), mix(15.5, 13.6, z)); cam.lookAt(0, 0, 0);
    } };
  };

  // ------------------------------------------------ porta de entrada: monta a cena e devolve desenhar(t)
  function criar(tipo, canvas, est, d, dur) {
    est = Object.assign({ __giro: n => (n + .5) / 10 * Math.PI * 2 }, est);
    const c = CENAS[tipo](est, d), g = canvas.getContext('2d');
    return t => { c.draw(t, dur); R.render(c.cena, c.cam); g.drawImage(R.domElement, 0, 0, canvas.width, canvas.height); };
  }
  return { criar, tipos: Object.keys(CENAS), CENAS };
})();
