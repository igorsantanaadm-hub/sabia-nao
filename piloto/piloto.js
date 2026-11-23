// 🎬 PILOTO: vídeo com animação feita por código (sem imagem de IA).
// Cada quadro é desenhado em HTML/SVG pela função render(t) e fotografado pelo Chrome (Playwright).
// Uso: node piloto/piloto.js <pasta com voz0.wav… e duracoes.json> <arquivo.mp4>
// É um experimento: não está ligado ao robô.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const ASSETS = path.join(RAIZ, 'assets');
const FPS = 30, LARGURA = 1080, ALTURA = 1920;
const INICIO = 0.15;     // respiro antes da 1ª fala
const INTERVALO = 0.35;  // pausa entre blocos (é onde acontece a transição)
const SOBRA_FIM = 1.6;   // tela final depois da última fala

const [, , PASTA, SAIDA] = process.argv;
const roteiro = JSON.parse(fs.readFileSync(path.join(__dirname, 'roteiro.json'), 'utf8'));
const duracoes = JSON.parse(fs.readFileSync(path.join(PASTA, 'duracoes.json'), 'utf8')).map(d => d.duracao);

// ------------------------------------------------------------------ linha do tempo
let t = INICIO;
const blocos = roteiro.blocos.map((b, i) => {
  const item = { cena: b.cena, texto: b.texto, inicio: t, dur: duracoes[i] };
  t += duracoes[i] + INTERVALO;
  return item;
});
const TOTAL = blocos[blocos.length - 1].inicio + blocos[blocos.length - 1].dur + SOBRA_FIM;

// Tempo de cada palavra (proporcional ao tamanho, como o robô faz com as legendas)
for (const b of blocos) {
  const palavras = b.texto.split(/\s+/);
  const peso = palavras.map(p => p.length + 2 + (/[.,?!…]$/.test(p) ? 4 : 0));
  const soma = peso.reduce((a, x) => a + x, 0);
  let acc = 0;
  b.palavras = palavras.map((p, i) => { const ini = b.inicio + (acc / soma) * b.dur * 0.97; acc += peso[i]; return { p, ini }; });
  // pedaços de até 4 palavras, quebrando em pontuação
  b.pedacos = []; let atual = [];
  b.palavras.forEach((w, i) => {
    atual.push(i);
    if (atual.length >= 4 || /[.,?!…]$/.test(w.p) || atual.map(j => b.palavras[j].p).join(' ').length > 20) { b.pedacos.push(atual); atual = []; }
  });
  if (atual.length) b.pedacos.push(atual);
}

