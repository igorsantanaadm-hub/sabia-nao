// 🎨 Estilos visuais dos vídeos e das imagens (24/12/2026, pedido do Igor) [motor]
// A foto da própria pauta é REDESENHADA num estilo diferente a cada vídeo: jornal, cordel, pixel art, giz, papel 3D...
// Texto, legenda, números, gráficos, mapas, crédito e aviso de IA não passam por aqui: continuam iguais.
//   escolher()      qual estilo este vídeo usa: o que está há mais tempo sem aparecer (código, não IA)
//   estilizarFotos() troca as fotos do vídeo por sequências de quadros (a imagem se desenha e depois "vibra")
//   estilizarImagem() uma imagem parada (capa, carrossel)
// Falhou qualquer coisa? A foto original continua valendo: nunca se perde o vídeo por causa do estilo.
// O desenho fica em estilos-desenho.js (roda no Chrome) e em papel3d/ (diorama de papel, papercraft, licença MIT).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// natural = a foto como sempre foi (continua no rodízio) · sobrio = pode em assunto sério (morte, tragédia, violência, crime, doença, fome...)
const CATALOGO = {
  natural:    { nome: 'foto natural', sobrio: true },
  jornal:     { nome: 'jornal em retícula', sobrio: true },
  risografia: { nome: 'risografia (3 tintas)', sobrio: true },
  pixel:      { nome: 'pixel art' },
  cordel:     { nome: 'xilogravura de cordel' },
  giz:        { nome: 'giz na lousa' },
  quadrinho:  { nome: 'quadrinho' },
  planta:     { nome: 'planta técnica' },
  gravura:    { nome: 'gravura de cédula', sobrio: true },
  aquarela:   { nome: 'aquarela' },
  camadas:    { nome: 'papel recortado em camadas' },
  colagem:    { nome: 'colagem de revista' },
  papel3d:    { nome: 'mundo de papel 3D', demorado: true },
  // estes não redesenham a foto: criam uma cena nova com a fala de cada parte (robo/encena/), no lugar da foto
  bonecos:    { nome: 'bonecos em cenário 3D', cria: true },
  palco:      { nome: 'desenho animado', cria: true },
  pecas3d:    { nome: 'peças 3D', cria: true },
};
const FPS = 12;                 // 12 quadros por segundo: cara de animação feita à mão (stop motion)
const ENTRADA = 14;             // quadros em que a imagem se desenha (~1,2 s)
const VIBRA = 4;                // variações do traço que ficam se repetindo depois

