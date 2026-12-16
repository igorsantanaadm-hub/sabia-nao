// 🖥️ VÍDEO DEITADO (16:9) do compilado da semana (16/12/2026, adaptado do resumo da semana do VARzeiro)
// O robô já sabe fazer o vídeo em pé (1080×1920, robo/animacao.js). Para o vídeo longo do YouTube, em vez de redesenhar
// todas as telas, o vídeo em pé entra do lado ESQUERDO da tela deitada (1920×1080) e o lado DIREITO vira um PAINEL:
// a marca, "Compilado da semana", o capítulo da vez em letra grande e a lista de capítulos (o que já passou fica
// apagado, o atual em coral). Cada CAPÍTULO é uma curiosidade, que pode ter várias cenas: o painel só troca quando
// muda a curiosidade. Tudo feito aqui: HTML → PNG (Chrome) → FFmpeg.
// Também gera a CAPA (1280×720) e uma PRÉVIA leve para o Telegram (o bot só manda vídeo até 50 MB).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');
const v = require('./visual');

const L = 1920, A = 1080;                       // tela deitada (Full HD)
const VIDEO_L = 608, VIDEO_X = 96;              // o vídeo em pé, reduzido para 608×1080, encostado à esquerda
const COR = v.COR;                              // cores da marca (assets/marca/LEIA-ME.md)
const ASSETS = path.join(c.RAIZ, 'assets');
// endereço file:/// que funciona no Linux (servidor) e no Windows, mesmo com espaço no caminho
const arq = p => 'file:///' + encodeURI(path.resolve(p).replace(/\\/g, '/').replace(/^\//, ''));

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
const semAsterisco = s => String(s || '').replace(/\*/g, '');

// ================================================================== regras puras (testáveis sem internet)

// 75.4 → "1:15" · 3725 → "1:02:05" (o formato que o YouTube entende como capítulo na descrição)
function tempo(seg) {
  const s = Math.max(0, Math.floor(seg)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const dd = n => String(n).padStart(2, '0');
  return h ? h + ':' + dd(m) + ':' + dd(r) : m + ':' + dd(r);
}

// Capítulo de cada cena: cena.capitulo_n (0, 1, 2… = a curiosidade). Cena sem esse campo vira um capítulo sozinha.
const capituloDaCena = (roteiro, i) => {
  const cn = ((roteiro && roteiro.cenas) || [])[i] || {};
  return Number.isInteger(cn.capitulo_n) ? cn.capitulo_n : i;
};
// Título de um capítulo: roteiro.capitulos[n].titulo (compilado) ou, sem isso, o título/tela da cena
function tituloCapitulo(roteiro, n) {
  const cap = ((roteiro && roteiro.capitulos) || [])[n];
  if (cap && cap.titulo) return semAsterisco(cap.titulo).trim();
  const cn = ((roteiro && roteiro.cenas) || [])[n] || {};
  return semAsterisco(cn.capitulo || cn.tela || 'Curiosidade ' + (n + 1)).trim();
}

// Capítulos a partir dos segmentos (legendas, com duração) e do roteiro.
// painel: um trecho por bloco (abertura, cada CURIOSIDADE, fechamento), com o início e o fim em segundos. Cenas
// seguidas da mesma curiosidade viram um trecho só.
// youtube: a lista da descrição. O YouTube só aceita capítulos com 10 s ou mais e o 1º em 0:00, então a abertura
// entra no 1º capítulo e o fechamento no último.
function capitulos(segs, roteiro) {
  const painel = [];
  let t = 0;
  for (const s of segs || []) {
    const cap = s.tipo === 'cena' ? capituloDaCena(roteiro, s.cena) : null;
    const ultimo = painel[painel.length - 1];
    if (ultimo && ultimo.tipo === s.tipo && ultimo.cap === cap) ultimo.fim += s.duracao;
    else painel.push({ tipo: s.tipo, cap, inicio: t, fim: t + s.duracao });
    t += s.duracao;
  }
  const youtube = [];
  for (const p of painel) {
    if (p.tipo !== 'cena') continue;
    const item = { inicio: youtube.length ? p.inicio : 0, titulo: tituloCapitulo(roteiro, p.cap) };
    const anterior = youtube[youtube.length - 1];
    // capítulo curto demais (menos de 10 s) se junta ao anterior
    if (anterior && p.inicio - anterior.inicio < 10) anterior.titulo += ' e ' + item.titulo;
    else youtube.push(item);
  }
  return { painel, youtube, total: t };
}

// Texto dos capítulos para a descrição do YouTube ("0:00 O verme que regenera o cérebro") (puro, testável)
const textoCapitulos = lista => (lista || []).map(x => tempo(x.inicio) + ' ' + x.titulo).join('\n');

// Bitrate da prévia do Telegram para caber em ~44 MB (puro, testável): kbit/s de vídeo, entre 250 e 1500
function bitratePrevia(duracao) {
  const total = Math.floor(44 * 8192 / Math.max(1, duracao));   // kbit/s que cabem em 44 MB
  return Math.max(250, Math.min(1500, total - 110));             // menos o áudio (96k) e uma folga
}

// ================================================================== telas (HTML)

function cabeca(largura, altura) {
  const fonte = p => '@font-face{font-family:Fredoka;font-weight:' + p + ';src:url("' + arq(path.join(ASSETS, 'fontes', 'fredoka-latin-' + p + '-normal.woff2')) + '")}';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fonte(500)}${fonte(600)}${fonte(700)}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${largura}px;height:${altura}px;overflow:hidden}
body{font-family:Fredoka,sans-serif;color:${COR.branco};position:relative;
  background:radial-gradient(circle at 75% 30%, ${COR.turquesaClaro} 0%, ${COR.turquesa} 55%, #109488 100%)}
.q{position:absolute;font-weight:700;color:rgba(255,255,255,.14)}
.contorno{-webkit-text-stroke:12px ${COR.noite};paint-order:stroke fill;font-weight:700}
.tag{position:absolute;font-weight:700;text-transform:uppercase;letter-spacing:2px;background:${COR.coral};color:#fff;border-radius:999px}
.am{color:${COR.amarelo}}
</style></head><body>`;
}
const logo = (x, y, largura) => `<img src="${arq(path.join(ASSETS, 'marca', 'logo-texto.png'))}" style="position:absolute;left:${x}px;top:${y}px;width:${largura}px">`;
const polvo = (expressao, estilo) => `<img src="${arq(path.join(ASSETS, 'marca', 'polvo-' + expressao + '.png'))}" style="position:absolute;${estilo}">`;
// diminui a fonte até caber na caixa, depois de a fonte carregar (mesma ideia do robo/visual.js)
const AJUSTE = `<script>
const caber = () => document.querySelectorAll('[data-caber]').forEach(caixa => {
  const t = caixa.firstElementChild; let tam = parseFloat(getComputedStyle(t).fontSize);
  while ((t.scrollWidth > caixa.clientWidth || t.scrollHeight > caixa.clientHeight) && tam > 20) { tam -= 2; t.style.fontSize = tam + 'px'; }
});
const pronto = () => { caber(); document.body.dataset.pronto = '1'; };
window.addEventListener('load', () => {
  const espera = Promise.all(['700 80px Fredoka', '600 40px Fredoka', '500 30px Fredoka'].map(f => document.fonts.load(f).catch(() => null)));
  Promise.race([espera.then(() => document.fonts.ready), new Promise(r => setTimeout(r, 8000))]).then(pronto, pronto);
});
</script></body></html>`;

// Painel de um trecho. dados: { semana: "14 a 20/12", titulos: [um por curiosidade], atual: índice (-1 abertura, -2 fim) }
function htmlPainel(dados) {
  const titulos = dados.titulos || [];
  const atual = dados.atual;
  const X = VIDEO_X + VIDEO_L + 96;           // começo do painel (800 px)
  let h = cabeca(L, A);
  h += `<div class="q" style="left:1760px;top:40px;font-size:150px;transform:rotate(14deg)">?</div>`;
  // moldura atrás do vídeo em pé (o vídeo entra por cima, no FFmpeg)
  h += `<div style="position:absolute;left:${VIDEO_X - 12}px;top:0;width:${VIDEO_L + 24}px;height:${A}px;background:${COR.noite};border-left:6px solid ${COR.amarelo};border-right:6px solid ${COR.amarelo}"></div>`;
  h += logo(X - 6, 40, 330);
  h += `<div class="tag" style="left:${X + 350}px;top:70px;font-size:30px;padding:10px 26px">Compilado da semana</div>`;
  h += `<div style="position:absolute;left:${X}px;top:160px;font-size:32px;font-weight:600;color:${COR.noite}">${esc(dados.semana || '')}</div>`;
  let rotulo, grande;
  if (atual === -1) { rotulo = titulos.length + ' curiosidades que saíram na semana'; grande = 'Prepare o seu *sabia não*!'; }
  else if (atual === -2) { rotulo = 'Valeu por assistir'; grande = 'Uma curiosidade por dia no *Sabia Não?*'; }
  else { rotulo = 'Capítulo ' + (atual + 1) + ' de ' + titulos.length; grande = titulos[atual] || ''; }
  h += `<div style="position:absolute;left:${X}px;top:230px;font-size:30px;font-weight:700;text-transform:uppercase;letter-spacing:2px;color:${COR.noite}">${esc(rotulo)}</div>`;
  const grandeHtml = esc(grande).replace(/\*([^*]+)\*/g, '<span class="am">$1</span>');
  h += `<div data-caber style="position:absolute;left:${X}px;right:250px;top:280px;height:220px;display:flex;align-items:center">` +
    `<div class="contorno" style="font-size:76px;line-height:1.08">${grandeHtml}</div></div>`;
  h += polvo(atual === -2 ? 'rindo' : atual === -1 ? 'surpreso' : 'curioso', 'right:40px;top:250px;height:250px;transform:rotate(6deg)');
  // lista de capítulos (até 11 linhas; com mais, mostra os vizinhos do atual)
  const max = 11;
  let ini = 0;
  if (titulos.length > max && atual >= 0) ini = Math.max(0, Math.min(titulos.length - max, atual - Math.floor(max / 2)));
  const linhas = titulos.slice(ini, ini + max);
  const altLinha = Math.min(46, Math.floor(450 / Math.max(1, linhas.length)) - 6);
  h += `<div style="position:absolute;left:${X}px;right:80px;top:520px;height:470px;display:flex;flex-direction:column;gap:6px;overflow:hidden">`;
  linhas.forEach((tt, j) => {
    const i = ini + j;
    const estado = atual === -2 || (atual >= 0 && i < atual) ? 'feito' : i === atual ? 'agora' : '';
    const cor = estado === 'agora' ? COR.branco : estado === 'feito' ? 'rgba(27,20,70,.45)' : COR.noite;
    const fundo = estado === 'agora' ? `background:${COR.coral};` : 'background:rgba(255,255,255,.28);';
    h += `<div style="${fundo}border-radius:14px;height:${altLinha}px;display:flex;align-items:center;gap:16px;padding:0 18px;flex:none;` +
      `font-size:${Math.round(altLinha * 0.56)}px;font-weight:600;color:${cor};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">` +
      `<span style="min-width:40px;font-weight:700;color:${estado === 'agora' ? COR.amarelo : 'inherit'}">${i + 1}</span>${esc(tt)}</div>`;
  });
  h += '</div>';
  h += `<div style="position:absolute;left:${X}px;right:80px;bottom:26px;font-size:22px;font-weight:500;color:rgba(27,20,70,.7);white-space:nowrap;overflow:hidden">` +
    'Fatos checados em fontes confiáveis · narração por IA · imagens ilustrativas</div>';
  return h + AJUSTE;
}

// Capa do YouTube (1280×720): foto de uma curiosidade, "COMPILADO DA SEMANA", o texto da capa, o polvo e o período
function htmlCapa(dados) {
  const W = 1280, H = 720;
  let h = cabeca(W, H);
  if (dados.imagem && fs.existsSync(dados.imagem)) {
    h += `<img src="${arq(dados.imagem)}" style="position:absolute;right:0;top:0;width:620px;height:100%;object-fit:cover">`;
    h += `<div style="position:absolute;inset:0;background:linear-gradient(90deg, ${COR.turquesa} 0%, ${COR.turquesa} 48%, rgba(25,181,169,0) 70%)"></div>`;
  }
  h += logo(50, 36, 300);
  h += `<div class="tag" style="left:56px;top:150px;font-size:36px;padding:10px 26px">Compilado da semana</div>`;
  const texto = esc(semAsterisco(dados.texto || '')).replace(/(\d+(?:[.,]\d+)*)/g, '<span class="am">$1</span>');
  h += `<div data-caber style="position:absolute;left:56px;width:760px;top:230px;height:350px;display:flex;align-items:center">` +
    `<div class="contorno" style="font-size:100px;line-height:1.02;text-transform:uppercase;-webkit-text-stroke-width:16px">${texto}</div></div>`;
  h += `<div style="position:absolute;left:56px;bottom:40px;font-size:36px;font-weight:700;color:${COR.noite}">${esc(dados.semana || '')}</div>`;
  h += polvo('surpreso', 'right:30px;bottom:10px;height:260px;transform:rotate(-6deg)');
  return h + AJUSTE;
}

// ================================================================== render (Chrome) e montagem (FFmpeg)

async function fotografar(telas, largura, altura) {
  const nav = await v.abrirNavegador();
  try {
    const pag = await nav.newPage({ viewport: { width: largura, height: altura } });
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'compilado-html-'));
    for (const [i, t] of telas.entries()) {
      const html = path.join(pasta, 'tela' + i + '.html');
      fs.writeFileSync(html, t.html);
      await pag.goto(arq(html));
      await pag.waitForFunction(() => document.body.dataset.pronto === '1', null, { timeout: 20000 });
      await pag.screenshot({ path: t.destino, type: t.destino.endsWith('.jpg') ? 'jpeg' : 'png', quality: t.destino.endsWith('.jpg') ? 90 : undefined });
    }
  } finally { await nav.close(); }
  return telas.map(t => t.destino);
}

