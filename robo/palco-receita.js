// 🎭 Receita do palco: o catálogo de peças que a IA pode usar, a conferência (conserta o que dá, reprova o que não dá) e os
// horários de cada coisa na fala. Não desenha nada. [motor] arquivo IGUAL na fábrica (motor/) e no robô do canal (robo/).
const fs = require('fs'), path = require('path');
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

// ---------------------------------------------------------------- catálogo (o que a IA pode usar)
const CENARIOS = ['dia', 'por_do_sol', 'noite', 'espaco', 'fundo_mar', 'floresta', 'neve', 'deserto', 'montanhas', 'cidade', 'cozinha', 'laboratorio', 'sala', 'raios', 'quadro'];
const ENTRADAS = ['ja_esta', 'pula', 'cai', 'esquerda', 'direita', 'brota'];
const ACOES = ['flutua', 'treme', 'pula', 'anda', 'sobe', 'desce', 'cresce', 'encolhe', 'gira', 'balanca', 'tomba', 'some', 'foge'];
const EFEITOS = ['fumaca', 'cinzas', 'faiscas', 'lava', 'neve', 'chuva', 'bolhas', 'folhas', 'confete', 'brilhos', 'poeira', 'ondas', 'perigo', 'escurece', 'gela', 'esquenta'];
const ESPECIAIS = { calendario: 1.05, balao: .62, selo: .42, contador: .4, grafico: .8, termometro: 2.1, barras: .8, multidao: .8, lupa: 1.05, gas: .72 };
const HUMORES = ['curioso', 'surpreso', 'rindo', 'animado', 'pensando', 'preocupado', 'triste', 'assustado', 'desconfiado'];
// gases que a IA pode mostrar: cor, fórmula e a palavra que precisa estar na fala para a fórmula aparecer
const GASES = { oxigenio: ['#38A9F0', 'O₂', /oxig[eê]nio/i], gas_carbonico: ['#7D74A6', 'CO₂', /carb[oô]nico/i], enxofre: ['#C9A227', 'enxofre', /enxofre/i], nitrogenio: ['#5B8DEF', 'N₂', /nitrog[eê]nio/i],
  metano: ['#3FA796', 'CH₄', /metano/i], vapor: ['#6FC3DF', 'vapor', /vapor/i], hidrogenio: ['#F08A5D', 'H₂', /hidrog[eê]nio/i], gases: ['#8E86B5', '', null] };