// ------------------------------------------------------------------ escolha (puro, testável)
const TRISTE = /\b(mort[eoa]s?|morr\w+|mat(ou|aram|ar)|assassin\w+|homic[ií]d\w+|feminic[ií]d\w+|v[ií]timas?|trag[eé]d\w+|luto|vel[oó]rio|enterr\w+|massacre|estupr\w+|abus\w+ sexua\w+|chacina|suic[ií]d\w+|atentado|sequestr\w+|guerra|bombarde\w+|desab\w+|acidente|inc[eê]ndio|enchente|terremoto)/i;
// 25/12/2026 (pedido do Igor): assunto sério além de morte e tragédia: violência, crime, doença, preconceito, desaparecimento,
// demissão em massa e fome. Expressões inocentes ficam de fora de propósito: "tiro de meta", "presa" (bicho), "técnico demitido".
const SERIO = new RegExp('(?<![\\wà-ú])(' + [
  'viol[eê]nci[\\wà-ú]+', 'violent[oa]s?', 'agress(ão|ões|or|ores|ora|oras)', 'agredi[\\wà-ú]+', 'espanc[\\wà-ú]+', 'tortur[\\wà-ú]+', 'balead[oa]s?', 'tiroteios?', 'a tiros', 'trocas? de tiros', 'balas? perdidas?', 'facadas?', 'esfaque[\\wà-ú]+', 'ferid[oa]s', 'fic(ou|aram) ferid[oa]s?', 'ref[eé]m', 'ref[eé]ns',
  'crimes?', 'criminos[oa]s?', 'criminalidade', 'assalt[\\wà-ú]+', 'latroc[ií]ni[\\wà-ú]+', 'pris(ão|ões)(?! de ventre)', '(foi|foram|está|estão|acaba|acabam) pres[oa]s?', '(é|são) presos?', 'tr[aá]fico', 'traficantes?', 'mil[ií]cias?', 'fac(ção|ções) criminosas?', 'terroris[\\wà-ú]+', 'pedofil[\\wà-ú]+', 'ass[eé]dio', 'maus-tratos', 'trabalho escravo',
  'c[aâ]ncer(es)?', 'tumor(es)?', 'doen(ça|ças|te|tes)', 'epidemi[\\wà-ú]+', 'pandemi[\\wà-ú]+', 'surtos? de', 'dengue', 'covid', 'infart[\\wà-ú]+', 'avc', 'internad[oa]s?', 'hospitalizad[oa]s?', 'uti', 'depress(ão|ivo|iva)',
  'racis[\\wà-ú]+', 'inj[uú]ria racial', 'homof[oó]bi[\\wà-ú]+', 'transf[oó]bi[\\wà-ú]+', 'xenof[oó]bi[\\wà-ú]+', 'preconceit[\\wà-ú]+', 'discrimina(ção|ções|d[oa]s?)',
  'desaparecid[oa]s?', 'desaparecimentos?', 'desemprego', 'desempregad[oa]s?', 'demiss(ão|ões) em massa', 'demit[\\wà-ú]+ (mais de |cerca de |quase )?(\\d+|mil|cem|cento|duzent|trezent|quatrocent|quinhent|seiscent|setecent|oitocent|novecent|milhares|centenas|funcion|trabalhador|empregad)[\\wà-ú]*',
  'fome', 'desnutri[\\wà-ú]+', 'mis[eé]ria',
].join('|') + ')(?![\\wà-ú])', 'i');
const assuntoSerio = texto => TRISTE.test(texto || '') || SERIO.test(texto || '');
const semente = texto => { let h = 7; for (const x of String(texto)) h = (Math.imul(h, 31) + x.charCodeAt(0)) | 0; return Math.abs(h); };

