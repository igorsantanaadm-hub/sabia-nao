// 🎭 Montagem PALCO: cenas desenhadas a partir do roteiro, no lugar das imagens. Ligada por config.yml → montagem: palco.
//   1. a IA (diretor.js) escreve a receita de cada cena e olha o resultado antes de valer;
//   2. sincronia.js ouve a narração e diz a hora de cada palavra: objeto, legenda e boca do polvo seguem a voz;
//   3. o Chrome desenha quadro a quadro (palco-kit.js e palco-polvo.js) e o FFmpeg junta com a voz e a trilha.
// Não usa imagem gerada nem foto (não gasta a cota da Cloudflare). Se algo falhar aqui, producao.js faz o vídeo "animada" de sempre.
// Os arquivos palco-kit, palco-polvo, palco-receita, palco-figuras e diretor são CÓPIAS da fábrica (repo fabrica, pasta motor/).
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum'), R = require('./palco-receita'), { dirigir } = require('./diretor'), sinc = require('./sincronia'), cortes = require('./cortes');
const L = 1080, A = 1920, FPS = 30, LOOP = 0.4;   // no fim, o vídeo volta para o primeiro quadro em 0,4 s (repete sem corte)
const ASSETS = path.join(c.RAIZ, 'assets');
const EST = { escuro: '#1B1446', ouro: '#FFCB3D', lacre: '#FF5A6E', agua: '#2ED3C6', fonte_titulo: 'Fredoka' };   // cores do canal
const b64 = (arq, mime) => 'data:' + mime + ';base64,' + fs.readFileSync(arq).toString('base64');

// ------------------------------------------------------------------ horários (puro, testável)
// blocos da produção + horários das palavras de cada um → cenas com começo, fim e palavras no tempo do vídeo
function linhaDoTempo(blocos, duracoes, horarios) {
  let t = 0;
  return blocos.map((b, i) => { const ini = t; t += duracoes[i];
    return { tipo: b.tipo, cena: b.cena, fala: b.texto, tela: b.frases[0].tela || '', ini, dur: duracoes[i], palavras: horarios[i].map(p => ({ p: p.p, ini: +(ini + p.ini).toFixed(3), fim: +(ini + p.fim).toFixed(3) })) }; });
}
// legenda em pedaços de até 4 palavras, cortando na pontuação e sem deixar palavrinha solta no fim
function legendas(palavras, maxP = 4, maxL = 24) {
  const saida = []; let g = [];
  const fecha = () => { if (g.length) saida.push(g); g = []; };
  palavras.forEach((w, i) => { const junto = g.concat(w).map(x => x.p).join(' '); if (g.length && (g.length >= maxP || junto.length > maxL)) { const solta = g.length > 1 && /^(de|da|do|das|dos|em|no|na|nos|nas|por|para|com|sem|que|e|o|a|os|as|um|uma|ao|se|só)$/i.test(g[g.length - 1].p) ? g.pop() : null; fecha(); if (solta) g.push(solta); }
    g.push(w); if (/[.!?…,;:]$/.test(w.p)) { if (g.length > 1 || /[.!?…]$/.test(w.p)) fecha(); } void i; });
  fecha();
  // palavra sozinha no fim da frase volta para o pedaço anterior quando cabe
  for (let i = saida.length - 1; i > 0; i--) if (saida[i].length === 1 && !/[.!?…]$/.test(saida[i - 1][saida[i - 1].length - 1].p) && saida[i - 1].concat(saida[i]).map(x => x.p).join(' ').length <= maxL + 4) { saida[i - 1].push(...saida[i]); saida.splice(i, 1); }
  return saida.map((w, i) => ({ ini: w[0].ini, fim: saida[i + 1] ? saida[i + 1][0].ini : w[w.length - 1].fim + 0.35, w }));
}
// receita conferida + horários → o que a página desenha
function prepararCenas(linha, receitas) {
  return linha.map((x, i) => {
    const r = R.conferirReceita(receitas[i], x.fala, { primeira: i === 0, tela: x.tela }).receita;
    const seg = (w, pad) => { const q = w && x.palavras.find(p => R.norm(p.p) === w); return q ? cortes.naCena(x, q) : pad; };
    const figs = R.marcarTempos(r, x.dur, seg, i);
    r.falas = cortes.falasDaCena(x);
    if (r.mascote) r.mascote.desenho = 'polvo';
    Object.assign(r, { primeira: i === 0, ultima: i === linha.length - 1, passagem_antes: i ? receitas[i - 1].passagem : '' });
    return { tipo: x.tipo, ini: x.ini, dur: x.dur, tela: x.tela, receita: r, figs, legendas: cortes.legendasDaCena(x, legendas) };
  });
}