// ------------------------------------------------------------------ página
const url = p => 'file://' + path.resolve(p);
const fonte = p => `@font-face{font-family:Fredoka;font-weight:${p};src:url(${url(path.join(ASSETS, 'fontes', 'fredoka-latin-' + p + '-normal.woff2'))})}`;
const polvo = e => url(path.join(ASSETS, 'marca', 'polvo-' + e + '.png'));

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${fonte(500)}${fonte(600)}${fonte(700)}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${LARGURA}px;height:${ALTURA}px;overflow:hidden}
body{font-family:Fredoka,sans-serif;color:#fff;position:relative;
  background:radial-gradient(circle at 50% 40%, #2ED3C6 0%, #19B5A9 58%, #109488 100%)}
.abs{position:absolute}
.cena{position:absolute;inset:0;opacity:0}
.contorno{-webkit-text-stroke:16px #1B1446;paint-order:stroke fill;font-weight:700;line-height:1.05;text-align:center}
.am{color:#FFCB3D}
.titulo{position:absolute;left:40px;right:40px;top:170px;text-align:center;font-size:96px}
.pilula{display:inline-block;background:#1B1446;color:#fff;font-weight:600;border-radius:999px;padding:18px 44px;font-size:54px}
#legenda{position:absolute;left:50px;right:50px;top:1530px;height:220px;display:flex;flex-wrap:wrap;align-content:center;justify-content:center;gap:0 22px}
#legenda span{font-size:88px;-webkit-text-stroke-width:14px;display:inline-block;transition:none}
#barra{position:absolute;left:0;top:0;height:16px;background:#FFCB3D;box-shadow:0 4px 0 #1B1446}
.q{position:absolute;font-weight:700;color:rgba(255,255,255,.16)}
.deco{position:absolute;border-radius:50%;border:7px solid rgba(255,255,255,.28)}
</style></head><body>
<div id="fundo"></div>

<!-- 0 gancho -->
<div class="cena" id="c0">
  <svg class="abs" style="left:190px;top:420px" width="700" height="700" viewBox="0 0 700 700">
    <circle cx="350" cy="350" r="310" fill="#1B1446" opacity=".25"/>
    <circle id="anel0" cx="350" cy="350" r="310" fill="none" stroke="#FFCB3D" stroke-width="34" stroke-linecap="round"
      stroke-dasharray="1948" stroke-dashoffset="1948" transform="rotate(-90 350 350)"/>
  </svg>
  <div class="abs contorno am" id="seis" style="left:0;right:0;top:470px;font-size:520px;-webkit-text-stroke-width:26px">6</div>
  <div class="abs contorno" id="segs0" style="left:0;right:0;top:1130px;font-size:130px">SEGUNDOS</div>
  <img class="abs" id="polvo0" src="${polvo('surpreso')}" style="left:800px;top:1240px;height:290px">
</div>

<!-- 1 terra -->
<div class="cena" id="c1">
  <div class="titulo contorno"><span class="am" id="conta1">0,00</span> bilhões<br>de anos</div>
  <svg class="abs" id="terra" style="left:240px;top:560px" width="600" height="600" viewBox="0 0 600 600">
    <defs>
      <clipPath id="clipT"><circle cx="300" cy="300" r="280"/></clipPath>
      <radialGradient id="mar" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="#5AB7FF"/><stop offset="1" stop-color="#1D5FD1"/></radialGradient>
      <radialGradient id="sombra" cx="30%" cy="28%" r="85%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0A0830" stop-opacity=".55"/></radialGradient>
    </defs>
    <circle cx="300" cy="300" r="292" fill="#1B1446"/>
    <g clip-path="url(#clipT)">
      <circle cx="300" cy="300" r="280" fill="url(#mar)"/>
      <g id="continentes" fill="#3DBE6A">
        ${[0, 1200].map(dx => `<g transform="translate(${dx} 0)">
          <path d="M60 140 q60 -40 120 0 q40 30 20 80 q-30 50 -10 100 q10 50 -40 60 q-50 0 -60 -70 q-10 -60 -50 -90 q-20 -50 20 -80z"/>
          <path d="M330 90 q70 -20 130 20 q40 40 0 70 q-50 20 -90 0 q-60 -20 -40 -90z"/>
          <path d="M380 230 q80 -10 120 50 q30 70 -20 130 q-40 50 -80 20 q-30 -40 -50 -100 q-20 -70 30 -100z"/>
          <path d="M700 170 q60 -50 140 -10 q50 40 20 100 q-40 60 -110 40 q-70 -30 -50 -130z"/>
          <path d="M930 330 q50 -30 100 10 q30 50 -10 90 q-50 30 -80 -10 q-30 -50 -10 -90z"/>
          <path d="M600 420 q70 -10 90 40 q10 50 -50 60 q-60 0 -60 -50z"/>
        </g>`).join('')}
      </g>
      <ellipse cx="300" cy="40" rx="190" ry="45" fill="#fff" opacity=".85"/>
      <ellipse cx="300" cy="565" rx="170" ry="40" fill="#fff" opacity=".85"/>
      <circle cx="300" cy="300" r="280" fill="url(#sombra)"/>
    </g>
  </svg>
  <div class="abs" id="igual1" style="left:0;right:0;top:1250px;text-align:center;opacity:0">
    <span class="contorno" style="font-size:120px">= </span><span class="contorno am" style="font-size:150px">1 DIA</span>
  </div>
</div>

<!-- 2 relógio de 24 h -->
<div class="cena" id="c2">
  <div class="titulo contorno" style="top:150px"><span id="hora2" class="am" style="font-size:150px">00:00</span></div>
  <svg class="abs" style="left:90px;top:400px" width="900" height="900" viewBox="0 0 900 900">
    <defs><radialGradient id="ceu" cx="50%" cy="50%" r="60%"><stop id="ceu1" offset="0" stop-color="#2B2370"/><stop id="ceu2" offset="1" stop-color="#1B1446"/></radialGradient></defs>
    <circle cx="450" cy="450" r="430" fill="#1B1446"/>
    <circle cx="450" cy="450" r="405" fill="url(#ceu)"/>
    <path id="fatia2" fill="#FF5A6E" opacity="0"/>
    ${Array.from({ length: 24 }, (_, h) => { const a = h / 24 * 2 * Math.PI; const r1 = h % 6 ? 370 : 345;
      return `<line x1="${450 + Math.sin(a) * r1}" y1="${450 - Math.cos(a) * r1}" x2="${450 + Math.sin(a) * 395}" y2="${450 - Math.cos(a) * 395}" stroke="#fff" stroke-width="${h % 6 ? 6 : 12}" stroke-linecap="round" opacity=".8"/>`; }).join('')}
    ${[0, 6, 12, 18].map(h => { const a = h / 24 * 2 * Math.PI;
      return `<text x="${450 + Math.sin(a) * 285}" y="${450 - Math.cos(a) * 285 + 24}" fill="#fff" font-size="68" font-weight="700" text-anchor="middle" font-family="Fredoka">${h}h</text>`; }).join('')}
    <g id="sol2"><circle r="40" fill="#FFCB3D"/></g>
    <g id="ponteiro2"><line x1="450" y1="470" x2="450" y2="110" stroke="#FFCB3D" stroke-width="22" stroke-linecap="round"/></g>
    <circle cx="450" cy="450" r="30" fill="#FFCB3D" stroke="#1B1446" stroke-width="8"/>
  </svg>
  <svg class="abs" id="meteoro" style="left:0;top:0;opacity:0" width="1080" height="1920">
    <defs><linearGradient id="cauda" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFCB3D" stop-opacity="0"/><stop offset="1" stop-color="#FFF3C4"/></linearGradient></defs>
    <g id="met"><path d="M-300 -18 L0 -30 L0 30 L-300 18z" fill="url(#cauda)"/><circle r="34" fill="#FF8A3D" stroke="#1B1446" stroke-width="8"/></g>
  </svg>
  <div class="abs" id="flash2" style="inset:0;background:#FFF3C4;opacity:0"></div>
  <div class="abs" id="rotulo2" style="left:0;right:0;top:1330px;text-align:center;opacity:0"><span class="pilula" style="background:#FF5A6E;border:8px solid #1B1446">Fim dos dinossauros: 23:39</span></div>
</div>

<!-- 3 último minuto -->
<div class="cena" id="c3">
  <div class="titulo contorno" style="top:150px"><span style="font-size:76px">ÚLTIMO MINUTO</span><br><span id="hora3" class="am" style="font-size:140px">23:59:00</span></div>
  <svg class="abs" style="left:90px;top:440px" width="900" height="900" viewBox="0 0 900 900">
    <circle cx="450" cy="450" r="430" fill="#1B1446"/>
    <circle cx="450" cy="450" r="405" fill="#fff"/>
    <path id="fatia3" fill="#FF5A6E"/>
    ${Array.from({ length: 60 }, (_, s) => { const a = s / 60 * 2 * Math.PI; const r1 = s % 5 ? 375 : 345;
      return `<line x1="${450 + Math.sin(a) * r1}" y1="${450 - Math.cos(a) * r1}" x2="${450 + Math.sin(a) * 395}" y2="${450 - Math.cos(a) * 395}" stroke="#1B1446" stroke-width="${s % 5 ? 4 : 10}" stroke-linecap="round"/>`; }).join('')}
    <g id="ponteiro3"><line x1="450" y1="480" x2="450" y2="100" stroke="#1B1446" stroke-width="16" stroke-linecap="round"/></g>
    <circle cx="450" cy="450" r="26" fill="#FF5A6E" stroke="#1B1446" stroke-width="8"/>
  </svg>
  <div class="abs" id="rotulo3" style="left:40px;top:430px;opacity:0;transform-origin:right bottom"><span class="pilula" style="background:#FF5A6E;border:8px solid #1B1446;font-size:64px">NÓS: 6 s</span></div>
  <img class="abs" id="polvo3" src="${polvo('curioso')}" style="left:-40px;top:1180px;height:300px;opacity:0">
</div>

<!-- 4 último segundo -->
<div class="cena" id="c4">
  <div class="titulo contorno" style="top:190px"><span style="font-size:100px">ÚLTIMO SEGUNDO</span></div>
  <div class="abs" style="left:80px;top:760px;width:920px;height:170px;border:12px solid #1B1446;border-radius:30px;background:#fff;overflow:hidden;box-shadow:14px 14px 0 #1B1446">
    ${Array.from({ length: 9 }, (_, i) => `<div class="abs" style="left:${(i + 1) * 89.6}px;top:0;bottom:0;width:4px;background:#1B1446;opacity:.25"></div>`).join('')}
    <div class="abs" id="pedaco4" style="right:0;top:0;bottom:0;width:89.6px;background:#FFCB3D;opacity:0"></div>
  </div>
  <div class="abs contorno" style="left:60px;top:950px;font-size:60px">0 s</div>
  <div class="abs contorno" style="right:60px;top:950px;font-size:60px">1 s</div>
  <svg class="abs" id="seta4" style="left:885px;top:1030px;opacity:0" width="140" height="160" viewBox="0 0 140 160"><path d="M70 10 L120 80 L88 80 L88 150 L52 150 L52 80 L20 80z" fill="#FFCB3D" stroke="#1B1446" stroke-width="10" stroke-linejoin="round"/></svg>
  <div class="abs" id="tabua4" style="left:90px;top:1150px;opacity:0;display:flex;align-items:center;gap:30px">
    <svg width="170" height="210" viewBox="0 0 170 210"><rect x="8" y="8" width="154" height="194" rx="26" fill="#D9A066" stroke="#1B1446" stroke-width="10"/>
      ${Array.from({ length: 12 }, (_, i) => `<path d="M${40 + (i % 3) * 38} ${40 + Math.floor(i / 3) * 40} l16 8 l-16 8z" fill="#8A5A2B"/>`).join('')}</svg>
    <div class="contorno" style="font-size:84px;text-align:left">história escrita:<br><span class="am" style="font-size:120px">0,1 s</span></div>
  </div>
</div>

<!-- 5 fim -->
<div class="cena" id="c5">
  <div class="titulo contorno" style="top:200px;font-size:140px"><span class="am">6</span> segundos.</div>
  <img class="abs" id="polvo5" src="${polvo('rindo')}" style="left:270px;top:500px;height:640px">
  <img class="abs" src="${url(path.join(ASSETS, 'marca', 'logo-texto.png'))}" style="left:150px;top:1180px;width:780px">
</div>

<div id="legenda"></div>
<div id="barra"></div>

<script>
const B = ${JSON.stringify(blocos)}, TOTAL = ${TOTAL}, GAP = ${INTERVALO};
const $ = id => document.getElementById(id);
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const saida = x => 1 - Math.pow(1 - lim(x), 3);                       // desacelera no fim
const mola = x => { x = lim(x); return x === 1 ? 1 : 1 - Math.pow(2, -9 * x) * Math.cos(x * 9.5); };  // passa do ponto e volta
const entra = (a, b, x) => lim((x - a) / (b - a));
const doisDig = n => String(Math.floor(n)).padStart(2, '0');

// fundo: bolinhas e "?" que flutuam devagar
const fundo = $('fundo');
const circ = [[90,260,70],[930,120,110],[60,1700,90],[980,1560,60],[560,1830,46],[880,980,40]];
const qs = [[120,1060,90,-12],[940,470,80,14],[470,60,70,8],[60,620,60,-6]];
fundo.innerHTML = circ.map(([x,y,d],i)=>'<div class="deco" data-i="'+i+'" style="left:'+x+'px;top:'+y+'px;width:'+d+'px;height:'+d+'px"></div>').join('') +
  qs.map(([x,y,t,r],i)=>'<div class="q" data-i="'+i+'" data-r="'+r+'" style="left:'+x+'px;top:'+y+'px;font-size:'+t+'px">?</div>').join('');

function fatia(cx, cy, r, a0, a1) {   // pedaço de pizza entre dois ângulos (0 = topo, sentido horário)
  const p = a => [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return 'M' + cx + ' ' + cy + ' L' + x0 + ' ' + y0 + ' A' + r + ' ' + r + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + x1 + ' ' + y1 + 'z';
}
const mistura = (c1, c2, k) => { const h = c => [1,3,5].map(i => parseInt(c.substr(i,2),16)); const a = h(c1), b = h(c2);
  return 'rgb(' + a.map((v,i) => Math.round(v + (b[i]-v)*k)).join(',') + ')'; };

const cenas = {
  gancho(u, D) {
    const s = mola(u / 0.5);
    $('seis').style.transform = 'scale(' + (0.2 + 0.8 * s) + ') rotate(' + (1 - s) * -20 + 'deg)';
    $('segs0').style.transform = 'translateY(' + (1 - saida(entra(0.25, 0.6, u))) * 300 + 'px)';
    $('segs0').style.opacity = entra(0.25, 0.45, u);
    $('anel0').style.strokeDashoffset = 1948 * (1 - saida(u / D));
    $('polvo0').style.transform = 'translate(' + (1 - mola(entra(0.3, 0.9, u))) * 360 + 'px,0) rotate(' + (10 + Math.sin(u * 6) * 3) + 'deg)';
  },
  terra(u, D) {
    const s = mola(u / 0.6);
    const k = saida(entra(D * 0.55, D * 0.75, u));
    $('terra').style.transform = 'translateY(' + (-k * 90) + 'px) scale(' + (s * (1 - k * 0.22)) + ')';
    $('continentes').setAttribute('transform', 'translate(' + (-(u * 70) % 1200) + ' 0)');
    $('conta1').textContent = (4.54 * saida(entra(0.1, 1.8, u))).toFixed(2).replace('.', ',');
    $('igual1').style.opacity = k;
    $('igual1').style.transform = 'scale(' + (0.6 + 0.4 * mola(entra(D * 0.55, D * 0.85, u))) + ')';
  },
  relogio(u, D) {
    const fim = (23 + 39 / 60) / 24;
    const tGiro = D * 0.86;                      // o ponteiro chega em 23:39 quando a fala chega nessa hora
    const x = lim(u / tGiro);
    const frac = fim * (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);  // acelera e freia
    $('ponteiro2').setAttribute('transform', 'rotate(' + frac * 360 + ' 450 450)');
    const min = frac * 24 * 60;
    $('hora2').textContent = doisDig(min / 60) + ':' + doisDig(min % 60);
    // céu: noite à meia-noite, dia ao meio-dia
    const dia = (1 - Math.cos(frac * 2 * Math.PI)) / 2;
    $('ceu1').setAttribute('stop-color', mistura('#2B2370', '#8FE3FF', dia));
    $('ceu2').setAttribute('stop-color', mistura('#1B1446', '#3BA6E0', dia));
    const a = frac * 2 * Math.PI;                 // "sol" anda junto com o ponteiro, por dentro
    $('sol2').setAttribute('transform', 'translate(' + (450 + Math.sin(a) * 200) + ' ' + (450 - Math.cos(a) * 200) + ')');
    $('sol2').firstChild.setAttribute('fill', dia > 0.5 ? '#FFCB3D' : '#F2F0FF');
    // meteoro chega quando o ponteiro para
    const m = entra(tGiro - 0.45, tGiro, u);
    $('meteoro').style.opacity = m > 0 && m < 1 ? 1 : 0;
    const alvo = [90 + 450 + Math.sin(fim * 2 * Math.PI) * 330, 400 + 450 - Math.cos(fim * 2 * Math.PI) * 330];
    $('met').setAttribute('transform', 'translate(' + (alvo[0] + (1 - m) * 600) + ' ' + (alvo[1] - (1 - m) * 500) + ') rotate(140)');
    $('flash2').style.opacity = 0.45 * (1 - entra(tGiro, tGiro + 0.35, u)) * (u >= tGiro ? 1 : 0);
    const r = entra(tGiro, tGiro + 0.3, u);
    $('fatia2').setAttribute('d', fatia(450, 450, 405, fim * 2 * Math.PI, 2 * Math.PI - 0.0001));
    $('fatia2').setAttribute('opacity', r);
    $('rotulo2').style.opacity = r;
    $('rotulo2').style.transform = 'scale(' + (0.5 + 0.5 * mola(entra(tGiro, tGiro + 0.6, u))) + ') rotate(-2deg)';
    $('c2').style.transform = 'translate(' + (u >= tGiro && u < tGiro + 0.3 ? Math.sin(u * 90) * 14 : 0) + 'px,0)'; // tremida do impacto
  },
  minuto(u, D) {
    const t54 = D * 0.58;
    const x = lim(u / t54);
    const seg = 54 * (1 - Math.pow(1 - x, 2));
    $('ponteiro3').setAttribute('transform', 'rotate(' + seg * 6 + ' 450 450)');
    $('hora3').textContent = '23:59:' + doisDig(seg);
    const f = saida(entra(t54, t54 + 0.5, u));
    const a0 = 54 / 60 * 2 * Math.PI;
    $('fatia3').setAttribute('d', f > 0 ? fatia(450, 450, 405, a0, a0 + f * (2 * Math.PI - a0) - 0.0001) : '');
    $('fatia3').style.filter = 'drop-shadow(0 0 ' + (10 + 12 * Math.sin(u * 8)) + 'px #FF5A6E)';
    $('rotulo3').style.opacity = entra(t54 + 0.2, t54 + 0.4, u);
    $('rotulo3').style.transform = 'scale(' + mola(entra(t54 + 0.2, t54 + 0.8, u)) + ') rotate(-4deg)';
    $('polvo3').style.opacity = entra(t54, t54 + 0.2, u);
    $('polvo3').style.transform = 'translateX(' + (1 - mola(entra(t54, t54 + 0.7, u))) * -300 + 'px) rotate(' + (8 + Math.sin(u * 5) * 4) + 'deg)';
    // entrada: o relógio grande "mergulha" no último minuto
    $('c3').style.transform = 'scale(' + (1 + (1 - saida(u / 0.5)) * 1.8) + ')';
  },
  segundo(u, D) {
    const k = entra(D * 0.3, D * 0.42, u);
    $('pedaco4').style.opacity = k * (0.75 + 0.25 * Math.sin(u * 10));
    $('seta4').style.opacity = k;
    $('seta4').style.transform = 'translateY(' + Math.sin(u * 7) * 14 + 'px)';
    $('tabua4').style.opacity = entra(D * 0.4, D * 0.55, u);
    $('tabua4').style.transform = 'translateY(' + (1 - mola(entra(D * 0.4, D * 0.75, u))) * 200 + 'px)';
    $('c4').style.transform = 'scale(' + (1 + (1 - saida(u / 0.5)) * 1.5) + ')';
  },
  fim(u, D) {
    $('polvo5').style.transform = 'translateY(' + (-Math.abs(Math.sin(u * 4.5)) * 40) + 'px) scale(' + mola(u / 0.6) + ')';
  },
};

window.render = function (t) {
  // fundo flutuando
  document.querySelectorAll('.deco').forEach(e => e.style.transform = 'translateY(' + Math.sin(t * 0.9 + +e.dataset.i) * 18 + 'px)');
  document.querySelectorAll('.q').forEach(e => e.style.transform = 'rotate(' + (+e.dataset.r + Math.sin(t * 1.2 + +e.dataset.i) * 8) + 'deg)');
  $('barra').style.width = (t / TOTAL * 100) + '%';
  // qual cena: cada uma vale do começo da sua fala (menos a pausa) até o começo da próxima
  B.forEach((b, i) => {
    const ini = i === 0 ? 0 : b.inicio - GAP, prox = i + 1 < B.length ? B[i + 1].inicio - GAP : TOTAL + 1;
    const el = $('c' + i);
    if (t < ini || t >= prox + 0.25) { el.style.opacity = 0; return; }
    const u = t - ini;
    el.style.transform = '';
    cenas[b.cena](u, b.dur + (b.inicio - ini));
    // entrada (desliza da direita) e saída (cresce e some) nas pausas entre falas
    const ent = i === 0 ? 1 : saida(u / 0.35), sai = t >= prox ? (t - prox) / 0.25 : 0;
    el.style.opacity = ent * (1 - sai);
    if (b.cena !== 'minuto' && b.cena !== 'segundo') el.style.transform += ' translateX(' + (1 - ent) * 160 + 'px)';
    el.style.transform += ' scale(' + (1 + sai * 0.12) + ')';
  });
  // legenda palavra por palavra
  const leg = $('legenda'); let html = '';
  const b = B.slice().reverse().find(x => t >= x.inicio - 0.05);
  if (b && t < b.inicio + b.dur + 0.1) {
    const atual = b.palavras.reduce((k, w, i) => (t >= w.ini ? i : k), 0);
    const ped = b.pedacos.find(p => p.includes(atual));
    html = ped.map(i => {
      const w = b.palavras[i], ativo = i === atual, pop = ativo ? 1 + 0.14 * (1 - saida((t - w.ini) / 0.18)) : 1;
      return '<span class="contorno' + (ativo ? ' am' : '') + '" style="transform:scale(' + pop + ');opacity:' + (i <= atual ? 1 : 0.55) + '">' + w.p + '</span>';
    }).join('');
  }
  leg.innerHTML = html;
};
document.fonts.ready.then(() => { document.body.dataset.pronto = '1'; });
</script></body></html>`;

// ------------------------------------------------------------------ som
function montarAudio(pasta) {
  const sx = (nome, filtro, dur) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', filtro, '-t', String(dur), path.join(pasta, nome)]);
  // "whoosh" das transições: ruído rosa filtrado com subida e descida
  sx('whoosh.wav', 'anoisesrc=c=pink:d=0.5:a=0.6,highpass=f=300,lowpass=f=2500,afade=t=in:d=0.22,afade=t=out:st=0.22:d=0.28', 0.5);
  // "plim" das revelações: duas notas curtas
  sx('plim.wav', 'aevalsrc=0.5*sin(2*PI*1318*t)*exp(-7*t)+0.3*sin(2*PI*1976*t)*exp(-9*t):d=0.7', 0.7);
  // "bum" do meteoro
  sx('bum.wav', 'aevalsrc=0.9*sin(2*PI*(70-40*t)*t)*exp(-5*t):d=0.9', 0.9);

  const entradas = [], filtros = [], mix = [];
  const add = (arq, seg, vol) => {
    const i = entradas.length / 2;
    entradas.push('-i', arq);
    const ms = Math.max(0, Math.round(seg * 1000));
    filtros.push(`[${i}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${vol},adelay=${ms}|${ms}[a${i}]`);
    mix.push(`[a${i}]`);
  };
  blocos.forEach((b, i) => add(path.join(pasta, 'voz' + i + '.wav'), b.inicio, 1.0));
  const nVoz = blocos.length;
  blocos.slice(1).forEach(b => add(path.join(pasta, 'whoosh.wav'), b.inicio - INTERVALO - 0.1, 0.35));
  const rel = blocos.find(b => b.cena === 'relogio'), min = blocos.find(b => b.cena === 'minuto'), seg = blocos.find(b => b.cena === 'segundo');
  add(path.join(pasta, 'bum.wav'), rel.inicio - INTERVALO + (rel.dur + INTERVALO) * 0.86, 0.9);
  add(path.join(pasta, 'plim.wav'), min.inicio - INTERVALO + (min.dur + INTERVALO) * 0.58, 0.6);
  add(path.join(pasta, 'plim.wav'), seg.inicio - INTERVALO + (seg.dur + INTERVALO) * 0.3, 0.6);
  // voz e efeitos juntos; trilha abaixa quando a voz fala (sidechain), como no robô
  const fala = mix.slice(0, nVoz).join(''), efeitos = mix.slice(nVoz).join('');
  const iTrilha = entradas.length / 2;
  entradas.push('-i', path.join(ASSETS, 'trilhas', 'propria-curioso.mp3'));
  const f = filtros.concat([
    `${fala}amix=inputs=${nVoz}:normalize=0[voz]`,
    `[voz]asplit=2[voz1][chave0]`,
    `[chave0]apad=whole_dur=${TOTAL.toFixed(2)}[chave]`,   // sem isso a música acaba junto com a última fala
    `[${iTrilha}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=0.22,atrim=0:${TOTAL.toFixed(2)},afade=t=out:st=${(TOTAL - 1.2).toFixed(2)}:d=1.2[trilha]`,
    `[trilha][chave]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=300[trilhaBaixa]`,
    `[voz1]${efeitos}[trilhaBaixa]amix=inputs=${mix.length - nVoz + 2}:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,atrim=0:${TOTAL.toFixed(2)}[audio]`,
  ]);
  const destino = path.join(pasta, 'audio.wav');
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...entradas, '-filter_complex', f.join(';'), '-map', '[audio]', '-ar', '48000', destino]);
  return destino;
}

// ------------------------------------------------------------------ principal
(async () => {
  const inicio = Date.now();
  const pagina = path.join(PASTA, 'piloto.html');
  fs.writeFileSync(pagina, html);
  const audio = montarAudio(PASTA);

  const nav = await chromium.launch();
  const pg = await nav.newPage({ viewport: { width: LARGURA, height: ALTURA } });
  await pg.goto(url(pagina));
  await pg.waitForSelector('body[data-pronto="1"]');

  // PREVIA=1,5,9 → só tira foto desses segundos (para conferir o visual rápido)
  if (process.env.PREVIA) {
    for (const s of process.env.PREVIA.split(',').map(Number)) {
      await pg.evaluate(t => window.render(t), s);
      await pg.screenshot({ path: path.join(PASTA, 'previa-' + s + '.png') });
    }
    console.log('linha do tempo:', blocos.map(b => b.cena + ' ' + b.inicio.toFixed(2)).join(' | '), '| total', TOTAL.toFixed(2));
    await nav.close(); return;
  }
  const quadros = Math.ceil(TOTAL * FPS);
  const ff = require('child_process').spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-i', audio, '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k',
    '-movflags', '+faststart', SAIDA], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let q = 0; q < quadros; q++) {
    await pg.evaluate(t => window.render(t), q / FPS);
    const img = await pg.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(img)) await new Promise(r => ff.stdin.once('drain', r));
    if (q % 150 === 0) console.log('quadro ' + q + '/' + quadros);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await nav.close();
  console.log('pronto: ' + SAIDA + ' (' + TOTAL.toFixed(1) + ' s de vídeo, ' + Math.round((Date.now() - inicio) / 1000) + ' s para gerar)');
})().catch(e => { console.error(e); process.exit(1); });