// opcoes: { id, texto (da pauta, para o tom), usados: [estilo do vídeo mais recente, anterior, ...], minutos (até publicar) }
function escolher(cfg, opcoes = {}) {
  const e = (cfg || {}).estilos || {};
  if (e.ativo === false || !cfg || !cfg.estilos) return 'natural';
  let lista = (Array.isArray(e.lista) && e.lista.length ? e.lista : Object.keys(CATALOGO)).filter(x => CATALOGO[x]);
  if (assuntoSerio(opcoes.texto)) lista = lista.filter(x => CATALOGO[x].sobrio);
  if (opcoes.capa) lista = lista.filter(x => !CATALOGO[x].cria);   // capa com título grande no meio: taparia os personagens
  if (opcoes.minutos != null && opcoes.minutos < (Number(e.folga_papel3d_min) || 90)) lista = lista.filter(x => !CATALOGO[x].demorado);
  return lista.length ? rodizio(lista, opcoes.usados, opcoes.id) : 'natural';
}
// O que está há mais tempo sem aparecer (nunca usado vem primeiro); no empate, sorteio fixo pelo número da pauta
function rodizio(lista, usados = [], id = '') {
  const idade = x => { const i = usados.indexOf(x); return i < 0 ? 1e6 : i; };   // maior = há mais tempo sem sair
  const maior = Math.max(...lista.map(idade));
  const empate = lista.filter(x => idade(x) === maior);
  return empate[semente(id) % empate.length];
}
// estilos dos últimos vídeos, do mais novo para o mais velho, lidos das pautas gravadas (pauta.estilo)
function usadosNasPautas(pasta, menosEsta, campo = 'estilo') {
  try {
    return fs.readdirSync(pasta).filter(a => a.endsWith('.json') && a !== menosEsta + '.json').sort().slice(-60).reverse()
      .map(a => { try { return JSON.parse(fs.readFileSync(path.join(pasta, a), 'utf8'))[campo]; } catch (e) { return null; } }).filter(Boolean);
  } catch (e) { return []; }
}
// A decisão completa de um vídeo: mantém o estilo já decidido na pauta; se o editor mandou refazer, volta para a foto
// natural (na dúvida, o seguro e rápido); senão, sorteia no rodízio. pastaPautas: onde ficam as pautas gravadas.
function decidir(cfg, pauta, pastaPautas, opcoes = {}) {
  if (((pauta.revisor_video || {}).refeitos || 0) >= 1) return 'natural';
  if (pauta.estilo && CATALOGO[pauta.estilo] && ((cfg || {}).estilos || {}).ativo !== false) return pauta.estilo;
  const quando = (pauta.edicao || {}).publicar_em;
  return escolher(cfg, { id: pauta.id, texto: textoDaPauta(pauta), usados: usadosNasPautas(pastaPautas, pauta.id),
    minutos: opcoes.rapido ? 0 : quando ? (new Date(quando) - Date.now()) / 60000 : null });
}
const textoDaPauta = pauta => { const k = pauta.roteiro || {}; return [pauta.tema, k.gancho_fala, k.gancho_tela].concat((k.cenas || []).map(x => x.fala)).filter(Boolean).join(' '); };
const nomeDoEstilo = estilo => (CATALOGO[estilo] || CATALOGO.natural).nome;
// O editor (IA) assiste o vídeo: sem este aviso ele acharia que a imagem desenhada está "deformada"
const avisoAoRevisor = estilo => !estilo || estilo === 'natural' ? '' : (CATALOGO[estilo] || {}).cria ? 'ESTILO VISUAL DESTE VÍDEO: "' + nomeDoEstilo(estilo) + '". Não há fotos: as cenas foram ' +
  'desenhadas de propósito a partir da fala, com pessoas genéricas. Isso NÃO é defeito. Confira se o desenho combina com a fala, se não sugere algo falso ou ofensivo e se os textos estão legíveis.' : 'ESTILO VISUAL DESTE VÍDEO: "' + nomeDoEstilo(estilo) + '". As imagens foram redesenhadas ' +
  'de propósito nesse estilo (traço, retícula, cores e contorno trocados). Isso NÃO é defeito. Confira só se o assunto da imagem combina e se os textos estão legíveis.';
// CC BY e CC BY-SA pedem para avisar que a imagem foi modificada
const creditoModificado = credito => credito && !/adaptad|modificad/i.test(credito) ? credito + ' (imagem adaptada)' : credito;

// ------------------------------------------------------------------ desenho (Chrome)
const dadosDaImagem = arq => 'data:image/' + (/\.png$/i.test(arq) ? 'png' : /\.webp$/i.test(arq) ? 'webp' : 'jpeg') + ';base64,' + fs.readFileSync(arq).toString('base64');
const salvar = (dados, destino) => { fs.writeFileSync(destino, Buffer.from(dados.split(',')[1], 'base64')); return destino; };

async function abrirDesenho(abrirNavegador) {
  const nav = await abrirNavegador();
  const pag = await nav.newPage();
  await pag.goto('about:blank');
  await pag.addScriptTag({ path: path.join(__dirname, 'estilos-desenho.js') });
  return { nav, pag };
}
const desenhar = (pag, imagem, estilo, largura, altura, p, variacao, sem) => pag.evaluate(async ([src, estilo, L, A, p, v, s]) => {
  if (!window.__img || window.__img.dataset.de !== src) { const i = new Image(); i.src = src; await i.decode(); i.dataset.de = src; window.__img = i; }
  return window.ESTILOS.quadro(window.__img, estilo, L, A, p, v, s).toDataURL('image/jpeg', 0.9);
}, [imagem, estilo, largura, altura, p, variacao, sem]);

