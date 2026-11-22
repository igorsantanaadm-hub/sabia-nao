// 🎨 Visual do Sabia Não?: o vídeo é uma PÁGINA ANIMADA (HTML) que o Chrome "fotografa" 30 vezes por segundo.
// A página recebe a linha do tempo (robo/linha.js) e a função desenhar(t) põe cada coisa no lugar no segundo t:
// imagem com movimento de câmera, título que "pula", legenda palavra por palavra, polvo balançando,
// barra de progresso e as telas especiais dos formatos (quiz, contagem, carimbo de mito/verdade, número gigante, Top 3).
// Cores e fonte vêm do kit da marca (assets/marca/LEIA-ME.md); a cor do fundo muda por categoria (robo/linha.js).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const c = require('./comum');

const LARGURA = 1080, ALTURA = 1920, FPS = 30;
const COR = { coral: '#FF5A6E', amarelo: '#FFCB3D', noite: '#1B1446', branco: '#FFFFFF', verde: '#2BC46D' };
const ASSETS = path.join(c.RAIZ, 'assets');
const arq = p => 'file://' + path.resolve(p);

// ------------------------------------------------------------------ a página
// Tudo o que é texto entra pelo JSON da linha do tempo e vai para a tela com textContent (nunca vira HTML).
function htmlAnimacao(linha) {
  const fonte = p => '@font-face{font-family:Fredoka;font-weight:' + p + ';src:url(' + arq(path.join(ASSETS, 'fontes', 'fredoka-latin-' + p + '-normal.woff2')) + ')}';
  const mascotes = {};
  for (const e of ['curioso', 'surpreso', 'rindo']) mascotes[e] = arq(path.join(ASSETS, 'marca', 'polvo-' + e + '.png'));
  const dados = JSON.stringify(Object.assign({}, linha, {
    cenas: linha.cenas.map(x => Object.assign({}, x, { imagens: x.imagens.map(i => Object.assign({}, i, { src: arq(i.src) })) })),
    mascotes, logo: arq(path.join(ASSETS, 'marca', 'logo-texto.png')),
  })).replace(/</g, '\\u003c');
  const [claro, base, escuro] = linha.cores;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fonte(500)}${fonte(600)}${fonte(700)}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${LARGURA}px;height:${ALTURA}px;overflow:hidden}
body{font-family:Fredoka,sans-serif;color:#fff;position:relative;background:radial-gradient(circle at 50% 38%, ${claro} 0%, ${base} 58%, ${escuro} 100%)}
.abs{position:absolute}
.deco{position:absolute;border-radius:50%;border:7px solid rgba(255,255,255,.25)}
.q{position:absolute;font-weight:700;color:rgba(255,255,255,.15)}
.contorno{-webkit-text-stroke:16px ${COR.noite};paint-order:stroke fill;font-weight:700;line-height:1.05;text-align:center}
.am{color:${COR.amarelo}}
#barra{left:0;top:0;height:16px;background:${COR.amarelo};box-shadow:0 3px 0 ${COR.noite}}
#selo{left:0;right:0;top:70px;text-align:center}
#selo span{display:inline-block;background:${COR.coral};color:#fff;font-weight:700;font-size:56px;padding:14px 44px;border-radius:999px;border:6px solid ${COR.noite};letter-spacing:2px}
#topo{left:60px;right:60px;top:150px;height:290px;display:flex;align-items:center;justify-content:center}
#topo .contorno{font-size:128px}
#cartao{left:84px;top:510px;width:912px;height:912px;border:14px solid ${COR.noite};border-radius:60px;overflow:hidden;box-shadow:20px 20px 0 ${COR.noite};background:${COR.noite}}
#cartao img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;opacity:0}
#carimbo{left:0;right:0;top:820px;text-align:center;opacity:0}
#carimbo span{display:inline-block;font-weight:700;font-size:170px;padding:10px 50px;border:16px solid;border-radius:40px;background:rgba(255,255,255,.92)}
#numero{left:84px;width:912px;top:640px;text-align:center;opacity:0}
#numero .v{font-size:190px}
#numero .r{font-size:70px;margin-top:10px}
#item{left:40px;top:1290px;width:220px;height:220px;border-radius:50%;background:${COR.amarelo};border:14px solid ${COR.noite};
  color:${COR.noite};font-weight:700;font-size:150px;display:flex;align-items:center;justify-content:center;opacity:0}
