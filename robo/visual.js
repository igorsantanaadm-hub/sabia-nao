// 🎨 Visual do Sabia Não?: monta as telas (1080×1920) em HTML e tira "foto" com o Chrome (Playwright).
// Cores e fonte vêm do kit da marca (assets/marca/LEIA-ME.md).
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');

const LARGURA = 1080, ALTURA = 1920;
const COR = { turquesa: '#19B5A9', turquesaClaro: '#2ED3C6', coral: '#FF5A6E', amarelo: '#FFCB3D', noite: '#1B1446', branco: '#FFFFFF' };
const ASSETS = path.join(c.RAIZ, 'assets');
const arq = p => 'file://' + path.resolve(p);

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
// Números e a palavra entre *asteriscos* ficam em amarelo
const destacar = s => esc(s).replace(/\*([^*]+)\*/g, '<b class="am">$1</b>').replace(/(\d+(?:[.,]\d+)*\s?%?)/g, '<b class="am">$1</b>');

// ------------------------------------------------------------------ peças comuns
function cabeca() {
  const fonte = p => '@font-face{font-family:Fredoka;font-weight:' + p + ';src:url(' + arq(path.join(ASSETS, 'fontes', 'fredoka-latin-' + p + '-normal.woff2')) + ')}';
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + fonte(500) + fonte(600) + fonte(700) + `
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${LARGURA}px;height:${ALTURA}px;overflow:hidden}
body{font-family:Fredoka,sans-serif;color:${COR.branco};position:relative;
  background:radial-gradient(circle at 50% 38%, ${COR.turquesaClaro} 0%, ${COR.turquesa} 58%, #109488 100%)}
.deco{position:absolute;border-radius:50%;border:7px solid rgba(255,255,255,.28)}
.q{position:absolute;font-weight:700;color:rgba(255,255,255,.16)}
.contorno{-webkit-text-stroke:16px ${COR.noite};paint-order:stroke fill;font-weight:700;line-height:1.05;text-align:center}
.am{color:${COR.amarelo};font-weight:700}
.topo{position:absolute;left:60px;right:60px;top:130px;height:290px;display:flex;align-items:center;justify-content:center}
.topo .contorno{font-size:128px}
.cartao{position:absolute;left:84px;top:510px;width:912px;height:912px;border:14px solid ${COR.noite};border-radius:60px;overflow:hidden;
  box-shadow:20px 20px 0 ${COR.noite};transform:rotate(-1.6deg);background:${COR.noite}}
.cartao img{width:100%;height:100%;object-fit:cover;display:block}
.legenda{position:absolute;left:80px;right:80px;top:1470px;height:200px;display:flex;align-items:center;justify-content:center}
.legenda .contorno{font-size:80px;-webkit-text-stroke-width:13px}
.ativa{color:${COR.amarelo};display:inline-block;transform:translateY(-8px)}
.mascote{position:absolute;filter:drop-shadow(0 10px 0 rgba(27,20,70,.35))}
.pilula{display:inline-block;background:${COR.noite};color:${COR.branco};font-weight:600;border-radius:999px;padding:18px 44px;font-size:52px}
</style></head><body>` + decoracao();
}
function decoracao() {
  const circ = [[90, 260, 70], [930, 120, 110], [60, 1700, 90], [980, 1560, 60], [560, 1830, 46]];
  const q = [[120, 1060, 90, -12], [940, 470, 80, 14], [470, 60, 70, 8]];
  return circ.map(([x, y, d]) => `<div class="deco" style="left:${x}px;top:${y}px;width:${d}px;height:${d}px"></div>`).join('') +
    q.map(([x, y, t, r]) => `<div class="q" style="left:${x}px;top:${y}px;font-size:${t}px;transform:rotate(${r}deg)">?</div>`).join('');
}
// Diminui a fonte até o texto caber na caixa (roda dentro da página)
const AJUSTE = `<script>
document.querySelectorAll('[data-caber]').forEach(caixa => {
  const t = caixa.firstElementChild; let tam = parseFloat(getComputedStyle(t).fontSize);
  while ((t.scrollWidth > caixa.clientWidth || t.scrollHeight > caixa.clientHeight) && tam > 30) { tam -= 4; t.style.fontSize = tam + 'px'; }
});
document.body.dataset.pronto = '1';
</script></body></html>`;
const mascote = (expressao, estilo) => `<img class="mascote" src="${arq(path.join(ASSETS, 'marca', 'polvo-' + expressao + '.png'))}" style="${estilo}">`;

