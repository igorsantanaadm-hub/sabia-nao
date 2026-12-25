// 📄 Papel 3D: filma o diorama de papel (cena.js) quadro a quadro, sem placa de vídeo. DEMORA de propósito (o Igor aprovou):
// alguns minutos por foto. Quem chama é robo/estilos.js. Bibliotecas: papercraft (MIT, cópia nesta pasta) e three (MIT, npm).
const fs = require('fs');
const path = require('path');

// O cenário sai do assunto da pauta (a 1ª regra que casar vence); sem pista, um dos neutros, pela semente
const CENARIOS = [
  ['estadio', /futebol|est[aá]dio|campeonato|\bgols?\b|jogador|t[eé]cnico|\bcopa\b|libertadores|brasileir[aã]o|torcida|est[aá]dio|sele[cç][aã]o/i],
  ['mar', /\bmar(es|inh\w*)?\b|oceano|praia|navio|barco|peixe|baleia|tubar[aã]o|polvo|pesc|\brios?\b|ilha|porto\b|[aá]gua|chuva|enchente/i],
  ['noite', /espa[cç]o|planeta|\blua\b|estrela|gal[aá]xia|nasa|foguete|sat[eé]lite|astronaut|telesc[oó]pio|\bnoite\b|marte\b|cometa|sono\b/i],
  ['neve', /\bneve\b|\bgelo\b|ant[aá]rtica|[aá]rtico|\bfrio\b|geada|inverno|pinguim|urso polar|natal\b/i],
  ['dinheiro', /sal[aá]rio|d[oó]lar|juros|selic|infla[cç][aã]o|imposto|dinheiro|banco|econom|pre[cç]o|bilh|milh[oõ]|\bpix\b|aposent|cr[eé]dito|empres|mercado/i],
  ['sertao', /sert[aã]o|nordeste|caatinga|deserto|seca\b|cacto|camelo|egito|calor/i],
  ['floresta', /floresta|amaz[oô]nia|\bmata\b|selva|macaco|on[cç]a|p[aá]ssaro|inseto|[aá]rvore|planta|cogumelo|bicho|animal|animais/i],
  ['cidade', /cidade|pr[eé]dio|tr[aâ]nsito|metr[oô]|[oô]nibus|carro|prefeit|governo|congresso|senado|c[aâ]mara|ministr|presidente|lei\b|justi[cç]a|hospital|escola|celular|internet|tecnologia/i],
  ['campo', /campo|fazenda|agro|soja|caf[eé]|gado|\bboi\b|vaca|rural|colheita|leite/i],
];
function cenarioDe(texto, numero = 0) {
  const limpo = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');   // sem acento: senão "salário" vira "sala" + "rio" e cai no mar
  const achou = CENARIOS.find(([, regra]) => regra.test(limpo));
  return achou ? achou[0] : ['campo', 'cidade', 'floresta'][Math.abs(numero) % 3];
}

const LARG = 720, ALT = 1280;      // 2/3 do tamanho final: a textura de papel disfarça e filma bem mais rápido
const ABERTURA = 26, PASSEIO = 30; // quadros: o mundo se abrindo e o passeio da câmera (depois vai e volta)

async function sequenciaDePapel(foto, pasta, nome, o) {
  const abertura = o.abertura || ABERTURA, passeio = o.passeio || PASSEIO;   // menos quadros só nos testes
  const raiz = __dirname, url = a => 'file://' + a.split(path.sep).map(encodeURIComponent).join('/');
  const three = path.join(path.dirname(require.resolve('three')), 'three.module.js');
  const tipo = /\.png$/i.test(foto) ? 'png' : 'jpeg';
  const dados = { cenario: o.cenario || cenarioDe(o.texto, o.numero), semente: 11 + (o.numero || 0) * 13 + String(o.id || '').split('').reduce((s, x) => (s * 31 + x.charCodeAt(0)) % 9973, 7),
    foto: 'data:image/' + tipo + ';base64,' + fs.readFileSync(foto).toString('base64') };
  const html = path.join(pasta, nome + '-papel.html');
  fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden}canvas{display:block}</style>' +
    '<script type="importmap">' + JSON.stringify({ imports: { three: url(three), 'papercraft/': url(path.join(raiz, 'papercraft')) + '/' } }) + '</script><body>' +
    '<script>window.PAPEL=' + JSON.stringify(dados) + '</script><script type="module" src="' + url(path.join(raiz, 'cena.js')) + '"></script>');
  const nav = await o.abrirNavegador(['--allow-file-access-from-files', '--disable-web-security', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']);   // 3D sem placa de vídeo
  try {
    const pag = await nav.newPage();
    const erros = []; pag.on('pageerror', e => erros.push(e.message));
    await (pag.setViewportSize ? pag.setViewportSize({ width: LARG, height: ALT }) : pag.setViewport({ width: LARG, height: ALT }));   // Playwright ou Puppeteer
    await pag.goto(url(html) + '?capture&size=' + LARG + 'x' + ALT);
    const limite = Date.now() + 240000;
    while (!(await pag.evaluate(() => !!(window.PAPEL_H && window.__papercraft)))) {
      if (erros.length || Date.now() > limite) throw new Error('o diorama não abriu' + (erros.length ? ': ' + erros[0] : ' em 4 min'));
      await new Promise(r => setTimeout(r, 500));
    }
    await pag.evaluate(async () => { await window.__papercraft.ready; window.__papercraft.restart(); });
    const quadros = [], filmar = async n => { const a = path.join(pasta, nome + '-p' + n + '.jpg'); await pag.screenshot({ path: a, type: 'jpeg', quality: 92, timeout: 120000 }); quadros.push(a); };
    for (let q = 0; q < abertura; q++) { await pag.evaluate(s => { window.__papercraft.step(s); }, 2.6 / abertura); await filmar('a' + String(q).padStart(2, '0')); }
    for (let q = 1; q <= passeio; q++) { await pag.evaluate(([k, s]) => { window.PAPEL_CAMERA(k); window.__papercraft.step(s); }, [q / passeio, 1 / 12]); await filmar('b' + String(q).padStart(2, '0')); }
    if (erros.length) throw new Error('erro no diorama: ' + erros[0]);
    return { quadros: quadros.concat(quadros.slice(abertura, -1).reverse()), laco: abertura };   // passeio de ida e volta
  } finally { await nav.close().catch(() => {}); }
}

module.exports = { sequenciaDePapel, cenarioDe, CENARIOS };