// tom: em fala séria (morte, doença, perigo...) nada de figura sorrindo, festa ou mascote rindo
const FALA_SERIA = /\b(mort|morr|mat(ou|a|am|aram)\b|v[ií]tim|doen[cç]|guerra|extin[cçt]|trag[eé]d|preda[cç]|venen|sofr|fome\b|acident|desastr|erup[cç]|terremot|tsunami|massacr|viol[eê]n|ferid|c[aâ]ncer|infart)/i;
const ALEGRES = /(grinning|smil|laugh|joy|ghost|party|partying|confetti|balloon|clown|kiss|star-struck|zany|hugging|cowboy|winking|tongue|savoring|cool|trophy|medal|beaming|money-mouth|firework|sparkler|halo|relieved|jack-o)/;
// número por extenso, sem os "e" ("mil oitocentos quinze"): serve para achar número inventado na tela
function extenso(n) {
  const U = 'zero um dois tres quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' '), D = ' vinte trinta quarenta cinquenta sessenta setenta oitenta noventa'.split(' '), H = ' cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos'.split(' ');
  if (n < 20) return U[n]; if (n < 100) return D[Math.floor(n / 10) - 1] + (n % 10 ? U[n % 10] : ''); if (n === 100) return 'cem';
  if (n < 1000) return H[Math.floor(n / 100)] + (n % 100 ? extenso(n % 100) : '');
  for (const [v, s, p] of [[1e9, 'bilhao', 'bilhoes'], [1e6, 'milhao', 'milhoes'], [1e3, 'mil', 'mil']]) if (n >= v) { const a = Math.floor(n / v), r = n % v; return (v === 1e3 && a === 1 ? '' : extenso(a)) + (a === 1 ? s : p) + (r ? extenso(r) : ''); }
}
// números que a receita põe na tela e que não estão nem na fala nem no título já conferido (puro, testável)
function numerosInventados(textos, fala, tela) {
  const ditos = String(fala).split(/\s+/).map(norm).filter(p => p !== 'e').join('').replace(/catorze/g, 'quatorze').replace(/duas/g, 'dois').replace(/duzentas/g, 'duzentos').replace(/uma/g, 'um'), limpo = s => String(s || '').replace(/(\d)\.(?=\d{3})/g, '$1'), escritos = limpo(fala + ' ' + (tela || '')).match(/\d+/g) || [];
  return textos.flatMap(x => limpo(x).match(/\d+/g) || []).filter(n => !escritos.includes(n) && !(Number(n) < 1e12 && ditos.includes(extenso(Number(n)))));
}
// a palavra grande dita logo depois do número: mil, milhões, bilhões... (puro, testável)
function grandeza(n, fala) {
  const pal = String(fala).toLowerCase().split(/\s+/).map(norm).filter(p => p && p !== 'e'), dito = Number.isInteger(n) && n > 0 && n < 1000 ? extenso(n) : null; if (!dito) return '';
  const G = { mil: 'mil', milhao: 'milhão', milhoes: 'milhões', bilhao: 'bilhão', bilhoes: 'bilhões', trilhao: 'trilhão', trilhoes: 'trilhões' };
  for (let i = 0; i < pal.length; i++) for (let j = i + 1; j <= Math.min(pal.length - 1, i + 4); j++) { const t = pal.slice(i, j).join('').replace(/entas/g, 'entos').replace(/duas/g, 'dois'); if ((t === dito || t === String(n)) && G[pal[j]]) return G[pal[j]]; }
  return '';
}
const TOM = fala => (FALA_SERIA.test(fala || '') ? 'serio' : 'leve');
const DENTRO = ['poros', 'moleculas', 'celulas', 'graos', 'gelo', 'fibras', 'bacterias'];
const PASSAGENS = ['circulo', 'faixas', 'onda', 'tentaculos', 'bolhas'];
const CAMERAS = ['aproxima', 'afasta', 'treme', 'segue'];
const FORMAS = ['fila', 'nuvem', 'circulo'];

// Figuras: Fluent Emoji (Microsoft, licença MIT, uso comercial livre). Fora: bandeiras, símbolos religiosos e de signo,
// marcas, armas reais e o que não ajuda a contar história.
let cacheFig = null;
const TIRAR = /(light|medium|dark)(-|$)|^flag|flag$|keycap|button|clock|-thirty|zodiac|-arrow|sign$|symbol|input-|square|heart(?!h)|^(kaaba|mosque|menorah|synagogue|om|crossed-flags|latin-cross|orthodox-cross|star-of-david|star-and-crescent|hamsa|prayer-beads|place-of-worship|hindu-temple|shinto-shrine|wheel-of-dharma|hibiscus|gemini|leo|libra|aries|taurus|virgo|cancer|scorpio|sagittarius|capricorn|aquarius|pisces|ophiuchus|copyright|registered|trade-mark|middle-finger|bikini|briefs|thong-sandal|one-piece-swimsuit|cigarette|love-hotel|kiss-mark|bomb|water-pistol|coffin|funeral-urn|transgender.*|pregnant-.*|breast-feeding|biting-lip|statue-of-liberty|tokyo-tower|joker|dvd|zzz|calendar|spiral-calendar|tear-off-calendar|thermometer|chart-.*|bar-chart|skull.*|headstone|pile-of-poo|magnifying-glass-.*|ghost|drop-of-blood|wind-face|dashing-away|fog|face-.*|plus|minus|multiply|divide|infinity)$/;
function figuras() {
  if (cacheFig) return cacheFig;
  let arq; try { arq = path.join(path.dirname(require.resolve('@iconify-json/fluent-emoji/package.json')), 'icons.json'); } catch (e) { arq = null; }
  // robôs que já guardam os desenhos no próprio repositório (robo/encena e robo/longo): usa esses, sem instalar nada
  const guardadas = [path.join(__dirname, '..', 'encena', 'figuras.json.br'), path.join(__dirname, 'figuras-extra.json.br')].filter(a => !arq && fs.existsSync(a));
  if (guardadas.length === 2) { const out = {}; guardadas.forEach(a => Object.entries(JSON.parse(require('zlib').brotliDecompressSync(fs.readFileSync(a)))).forEach(([k, v]) => { if (!TIRAR.test(k)) out[k] = v; })); return cacheFig = out; }
  // sem o pacote de figuras instalado (testes): só os nomes, para conferir receitas. Desenhar precisa do pacote.
  if (!arq) return cacheFig = Object.fromEntries(fs.readFileSync(path.join(__dirname, 'palco-figuras.txt'), 'utf8').trim().split(/\s+/).map(n => [n, '<g/>']));
  const ic = JSON.parse(fs.readFileSync(arq, 'utf8')).icons, out = {};
  for (const [k, v] of Object.entries(ic)) if (!TIRAR.test(k)) out[k] = v.body;
  return cacheFig = out;
}
const temDesenhos = () => figuras().sloth !== '<g/>';   // false = pacote de figuras não instalado: não dá para gerar vídeo
const svgDaFigura = nome => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 32 32">${figuras()[nome]}</svg>`;
// nome quase certo ("sloth-animal", "eggs") → o mais parecido do catálogo; senão null
function acharFigura(nome) {
  const F = figuras(), n = String(nome || '').toLowerCase().trim().replace(/[\s_]+/g, '-');
  if (F[n]) return n;
  if (F[n.replace(/s$/, '')]) return n.replace(/s$/, '');
  const pal = n.split('-'); return pal.map(q => (F[q] ? q : null)).find(Boolean) || null;
}

