// 🖥️ PALCO DEITADO: o vídeo LONGO (1920×1080) com cenas desenhadas pela IA na tela inteira (config.yml → semana.montagem: palco).
// Mesmo motor do Short (palco.js), com quatro diferenças:
//   1. a fala comprida de uma cena vira duas ou três cenas (uma por frase), para a imagem trocar mais;
//   2. a IA cria as cenas em LOTES (um pedido com o vídeo todo sairia grande demais);
//   3. na tela: nome do capítulo, faixa de abertura de cada capítulo e barra de progresso;
//   4. os quadros são feitos em PEDAÇOS e apagados logo depois (um vídeo de 5 min tem 9 mil quadros).
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum'), P = require('./palco'), R = require('./palco-receita'), { dirigir } = require('./diretor'), sinc = require('./sincronia');
const TELA = { width: 1920, height: 1080 }, FAIXA = 1.9;   // segundos da faixa que abre cada capítulo
const LOTE = 10, PEDACO = 1200;                              // cenas por pedido à IA · quadros por pedaço

// ------------------------------------------------------------------ regras puras (testáveis)
// cena longa → uma cena por frase, sem deixar pedaço com menos de "minimo" segundos
function partirCenas(linha, maximo = 7, minimo = 3) {
  return linha.flatMap(x => {
    if (x.dur <= maximo) return [x];
    const partes = []; let g = [], ini = x.ini;
    x.palavras.forEach((w, i) => {
      g.push(w); const prox = x.palavras[i + 1]; if (!prox || !/[.!?…]$/.test(w.p)) return;
      const corte = (w.fim + prox.ini) / 2; if (corte - ini < minimo || x.ini + x.dur - corte < minimo) return;
      partes.push([g, ini, corte]); g = []; ini = corte;
    });
    partes.push([g, ini, x.ini + x.dur]);
    return partes.map(([ps, a, b]) => Object.assign({}, x, { ini: a, dur: b - a, palavras: ps, fala: ps.map(p => p.p).join(' ') }));
  });
}
// lotes de até "max" cenas, sem separar as cenas de um mesmo capítulo
function lotes(linha, max = LOTE) {
  const caps = []; linha.forEach((x, i) => { const u = caps[caps.length - 1]; if (u && linha[u[0]].cap === x.cap) u.push(i); else caps.push([i]); });
  return caps.reduce((ls, cap) => { const u = ls[ls.length - 1]; if (u && u.length + cap.length <= max) u.push(...cap); else ls.push(cap.slice()); return ls; }, []);
}

// ------------------------------------------------------------------ a página
function html(cenas, caps, { limpo = false } = {}) {
  const nomes = [...new Set(cenas.flatMap(x => x.figs))], js = o => JSON.stringify(o).replace(/</g, '\\u003c'), E = P.EST;
  const fonte = p => '@font-face{font-family:Fredoka;font-weight:' + p + ';src:url(' + P.b64(path.join(P.ASSETS, 'fontes', 'fredoka-latin-' + p + '-normal.woff2'), 'font/woff2') + ')}';
  const script = a => '<script>' + fs.readFileSync(path.join(__dirname, a), 'utf8') + '</script>';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fonte(600)}${fonte(700)}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1920px;height:1080px;overflow:hidden;background:${E.escuro};font-family:Fredoka,sans-serif;color:#fff}