const ff = (args, rotulo) => {
  try { return execFileSync('ffmpeg', ['-y', '-v', 'error'].concat(args), { encoding: 'utf8', maxBuffer: 1e8 }); }
  catch (e) { throw new Error('FFmpeg (' + rotulo + '): ' + String(e.stderr || e.message).slice(0, 400)); }
};

// vertical: MP4 em pé, já com som (saída de producao.produzir) · caps: capitulos() · titulos: um por curiosidade
// Devolve o caminho do MP4 deitado (1920×1080).
async function montar({ vertical, caps, titulos, semana, pasta, destino }) {
  const paineis = caps.painel.map((p, i) => ({ p, destino: path.join(pasta, 'painel' + String(i).padStart(2, '0') + '.png'),
    html: htmlPainel({ semana, titulos, atual: p.tipo === 'gancho' ? -1 : p.tipo === 'fechamento' ? -2 : p.cap }) }));
  await fotografar(paineis, L, A);
  // lista do FFmpeg: cada painel fica na tela pelo tempo do trecho dele (o último ganha folga; o vídeo manda no fim)
  const linhas = [];
  paineis.forEach((x, i) => {
    const dur = (x.p.fim - x.p.inicio) + (i === paineis.length - 1 ? 2 : 0);
    linhas.push("file '" + x.destino.replace(/\\/g, '/').replace(/'/g, "'\\''") + "'", 'duration ' + dur.toFixed(3));
  });
  linhas.push("file '" + paineis[paineis.length - 1].destino.replace(/\\/g, '/').replace(/'/g, "'\\''") + "'");
  const lista = path.join(pasta, 'paineis.txt');
  fs.writeFileSync(lista, linhas.join('\n') + '\n');
  ff(['-f', 'concat', '-safe', '0', '-i', lista, '-i', vertical, '-filter_complex',
    '[0:v]fps=30,scale=' + L + ':' + A + ',format=yuv420p,setsar=1[fundo];' +
    '[1:v]scale=' + VIDEO_L + ':' + A + ':flags=lanczos,setsar=1[cena];' +
    '[fundo][cena]overlay=' + VIDEO_X + ':0:shortest=1[saida]',
    '-map', '[saida]', '-map', '1:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-r', '30', '-c:a', 'copy', '-movflags', '+faststart', destino], 'vídeo deitado');
  return destino;
}

// Prévia leve para o Telegram (960×540, cabe em ~44 MB)
function previa(arquivo, duracao, destino) {
  const kbps = bitratePrevia(duracao);
  ff(['-i', arquivo, '-vf', 'scale=960:540', '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', kbps + 'k', '-maxrate', Math.round(kbps * 1.3) + 'k',
    '-bufsize', (kbps * 2) + 'k', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', destino], 'prévia');
  return destino;
}

async function capa({ imagem, texto, semana, destino }) {
  await fotografar([{ html: htmlCapa({ imagem, texto, semana }), destino }], 1280, 720);
  return destino;
}

module.exports = { L, A, VIDEO_L, VIDEO_X, tempo, capitulos, capituloDaCena, tituloCapitulo, textoCapitulos, bitratePrevia, htmlPainel, htmlCapa, montar, previa, capa };