// ---------------------------------------------------------------- conferência da receita de UMA cena
// Devolve { receita, problemas }. A receita volta sempre utilizável; `problemas` é o que vale a pena a IA refazer.
const num = (v, pad, a, b) => Math.min(b, Math.max(a, Number.isFinite(+v) && v !== '' && v != null ? +v : pad));
function conferirReceita(rec, fala, { primeira = false, humores = HUMORES, tela = '', proibir = {} } = {}) {
  const serio = TOM(fala) === 'serio';
  const prob = [], r = rec && typeof rec === 'object' ? rec : {}, ditas = String(fala || '').split(/\s+/).map(norm).filter(Boolean);
  const um = (v, lista, pad, oque) => { if (lista.includes(v)) return v; if (v) prob.push(`${oque} "${v}" não existe`); return pad; };
  // devolve a palavra como foi dita (aceita "preguiça" dentro de "bicho-preguiça")
  const quando = (v, oque) => { if (!v) return ''; const q = norm(String(v).split(/\s+/)[0]); const w = q && (ditas.find(x => x.startsWith(q)) || (q.length > 4 && ditas.find(x => x.includes(q)))); if (w) return w; prob.push(`${oque}: a palavra "${v}" não está na fala`); return ''; };
  const out = { ideia: String(r.ideia || '').slice(0, 200), cenario: um(r.cenario, CENARIOS, 'raios', 'cenário') };
  if (r.cenario_depois && r.cenario_depois.qual) { const q = um(r.cenario_depois.qual, CENARIOS, null, 'cenário'), w = quando(r.cenario_depois.quando, 'cenario_depois'); if (q && q !== out.cenario && w) out.cenario_depois = { qual: q, quando: w }; }
  const ids = new Set();
  out.elementos = (Array.isArray(r.elementos) ? r.elementos : []).slice(0, 7).map((e, i) => {
    const o = { id: String(e.id || 'e' + i).replace(/\W/g, '') || 'e' + i }; while (ids.has(o.id)) o.id += i; ids.add(o.id);
    if (!e.especial && ESPECIAIS[e.peca] && !figuras()[e.peca]) e = Object.assign({}, e, { especial: e.peca, peca: '' });   // a IA às vezes troca os dois campos
    if (e.peca === 'especial' && !e.especial) { prob.push(`${o.id}: use "especial": "nome da peça" e deixe "peca" vazio`); return null; }
    // o que o canal não usa (ex.: canal de notícia não põe carimbo de "bom" ou "ruim" nem rosto rindo)
    if ((proibir.especiais || []).includes(e.especial)) { prob.push(`este canal não usa a peça especial "${e.especial}"`); return null; }
    if (proibir.figuras && [e.peca].concat(e.pecas || []).some(x => x && proibir.figuras.test(acharFigura(x) || x))) { prob.push(`este canal não usa a figura "${e.peca || e.pecas}"`); return null; }
    if (e.especial) {
      if (!ESPECIAIS[e.especial]) { prob.push(`peça especial "${e.especial}" não existe`); return null; }
      o.especial = e.especial;
      if (['calendario', 'balao', 'selo'].includes(o.especial)) { o.texto = String(e.texto || '').trim(); if (!o.texto) { prob.push(`${o.especial} sem texto`); return null; } if (o.texto.length > 14) { prob.push(`texto "${o.texto}" do ${o.especial} passa de 14 letras`); o.texto = o.texto.slice(0, 14); } }
      if (o.especial === 'selo') o.tom = e.tom === 'bom' ? 'bom' : 'ruim';
      if (['contador', 'termometro'].includes(o.especial)) { o.de = num(e.de, 0, -1e12, 1e12); o.ate = num(e.ate, 50, -1e12, 1e12); if (e.sufixo) o.sufixo = (/^[\p{L}]/u.test(String(e.sufixo).trim()) ? ' ' : '') + String(e.sufixo).trim().slice(0, 8); }
      // "duzentos e sessenta e cinco mil trabalhadores" com contador 265: põe o "mil" que a IA esqueceu
      if (o.especial === 'contador' && !/mil|bi|tri/i.test(o.sufixo || '')) { const g = grandeza(o.ate, fala); if (g) o.sufixo = (' ' + g + (o.sufixo || '')).slice(0, 16); }
      if (o.especial === 'grafico') o.sentido = e.sentido === 'sobe' ? 'sobe' : 'desce';
      if (o.especial === 'barras') { o.itens = (e.itens || []).slice(0, 4).map(x => ({ rotulo: String(x.rotulo || '').slice(0, 14), valor: num(x.valor, 1, 0, 1e12) })); if (o.itens.length < 2) { prob.push('barras precisa de 2 a 4 itens'); return null; } }
      if (o.especial === 'multidao') { o.peca = acharFigura(e.peca) || 'bust-in-silhouette'; o.destaque = Math.round(num(e.destaque, 5, 0, 10)); }
      if (o.especial === 'lupa') { o.dentro = um(e.dentro, DENTRO, 'moleculas', 'dentro da lupa'); o.pecas = (e.pecas || []).map(acharFigura).filter(Boolean).slice(0, 3); if (!o.pecas.length) delete o.pecas; }
      if (o.especial === 'gas') { o.gas = um(e.gas, Object.keys(GASES), 'gases', 'gás'); const [cor, nome, re] = GASES[o.gas]; o.cor = cor; if (re && re.test(fala)) o.texto = nome; }
    } else {
      o.peca = acharFigura(e.peca);
      if (!o.peca) { prob.push(`a figura "${e.peca}" não está no catálogo`); return null; }
      if (serio && ALEGRES.test(o.peca)) { prob.push(`a fala é séria e a figura "${o.peca}" é alegre; troque por algo que mostre o fato com respeito`); return null; }
      if (norm(o.peca) !== norm(e.peca)) prob.push(`a figura "${e.peca}" não existe; o parecido é "${o.peca}"`);
    }
    o.quantos = Math.round(num(e.quantos, 1, 1, 12)); o.forma = FORMAS.includes(e.forma) ? e.forma : 'fila';
    o.apoio = e.apoio === 'ar' ? 'ar' : 'chao'; o.altura = num(e.altura, 60, 0, 100);
    const prop = ESPECIAIS[o.especial] || 1;
    o.tam = num(e.tam, 28, o.quantos > 3 ? 7 : 12, 60);
    if (['balao', 'selo', 'contador', 'calendario'].includes(o.especial)) o.tam = Math.max(o.tam, o.especial === 'calendario' ? 26 : 34);
    if (o.especial === 'lupa' || o.especial === 'barras' || o.especial === 'multidao' || o.especial === 'grafico') o.tam = Math.max(o.tam, 38);
    // cabe na altura do palco (o título fica em cima e a legenda embaixo) e na largura
    o.tam = Math.min(o.tam, (o.apoio === 'ar' ? 480 : 550) / prop / 10.8); if (o.quantos > 1 && o.forma === 'fila') o.tam = Math.min(o.tam, 92 / o.quantos);
    const meia = o.tam / 2 * (o.quantos > 1 && o.forma === 'fila' ? o.quantos * .92 : 1), temTexto = o.especial && !['lupa', 'multidao', 'termometro'].includes(o.especial);
    o.x = num(e.x, 50, meia + (temTexto ? 6 : 1), (temTexto ? 82 : 99) - meia); if (meia * 2 > 76) o.x = temTexto ? 44 : 50;
    if (o.apoio === 'ar') { const h = o.tam * 10.8 * prop / 2, y = 1000 - 5.3 * o.altura; o.altura = (1000 - Math.min(985 - h, Math.max(445 + h, y))) / 5.3; }
    o.camada = num(e.camada, 0, -3, 3); if (e.vira) o.vira = true;
    o.quando = quando(e.quando, o.id); o.entra = um(e.entra, ENTRADAS, 'pula', 'entrada');
    if (primeira && !o.quando) o.entra = 'ja_esta';       // o quadro 0 é a capa: precisa ter o assunto na tela
    if (o.quando && o.entra === 'ja_esta') o.entra = 'pula';
    o.acoes = (Array.isArray(e.acoes) ? e.acoes : []).slice(0, 3).map(a => {
      if (!ACOES.includes(a.faz)) { prob.push(`ação "${a.faz}" não existe`); return null; }
      const x = { faz: a.faz, quando: quando(a.quando, o.id + '.' + a.faz) };
      if (temTexto && ['gira', 'tomba'].includes(x.faz)) x.faz = 'balanca';   // peça com texto deitada não dá para ler
      if (['anda', 'foge'].includes(a.faz)) x.para_x = num(a.para_x, o.x < 50 ? 78 : 22, meia, 100 - meia);
      if (['sobe', 'desce'].includes(a.faz)) x.para_altura = num(a.para_altura, a.faz === 'sobe' ? 85 : 0, 0, 90);
      return x; }).filter(Boolean);
    return o;
  }).filter(Boolean);
  // número que ninguém disse não vai para a tela
  out.elementos = out.elementos.filter(e => { const tx = [e.texto].concat(['contador'].includes(e.especial) ? [String(e.ate), e.de ? String(e.de) : ''] : [], (e.itens || []).map(i => i.rotulo)).filter(Boolean), n = numerosInventados(tx, fala, tela); if (n.length) prob.push(`${e.id}: o número ${n.join(', ')} não está na fala`); return !n.length; });
  if (!out.elementos.length) prob.push('a cena ficou sem nenhum elemento válido');
  if (primeira && !out.elementos.some(e => e.entra === 'ja_esta')) { const e = out.elementos[0]; if (e) { e.entra = 'ja_esta'; e.quando = ''; } }
  // a cena não pode começar vazia: se tudo espera uma palavra do meio da fala, o primeiro objeto entra logo
  const cedo = e => !e.quando || ditas.indexOf(e.quando) >= 0 && ditas.indexOf(e.quando) <= 1;
  if (out.elementos.length && !out.elementos.some(cedo)) out.elementos.slice().sort((a, b) => ditas.indexOf(a.quando) - ditas.indexOf(b.quando))[0].quando = '';
  // objetos em cima um do outro: afasta (e avisa, se continuarem se tapando)
  const caixa = e => { const m = e.tam / 2 * (e.quantos > 1 && e.forma === 'fila' ? e.quantos * .92 : 1), h = e.tam * (ESPECIAIS[e.especial] || 1), y = e.apoio === 'ar' ? 530 / 10.8 * e.altura / 100 : h / 2; return [e.x - m, y - h / 2, e.x + m, y + h / 2]; };
  const tapa = (a, b) => { const p = caixa(a), q = caixa(b), w = Math.min(p[2], q[2]) - Math.max(p[0], q[0]), h = Math.min(p[3], q[3]) - Math.max(p[1], q[1]); return w > 0 && h > 0 ? w * h / Math.min((p[2] - p[0]) * (p[3] - p[1]), (q[2] - q[0]) * (q[3] - q[1])) : 0; };
  const movel = e => e.acoes.some(a => ['anda', 'foge', 'some', 'sobe', 'desce'].includes(a.faz));
  for (let v = 0; v < 24; v++) out.elementos.forEach((a, i) => out.elementos.slice(i + 1).forEach(b => {
    if (movel(a) || movel(b) || a.quantos > 1 && a.forma === 'nuvem' || b.quantos > 1 && b.forma === 'nuvem' || tapa(a, b) < .3) return;
    const s = a.x <= b.x ? 1 : -1, lx = (e, d) => { const m = (caixa(e)[2] - caixa(e)[0]) / 2, t = e.especial ? 6 : 1; e.x = Math.min((e.especial ? 88 : 99) - m, Math.max(m + t, e.x + d)); };
    lx(a, -2 * s); lx(b, 2 * s); if (v > 10) { a.tam *= .97; b.tam *= .97; } }));
  out.elementos.forEach((a, i) => out.elementos.slice(i + 1).forEach(b => { if (!movel(a) && !movel(b) && a.quantos + b.quantos === 2 && tapa(a, b) > .5) prob.push(`"${a.id}" e "${b.id}" estão um em cima do outro`); }));
  const alvo = v => (out.elementos.some(e => e.id === v) ? v : '');
  out.efeitos = (r.efeitos || []).slice(0, 3).map(f => { const t = um(f.tipo, EFEITOS, null, 'efeito'); if (serio && t === 'confete') { prob.push('confete não combina com fala séria'); return null; } return t && { tipo: t, em: alvo(f.em), quando: quando(f.quando, 'efeito ' + t) }; }).filter(Boolean);
  out.fluxos = (r.fluxos || []).slice(0, 2).map(f => (alvo(f.de) && alvo(f.para) && f.de !== f.para ? Object.assign({ de: f.de, para: f.para, quando: quando(f.quando, 'fluxo') }, acharFigura(f.peca) && !(proibir.figuras && proibir.figuras.test(acharFigura(f.peca))) ? { peca: acharFigura(f.peca) } : {}, /^#[0-9a-f]{6}$/i.test(f.cor || '') ? { cor: f.cor } : {}, GASES[f.gas] ? Object.assign({ cor: GASES[f.gas][0] }, GASES[f.gas][2] && GASES[f.gas][2].test(fala) && GASES[f.gas][1].length < 4 ? { rotulo: GASES[f.gas][1] } : {}) : {}, f.rotulo && !f.gas ? { rotulo: String(f.rotulo).slice(0, 3) } : {}, f.curva === 'baixo' ? { curva: 'baixo' } : {}) : null)).filter(Boolean);
  if (r.camera && r.camera.faz) { const f = um(r.camera.faz, CAMERAS, null, 'câmera'); if (f) out.camera = { faz: f, em: alvo(r.camera.em), quando: quando(r.camera.quando, 'câmera') }; }
  // mascote: começa com um humor e muda para outro numa palavra da fala. Em fala séria ele não ri.
  if (humores.length) { const m = r.mascote || {}, bom = (h, pad) => { let v = humores.includes(h) ? h : null; if (h && !v) prob.push(`humor "${h}" não existe`); if (serio && ['rindo', 'animado'].includes(v)) { prob.push('o mascote não pode rir nem comemorar numa fala séria'); v = null; } return v || (humores.includes(pad) ? pad : humores[0]); };
    out.mascote = { humor: bom(m.humor, serio ? 'pensando' : 'curioso'), lugar: ['esquerda', 'centro', 'direita'].includes(m.lugar) ? m.lugar : '', quando: quando(m.quando, 'mascote') };
    const d = bom(m.depois, serio ? 'preocupado' : 'surpreso'); if (d !== out.mascote.humor) out.mascote.depois = d; }
  out.passagem = um(r.passagem, PASSAGENS, 'circulo', 'passagem');
  // quem não disse "quando" entra logo no começo, um depois do outro
  return { receita: out, problemas: prob };
}
// textos que a receita põe na tela (para o revisor de números conferir com a fala)
const textosDaReceita = r => r.elementos.flatMap(e => [e.texto, e.especial === 'contador' ? String(e.ate) + (e.sufixo || '') : null].concat((e.itens || []).map(i => i.rotulo))).filter(Boolean);

// ---------------------------------------------------------------- receita + horários da fala = receita com instantes
// seg(palavra, padrao) devolve o segundo (dentro da cena) em que a palavra é dita. Mexe na receita e devolve as figuras usadas.
function marcarTempos(r, dur, seg, indice) {
  let solto = 0; const pecas = new Set();
  r.elementos.forEach(e => { e.em = e.quando ? seg(e.quando, .3) : e.entra === 'ja_esta' ? 0 : .22 + solto++ * .22; [e.peca].concat(e.pecas || []).filter(Boolean).forEach(p => pecas.add(p));
    e.acoes.forEach((a, k) => { a.em = Math.max(a.quando ? seg(a.quando, 1) : e.em + .7 + k * .9, e.entra === 'ja_esta' ? .1 : e.em + .35); }); });
  r.efeitos.forEach(f => { f.em_quem = f.em; f.em = f.quando ? seg(f.quando, .5) : .25; });
  r.fluxos.forEach(f => { f.em = f.quando ? seg(f.quando, .8) : 1; if (f.peca) pecas.add(f.peca); });
  if (r.camera) { r.camera.em_quem = r.camera.em; r.camera.em = r.camera.quando ? seg(r.camera.quando, 1) : dur * .45; }
  if (r.cenario_depois) r.cenario_depois.em = seg(r.cenario_depois.quando, dur / 2);
  // ritmo: se passam mais de 1,9 s sem nada acontecer, um objeto já em cena dá um pulinho (um de cada vez, revezando)
  const fatos = [0, dur - .3].concat(r.elementos.flatMap(e => [e.em].concat(e.acoes.map(a => a.em))), r.efeitos.map(f => f.em), r.fluxos.map(f => f.em), r.camera ? [r.camera.em] : [], r.cenario_depois ? [r.cenario_depois.em] : []).filter(t => t < dur).sort((a, b) => a - b);
  let vez = 0;
  fatos.forEach((t, i) => { const prox = fatos[i + 1]; if (prox == null) return; const n = Math.floor((prox - t) / 1.9);
    for (let k = 1; k <= n; k++) { const q = t + (prox - t) * k / (n + 1), la = r.elementos.filter(e => e.em + .8 < q && !e.acoes.some(a => ['some', 'foge', 'tomba'].includes(a.faz) && a.em < q)); if (la.length) la[vez++ % la.length].acoes.push({ faz: 'quique', em: q }); } });
  // mascote: lugar que alterna e a troca de humor na palavra certa (ou no meio da cena)
  if (r.mascote) { const m = r.mascote; if (!m.lugar) m.lugar = ['direita', 'esquerda', 'centro'][indice % 3]; m.em = m.quando ? seg(m.quando, 1) : null; m.momentos = [{ humor: m.humor, em: 0 }]; if (m.depois) m.momentos.push({ humor: m.depois, em: Math.min(dur - .8, Math.max(.7, m.em == null ? dur * .5 : m.em)) }); }
  return [...pecas];
}

module.exports = { grandeza, conferirReceita, textosDaReceita, marcarTempos, figuras, acharFigura, svgDaFigura, temDesenhos, norm, extenso, numerosInventados, TOM, HUMORES,
  CATALOGO: { CENARIOS, ENTRADAS, ACOES, EFEITOS, ESPECIAIS: Object.keys(ESPECIAIS), DENTRO, PASSAGENS, CAMERAS, FORMAS, GASES: Object.keys(GASES) } };
