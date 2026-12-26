// 🎞️ Montagem ANIMADA do Sabia Não? (prova de 27/11): o vídeo é uma página que se desenha em qualquer instante
// (renderAt(t)); o Chrome fotografa quadro a quadro (30 por segundo) e o FFmpeg junta com a voz e a trilha.
// Sem pacote novo: usa o Playwright e o FFmpeg que o robô já tem. O polvo é o Lottie de assets/marca
// (tocador lottie-web, licença MIT, carregado do cdnjs; se não carregar, entra o PNG parado).
//
// Formato (decisões do Igor em 27/11): imagem em tela cheia se mexendo, transição entre cenas, título que
// "pula" na tela, números contando, legenda palavra por palavra, polvo em algumas cenas, barra de progresso.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');

const LARGURA = 1080, ALTURA = 1920, FPS = 30;
const ASSETS = path.join(c.RAIZ, 'assets');
const arq = p => 'file://' + path.resolve(p).replace(/\\/g, '/');

// ------------------------------------------------------------------ roteiro do filme (puro, testável)
// segs: segmentos da produção (um por palavra, com tipo, cena, tela, legenda, ativa, duracao)
// imagens: [gancho, cena 1, cena 2…] · devolve cenas (com imagem e polvo), trechos de legenda e palavras com tempo
function montarFilme(segs, imagens, opcoes = {}) {
  let t = 0;
  const cenas = [], trechos = [];
  for (const s of segs) {
    const inicio = t, fim = t + s.duracao; t = fim;
    const chave = s.tipo + '|' + s.cena;
    let cena = cenas[cenas.length - 1];
    if (!cena || cena.chave !== chave) {
      cena = { chave, tipo: s.tipo, inicio, fim, tela: s.tela || '',
        imagem: s.tipo === 'fechamento' ? null : s.tipo === 'gancho' ? imagens[0] : imagens[Math.min(s.cena + 1, imagens.length - 1)] };
      cenas.push(cena);
    }
    cena.fim = fim;
    let tr = trechos[trechos.length - 1];
    if (!tr || tr.legenda !== s.legenda || !s.ativa) { tr = { legenda: s.legenda, inicio, fim, palavras: [] }; trechos.push(tr); }
    tr.fim = fim;
    if (s.ativa != null) tr.palavras.push({ i: s.ativa, inicio, fim });
  }
  // polvo "depende do vídeo": surpreso no gancho, falando em cenas alternadas, rindo no fechamento
  let n = 0;
  for (const cena of cenas) {
    if (cena.tipo === 'gancho') cena.polvo = 'surpreso';
    else if (cena.tipo === 'fechamento') cena.polvo = 'rindo';
    else cena.polvo = n++ % 2 === 1 ? 'falando' : null;
  }
  // imagem num estilo visual (robo/estilos.js): a sequência de quadros vai junto da cena
  for (const cena of cenas) { const q = (opcoes.sequencias || {})[cena.imagem]; if (q) cena.sequencia = Object.assign({ inicio: require('./estilos').inicioDaSequencia(cena.tipo, q, cena.inicio) }, q); }
  return { total: t, fps: FPS, cenas, trechos, serie: opcoes.serie || '' };
}