// ------------------------------------------------------------------ a página que se desenha em qualquer instante
function html(cenas, { serie = '', scripts = [] } = {}) {
  const nomes = [...new Set(cenas.flatMap(x => x.figs))], js = o => JSON.stringify(o).replace(/</g, '\\u003c');
  const fonte = p => '@font-face{font-family:Fredoka;font-weight:' + p + ';src:url(' + b64(path.join(ASSETS, 'fontes', 'fredoka-latin-' + p + '-normal.woff2'), 'font/woff2') + ')}';
  const script = a => '<script>' + fs.readFileSync(path.join(__dirname, a), 'utf8') + '</script>';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fonte(600)}${fonte(700)}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:${L}px;height:${A}px;overflow:hidden;background:${EST.escuro};font-family:Fredoka,sans-serif;color:#fff}
canvas{position:absolute;left:0;top:0}
.ct{-webkit-text-stroke:16px ${EST.escuro};paint-order:stroke fill;font-weight:700;text-align:center;text-wrap:balance}
.tit{position:absolute;left:64px;width:824px;top:312px;line-height:1;filter:drop-shadow(0 7px 0 rgba(11,6,48,.35))}.tit span{display:inline-block;white-space:pre}.am{color:${EST.ouro}}
#serie{position:absolute;left:64px;width:824px;top:214px;text-align:center}#serie span{display:inline-block;background:${EST.lacre};font-weight:700;font-size:38px;letter-spacing:1.5px;padding:9px 32px;border-radius:99px}
#leg{position:absolute;left:64px;width:824px;top:1050px;height:180px;display:flex;align-items:center;justify-content:center;font-size:72px;line-height:1.12}#leg .ct{-webkit-text-stroke-width:13px}
#leg b{display:inline-block;padding:0 9px 3px;margin:0 -5px;border-radius:18px;font-weight:700}#leg b.on{background:${EST.lacre}}
#fim{position:absolute;left:64px;width:824px;top:1246px;text-align:center;opacity:0}#fim span{display:inline-block;background:${EST.escuro};font-weight:600;font-size:42px;padding:12px 36px;border-radius:99px}
</style></head><body><canvas id="pal" width="${L}" height="${A}"></canvas><div id="serie"><span></span></div><div class="ct tit" id="tit"></div>
<div id="leg"><div class="ct"></div></div><div id="fim"><span>Siga para uma curiosidade por dia</span></div>
<canvas id="volta" width="${L}" height="${A}" style="opacity:0"></canvas><div class="ct tit" id="tit0" style="opacity:0"></div>
${nomes.map(n => `<img data-peca="${n}" style="display:none" src="data:image/svg+xml;base64,${Buffer.from(R.svgDaFigura(n)).toString('base64')}">`).join('')}
${script('palco-polvo.js')}${script('palco-kit.js')}${scripts.map(script).join('')}<script>
const C=${js(cenas.map(x => ({ tipo: x.tipo, ini: x.ini, dur: x.dur, tela: x.tela, receita: x.receita, legendas: x.legendas })))},EST=${js(EST)},SERIE=${js(serie)},LOOP=${LOOP};
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x])),lim=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const mola=k=>k<=0?0:k>=1?1:1-Math.exp(-6.5*k)*Math.cos(k*11),TOTAL=C[C.length-1].ini+C[C.length-1].dur;
const fig=n=>document.querySelector('img[data-peca="'+n+'"]');let desenhos,volta,ultT=null,ultL=null;
// *trecho* fica amarelo, igual às outras montagens
function titulo(t){let on=false;return String(t).split(/\\s+/).filter(Boolean).map(w=>{if(w[0]==='*')on=true;const o='<span'+(on?' class="am"':'')+'>'+esc(w.replace(/\\*/g,''))+'</span>';if(w.lastIndexOf('*')>0)on=false;return o}).join(' ')}
function porTitulo(el,t){el.innerHTML=titulo(t);let z=104;el.style.fontSize=z+'px';while((el.scrollHeight>z*1.15||el.scrollWidth>830)&&z>64){z-=4;el.style.fontSize=z+'px'}while((el.scrollHeight>150||el.scrollWidth>830)&&z>40){z-=4;el.style.fontSize=z+'px'}}
window.renderAt=t=>{t=lim(t,0,TOTAL-.001);let i=C.findIndex(x=>t<x.ini+x.dur);if(i<0)i=C.length-1;const x=C[i],q=t-x.ini,fimDaCena=x.dur-q,ultima=i===C.length-1;desenhos[i](q);
 if(ultT!==i){porTitulo($('#tit'),x.tela);ultT=i}
 $('#tit').style.opacity=ultima?1:lim(fimDaCena/.2);[...$('#tit').children].forEach((s,k)=>{const u=q-.28-k*.07;if(!i){const v=lim((q-.15-k*.07)/.43);s.style.transform='translateY('+(-16*Math.sin(v*Math.PI))+'px)'}else{s.style.opacity=lim(u/.12);const m=mola(lim(u/.5));s.style.transform='translateY('+46*(1-m)+'px) scale('+(.6+.4*m)+')'}});
 $('#serie').style.opacity=!i&&SERIE?lim(fimDaCena/.2):0;$('#serie span').textContent=SERIE;
 const l=x.legendas.find(z=>t>=z.ini-.04&&t<z.fim-.04),el=$('#leg .ct');if(l!==ultL){el.innerHTML=l?l.w.map(w=>'<b>'+esc(w.p)+'</b>').join(' '):'';ultL=l}
 if(l)[...el.children].forEach((b,k)=>{const w=l.w[k],on=t>=w.ini-.04&&t<(l.w[k+1]?l.w[k+1].ini:l.fim)-.04;b.className=on?'on':'';b.style.transform=on?'translateY('+(-10*Math.sin(Math.PI*lim((t-w.ini+.04)/.18)))+'px)':''});$('#leg').style.opacity=l?lim((t-l.ini+.04)/.08):0;
 const f=ultima?mola(lim((q-.5)/.6)):0;$('#fim').style.opacity=lim(f);$('#fim').style.transform='translateY('+60*(1-f)+'px)';
 const v=lim((t-(TOTAL-LOOP))/(LOOP-.05));$('#volta').style.opacity=v;$('#tit0').style.opacity=v;if(v>0){volta(0);['#leg','#fim','#tit'].forEach(s=>{$(s).style.opacity=Math.min(+$(s).style.opacity,1-v)});if(SERIE){$('#serie').style.opacity=v}}
};
Promise.all([document.fonts.load('700 40px Fredoka'),document.fonts.load('600 40px Fredoka'),...[...document.images].map(i=>i.decode())]).then(()=>{desenhos=C.map(x=>PALCO.criar($('#pal'),EST,x.receita,x.dur,fig));volta=PALCO.criar($('#volta'),EST,C[0].receita,C[0].dur,fig);porTitulo($('#tit0'),C[0].tela);$('#tit0').innerHTML=titulo(C[0].tela);document.body.dataset.pronto='1'}).catch(e=>{document.body.dataset.erro=e.message||'erro'});
</script></body></html>`;
}

// ------------------------------------------------------------------ Chrome: fotografa os instantes pedidos
async function fotografar(pagina, instantes, pasta, nome, aoAndar = () => {}, tela = { width: L, height: A }) {
  const { chromium } = require('playwright-core');
  const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
  fs.mkdirSync(pasta, { recursive: true }); const arq = path.join(pasta, nome + '.html'); fs.writeFileSync(arq, pagina);
  const n = Math.max(1, Math.min(4, os.cpus().length, Math.ceil(instantes.length / 60)));   // divide os quadros entre os núcleos do servidor
  const navs = [];
  try {
    await Promise.all(Array.from({ length: n }, async (_, k) => {
      const nav = await chromium.launch({ executablePath: CHROME }); navs.push(nav);
      const pag = await nav.newPage({ viewport: tela }), erros = []; pag.on('pageerror', e => erros.push(e.message));
      await pag.goto('file://' + arq);
      await pag.waitForFunction(() => document.body.dataset.pronto === '1' || document.body.dataset.erro, null, { timeout: 90000 });
      const erro = await pag.evaluate(() => document.body.dataset.erro); if (erro) throw new Error('palco: a página não abriu (' + erro + ')');
      const de = Math.floor(instantes.length * k / n), ate = Math.floor(instantes.length * (k + 1) / n);
      // a 1ª foto pode sair antes de a página pintar (o vídeo abria com 1 quadro preto, 25/12): tira fotos de ensaio até ter desenho
      for (let v = 0; v < 8 && de < ate; v++) { await pag.evaluate(t => window.renderAt(t), instantes[de]); const f = await pag.screenshot({ type: 'jpeg', quality: 92 }); if (v && f.length > 45000) break; await pag.waitForTimeout(100); }
      for (let q = de; q < ate; q++) {
        await pag.evaluate(t => window.renderAt(t), instantes[q]);
        await pag.screenshot({ path: path.join(pasta, nome + String(q).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92 });
        if (!k && (q - de) % 60 === 0) aoAndar(q - de, ate - de);
      }
      if (erros.length) throw new Error('palco: erro ao desenhar (' + erros[0] + ')');
    }));
  } finally { await Promise.all(navs.map(x => x.close().catch(() => {}))); }
  return path.join(pasta, nome + '%05d.jpg');
}
// 3 momentos de cada cena (puro, testável). Na última, para antes da volta ao começo (LOOP): senão a foto mostra a 1ª cena
// por cima e o diretor refaz uma cena boa à toa (aconteceu na prova de 24/12)
const instantesDasFotos = cenas => cenas.flatMap((x, i) => [0.3, 0.62, 0.93].map(k => x.ini + Math.min(x.dur * k, x.dur - (i === cenas.length - 1 ? LOOP + 0.1 : 0.3))));
const PALCO = { nome: 'palco', dirigir, preparar: prepararCenas, scripts: [] };   // o modo de sempre (o outro é palito.js)
// uma folha com 3 momentos de cada cena, para o diretor olhar
async function folhaDeCenas(linha, receitas, pasta, modo = PALCO) {
  const cenas = modo.preparar(linha, receitas), t = instantesDasFotos(cenas);
  const dir = path.join(pasta, 'olhar'), padrao = await fotografar(html(cenas, { scripts: modo.scripts }), t, dir, 'o'), folha = path.join(dir, 'folha.jpg');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', padrao, '-vf', 'scale=300:-2,crop=300:400:0:60,tile=3x' + cenas.length + ':margin=6:padding=6', '-frames:v', '1', '-q:v', '4', folha]);
  return [{ mime: 'image/jpeg', base64: fs.readFileSync(folha).toString('base64') }];
}

// ------------------------------------------------------------------ o que o diretor recebe da pauta (puro, testável)
function roteiroDoDiretor(pauta, linha) {
  const k = pauta.roteiro, antes = ((pauta.video || {}).palco || {}).sugestoes || [];
  const sug = linha.map(x => (x.tipo === 'gancho' ? k.gancho_imagem_prompt : x.tipo === 'cena' ? ((k.cenas || [])[x.cena] || {}).imagem_prompt : '') || '');
  // sugestão que mudou desde o último vídeo = você (ou o revisor) pediu "cena 2: ...": passa a ser obrigatória
  return { titulo: k.titulo || pauta.tema, sugestoes: sug, cenas: linha.map((x, i) => Object.assign({ fala: x.fala, tela: String(x.tela).replace(/\*/g, '') }, antes.length === sug.length && sug[i] !== antes[i] ? { pedido: sug[i] } : sug[i] ? { sugestao: sug[i] } : {})) };
}
// cenários que abriram os últimos vídeos, para o próximo começar diferente
const cenariosRecentes = (pautas, id, n = 4) => pautas.filter(p => p.id !== id && p.video && p.video.palco && p.video.palco.abertura).sort((a, b) => String(b.video.produzido_em).localeCompare(String(a.video.produzido_em))).slice(0, n).map(p => p.video.palco.abertura);

// o jeito de o diretor falar com a IA (modelo do palco; se faltar, o modelo de sempre do robô)
function perguntarAoGemini(cfg) {
  const s = require('./servicos'), cfgIA = Object.assign({}, cfg, { modelo: cfg.palco_modelo || cfg.modelo, modelo_reserva: cfg.modelo });
  return (sis, texto, imgs) => s.gemini(cfgIA, sis, texto, undefined, 0, 'Diretor de cena', (imgs || []).map(i => ({ inlineData: { mimeType: i.mime, data: i.base64 } })));
}

// ------------------------------------------------------------------ principal: narração pronta → MP4
// narr = resultado de voz.gerar (um áudio por bloco). opcoes: { serie, semTrilha, recentes, perguntar (teste) }
// modo = quem escreve a receita e o que entra na página: PALCO (o de sempre) ou o de palito.js (bonecos de palito, 28/12)
async function produzir(pauta, blocos, narr, pasta, cfg, opcoes = {}) {
  const modo = opcoes.modo || PALCO;
  if (!R.temDesenhos()) throw new Error('as figuras não estão instaladas (@iconify-json/fluent-emoji)');
  const horas = require('./palavras').medir(blocos.map(b => b.texto), narr.audios.map(a => a.destino), pasta).map((h, i) => h || sinc.horarios(blocos[i].texto, narr.audios[i].destino)), ult = blocos.length - 1, audios = narr.audios.slice();
  // respiro depois da última palavra: a volta para o primeiro quadro não pode passar por cima da fala
  const sobra = audios[ult].duracao - horas[ult][horas[ult].length - 1].fim, falta = LOOP + 0.25 - sobra;
  if (falta > 0) { const d = path.join(pasta, 'voz-fim.wav'); execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', audios[ult].destino, '-af', 'apad=pad_dur=' + falta.toFixed(3), '-c:a', 'pcm_s16le', d]); audios[ult] = { destino: d, duracao: audios[ult].duracao + falta }; }
  const linha = cortes.atrasarImagem(linhaDoTempo(blocos, audios.map(a => a.duracao), horas), cortes.segundosDoJ(cfg));   // corte em J (config.yml → corte_j_seg)
  const perguntar = opcoes.perguntar || perguntarAoGemini(cfg);
  const rot = roteiroDoDiretor(pauta, linha), rv = pauta.revisor_video || {}, motivos = [].concat(rv.motivos || [], rv.trocas || [],
    // figura do catálogo não muda de cor: sem o bicho certo, repetir a figura dá o mesmo erro (ararinha-azul rosa, 26/12)
    (rv.motivos || []).some(m => /contra o fato \((cor|especie)\)/.test(m)) ? ['A figura apontada tem cor ou espécie errada e não dá para pintar: NÃO use essa figura em nenhuma cena. Conte sem mostrar o bicho (ovo, ninho, pena, árvore, gaiola, calendário, mapa).'] : []).join('\n');
  c.log('2/4 diretor de cena: ' + linha.length + ' cenas');
  const { receitas, relatorio } = await modo.dirigir(rot, { perguntar, evitar: opcoes.recentes || [], recado: motivos,
    fotografar: cfg.palco_olhar === false ? null : rs => folhaDeCenas(linha, rs, pasta, modo) });
  c.log('  pedidos à IA: ' + relatorio.pedidos + ' · notas: ' + (relatorio.notas.join(', ') || '-') + (relatorio.refeitas.length ? ' · refeitas: ' + relatorio.refeitas.join(' | ') : '') + (relatorio.aviso ? ' · aviso: ' + relatorio.aviso : ''));
  if (relatorio.erro || relatorio.reserva.length > 1) throw new Error('o diretor não montou as cenas (' + (relatorio.erro || 'cenas sem receita: ' + relatorio.reserva.join(', ')) + ')');
  const cenas = modo.preparar(linha, receitas), total = linha.reduce((a, x) => a + x.dur, 0), quadros = Math.ceil(total * FPS);
  c.log('3/4 quadros: ' + quadros + ' (' + total.toFixed(1) + ' s)');
  const padrao = await fotografar(html(cenas, { serie: opcoes.serie || '', scripts: modo.scripts }), Array.from({ length: quadros }, (_, q) => q / FPS), path.join(pasta, 'quadros'), 'q', (a, b) => c.log('  quadro ' + a + '/' + b));
  c.log('4/4 montagem');
  const video = require('./video'), trilha = opcoes.semTrilha ? null : video.acharTrilha();
  const mp4 = video.montarDeQuadros(padrao, audios.map(a => a.destino), pasta, path.join(pasta, pauta.id + '.mp4'), trilha);
  return { mp4, montagem: modo.nome, voz: narr.motor, trilha: trilha && trilha.info, prompts: receitas.map(r => r.ideia), imagens: [], avisosImagem: [], fotosBanco: [], frases: blocos.flatMap(b => b.frases),
    segs: linha.map(x => ({ tipo: x.tipo, cena: x.cena, duracao: x.dur })), receitas, relatorio,
    palco: { abertura: modo === PALCO ? receitas[0].cenario : '', sugestoes: rot.sugestoes, ideias: receitas.map(r => r.ideia), notas: relatorio.notas, pedidos_ia: relatorio.pedidos }, checagem: video.conferir(mp4, cfg) };
}
module.exports = { produzir, linhaDoTempo, legendas, prepararCenas, html, roteiroDoDiretor, cenariosRecentes, fotografar, instantesDasFotos, LOOP, FPS, EST, ASSETS, b64, perguntarAoGemini };