// Uma imagem parada no estilo (capa, carrossel, plano B)
async function estilizarImagem(arquivo, destino, estilo, opcoes = {}) {
  const { largura = 1080, altura = 1350, abrirNavegador, id = '' } = opcoes;
  if ((CATALOGO[estilo] || {}).cria) {   // cena nova: filma pouco e usa um quadro do meio, com a ação acontecendo
    const pasta = fs.mkdtempSync(path.join(require('os').tmpdir(), 'cena-')), corte = Math.round((1920 - altura * 1080 / largura) / 2);
    const [s] = await require('./encena/encena').filmarCenas(estilo, [{ fala: opcoes.texto, tela: opcoes.tela }], pasta, Object.assign(daCena(opcoes), { quadros: 8, foco: { x0: 60, x1: 1020, y0: corte + 160, y1: corte + 900 } }));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', s.quadros[5], '-vf', 'scale=1080:1920,crop=1080:' + (1920 - 2 * corte) + ',scale=' + largura + ':' + altura, '-q:v', '2', destino], { timeout: 60000 });
    fs.rmSync(pasta, { recursive: true, force: true }); return destino;
  }
  if (estilo === 'papel3d') {   // o mundo já aberto, numa filmagem curta
    const pasta = fs.mkdtempSync(path.join(require('os').tmpdir(), 'papel-'));
    const s = await require('./papel3d/papel3d').sequenciaDePapel(arquivo, pasta, 'capa', Object.assign({}, opcoes, { abertura: 5, passeio: 2, numero: semente(id) % 9 }));
    fs.copyFileSync(s.quadros[s.laco + 1], destino); return destino;
  }
  const { nav, pag } = await abrirDesenho(abrirNavegador);
  try { return salvar(await desenhar(pag, dadosDaImagem(arquivo), estilo, largura, altura, 1, 0, semente(id)), destino); }
  finally { await nav.close().catch(() => {}); }
}

// Sequência de UMA foto: { quadros: [arquivos], laco: a partir de qual quadro repete }
async function sequenciaDaFoto(pag, arquivo, estilo, pasta, nome, o) {
  const img = dadosDaImagem(arquivo), quadros = [], s = semente(o.id);
  const faz = async (p, v, n) => salvar(await desenhar(pag, img, estilo, o.largura, o.altura, p, v, s), path.join(pasta, nome + '-' + n + '.jpg'));
  for (let q = 0; q < ENTRADA; q++) quadros.push(await faz((q + 1) / (ENTRADA + 1), q >> 1, 'e' + q));
  for (let v = 0; v < VIBRA; v++) { const a = await faz(1, v, 'v' + v); quadros.push(a, a); }   // cada traço fica 2 quadros
  return { quadros, laco: ENTRADA };
}
// Sequência de UM vídeo de fundo: cada quadro redesenhado (até "segundos"; depois repete)
async function sequenciaDoVideo(pag, arquivo, estilo, pasta, nome, o) {
  const cru = path.join(pasta, nome + '-cru'); fs.mkdirSync(cru, { recursive: true });
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-t', String(o.segundosVideo || 4), '-i', arquivo, '-vf', 'fps=' + FPS + ',scale=' + o.largura + ':-2', '-q:v', '3', path.join(cru, 'q%04d.jpg')], { timeout: 120000 });
  const quadros = [], lista = fs.readdirSync(cru).sort();
  for (const [q, a] of lista.entries()) {
    // depois da entrada, 1 desenho vale por 2 quadros, como no desenho animado feito à mão (e leva quase metade do tempo)
    if (q >= ENTRADA && (q - ENTRADA) % 2) { quadros.push(quadros[q - 1]); continue; }
    quadros.push(salvar(await desenhar(pag, dadosDaImagem(path.join(cru, a)), estilo, o.largura, o.altura, Math.min(1, (q + 1) / ENTRADA), (q >> 1) % VIBRA, semente(o.id)), path.join(pasta, nome + '-' + q + '.jpg')));
  }
  fs.rmSync(cru, { recursive: true, force: true });
  if (!quadros.length) throw new Error('vídeo de fundo sem quadros');
  return { quadros, laco: Math.min(ENTRADA, quadros.length - 1) };
}

