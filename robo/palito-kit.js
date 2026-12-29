// 🕺 Bonecos de palito (28/12/2026, pedido do Igor). Roda na página, DEPOIS de palco-polvo.js e palco-kit.js: o palco desenha o papel,
// os objetos e o polvo; aqui entram só os bonecos. Nasceu do protótipo do Jararaca (experimentos/prototipo-palito, 11/12/2026).
// Regra de ouro do palco: tudo é conta do instante t (nada de sorteio nem memória), então o render sai sempre igual.
(() => {
const N = '#1B1446', CHAO = 1000, S0 = 1.2;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, rad = g => g * Math.PI / 180;
const ei = k => k * k * (3 - 2 * k), p = (a, b, t) => lim((t - a) / (b - a || 1e-6)), mola = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.exp(-6.5 * k) * Math.cos(k * 11);
const ac = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// fundos de papel quadriculado, claros: traço preto aparece sempre. palito.js troca a cor a cada cena
const papel = (a, b, risco, c1, c2) => ({ ceu: [a, b], longe: 'grade', cl: [risco, risco], chao: [c1, c2], enf: '' });
Object.assign(window.PALCO.CEN, {
  papel: papel('#FBF7EC', '#F3ECD9', '#D3DEE0', '#EADFC4', '#D8C69C'), papel_azul: papel('#E9F5FA', '#D3E9F2', '#B4D5E3', '#B5D8E5', '#8BBCCE'),
  papel_amarelo: papel('#FFF5D2', '#FFEAB0', '#F2D585', '#FFDB7D', '#EDBB4B'), papel_rosa: papel('#FFEDEB', '#FFDAD8', '#F5BDBD', '#FBBFBE', '#EC9696'),
  papel_verde: papel('#EAF7E9', '#D3EED6', '#B2DBB8', '#B0DDB8', '#83C191'),
});

// ------------------------------------------------------------------ poses
// ângulos em graus: 0 = para baixo, positivo = para fora. la/ra = braço esquerdo/direito (1 = braço, 2 = antebraço), ll/rl = pernas.
// y = altura do pulo · lean = inclinação do tronco · rot = corpo inteiro deitando
const BASE = { y: 0, lean: 0, rot: 0, la1: 18, la2: 8, ra1: 18, ra2: 8, ll1: 9, ll2: 0, rl1: 9, rl2: 0 };
const passos = (q, d, v, a) => { const s = Math.sin(q * v), m = { y: Math.abs(Math.cos(q * v)) * 9, lean: d * a / 4, ll1: a * s, rl1: a * s, la1: -a * s, ra1: -a * s }; m[d > 0 ? 'll2' : 'rl2'] = 24 * Math.abs(s); m[d > 0 ? 'rl2' : 'll2'] = -14 * Math.abs(s); return m; };
// estica os braços para o lado d (o braço de trás cruza o corpo)
const frente = (d, a) => (d > 0 ? { ra1: a, ra2: 0, la1: -a + 8, la2: 0 } : { la1: a, la2: 0, ra1: -a + 8, ra2: 0 });
const lado = (d, m1, m2) => (d > 0 ? { ra1: m1, ra2: m2 } : { la1: m1, la2: m2 });
// cada ação: (q = segundos desde que começou, d = lado para onde olha) → o que muda na pose
const ACOES = {
  parado: () => ({}),
  anda: (q, d) => passos(q, d, 9, 24), corre: (q, d) => Object.assign(passos(q, d, 15, 38), { la2: 55, ra2: 55 }),
  empurra: (q, d) => Object.assign(passos(q, d, 8, 26), frente(d, 88), { lean: d * 15 }),
  puxa: (q, d) => Object.assign(passos(q, d, 8, 22), frente(d, 80), { lean: -d * 14 }),
  abraca: (q, d) => Object.assign(frente(d, 78 + Math.sin(q * 3) * 5), { lean: d * 6 }),
  aponta: (q, d) => Object.assign(lado(d, 98 + Math.sin(q * 5) * 5, 0), { lean: d * 4 }),
  pensa: (q, d) => Object.assign(lado(d, 55, 150 + Math.sin(q * 2.5) * 5), lado(-d, 32, -70), { lean: -d * 4 }),
  coca: (q, d) => Object.assign(lado(d, 112, 118 + Math.sin(q * 17) * 13), { lean: -d * 3 }),
  boceja: (q, d) => { const k = Math.sin(lim(q / 1.7) * Math.PI); return Object.assign(lado(d, 74, 138), lado(-d, mix(18, 150, k), 10), { lean: -d * 9 * k, y: 5 * k }); },
  explica: q => ({ ra1: 48 + Math.sin(q * 4) * 16, ra2: 62 + Math.sin(q * 5) * 20, la1: 40 + Math.sin(q * 3.6 + 2) * 14, la2: 52 + Math.sin(q * 4.6 + 1) * 18, lean: Math.sin(q * 2) * 2 }),
  da_de_ombros: q => ({ la1: 42, la2: 68, ra1: 42, ra2: 68, y: 7 * Math.abs(Math.sin(q * 3.4)) }),
  acena: (q, d) => lado(d, 112, 38 + Math.sin(q * 11) * 24),
  comemora: q => ({ la1: 128, la2: 22, ra1: 128, ra2: 22, ll1: 18, rl1: 18, y: Math.abs(Math.sin(q * 6)) * 48 * Math.exp(-q * .35) }),
  pula: q => ({ y: Math.abs(Math.sin(q * 5)) * 62 * (q < 1.88 ? 1 : 0), la1: 95, ra1: 95, ll1: 22, rl1: 22 }),
  susto: q => ({ la1: 128 + Math.sin(q * 38) * 4, la2: 25, ra1: 128 - Math.sin(q * 38) * 4, ra2: 25, ll1: 22, rl1: 22, y: Math.sin(lim(q / .34) * Math.PI) * 62 }),
  segura: q => ({ la1: 122, la2: 48, ra1: 122, ra2: 48, ll1: 14, rl1: 14, y: Math.abs(Math.sin(q * 3)) * 5 }),
  cai: (q, d) => { const z = lim(q / .5); return { rot: d * (88 * z * z - (q > .5 ? Math.exp(-(q - .5) * 7) * Math.abs(Math.sin((q - .5) * 15)) * 15 : 0)), la1: 95, ra1: 95, ll1: 20, rl1: 20 }; },
  dorme: (q, d) => ({ rot: d * 88 * ei(lim(q / .8)), la1: 12, ra1: 12, ll1: 4, rl1: 4 }),
  triste: q => ({ lean: 9, la1: 4, ra1: 4, y: -2 - Math.sin(q * 1.6) * 2 }),
};
// cara que a ação já traz, se a receita não pediu outra
const CARA_DA_ACAO = { susto: 'susto', cai: 'susto', boceja: 'bocejo', dorme: 'dormindo', comemora: 'feliz', pensa: 'pensativo', coca: 'pensativo', triste: 'triste' };

// onde o boneco está, que pose faz e que cara tem no instante t
function estado(b, t) {
  const s = t - b.em; if (s < 0) return null;
  let x = b.x * 10.8, d = b.x < 50 ? 1 : -1, pose = Object.assign({}, BASE), cara = b.cara, zoom = 1, acao = 'parado', q = s;
  pose.la1 += Math.sin(t * 1.9 + b.n) * 3; pose.ra1 += Math.sin(t * 1.7 + b.n) * 3; pose.lean += Math.sin(t * 1.3 + b.n * 2) * 1.2;
  if (b.entra === 'esquerda' || b.entra === 'direita') { const e = b.entra === 'esquerda' ? 1 : -1, k = p(0, .8, s); x -= e * (1 - k) * 900; if (k < 1) { d = e; Object.assign(pose, passos(s, e, 15, 34)); } }
  else if (b.entra === 'cai') { const k = p(0, .36, s); pose.y += (1 - k * k) * 1000; if (k < 1) pose.la1 = pose.ra1 = 150; else { const m = Math.exp(-(s - .36) * 7); pose.ll1 += 26 * m; pose.rl1 += 26 * m; pose.y -= 10 * m; } }
  else if (b.entra === 'pula') zoom = mola(p(0, .5, s));
  for (const a of b.acoes) {
    const u = t - a.em; if (u <= 0) break;
    if (a.para_x != null) { d = a.para_x * 10.8 >= x ? 1 : -1; if (a.faz === 'puxa') d = -d; const k = p(0, a.dura, u); x = mix(x, a.para_x * 10.8, a.faz === 'corre' ? k : ei(k)); }
    else if (a.lado) d = a.lado;   // cai ou deita para o lado que tem espaço (palito.js escolhe)
    else if (a.alvo_x != null) d = a.alvo_x * 10.8 >= x ? 1 : -1;
    const chegou = a.para_x != null && u > a.dura, novo = Object.assign({}, BASE, ACOES[chegou ? 'parado' : a.faz](u, d)), k = ei(p(0, .24, chegou ? u - a.dura : u));
    for (const c in novo) pose[c] = mix(pose[c], novo[c], k);
    cara = a.cara || CARA_DA_ACAO[a.faz] || b.cara; acao = chegou ? 'parado' : a.faz; q = u;
  }
  return { x, d, pose, cara, zoom, acao, q };
}

// ------------------------------------------------------------------ desenho
const vet = (a, l) => [l * Math.sin(rad(a)), Math.cos(rad(a))];
function rosto(g, cara, d, t, n) {
  const pisca = (t * .31 + ac(n)) % 1 > .965, o = d * 6; g.fillStyle = N; g.strokeStyle = N; g.lineWidth = 6; g.lineCap = 'round';
  const olho = (x, r, ry) => { g.beginPath(); g.ellipse(x + o, -6, r, pisca ? 1.5 : ry || r, 0, 0, 7); g.fill(); }, risco = (...z) => { g.beginPath(); z.forEach(q => { g.moveTo(q[0] + o, q[1]); g.lineTo(q[2] + o, q[3]); }); g.stroke(); };
  const arco = (y, a) => { g.beginPath(); g.moveTo(-14 + o, y); g.quadraticCurveTo(o, y + a, 14 + o, y); g.stroke(); }, fechado = a => [-14, 14].forEach(x => { g.beginPath(); g.moveTo(x - 7 + o, -6); g.quadraticCurveTo(x + o, -6 + a, x + 7 + o, -6); g.stroke(); });
  switch (cara) {
    case 'feliz': olho(-13, 5.5); olho(13, 5.5); arco(10, 18); break;
    case 'rindo': fechado(-9); g.beginPath(); g.moveTo(-15 + o, 7); g.quadraticCurveTo(o, 37, 15 + o, 7); g.closePath(); g.fill(); break;
    case 'susto': olho(-13, 8.5); olho(13, 8.5); g.beginPath(); g.ellipse(o, 18, 8, 11, 0, 0, 7); g.fill(); break;
    case 'triste': olho(-13, 5.5); olho(13, 5.5); arco(20, -13); risco([-22, -16, -8, -22], [22, -16, 8, -22]); break;
    case 'bravo': olho(-13, 5.5); olho(13, 5.5); arco(18, -6); risco([-23, -24, -7, -16], [23, -24, 7, -16]); break;
    case 'pensativo': olho(-13, 5.5); olho(13, 5.5); risco([-8, 16, 10, 12], [-21, -21, -7, -23], [7, -18, 21, -18]); break;
    case 'bocejo': { const k = .55 + .45 * Math.sin(t * 2.6); fechado(7); g.beginPath(); g.ellipse(o, 15, 10 + 2 * k, 11 + 7 * k, 0, 0, 7); g.fill(); g.fillStyle = '#FF5A6E'; g.beginPath(); g.ellipse(o, 22 + 4 * k, 6, 5, 0, 0, 7); g.fill(); break; }
    case 'dormindo': fechado(7); arco(13, 5); break;
    default: olho(-13, 5.5); olho(13, 5.5); risco([-9, 14, 9, 14]);
  }
}
// acessórios, desenhados em volta da cabeça (centro 0,0, raio 40): é o que diferencia um boneco do outro
const poli = (g, cor, ...z) => { g.fillStyle = cor; g.strokeStyle = N; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); z.forEach(q => (q.length === 2 ? g.lineTo(q[0], q[1]) : g.quadraticCurveTo(...q))); g.closePath(); g.fill(); g.stroke(); };
const ATRAS = {
  cabelo_longo(g) { poli(g, '#8A5529', [-44, 34], [-62, -20, -34, -44], [0, -66, 34, -44], [62, -20, 44, 34], [30, 44, 24, 20], [-24, 20], [-30, 44, -44, 34]); },
};
const NA_FRENTE = {
  cabelo_longo(g) { poli(g, '#8A5529', [-38, -14], [-34, -50, 0, -46], [34, -50, 38, -14], [14, -34, -6, -28], [-24, -26, -38, -14]); },
  cabelo_curto(g) { poli(g, '#4A3026', [-41, -8], [-44, -54, 0, -54], [44, -54, 41, -8], [28, -30, 0, -28], [-28, -30, -41, -8]); },
  coroa(g) { poli(g, '#FFCB3D', [-34, -30], [-40, -76], [-18, -54], [0, -84], [18, -54], [40, -76], [34, -30]); },
  capacete(g) { poli(g, '#7E9A5B', [-50, -14], [-46, -64, 0, -64], [46, -64, 50, -14]); },
  capacete_obra(g) { poli(g, '#FFCB3D', [-54, -16], [-42, -18], [-40, -62, 0, -62], [40, -62, 42, -18], [54, -16]); },
  chapeu(g) { poli(g, '#C98B3A', [-62, -22], [-30, -32], [-26, -72], [0, -62, 26, -72], [30, -32], [62, -22], [0, -6, -62, -22]); },
  cartola(g) { poli(g, '#3A3444', [-52, -28], [-30, -32], [-30, -74], [30, -74], [30, -32], [52, -28]); },
  bone(g, d) { g.save(); g.scale(d, 1); poli(g, '#FF5A6E', [-41, -14], [-42, -58, 0, -56], [38, -54, 41, -18], [72, -14], [70, -6, 40, -8]); g.restore(); },
  oculos(g, d) { g.strokeStyle = N; g.lineWidth = 5; [-14, 14].forEach(x => { g.beginPath(); g.arc(x + d * 6, -6, 13, 0, 7); g.stroke(); }); },
  bigode(g, d) { poli(g, '#4A3026', [d * 6 - 24, 14], [d * 6 - 12, 0, d * 6, 7], [d * 6 + 12, 0, d * 6 + 24, 14], [d * 6, 12, d * 6 - 24, 14]); },
  laco(g) { poli(g, '#FF5A6E', [4, -44], [-20, -62], [-20, -28]); poli(g, '#FF5A6E', [4, -44], [28, -62], [28, -28]); },
};
function boneco(g, b, t) {
  const e = estado(b, t); if (!e) return; const z = S0 * (b.tamanho === 'pequeno' ? .68 : 1) * e.zoom, o = e.pose; if (z < .02) return;
  const tr = Math.floor(t * 7), treme = i => (ac(i * 3.7 + tr * 17 + b.n * 91) - .5) * 2.6;   // o traço "ferve" de leve, como desenho à mão
  g.save(); g.translate(e.x, CHAO); g.globalAlpha = .2; g.fillStyle = N; g.beginPath(); g.ellipse(e.pose.rot * 1.9 * z, 5, (60 + Math.abs(o.rot)) * z * lim(1 - o.y / 500, .3), 11 * z, 0, 0, 7); g.fill(); g.globalAlpha = 1;
  g.translate(0, -o.y); g.scale(z, z); g.rotate(rad(o.rot)); if (Math.abs(o.rot) > 60) g.translate(-Math.sign(o.rot) * 12, 0);
  const l = rad(o.lean), sx = Math.sin(l), cy = Math.cos(l), pe = Math.max(Math.cos(rad(o.ll1)) * 72 + Math.cos(rad(o.ll1 + o.ll2)) * 70, Math.cos(rad(o.rl1)) * 72 + Math.cos(rad(o.rl1 + o.rl2)) * 70);
  const quadril = [0, -pe - 7], pesc = [sx * 122, quadril[1] - cy * 122], ombro = [sx * 104, quadril[1] - cy * 104], cab = [pesc[0] + sx * 42, pesc[1] - cy * 42];
  const membro = (i, a1, a2, lad, l1, l2) => { const v = vet(a1 - o.lean * lad, lad), m = [i[0] + v[0] * l1, i[1] + v[1] * l1], w = vet(a1 + a2 - o.lean * lad, lad); return [m, [m[0] + w[0] * l2, m[1] + w[1] * l2]]; };
  const perna = (a1, a2, lad) => { const v = vet(a1, lad), m = [v[0] * 72, quadril[1] + v[1] * 72], w = vet(a1 + a2, lad); return [m, [m[0] + w[0] * 70, m[1] + w[1] * 70]]; };
  let i = 0; const linha = (...z2) => { z2.forEach((q, k) => { i++; const x = q[0] + treme(i), y = q[1] + treme(i + 50); k ? g.lineTo(x, y) : g.moveTo(x, y); }); };
  const traco = () => { g.beginPath(); i = 0; linha(quadril, pesc); linha(ombro, ...membro(ombro, o.la1, o.la2, -1, 62, 60)); linha(ombro, ...membro(ombro, o.ra1, o.ra2, 1, 62, 60)); linha(quadril, ...perna(o.ll1, o.ll2, -1)); linha(quadril, ...perna(o.rl1, o.rl2, 1)); g.stroke(); };
  g.lineCap = g.lineJoin = 'round'; const cabeca = f => { g.save(); g.translate(cab[0], cab[1]); g.rotate(l); f(); g.restore(); };
  if (ATRAS[b.acessorio]) cabeca(() => ATRAS[b.acessorio](g, e.d));
  g.strokeStyle = '#FFFFFF'; g.lineWidth = 25; traco(); g.strokeStyle = N; g.lineWidth = 13; traco();   // contorno branco: não some na frente dos objetos
  if (b.acessorio === 'gravata') { g.save(); g.translate(pesc[0], pesc[1] + 8); g.rotate(l); poli(g, '#FF5A6E', [-8, 0], [8, 0], [4, 14], [13, 50], [0, 64], [-13, 50], [-4, 14]); g.restore(); }
  cabeca(() => { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 49, 0, 7); g.fill(); g.strokeStyle = N; g.lineWidth = 11; g.beginPath(); g.ellipse(treme(70), treme(71), 40, 40 + treme(72) * .6, 0, 0, 7); g.fill(); g.stroke(); rosto(g, e.cara, e.d, t, b.n); if (NA_FRENTE[b.acessorio]) NA_FRENTE[b.acessorio](g, e.d); });
  // riscos de susto e "Z" de sono
  if (e.acao === 'susto' && e.q < 1.1) { g.strokeStyle = '#FF5A6E'; g.lineWidth = 8; g.globalAlpha = 1 - p(.7, 1.1, e.q); for (let k = 0; k < 7; k++) { const a = -Math.PI * (.08 + k * .14), r = 62 + 16 * p(0, .3, e.q); g.beginPath(); g.moveTo(cab[0] + Math.cos(a) * r, cab[1] + Math.sin(a) * r); g.lineTo(cab[0] + Math.cos(a) * (r + 24), cab[1] + Math.sin(a) * (r + 24)); g.stroke(); } g.globalAlpha = 1; }
  if (e.acao === 'dorme' && e.q > .8) { const m = [cab[0], cab[1]]; g.translate(m[0], m[1]); g.rotate(-rad(o.rot)); g.fillStyle = N; for (let k = 0; k < 3; k++) { const u = ((e.q * .45 + k / 3) % 1); g.globalAlpha = Math.sin(u * Math.PI); g.font = "700 " + (30 + u * 34) + "px Fredoka,sans-serif"; g.fillText('Z', 20 + u * 46, -46 - u * 105); } g.globalAlpha = 1; }
  g.restore();
  // plaquinha com quem ele é (sempre um papel, nunca uma pessoa real)
  if (b.rotulo && Math.abs(o.rot) < 30 && e.x > 40 && e.x < 1040) { const alto = { coroa: 38, cartola: 32, chapeu: 28, capacete: 18, capacete_obra: 18, laco: 16 }[b.acessorio] || 12, x = e.x + cab[0] * z, y = CHAO - o.y + cab[1] * z - (44 + alto) * z - 32; g.save(); /* plaquinha só depois que ele entrou na tela */ g.globalAlpha = lim(e.zoom); g.font = '700 38px Fredoka,sans-serif'; const w = g.measureText(b.rotulo).width + 40, xx = lim(x, w / 2 + 24, 1056 - w / 2); g.fillStyle = N; g.beginPath(); g.roundRect(xx - w / 2, y - 27, w, 54, 18); g.fill(); g.fillStyle = '#FFCB3D'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.rotulo, xx, y + 3); g.restore(); }
}

// entra no lugar do mascote do palco: desenha os bonecos no chão da cena e depois chama o polvo de sempre
const polvo = window.PALCO_MASCOTES.polvo;
window.PALCO_MASCOTES.palito = { desenhar(g, larg, t, m, boca, olhar) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); const z = 1 + .035 * t / m.dur; g.translate(540, 760); g.scale(z, z); g.translate(-540, -760);   // o mesmo empurrão de câmera dos objetos
  m.bonecos.forEach(b => boneco(g, b, t)); g.restore();
  polvo.desenhar(g, larg, t, m.humores, boca, olhar);
} };
window.PALITO = { ACOES: Object.keys(ACOES), ACESSORIOS: Object.keys(NA_FRENTE).concat('gravata') };
})();