#quiz{left:110px;right:110px;top:640px;opacity:0}
.alt{display:flex;align-items:center;background:#fff;color:${COR.noite};border:12px solid ${COR.noite};border-radius:40px;
  box-shadow:12px 12px 0 ${COR.noite};height:200px;margin-bottom:56px;padding:0 36px;font-weight:600;font-size:66px}
.alt b{flex:0 0 120px;height:120px;border-radius:50%;background:${COR.amarelo};display:flex;align-items:center;justify-content:center;margin-right:32px;font-size:80px}
.alt.certa{background:${COR.verde};color:#fff}
#legenda{left:70px;right:70px;top:1460px;height:220px;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;align-content:center}
#legenda span{display:inline-block;font-size:84px;margin:0 20px;-webkit-text-stroke-width:14px}
#mascote{left:-4px;top:420px;width:300px;height:290px;transform-origin:50% 90%}
#mascote img{position:absolute;left:0;top:0;height:290px;filter:drop-shadow(0 10px 0 rgba(27,20,70,.35));opacity:0}
#fim{left:0;right:0;top:0;bottom:0;opacity:0}
#fim .pilula{display:inline-block;background:${COR.noite};color:#fff;font-weight:600;border-radius:999px;padding:20px 48px;font-size:54px}
</style></head><body>
<div id="decos"></div>
<div id="cartao" class="abs"></div>
<div id="numero" class="abs"><div class="v contorno"></div><div class="r contorno"></div></div>
<div id="carimbo" class="abs"><span></span></div>
<div id="quiz" class="abs"></div>
<div id="item" class="abs"></div>
<div id="fim" class="abs">
  <img id="fimMascote" class="abs" style="left:250px;top:560px;height:700px">
  <img id="fimLogo" class="abs" style="left:150px;top:1330px;width:780px">
  <div class="abs" style="left:0;right:0;top:1530px;text-align:center"><span class="pilula" id="pilula">Siga para uma curiosidade por dia</span></div>
</div>
<div id="topo" class="abs"><div class="contorno"></div></div>
<div id="selo" class="abs"><span></span></div>
<div id="mascote" class="abs"></div>
<div id="legenda" class="abs"></div>
<div id="barra" class="abs"></div>
<script>
const L = ${dados};
const $ = id => document.getElementById(id);
const lim = (x, a, b) => Math.max(a, Math.min(b, x));
const prog = (t, a, b) => lim((t - a) / Math.max(0.001, b - a), 0, 1);
// "pulo" com um pouquinho de passagem do ponto (fica vivo, não robótico)
const pulo = u => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };
const suave = u => u * u * (3 - 2 * u);

// título: *palavra* fica amarela; números também
function pintar(el, texto) {
  el.textContent = '';
  String(texto || '').split(/(\\*[^*]+\\*|\\d+(?:[.,]\\d+)*\\s?%?)/).forEach(parte => {
    if (!parte) return;
    const amarelo = /^\\*.*\\*$/.test(parte) || /^\\d/.test(parte);
    const s = document.createElement('span');
    s.textContent = parte.replace(/^\\*|\\*$/g, '');
    if (amarelo) s.className = 'am';
    el.appendChild(s);
  });
}
// diminui a fonte até o texto caber na caixa
function caber(caixa, el, maior) {
  let tam = maior; el.style.fontSize = tam + 'px';
  while ((el.scrollWidth > caixa.clientWidth || el.scrollHeight > caixa.clientHeight) && tam > 30) { tam -= 4; el.style.fontSize = tam + 'px'; }
}