// ------------------------------------------------------------------ telas
// tipo: 'gancho' | 'cena' | 'fechamento'
// Legenda palavra por palavra (karaokê): a palavra que está sendo falada (ativa = posição, 0 = primeira) fica amarela
// e um pouco maior; as outras ficam brancas. Sem "ativa", a legenda sai como antes (números em amarelo).
// O texto é o mesmo em todas as telas do trecho, então o tamanho da fonte não pula de uma palavra para a outra.
function legendaHtml(texto, ativa) {
  if (ativa == null) return destacar(texto);
  return String(texto).trim().split(/\s+/).map((p, i) => i === ativa ? `<span class="ativa">${esc(p)}</span>` : esc(p)).join(' ');
}
// dados: { tela, legenda, ativa (palavra acesa da legenda), imagem (caminho do jpg), serie (etiqueta "Arquivo Bicho #4", só no gancho) }
function htmlTela(tipo, dados) {
  let h = cabeca();
  if (tipo === 'fechamento') {
    h += `<div class="topo" data-caber style="top:210px"><div class="contorno" style="font-size:140px">${destacar(dados.tela || 'E você, *sabia*?')}</div></div>`;
    h += mascote('rindo', 'left:250px;top:560px;height:700px');
    h += `<img src="${arq(path.join(ASSETS, 'marca', 'logo-texto.png'))}" style="position:absolute;left:150px;top:1330px;width:780px">`;
    h += `<div style="position:absolute;left:0;right:0;top:1520px;text-align:center"><span class="pilula">Siga para uma curiosidade por dia</span></div>`;
    return h + AJUSTE;
  }
  // etiqueta da série (só no gancho), pequena, acima do texto do topo
  if (dados.serie) h += `<div style="position:absolute;left:0;right:0;top:40px;text-align:center"><span class="pilula" ` +
    `style="font-size:44px;padding:12px 38px;letter-spacing:2px;background:${COR.coral}">${esc(String(dados.serie).toUpperCase())}</span></div>`;
  h += `<div class="topo" data-caber><div class="contorno">${destacar(dados.tela)}</div></div>`;
  h += `<div class="cartao">${dados.imagem ? `<img src="${arq(dados.imagem)}">` : ''}</div>`;
  if (dados.legenda) h += `<div class="legenda" data-caber><div class="contorno">${legendaHtml(dados.legenda, dados.ativa)}</div></div>`;
  h += tipo === 'gancho'
    ? mascote('surpreso', 'left:-6px;top:440px;height:310px;transform:rotate(-8deg)')
    : mascote('curioso', 'left:-4px;top:420px;height:270px;transform:rotate(-8deg)');
  return h + AJUSTE;
}

// ------------------------------------------------------------------ renderização
// O servidor do GitHub (ubuntu-latest) já vem com o Google Chrome; aqui só apontamos para ele.
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
async function abrirNavegador(extras = []) {   // extras: opções a mais do Chrome (o papel 3D pede o desenho 3D por processador)
  const { chromium } = require('playwright-core');
  if (!CHROME) throw new Error('Chrome não encontrado no servidor (defina CHROME_PATH)');
  return chromium.launch({ executablePath: CHROME, args: ['--allow-file-access-from-files', '--disable-web-security', ...extras] });
}
// Gera um PNG de cada tela. telas = [{ html, destino }]
async function renderizar(telas) {
  const nav = await abrirNavegador();
  try {
    const pag = await nav.newPage({ viewport: { width: LARGURA, height: ALTURA } });
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'sabia-html-'));
    for (const [i, t] of telas.entries()) {
      const html = path.join(pasta, 'tela' + i + '.html');
      fs.writeFileSync(html, t.html);
      await pag.goto('file://' + html);
      await pag.waitForFunction(() => document.body.dataset.pronto === '1');
      await pag.evaluate(() => document.fonts.ready);
      fs.mkdirSync(path.dirname(t.destino), { recursive: true });
      await pag.screenshot({ path: t.destino, type: 'png' });
    }
  } finally { await nav.close(); }
  return telas.map(t => t.destino);
}

module.exports = { LARGURA, ALTURA, COR, htmlTela, renderizar, destacar, abrirNavegador };