// Troca as fotos do vídeo pela versão no estilo. fotos: lista de { arquivo, video?, credito? } (altera os próprios objetos;
// a mesma foto em duas cenas é feita uma vez). Devolve o estilo que de fato entrou: se falhar, 'natural' e nada muda.
// Foto de agência de notícias (Agência Brasil, Senado, Câmara) fica SEMPRE natural: a autorização é para reproduzir com crédito,
// não para redesenhar, e quase sempre há gente de verdade nela. As outras têm licença que permite adaptar (nunca ND).
const podeAdaptar = f => !!f && f.banco !== 'agencias' && f.tipo !== 'materia' && !f.materia;
// Cores, fonte e faixa livre de texto do canal (config.yml → estilos → cena), para os estilos que criam a cena
const daCena = o => { const e = (o.cfg || {}).estilos || {}, k = e.cena || {}; return Object.assign({}, o, { cores: k.cores, foco: k.foco, neutro: !!k.neutro, segundos: Number(k.segundos) || undefined }); };
// Notícia em cartão de texto (25/12/2026, pedido do Igor): com um estilo que CRIA a cena, ela também ganha desenho.
// Só o cartão simples; o de modelo (cartao.desenho, com dados) fica. Devolve os índices: se o estilo falhar, devolverCartoes.
function cartoesParaCena(estilo, fotos, cartoes, quantas, pasta) {
  if (!(CATALOGO[estilo] || {}).cria) return [];
  return cartoes.map((k, i) => i).filter(i => cartoes[i] && !cartoes[i].desenho && !(fotos[i] || []).length).map(i => {
    fotos[i] = Array.from({ length: Math.max(1, quantas(i) || 1) }, (_, n) => {
      const arquivo = path.join(pasta, 'cartao' + i + '-' + n + '.txt'); fs.writeFileSync(arquivo, '');   // só marca o lugar: a cena é criada pela fala
      return { arquivo, credito: '' };
    });
    return i;
  });
}
// Deu certo: sai o cartão e entra a cena. Falhou: some o marcador e o cartão continua.
function fecharCartoes(indices, estilo, fotos, cartoes) {
  indices.forEach(i => { if ((CATALOGO[estilo] || {}).cria) cartoes[i] = null; else fotos[i] = []; });
}
async function estilizarFotos(fotos, estilo, pasta, opcoes = {}) {
  const cria = !!(CATALOGO[estilo] || {}).cria;   // cena nova não usa a foto: vale também no lugar da foto de agência
  const lista = [...new Set((fotos || []).filter(f => (cria ? !!f : podeAdaptar(f)) && f.arquivo && fs.existsSync(f.arquivo)))];
  if (!estilo || estilo === 'natural' || !CATALOGO[estilo] || !lista.length) return 'natural';
  const log = opcoes.log || (() => {}), t0 = Date.now();
  const o = Object.assign({ largura: 1080, altura: 1920, id: '', texto: '' }, opcoes);
  const dir = path.join(pasta, 'estilo-' + estilo); fs.mkdirSync(dir, { recursive: true });
  let nav = null;
  try {
    const feitas = new Map();
    if (cria) {
      const unicas = lista.filter((f, i) => lista.findIndex(x => x.arquivo === f.arquivo) === i);
      const cenas = await require('./encena/encena').filmarCenas(estilo, unicas.map(f => ({ fala: f.fala, tela: f.tela })), dir, Object.assign(daCena(o), { fps: FPS, log }));
      unicas.forEach((f, i) => feitas.set(f.arquivo, cenas[i]));
    } else if (estilo === 'papel3d') {
      const { sequenciaDePapel } = require('./papel3d/papel3d');
      for (const [i, f] of lista.entries()) if (!feitas.has(f.arquivo)) {
        let foto = f.arquivo;
        if (f.video) { foto = path.join(dir, 'f' + i + '-video.jpg'); execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', '1', '-i', f.arquivo, '-frames:v', '1', '-q:v', '2', foto], { timeout: 60000 }); }
        feitas.set(f.arquivo, await sequenciaDePapel(foto, dir, 'f' + i, Object.assign({}, o, { texto: (f.assunto || '') + ' ' + o.texto, numero: i, fps: FPS })));
        log('papel 3D: imagem ' + (i + 1) + '/' + lista.length + ' (' + ((Date.now() - t0) / 60000).toFixed(1) + ' min)');
      }
    } else {
      const d = await abrirDesenho(o.abrirNavegador); nav = d.nav;
      for (const [i, f] of lista.entries()) if (!feitas.has(f.arquivo))
        feitas.set(f.arquivo, await (f.video ? sequenciaDoVideo : sequenciaDaFoto)(d.pag, f.arquivo, estilo, dir, 'f' + i, o));
    }
    // só mexe nas fotos quando TODAS deram certo (nunca um vídeo metade num estilo, metade em outro)
    for (const f of lista) {
      const s = feitas.get(f.arquivo), parada = s.quadros[s.quadros.length - 1];
      Object.assign(f, { original: f.arquivo, quadros: s.quadros, laco: s.laco, quadros_fps: FPS });
      if (!f.video) f.arquivo = parada;   // o plano B (tela parada) também sai no estilo
      if (cria) Object.assign(f, { arquivo: s.quadros[s.laco], video: false, inteira: true, credito: '', ia: false });   // a foto do banco não aparece: sem crédito
    }
    log('estilo "' + nomeDoEstilo(estilo) + '": ' + lista.length + ' imagem(ns) em ' + Math.round((Date.now() - t0) / 1000) + ' s');
    return estilo;
  } catch (e) {
    log('⚠️ estilo "' + estilo + '" falhou (' + String(e.message).slice(0, 200) + '): o vídeo sai com as fotos naturais');
    return 'natural';
  } finally { if (nav) await nav.close().catch(() => {}); }
}

// A abertura do vídeo começa com a imagem JÁ PRONTA: o 1º quadro é a capa nas redes. As outras cenas mostram a entrada.
const inicioDaSequencia = (tipo, f, inicio) => tipo === 'gancho' && !f.inteira ? inicio - f.laco / (f.quadros_fps || f.fps || FPS) : inicio;
// Nos vídeos com texto sobre a foto: tira o escuro da parte de baixo (sem texto), para a arte aparecer
const CSS_ESTILO = '.sombra.baixo{background:linear-gradient(rgba(7,20,40,0),rgba(7,20,40,.7) 24%,rgba(7,20,40,.7) 50%,rgba(7,20,40,.1) 72%)}';
// Sequência → clipe MP4 (para o Reel do Jararaca, que usa vídeo de fundo): a entrada e depois o laço até "segundos"
function clipeDaSequencia(f, destino, segundos = 10) {
  const n = f.quadros.length, total = Math.ceil(segundos * FPS), lista = destino + '.txt';
  const linhas = Array.from({ length: total }, (_, k) => "file '" + path.resolve(f.quadros[k < n ? k : f.laco + (k - f.laco) % Math.max(1, n - f.laco)]) + "'\nduration " + (1 / FPS).toFixed(5));
  fs.writeFileSync(lista, linhas.join('\n') + '\n');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lista, '-vf', 'fps=24,scale=1080:1920,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', destino], { timeout: 180000 });
  fs.rmSync(lista, { force: true });
  return destino;
}