body>*{position:absolute}.ct{-webkit-text-stroke:14px ${E.escuro};paint-order:stroke fill;font-weight:700;text-align:center;text-wrap:balance}.am{color:${E.ouro}}
#tit{left:110px;width:1270px;top:42px;line-height:1.05;filter:drop-shadow(0 7px 0 rgba(11,6,48,.35))}#tit span{display:inline-block;white-space:pre}
#cap{right:44px;top:44px;max-width:470px;background:${E.escuro};border-radius:36px;padding:9px 26px 9px 10px;font-weight:600;font-size:26px;line-height:1.1;display:flex;align-items:center;gap:14px}
#cap i{font-style:normal;font-weight:700;background:${E.lacre};border-radius:99px;min-width:46px;height:46px;display:flex;align-items:center;justify-content:center}#cap u{text-decoration:none;text-wrap:balance}
#leg{left:100px;width:1330px;top:850px;height:150px;display:flex;align-items:center;justify-content:center;font-size:62px;line-height:1.12}#leg b{display:inline-block;padding:0 9px 3px;margin:0 -4px;border-radius:16px;font-weight:700}#leg b.on{background:${E.lacre}}
#barra{left:44px;right:44px;bottom:22px;height:12px;display:flex;gap:6px}#barra div{height:12px;border-radius:9px;background:rgba(27,20,70,.45);overflow:hidden}#barra span{display:block;height:12px;background:${E.ouro};border-radius:9px;width:0}
#faixa{left:0;top:330px;width:1920px;height:330px;background:${E.lacre};border-top:14px solid ${E.ouro};border-bottom:14px solid ${E.ouro};display:flex;align-items:center;gap:60px;padding:0 130px;transform-origin:0 50%}
#faixa i{font-style:normal;font-weight:700;font-size:190px;line-height:1;color:${E.ouro};-webkit-text-stroke:18px ${E.escuro};paint-order:stroke fill;flex:none}#faixa div{font-size:92px;line-height:1.05;text-align:left}
${limpo ? 'body>div{display:none!important}' : ''}</style></head><body><canvas id="pal" width="1920" height="1080"></canvas>
<div class="ct" id="tit"></div><div id="cap"><i></i><u></u></div><div id="leg"><div class="ct"></div></div><div id="barra"></div><div id="faixa"><i></i><div class="ct"></div></div>
${nomes.map(n => `<img data-peca="${n}" style="display:none" src="data:image/svg+xml;base64,${Buffer.from(R.svgDaFigura(n)).toString('base64')}">`).join('')}
${script('palco-polvo.js')}${script('palco-kit.js')}<script>
const C=${js(cenas.map(x => ({ ini: x.ini, dur: x.dur, tela: x.tela, cap: x.cap, novoCap: x.novoCap, mesmoTitulo: x.mesmoTitulo, receita: x.receita, legendas: x.legendas })))},CAPS=${js(caps)},EST=${js(E)},FAIXA=${FAIXA};
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x])),lim=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),sai=k=>1-Math.pow(1-k,3);
const mola=k=>k<=0?0:k>=1?1:1-Math.exp(-6.5*k)*Math.cos(k*11),fig=n=>document.querySelector('img[data-peca="'+n+'"]');let ultT=null,ultL=null,ultC=null;const prontas=new Map();
// só as 2 últimas cenas ficam montadas: um vídeo longo tem dezenas e o Chrome ficaria sem memória
function cena(i){if(!prontas.has(i)){if(prontas.size>1)prontas.delete(prontas.keys().next().value);prontas.set(i,PALCO.criar($('#pal'),EST,JSON.parse(JSON.stringify(C[i].receita)),C[i].dur,fig))}return prontas.get(i)}
function titulo(t){let on=false;return String(t).split(/\\s+/).filter(Boolean).map(w=>{if(w[0]==='*')on=true;const o='<span'+(on?' class="am"':'')+'>'+esc(w.replace(/\\*/g,''))+'</span>';if(w.lastIndexOf('*')>0)on=false;return o}).join(' ')}
function caber(el,z,altura,largura){el.style.fontSize=z+'px';while((el.scrollHeight>altura||el.scrollWidth>largura)&&z>36){z-=4;el.style.fontSize=z+'px'}}
$('#barra').innerHTML=CAPS.map(k=>'<div style="flex:'+(k.fim-k.ini)+'"><span></span></div>').join('');
window.renderAt=t=>{let i=C.findIndex(x=>t<x.ini+x.dur);if(i<0)i=C.length-1;const x=C[i],q=t-x.ini,resta=x.dur-q,k=CAPS.find(z=>z.n===x.cap);cena(i)(q);
 if(ultT!==i){$('#tit').innerHTML=titulo(x.tela);caber($('#tit'),92,104,1270);ultT=i}
 const atraso=x.novoCap?FAIXA-.1:.28,seguinte=C[i+1];$('#tit').style.opacity=seguinte&&seguinte.mesmoTitulo?1:lim(resta/.2);
 [...$('#tit').children].forEach((s,j)=>{if(x.mesmoTitulo||(!i&&!x.novoCap)){s.style.opacity=1;s.style.transform='';return}const u=q-atraso-j*.06,m=mola(lim(u/.5));s.style.opacity=lim(u/.12);s.style.transform='translateY('+46*(1-m)+'px) scale('+(.6+.4*m)+')'});
 if(ultC!==x.cap){$('#cap').style.display=k&&k.numero?'flex':'none';if(k&&k.numero){$('#cap i').textContent=k.numero;$('#cap u').textContent=k.titulo;$('#faixa i').textContent=k.numero;$('#faixa div').textContent=k.titulo;$('#faixa').style.display='flex';caber($('#faixa div'),96,300,1400)}ultC=x.cap}
 $('#cap').style.opacity=x.novoCap?lim((q-FAIXA)/.3):1;
 const f=x.novoCap&&q<FAIXA?1:0,en=sai(lim((q-.12)/.32)),so=Math.pow(lim((q-FAIXA+.3)/.3),2);$('#faixa').style.display=f?'flex':'none';if(f){$('#faixa').style.transform='translateX('+(-1960*(1-en)+1960*so)+'px)';const m=mola(lim((q-.35)/.6));$('#faixa i').style.transform='scale('+m+') rotate('+(-20*(1-m))+'deg)'}
 document.querySelectorAll('#barra span').forEach((s,j)=>{s.style.width=100*lim((t-CAPS[j].ini)/(CAPS[j].fim-CAPS[j].ini))+'%'});
 const l=x.legendas.find(z=>t>=z.ini-.04&&t<z.fim-.04),el=$('#leg .ct');if(l!==ultL){el.innerHTML=l?l.w.map(w=>'<b>'+esc(w.p)+'</b>').join(' '):'';ultL=l}
 if(l)[...el.children].forEach((b,j)=>{const w=l.w[j],on=t>=w.ini-.04&&t<(l.w[j+1]?l.w[j+1].ini:l.fim)-.04;b.className=on?'on':'';b.style.transform=on?'translateY('+(-8*Math.sin(Math.PI*lim((t-w.ini+.04)/.18)))+'px)':''});$('#leg').style.opacity=l?lim((t-l.ini+.04)/.08):0;
};
PALCO.deitar();Promise.all([document.fonts.load('700 40px Fredoka'),document.fonts.load('600 40px Fredoka'),...[...document.images].map(i=>i.decode())]).then(()=>{document.body.dataset.pronto='1'}).catch(e=>{document.body.dataset.erro=e.message||'erro'});
</script></body></html>`;
}

// linha (já partida) + receitas → cenas prontas para a página
function preparar(linha, receitas) {
  return P.prepararCenas(linha, receitas).map((x, i) => Object.assign(x, { cap: linha[i].cap, legendas: P.legendas(linha[i].palavras, 7, 38),
    novoCap: linha[i].cap >= 0 && (!i || linha[i - 1].cap !== linha[i].cap), mesmoTitulo: i > 0 && linha[i - 1].cap === linha[i].cap && linha[i - 1].tela === linha[i].tela }));
}
// capítulos da barra: abertura, cada curiosidade e fechamento
function capitulosDaLinha(linha, titulos) {
  const caps = [];
  linha.forEach(x => { const u = caps[caps.length - 1]; if (u && u.n === x.cap) u.fim = x.ini + x.dur; else caps.push({ n: x.cap, numero: x.cap >= 0 ? x.cap + 1 : 0, titulo: titulos[x.cap] || '', ini: x.ini, fim: x.ini + x.dur }); });
  return caps;
}

// 3 momentos de cada cena, numa folha, para o diretor olhar
async function folha(linha, receitas, pasta) {
  const cenas = preparar(linha, receitas), t = cenas.flatMap(x => [x.novoCap ? 0.45 : 0.3, 0.65, 0.93].map(k => x.ini + Math.min(x.dur * k, x.dur - 0.3)));
  const dir = path.join(pasta, 'olhar'), pad = await P.fotografar(html(cenas, capitulosDaLinha(linha, [])), t, dir, 'o', undefined, TELA), arq = path.join(dir, 'folha.jpg');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', pad, '-vf', 'scale=400:-2,tile=3x' + cenas.length + ':margin=6:padding=6', '-frames:v', '1', '-q:v', '4', arq]);
  return [{ mime: 'image/jpeg', base64: fs.readFileSync(arq).toString('base64') }];
}

// imagem da capa: só a figura principal da 1ª curiosidade, grande e parada, no lado que o texto da capa não cobre
// (em 25/12 a capa era um quadro do vídeo: o verme saiu cortado e o cérebro, no meio de um giro, virou um risco)
function cenaDaCapa(cenas) {
  const cap = cenas.filter(x => x.cap === 0), x = cap.find(y => y.receita.elementos.some(e => e.peca && !e.especial)) || cap[0] || cenas[0], r = x.receita;
  const e = r.elementos.find(y => y.peca && !y.especial) || r.elementos[0];
  const figura = Object.assign({}, e, { x: 64, tam: 46, quantos: 1, apoio: 'chao', altura: 0, entra: 'ja_esta', em: 0, sai: undefined, acoes: [] });
  return Object.assign({}, x, { ini: 0, dur: 4, legendas: [], receita: Object.assign({}, r, { elementos: [figura], mascote: null, efeitos: [], fluxos: [], falas: [], camera: null, cenario_depois: null, primeira: true, ultima: true, passagem_antes: '' }) });
}

// ------------------------------------------------------------------ principal
// reg.roteiro = { capitulos: [{ titulo }], cenas: [{ capitulo_n, fala, tela }], ... } · blocos e narr = como no Short
// opcoes: { perguntar, receitas (teste: já prontas), semTrilha, soDirigir (teste: para antes do vídeo) }. Devolve { mp4, segs, capa (imagem limpa), ... }
async function produzir(reg, blocos, narr, pasta, cfg, opcoes = {}) {
  if (!R.temDesenhos()) throw new Error('as figuras não estão instaladas (@iconify-json/fluent-emoji)');
  const k = reg.roteiro, titulos = k.capitulos.map(x => String(x.titulo).replace(/\*/g, ''));
  const horas = require('./palavras').medir(blocos.map(b => b.texto), narr.audios.map(a => a.destino), pasta).map((h, i) => h || sinc.horarios(blocos[i].texto, narr.audios[i].destino));
  const base = P.linhaDoTempo(blocos, narr.audios.map(a => a.duracao), horas).map(x => Object.assign(x, { cap: x.tipo === 'cena' ? k.cenas[x.cena].capitulo_n : x.tipo === 'gancho' ? -1 : -2 }));
  const linha = partirCenas(base), caps = capitulosDaLinha(linha, titulos), total = linha.reduce((a, x) => a + x.dur, 0);
  const perguntar = opcoes.perguntar || P.perguntarAoGemini(cfg), rels = [];
  let receitas = opcoes.receitas;
  if (!receitas) {
    receitas = []; const ls = lotes(linha); c.log('diretor de cena: ' + linha.length + ' cenas em ' + ls.length + ' lotes');
    for (const [n, idx] of ls.entries()) {
      const parte = linha.slice(idx[0], idx[idx.length - 1] + 1), t0 = parte[0].ini, zerada = parte.map(x => Object.assign({}, x, { ini: x.ini - t0, palavras: x.palavras.map(p => ({ p: p.p, ini: p.ini - t0, fim: p.fim - t0 })) }));
      // resposta quebrada da IA num lote não derruba o vídeo inteiro: pede aquele lote de novo (até 5 vezes: em 25/12 dois lotes chegaram à 3ª)
      let rs, relatorio;
      for (let v = 1; v <= 5; v++) {
        ({ receitas: rs, relatorio } = await dirigir({ titulo: k.titulo, cenas: parte.map(x => ({ fala: x.fala, tela: String(x.tela).replace(/\*/g, '') })) },
          { perguntar, evitar: receitas.slice(-3).map(r => r.cenario), fotografar: cfg.palco_olhar === false ? null : q => folha(zerada, q, pasta) }));
        if (!relatorio.erro && relatorio.reserva.length <= 1) break;
        c.log('  lote ' + (n + 1) + ', tentativa ' + v + ': ' + (relatorio.erro || 'sem receita: ' + relatorio.reserva.join(', ')));
      }
      c.log('  lote ' + (n + 1) + ': ' + relatorio.pedidos + ' pedidos · notas ' + (relatorio.notas.join(', ') || '-') + (relatorio.refeitas.length ? ' · refeitas: ' + relatorio.refeitas.length : '') + (relatorio.aviso ? ' · aviso: ' + relatorio.aviso : ''));
      if (relatorio.erro || relatorio.reserva.length > 1) throw new Error('o diretor não montou as cenas do lote ' + (n + 1) + ' (' + (relatorio.erro || 'sem receita: ' + relatorio.reserva.join(', ')) + ')');
      receitas.push(...rs); rels.push(relatorio);
    }
  }
  if (opcoes.soDirigir) return { receitas, rels, linha, caps };
  const cenas = preparar(linha, receitas), quadros = Math.ceil(total * P.FPS), partes = [];
  c.log('quadros: ' + quadros + ' (' + total.toFixed(0) + ' s)');
  for (let q = 0; q < quadros; q += PEDACO) {
    const n = Math.min(PEDACO, quadros - q), dir = path.join(pasta, 'quadros'), t = Array.from({ length: n }, (_, i) => (q + i) / P.FPS), arq = path.join(pasta, 'parte' + partes.length + '.mp4');
    const pad = await P.fotografar(html(cenas, caps), t, dir, 'q', undefined, TELA);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(P.FPS), '-i', pad, '-frames:v', String(n), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', arq]);
    fs.rmSync(dir, { recursive: true, force: true }); partes.push(arq); c.log('  ' + (q + n) + '/' + quadros);
  }
  const lista = path.join(pasta, 'partes.txt'), semSom = path.join(pasta, 'sem-som.mp4');
  fs.writeFileSync(lista, partes.map(a => "file '" + a + "'").join('\n') + '\n');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', semSom]);
  const video = require('./video'), trilha = opcoes.semTrilha ? null : video.acharTrilha();
  const mp4 = video.finalizar(semSom, narr.audios.map(a => a.destino), pasta, path.join(pasta, reg.id + '-16x9.mp4'), trilha);
  // imagem limpa (sem letras) da primeira curiosidade, para a capa
  const foto = path.join(pasta, 'capa'); await P.fotografar(html([cenaDaCapa(cenas)], caps, { limpo: true }), [2], foto, 'c', undefined, TELA);
  return { mp4, montagem: 'palco', voz: narr.motor, trilha: trilha && trilha.info, checagem: conferir(mp4, total), imagens: [path.join(foto, 'c00000.jpg')], avisosImagem: [], fotosBanco: [], receitas, caps,
    segs: base.map(x => ({ tipo: x.tipo, cena: x.cena, duracao: x.dur })), palco: { cenas: linha.length, notas: rels.flatMap(r => r.notas), pedidos_ia: rels.reduce((a, r) => a + r.pedidos, 0) } };
}
// checagem técnica do vídeo deitado: tamanho da tela, som e duração
function conferir(mp4, esperado) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', mp4], { encoding: 'utf8' }));
  const v = j.streams.find(x => x.codec_type === 'video') || {}, dur = Number(j.format.duration), problemas = [];
  if (v.width !== TELA.width || v.height !== TELA.height) problemas.push('tela ' + v.width + '×' + v.height + ', esperado 1920×1080');
  if (!j.streams.some(x => x.codec_type === 'audio')) problemas.push('sem som');
  if (Math.abs(dur - esperado) > 1) problemas.push('duração ' + dur.toFixed(1) + ' s, esperado ' + esperado.toFixed(1) + ' s');
  return { problemas, duracao: dur };
}
module.exports = { produzir, conferir, partirCenas, lotes, preparar, capitulosDaLinha, cenaDaCapa, html, TELA };