// ---- montagem (uma vez): decoração, imagens, quiz
const decos = $('decos');
[[90, 300, 70, 0], [930, 160, 110, 1], [60, 1720, 90, 2], [980, 1580, 60, 3], [560, 1840, 46, 4]].forEach(([x, y, d, i]) => {
  const e = document.createElement('div'); e.className = 'deco'; e.dataset.x = x; e.dataset.y = y; e.dataset.i = i;
  Object.assign(e.style, { width: d + 'px', height: d + 'px' }); decos.appendChild(e);
});
[[120, 1080, 90, -12], [940, 470, 80, 14], [470, 90, 70, 8]].forEach(([x, y, tam, r], i) => {
  const e = document.createElement('div'); e.className = 'q'; e.textContent = '?'; e.dataset.x = x; e.dataset.y = y; e.dataset.r = r; e.dataset.i = i + 5;
  e.style.fontSize = tam + 'px'; decos.appendChild(e);
});
const imgs = [];
L.cenas.forEach(cena => cena.imagens.forEach(im => { const e = document.createElement('img'); e.src = im.src; $('cartao').appendChild(e); imgs.push({ e, im }); }));
if (L.quiz) L.quiz.alternativas.forEach((a, i) => {
  const d = document.createElement('div'); d.className = 'alt';
  const b = document.createElement('b'); b.textContent = 'ABC'[i];
  const s = document.createElement('span'); s.textContent = a;
  d.appendChild(b); d.appendChild(s); $('quiz').appendChild(d);
});
// as três caras do polvo ficam carregadas; o desenho só troca qual aparece
for (const [cara, src] of Object.entries(L.mascotes)) { const e = document.createElement('img'); e.src = src; e.dataset.cara = cara; $('mascote').appendChild(e); }
$('fimMascote').src = L.mascotes.rindo; $('fimLogo').src = L.logo;
$('selo').firstChild.textContent = L.selo || '';
let tituloAtual = null;