// Código que vai DENTRO da página do vídeo: põe em cada <img data-seq="n"> o quadro certo do instante t (em segundos)
// e só devolve quando a imagem está pronta. SEQ = [{ quadros: [endereços], laco, fps, inicio }]
const SCRIPT_SEQUENCIA = `
function quadroDoEstilo(s,t){ let k=Math.max(0,Math.floor((t-(s.inicio||0))*s.fps+1e-6)); const n=s.quadros.length; if(k>=n) k=s.laco+(k-s.laco)%Math.max(1,n-s.laco); return s.quadros[k]; }
function aplicarSequencias(SEQ,t){ return Promise.all([...document.querySelectorAll('img[data-seq]')].map(im=>{ const s=SEQ[+im.dataset.seq]; if(!s) return null;
  const q=quadroDoEstilo(s,t); if(im.dataset.q===q) return null; im.dataset.q=q; im.src=q; return im.decode().catch(()=>{}); })); }`;

module.exports = { assuntoSerio, cartoesParaCena, fecharCartoes, CATALOGO, FPS, escolher, rodizio, decidir, textoDaPauta, avisoAoRevisor, usadosNasPautas, nomeDoEstilo, creditoModificado, estilizarImagem, estilizarFotos, podeAdaptar, clipeDaSequencia, inicioDaSequencia, CSS_ESTILO, SCRIPT_SEQUENCIA, TRISTE, semente };
