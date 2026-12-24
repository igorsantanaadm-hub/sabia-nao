// 🎥 Filma as cenas montadas por código: bonecos em cenário 3D, palco animado e peças 3D. Nenhuma cena é pronta: cada uma sai de
// uma receita feita com a fala da pauta (diretor.js). Quem chama é robo/estilos.js, no mesmo formato dos outros estilos.
const fs = require('fs');
const path = require('path');
const diretor = require('./diretor');

const SEGUNDOS = 7, VOLTA = 2;      // cada cena dura 7 s; se a fala for maior, os 2 s finais vão e voltam
const LARG = 720, ALT = 1280;       // 2/3 do tamanho final: sem placa de vídeo, filma em metade do tempo
const url = a => 'file://' + a.split(path.sep).map(encodeURIComponent).join('/');

// itens: [{ fala, tela }] → devolve [{ quadros, laco, inteira: true }], uma por item
async function filmarCenas(estilo, itens, pasta, o) {
  const fps = o.fps || 12, seg = o.segundos || SEGUNDOS, log = o.log || (() => {});
  const lista = o.receitas || await diretor.receitas(estilo, itens, Object.assign({}, o, { segundos: seg }));
  const est = Object.assign({ fundo: '#0B1F3A', ouro: '#FFD166', lacre: '#E63946', escuro: '#0B1F3A', pergaminho: '#FFFFFF', fonte_titulo: 'Archivo' }, o.cores, { foco: o.foco });
  const kit = { bonecos: 'bonecos.js', palco: 'palco.js', pecas3d: 'pecas3d.js' }[estilo], tres = estilo !== 'palco';
  const three = tres && url(path.join(path.dirname(require.resolve('three')), 'three.module.js'));
  const html = path.join(pasta, 'encena-' + estilo + '.html');
  fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><style>' + (o.fonteCss || '') + 'html,body{margin:0;overflow:hidden}canvas{display:block}</style><canvas id="c" width="' + LARG + '" height="' + ALT + '"></canvas>' +
    '<script src="' + url(path.join(__dirname, kit)) + '"></script><script type="module">' + (tres ? 'import * as T from "' + three + '";window.THREE=T;' : '') + 'window.PRONTO=1</script>');
  const nav = await o.abrirNavegador(['--allow-file-access-from-files', '--disable-web-security', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']);
  const feitas = [];
  try {
    for (const [n, receita] of lista.entries()) {
      const pag = await nav.newPage(), erros = []; pag.on('pageerror', e => erros.push(e.message));   // página nova por cena: a memória do 3D é devolvida
      await (pag.setViewportSize ? pag.setViewportSize({ width: LARG, height: ALT }) : pag.setViewport({ width: LARG, height: ALT }));
      await pag.goto(url(html));
      for (let v = 0; !(await pag.evaluate(() => !!window.PRONTO)); v++) { if (erros.length || v > 120) throw new Error('a cena não abriu: ' + (erros[0] || 'demorou demais')); await new Promise(r => setTimeout(r, 250)); }
      const figs = {}; for (const f of diretor.figurasDa(receita)) figs[f] = 'data:image/svg+xml;base64,' + Buffer.from(diretor.svgDaFigura(f)).toString('base64');
      await pag.evaluate(async ([estilo, est, r, dur, figs]) => {
        const im = {}; await Promise.all(Object.entries(figs).map(async ([k, s]) => { const i = new Image(); i.src = s; await i.decode(); im[k] = i; }));
        await Promise.race([document.fonts.load("800 90px '" + est.fonte_titulo + "'", 'AÇ09').catch(() => 0), new Promise(r => setTimeout(r, 3000))]);
        const c = document.getElementById('c'), fig = nome => im[nome];
        window.F = estilo === 'bonecos' ? BONECOS.criar(c, est, r, dur, fig, est.foco) : estilo === 'palco' ? PALCO.criar(c, est, r, dur, fig, est.foco) : PECAS3D.criar(r.peca, c, est, r, dur);
        window.FOTO = t => { F(t); return c.toDataURL('image/jpeg', .92); };
      }, [estilo, est, receita, seg, figs]);
      const quadros = [], total = o.quadros || Math.round(seg * fps);
      for (let q = 0; q < total; q++) {
        const dados = await pag.evaluate(t => window.FOTO(t), q / (total - 1) * seg), arq = path.join(pasta, 'cena' + n + '-' + String(q).padStart(3, '0') + '.jpg');
        fs.writeFileSync(arq, Buffer.from(dados.split(',')[1], 'base64')); quadros.push(arq);
      }
      if (erros.length) throw new Error('erro na cena: ' + erros[0]);
      await pag.close().catch(() => {});
      const volta = Math.min(total - 1, VOLTA * fps);
      feitas.push({ quadros: quadros.concat(quadros.slice(total - volta, -1).reverse()), laco: total - volta, inteira: true, receita });
      log('cena ' + (n + 1) + '/' + lista.length + ': ' + (receita.lugar || receita.cenario || receita.peca));
    }
    return feitas;
  } finally { await nav.close().catch(() => {}); fs.rmSync(html, { force: true }); }
}

module.exports = { filmarCenas, SEGUNDOS };