// ---- desenha o quadro do segundo t
window.desenhar = function (t) {
  const cena = L.cenas.find(x => t < x.fim) || L.cenas[L.cenas.length - 1];
  const dt = t - cena.inicio, dur = cena.fim - cena.inicio;
  const especial = ['alternativas', 'contagem', 'resposta'].includes(cena.papel);
  const fim = cena.tipo === 'fechamento';

  // barra de progresso e decoração flutuando devagar
  $('barra').style.width = (100 * lim(t / L.duracao, 0, 1)) + '%';
  for (const e of decos.children) {
    const i = +e.dataset.i;
    e.style.left = (+e.dataset.x + Math.sin(t * 0.6 + i) * 14) + 'px';
    e.style.top = (+e.dataset.y + Math.cos(t * 0.5 + i * 1.7) * 18) + 'px';
    if (e.dataset.r) e.style.transform = 'rotate(' + (+e.dataset.r + Math.sin(t + i) * 6) + 'deg)';
  }

  // título: entra "pulando" a cada cena. Na contagem, vira 3, 2, 1.
  let titulo = cena.tela || '';
  if (cena.papel === 'contagem') titulo = String(3 - Math.min(2, Math.floor(dt / (dur / 3))));
  const topo = $('topo'), tt = topo.firstChild;
  if (titulo !== tituloAtual) { pintar(tt, titulo); caber(topo, tt, cena.papel === 'contagem' ? 260 : fim ? 140 : 128); tituloAtual = titulo; }
  const desde = cena.papel === 'contagem' ? dt % (dur / 3) : dt;
  topo.style.top = fim ? '210px' : '150px';
  topo.style.transform = 'scale(' + (0.55 + 0.45 * pulo(prog(desde, 0, 0.3))) + ')';
  topo.style.opacity = prog(desde, 0, 0.12);

  // selo do formato (QUIZ, TOP 3...): grande no gancho, depois some
  $('selo').style.opacity = L.selo && cena.tipo === 'gancho' ? 1 : 0;
  $('selo').style.transform = 'scale(' + (0.9 + 0.1 * Math.sin(t * 6)) + ')';

  // cartão com a imagem: entra pulando, inclinação alternada; imagem com movimento de câmera
  const cartao = $('cartao');
  const temImagem = cena.imagens.length > 0 && !fim;
  cartao.style.opacity = temImagem ? 1 : 0;
  const idx = L.cenas.indexOf(cena);
  cartao.style.transform = 'rotate(' + (idx % 2 ? 1.4 : -1.6) + 'deg) scale(' + (0.86 + 0.14 * pulo(prog(dt, 0, 0.32))) + ')';
  cartao.style.filter = cena.papel === 'numero' ? 'brightness(.45)' : 'none';
  for (const { e, im } of imgs) {
    if (t < im.inicio - 0.01 || t >= im.fim || !temImagem) { e.style.opacity = 0; continue; }
    const u = prog(t, im.inicio, im.fim);
    const primeira = cena.imagens[0] === im;
    e.style.opacity = primeira ? 1 : prog(t, im.inicio, im.inicio + 0.18);
    let s = 1.12, x = 0, y = 0;
    if (im.mov === 'aproxima') s = 1 + 0.14 * suave(u);
    else if (im.mov === 'afasta') s = 1.14 - 0.14 * suave(u);
    else if (im.mov === 'esquerda') x = 4 - 8 * suave(u);
    else if (im.mov === 'direita') x = -4 + 8 * suave(u);
    else if (im.mov === 'sobe') y = 4 - 8 * suave(u);
    e.style.transform = 'translate(' + x + '%,' + y + '%) scale(' + s + ')';
  }

  // Top 3: número da posição (3, 2, 1)
  const item = $('item');
  item.style.opacity = cena.papel === 'item' ? 1 : 0;
  if (cena.papel === 'item') { item.textContent = cena.item; item.style.transform = 'rotate(-10deg) scale(' + pulo(prog(dt, 0.05, 0.4)) + ')'; }

  // Mito ou verdade: carimbo
  const carimbo = $('carimbo');
  carimbo.style.opacity = cena.papel === 'veredito' ? prog(dt, 0.1, 0.18) : 0;
  if (cena.papel === 'veredito') {
    const sp = carimbo.firstChild, mito = L.veredito === 'MITO';
    sp.textContent = mito ? 'MITO' : 'VERDADE';
    sp.style.color = sp.style.borderColor = mito ? '${COR.coral}' : '${COR.verde}';
    carimbo.style.transform = 'rotate(-12deg) scale(' + (2.2 - 1.2 * suave(prog(dt, 0.1, 0.32))) + ')';
  }

  // Número absurdo: sobe de 0 até o valor na primeira metade da cena
  const num = $('numero');
  num.style.opacity = cena.papel === 'numero' ? prog(dt, 0, 0.2) : 0;
  if (cena.papel === 'numero' && L.numero) {
    const u = suave(prog(dt, 0.1, Math.max(0.6, dur * 0.55)));
    num.children[0].textContent = L.numero.valor != null ? Math.round(L.numero.valor * u).toLocaleString('pt-BR') : L.numero.texto;
    num.children[1].textContent = L.numero.rotulo;
    num.style.transform = 'scale(' + (0.7 + 0.3 * pulo(prog(dt, 0, 0.35))) + ')';
  }

  // Quiz: alternativas aparecem uma a uma; na resposta, a certa fica verde
  const quiz = $('quiz');
  quiz.style.opacity = especial ? 1 : 0;
  if (especial && L.quiz) [...quiz.children].forEach((d, i) => {
    let vis = 1, sc = 1;
    if (cena.papel === 'alternativas') { const ini = i * dur / 3 * 0.85; vis = prog(dt, ini, ini + 0.15); sc = 0.8 + 0.2 * pulo(prog(dt, ini, ini + 0.3)); }
    const certa = cena.papel === 'resposta' && i === L.quiz.certa;
    d.className = 'alt' + (certa ? ' certa' : '');
    if (cena.papel === 'resposta') { vis = certa ? 1 : 0.3; sc = certa ? 1 + 0.08 * pulo(prog(dt, 0.1, 0.4)) : 0.95; }
    d.style.opacity = vis; d.style.transform = 'scale(' + sc + ')';
  });

  // fechamento: polvo grande, logo e "Siga" pulsando
  const fimEl = $('fim');
  fimEl.style.opacity = fim ? prog(dt, 0, 0.2) : 0;
  $('fimMascote').style.transform = 'translateY(' + (Math.sin(t * 3) * 14) + 'px) scale(' + (0.7 + 0.3 * pulo(prog(dt, 0, 0.4))) + ')';
  $('pilula').style.transform = 'scale(' + (1 + 0.05 * Math.sin(t * 7)) + ')';

  // polvo espiando no canto: balança, e a cara muda conforme a cena
  const m = $('mascote');
  m.style.opacity = fim ? 0 : 1;
  const cara = cena.tipo === 'gancho' || cena.papel === 'contagem' ? 'surpreso' : ['veredito', 'resposta', 'numero'].includes(cena.papel) ? 'rindo' : 'curioso';
  for (const e of m.children) e.style.opacity = e.dataset.cara === cara ? 1 : 0;
  m.style.transform = 'translateY(' + (Math.sin(t * 2.6) * 10) + 'px) rotate(' + (-8 + Math.sin(t * 1.9) * 4) + 'deg)';

  // legenda palavra por palavra: a palavra falada fica amarela e maior
  const leg = L.legendas.find(x => t >= x.inicio && t < x.fim);
  const caixa = $('legenda');
  if (caixa.dataset.de !== String(leg ? leg.inicio : -1)) {
    caixa.textContent = ''; caixa.dataset.de = String(leg ? leg.inicio : -1);
    if (leg) leg.palavras.forEach(p => { const s = document.createElement('span'); s.className = 'contorno'; s.textContent = p.texto; caixa.appendChild(s); });
    let tam = 84;
    const spans = [...caixa.children];
    const cabe = () => caixa.scrollHeight <= caixa.clientHeight + 2 && spans.every(s => s.offsetWidth <= caixa.clientWidth);
    while (spans.length && !cabe() && tam > 40) { tam -= 4; spans.forEach(s => { s.style.fontSize = tam + 'px'; }); }
  }
  if (leg) [...caixa.children].forEach((s, i) => {
    const p = leg.palavras[i], agora = t >= p.inicio && t < p.fim;
    s.className = 'contorno' + (agora ? ' am' : '');
    s.style.transform = "scale(" + (agora ? 1.06 : 1) + ")";
  });
  caixa.style.transform = 'scale(' + (leg ? 0.85 + 0.15 * pulo(prog(t, leg.inicio, leg.inicio + 0.18)) : 1) + ')';
};
window.pronto = Promise.all([document.fonts.ready].concat([...document.images].map(i => i.decode().catch(() => null))));
</script></body></html>`;
}

// ------------------------------------------------------------------ navegador
// O servidor do GitHub (ubuntu-latest) já vem com o Google Chrome; aqui só apontamos para ele.
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
async function abrirPagina(linha) {
  const { chromium } = require('playwright-core');
  if (!CHROME) throw new Error('Chrome não encontrado no servidor (defina CHROME_PATH)');
  const nav = await chromium.launch({ executablePath: CHROME, args: ['--allow-file-access-from-files', '--disable-web-security'] });
  const pag = await nav.newPage({ viewport: { width: LARGURA, height: ALTURA } });
  const html = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sabia-html-')), 'video.html');
  fs.writeFileSync(html, htmlAnimacao(linha));
  await pag.goto('file://' + html);
  await pag.evaluate(() => window.pronto);
  return { nav, pag };
}

// Fotografa o vídeo inteiro, quadro a quadro, e manda direto para o FFmpeg (MP4 sem som).
async function renderizarVideo(linha, destino) {
  const { nav, pag } = await abrirPagina(linha);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', destino], { stdio: ['pipe', 'ignore', 'pipe'] });
  let erro = '';
  ff.stderr.on('data', d => { erro += d; });
  const terminou = new Promise(r => ff.on('close', r));
  try {
    const quadros = Math.ceil(linha.duracao * FPS);
    for (let f = 0; f < quadros; f++) {
      await pag.evaluate(t => window.desenhar(t), f / FPS);
      const jpg = await pag.screenshot({ type: 'jpeg', quality: 90 });
      if (!ff.stdin.write(jpg)) await new Promise(r => ff.stdin.once('drain', r));
    }
  } finally { ff.stdin.end(); await nav.close(); }
  const codigo = await terminou;
  if (codigo !== 0) throw new Error('FFmpeg (quadros do vídeo): ' + erro.slice(0, 300));
  return destino;
}

// Algumas "fotos" do vídeo em segundos escolhidos (para o Quadro de exemplo). tempos = [s, s, ...]
async function fotografar(linha, tempos, pasta) {
  const { nav, pag } = await abrirPagina(linha);
  const saida = [];
  try {
    for (const [i, t] of tempos.entries()) {
      await pag.evaluate(x => window.desenhar(x), t);
      const destino = path.join(pasta, 'quadro' + (i + 1) + '.png');
      await pag.screenshot({ path: destino, type: 'png' });
      saida.push(destino);
    }
  } finally { await nav.close(); }
  return saida;
}

module.exports = { LARGURA, ALTURA, FPS, COR, htmlAnimacao, renderizarVideo, fotografar };