// ------------------------------------------------------------------ a página que se desenha
function htmlFilme(filme) {
  const fonte = p => '@font-face{font-family:Fredoka;font-weight:' + p + ';src:url(' + arq(path.join(ASSETS, 'fontes', 'fredoka-latin-' + p + '-normal.woff2')) + ')}';
  const dados = Object.assign({}, filme, {
    cenas: filme.cenas.map(x => Object.assign({}, x, { imagem: x.imagem ? arq(x.imagem) : null },
      x.sequencia ? { sequencia: Object.assign({}, x.sequencia, { quadros: x.sequencia.quadros.map(arq) }) } : {})),
    polvoJson: JSON.parse(fs.readFileSync(path.join(ASSETS, 'marca', 'polvo-animado.json'), 'utf8')),
    polvoPng: arq(path.join(ASSETS, 'marca', 'polvo-novo.png')),
    logo: arq(path.join(ASSETS, 'marca', 'logo-texto.png')),
  });
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fonte(500)}${fonte(600)}${fonte(700)}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${LARGURA}px;height:${ALTURA}px;overflow:hidden;background:#1B1446;font-family:Fredoka,sans-serif;color:#fff}
.bg{position:absolute;inset:0;overflow:hidden}
.bg img{position:absolute;left:50%;top:50%;width:${ALTURA}px;height:${ALTURA}px;object-fit:cover;transform-origin:50% 50%}
.sombra-topo{position:absolute;left:0;right:0;top:0;height:640px;background:linear-gradient(#1B1446e6,#1B144600)}
.sombra-base{position:absolute;left:0;right:0;bottom:0;height:760px;background:linear-gradient(#1B144600,#1B1446f0)}
.contorno{-webkit-text-stroke:16px #1B1446;paint-order:stroke fill;font-weight:700;line-height:1.08;text-align:center}
.am{color:#FFCB3D}
#titulo{position:absolute;left:60px;right:60px;top:150px;height:300px;display:flex;align-items:center;justify-content:center;transform-origin:50% 60%}
#legenda{position:absolute;left:70px;right:70px;top:1440px;height:230px;display:flex;align-items:center;justify-content:center}
#legenda .contorno{-webkit-text-stroke-width:12px}
.p{display:inline-block;padding:0 6px;border-radius:20px;margin:4px -2px}
.p.on{background:#FF5A6E;-webkit-text-stroke-color:#1B1446}
#serie{position:absolute;left:0;right:0;top:56px;text-align:center}
#serie span{display:inline-block;background:#FF5A6E;color:#fff;font-weight:700;font-size:44px;letter-spacing:2px;padding:12px 38px;border-radius:999px}
#polvo{position:absolute;width:380px;height:380px}
#polvo img{width:100%;height:100%}
#barra{position:absolute;left:0;right:0;bottom:0;height:14px;background:#ffffff40}
#barra i{display:block;height:100%;width:0;background:#FFCB3D}
#fim{position:absolute;inset:0;background:radial-gradient(circle at 50% 38%,#2ED3C6 0%,#19B5A9 58%,#109488 100%);opacity:0}
#fim img.logo{position:absolute;left:150px;top:1330px;width:780px}
#fim .pilula{position:absolute;left:0;right:0;top:1530px;text-align:center}
#fim .pilula span{display:inline-block;background:#1B1446;color:#fff;font-weight:600;border-radius:999px;padding:18px 44px;font-size:52px}
#medir{position:absolute;left:-9999px;top:0}
</style></head><body>
<div class="bg" id="bgA"><img></div><div class="bg" id="bgB"><img></div>
<div class="sombra-topo"></div><div class="sombra-base"></div>
<div id="fim"><img class="logo" src="${dados.logo}"><div class="pilula"><span>Siga para uma curiosidade por dia</span></div></div>
<div id="serie"><span></span></div>
<div id="titulo"><div class="contorno"></div></div>
<div id="polvo"></div>
<div id="legenda"><div class="contorno"></div></div>
<div id="barra"><i></i></div>
<div id="medir" class="contorno"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js"></script>
<script>${require('./estilos').SCRIPT_SEQUENCIA}
const D = ${JSON.stringify(dados)};
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
const limita = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sai = x => 1 - Math.pow(1 - limita(x), 3);                                   // desacelera
const pula = x => { x = limita(x); const k = 1.70158; return 1 + (k + 1) * Math.pow(x - 1, 3) + k * Math.pow(x - 1, 2); }; // passa e volta

// título: *palavra* e números em amarelo; os números "contam" de 0 até o valor (fracao 0..1)
function tituloHtml(texto, fracao) {
  return esc(texto).replace(/\\*([^*]+)\\*/g, '<b class="am">$1</b>').replace(/\\d+(?:[.,]\\d+)*/g, m => {
    const inteiro = /^\\d+$/.test(m) ? Math.round(Number(m) * sai(fracao)) : m;
    return '<b class="am">' + inteiro + '</b>';
  });
}
// tamanho de fonte que cabe na caixa (medido uma vez por texto)
const medidas = new Map();
function caber(html, largura, altura, maximo) {
  const ch = largura + '|' + html; if (medidas.has(ch)) return medidas.get(ch);
  const m = $('#medir'); m.style.width = largura + 'px'; m.innerHTML = html;
  let tam = maximo; m.style.fontSize = tam + 'px';
  while ((m.scrollHeight > altura || m.scrollWidth > largura) && tam > 30) { tam -= 4; m.style.fontSize = tam + 'px'; }
  medidas.set(ch, tam); return tam;
}

// polvo: um tocador Lottie (ou o PNG parado, se o tocador não carregar)
let anim = null;
const marcador = Object.fromEntries((D.polvoJson.markers || []).map(m => [m.cm, m]));
if (window.lottie) anim = lottie.loadAnimation({ container: $('#polvo'), renderer: 'svg', loop: false, autoplay: false, animationData: D.polvoJson });
else $('#polvo').innerHTML = '<img src="' + D.polvoPng + '">';

let ultTitulo = '', ultTrecho = null, ultImgA = '', ultImgB = '';
// endereço da imagem da cena no instante t (foto parada ou o quadro certo do estilo)
const imagemEm = (cn, t) => cn.sequencia ? quadroDoEstilo(cn.sequencia, t) : cn.imagem;
function renderAt(t) {
  const cenas = D.cenas;
  let ci = cenas.findIndex(x => t >= x.inicio && t < x.fim); if (ci < 0) ci = cenas.length - 1;
  const cena = cenas[ci], local = t - cena.inicio, dur = Math.max(0.1, cena.fim - cena.inicio);
  const fechamento = cena.tipo === 'fechamento';

  // fundo: imagem em tela cheia, aproximando devagar e deslizando (cenas pares para um lado, ímpares para o outro)
  const anterior = cenas[ci - 1];
  const kb = (img, i, p) => { const lado = i % 2 ? -1 : 1;
    img.style.width = (cenas[i].sequencia ? ${LARGURA} : ${ALTURA}) + 'px';   // foto natural é quadrada; o estilo já vem em pé (senão seria cortado e ampliado)
    img.style.transform = 'translate(-50%,-50%) translateX(' + (lado * 40 * p) + 'px) scale(' + (1.06 + 0.12 * p) + ')'; };
  const A = $('#bgA img'), B = $('#bgB img');
  if (!fechamento) {
    const daB = imagemEm(cena, t); if (daB !== ultImgB) { B.src = daB; ultImgB = daB; }
    kb(B, ci, (local / dur));
    const entra = ci === 0 ? 1 : sai(local / 0.35);
    // a cena nova entra deslizando por cima da anterior; o gancho entra com um "soco" de zoom
    $('#bgB').style.transform = ci === 0 ? 'scale(' + (1 + 0.18 * (1 - sai(local / 0.45))) + ')' : 'translateX(' + ((1 - entra) * ${LARGURA} * (ci % 2 ? -1 : 1)) + 'px)';
    if (anterior && anterior.imagem && entra < 1) {
      const daA = imagemEm(anterior, t); if (daA !== ultImgA) { A.src = daA; ultImgA = daA; }
      $('#bgA').style.opacity = 1; kb(A, ci - 1, 1);
    } else $('#bgA').style.opacity = 0;
    $('#bgB').style.opacity = 1;
  }
  $('#fim').style.opacity = fechamento ? sai(local / 0.35) : 0;

  // título da cena: pula na tela; números contam nos primeiros 0,8 s
  // 25/12/2026: no gancho o título já nasce pronto (o quadro 0 é a capa nas redes)
  const lt = ci === 0 ? local + 5 : local;
  const html = tituloHtml(cena.tela, lt / 0.8);
  if (html !== ultTitulo) { const tam = caber(tituloHtml(cena.tela, 1), 960, 300, 124);
    $('#titulo .contorno').style.fontSize = tam + 'px'; $('#titulo .contorno').innerHTML = html; ultTitulo = html; }
  const pt = fechamento ? 1 : pula(lt / 0.35);
  $('#titulo').style.transform = 'scale(' + (0.5 + 0.5 * pt) + ')';
  $('#titulo').style.opacity = limita(lt / 0.12);
  $('#titulo').style.top = fechamento ? '210px' : '150px';

  // etiqueta da série: só no gancho
  $('#serie span').textContent = D.serie;
  $('#serie').style.opacity = cena.tipo === 'gancho' && D.serie ? 1 : 0;

  // legenda palavra por palavra: a palavra falada ganha um fundo coral e dá um pulinho
  const tr = D.trechos.find(x => t >= x.inicio && t < x.fim) || D.trechos[D.trechos.length - 1];
  const leg = $('#legenda .contorno');
  if (tr !== ultTrecho) {
    const palavras = String(tr.legenda || '').trim().split(/\\s+/);
    const h = palavras.map((p, i) => '<span class="p" data-i="' + i + '">' + esc(p) + '</span>').join(' ');
    leg.style.fontSize = caber(h, 940, 230, 84) + 'px'; leg.innerHTML = h; ultTrecho = tr;
  }
  const w = tr.palavras.find(x => t >= x.inicio && t < x.fim);
  leg.querySelectorAll('.p').forEach(el => {
    const on = w && Number(el.dataset.i) === w.i;
    el.className = on ? 'p on' : 'p';
    el.style.transform = on ? 'translateY(' + (-12 * Math.sin(Math.PI * limita((t - w.inicio) / 0.18))) + 'px)' : '';
  });
  $('#legenda').style.opacity = fechamento && !tr.legenda ? 0 : 1;
  // no fechamento a legenda sobe, para não cobrir o logo e o "Siga…"
  $('#legenda').style.top = fechamento ? '1070px' : '1440px';

  // polvo: entra deslizando pela esquerda; no fechamento, grande no meio
  const pv = $('#polvo');
  if (cena.polvo) {
    const grande = fechamento;
    const tam = grande ? 560 : 380;
    pv.style.width = pv.style.height = tam + 'px';
    const x = grande ? (${LARGURA} - tam) / 2 : 20, y = grande ? 470 : 1040;
    const entra = sai(local / 0.4);
    pv.style.transform = 'translate(' + (grande ? x : x - (1 - entra) * 420) + 'px,' + y + 'px)';
    pv.style.opacity = 1;
    const m = marcador[cena.polvo];
    if (anim && m) anim.goToAndStop(m.tm + Math.floor(local * 30) % m.dr, true);
  } else pv.style.opacity = 0;

  // barra de progresso
  $('#barra i').style.width = (100 * limita(t / D.total)) + '%';
  // imagem num estilo: só fotografa quando o quadro novo já carregou
  if (cena.sequencia || (anterior && anterior.sequencia)) return Promise.all([A, B].map(i => i.src ? i.decode().catch(() => {}) : 0));
}
window.renderAt = renderAt;
document.fonts.ready.then(() => { renderAt(0); document.body.dataset.pronto = '1'; });
</script></body></html>`;
}

// ------------------------------------------------------------------ fotografar quadro a quadro
// devolve o padrão dos arquivos (para o FFmpeg) e quantos quadros saíram
async function fotografar(filme, pasta) {
  const { chromium } = require('playwright-core');
  const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
  const nav = await chromium.launch({ executablePath: CHROME, args: ['--allow-file-access-from-files', '--disable-web-security'] });
  const quadros = Math.ceil(filme.total * FPS);
  try {
    const pag = await nav.newPage({ viewport: { width: LARGURA, height: ALTURA } });
    const html = path.join(pasta, 'filme.html');
    fs.writeFileSync(html, htmlFilme(filme));
    await pag.goto(arq(html));
    await pag.waitForFunction(() => document.body.dataset.pronto === '1', null, { timeout: 60000 });
    await pag.evaluate(() => Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))));
    const dir = path.join(pasta, 'quadros'); fs.mkdirSync(dir, { recursive: true });
    for (let q = 0; q < quadros; q++) {
      await pag.evaluate(t => window.renderAt(t), q / FPS);
      await pag.screenshot({ path: path.join(dir, 'q' + String(q).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92 });
      if (q % 150 === 0) c.log('  quadro ' + q + '/' + quadros);
    }
    return { padrao: path.join(dir, 'q%05d.jpg'), quadros };
  } finally { await nav.close(); }
}

module.exports = { montarFilme, htmlFilme, fotografar, FPS };
