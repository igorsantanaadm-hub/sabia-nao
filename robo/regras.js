// 📏 Regras do Robô Sabia Não? — tudo aqui é código puro: não usa internet nem IA, por isso dá para testar.
// A IA propõe, checa e escreve; estas regras conferem o trabalho dela e SÓ endurecem, nunca afrouxam.

// ------------------------------------------------------------------ texto
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const palavras = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const host = u => { try { return new URL(u).hostname.replace(/^www\d*\./, '').toLowerCase(); } catch (e) { return ''; } };

// ------------------------------------------------------------------ sites
// Não contam como fonte: redes sociais, vídeos, fóruns, agregadores e a Wikipedia (serve de pista, não de fonte).
const NAO_CONTA = ['wikipedia.org', 'wikimedia.org', 'wikiwand.com', 'instagram.com', 'facebook.com', 'fb.com', 'reddit.com',
  'x.com', 'twitter.com', 'tiktok.com', 'youtube.com', 'youtu.be', 'threads.net', 'threads.com', 'linkedin.com', 'kwai.com',
  'pinterest.com', 'quora.com', 'medium.com', 'blogspot.com', 'wordpress.com', 't.me', 'telegram.me', 'whatsapp.com',
  'news.google.com', 'msn.com', 'yahoo.com', 'brainly.com.br', 'brainly.com', 'answers.com'];
const ehDe = (dominio, lista) => lista.some(d => dominio === d || dominio.endsWith('.' + d));
const naoConta = dominio => ehDe(dominio, NAO_CONTA);

// Fonte primária: universidade, órgão oficial, revista científica, museu, agência espacial.
// Uma fonte primária confirma o fato sozinha.
const PRIMARIAS = ['nasa.gov', 'esa.int', 'noaa.gov', 'nih.gov', 'cdc.gov', 'who.int', 'un.org', 'unesco.org', 'si.edu',
  'nhm.ac.uk', 'amnh.org', 'nature.com', 'science.org', 'sciencedirect.com', 'springer.com', 'wiley.com', 'cell.com',
  'pnas.org', 'plos.org', 'scielo.br', 'scielo.org', 'arxiv.org', 'royalsocietypublishing.org', 'fapesp.br',
  'embrapa.br', 'fiocruz.br', 'ibge.gov.br', 'inpe.br', 'butantan.gov.br', 'museunacional.ufrj.br', 'britishmuseum.org',
  'loc.gov', 'archives.gov', 'cern.ch', 'iau.org', 'icmbio.gov.br', 'nps.gov', 'usgs.gov', 'metmuseum.org'];
// 28/12/2026 (pedido do Igor): fonte única CONFIÁVEL pode aprovar. Para curiosidade: enciclopédia e divulgação científica com
// revisão editorial. Sites comuns (g1, blogs, Wikipedia) continuam precisando de um 2º site. Mais nomes: config.yml → fontes_unicas_confiaveis.
const FONTES_UNICAS_CONFIAVEIS = ['britannica.com', 'nationalgeographic.com', 'nationalgeographicbrasil.com', 'smithsonianmag.com',
  'scientificamerican.com', 'newscientist.com', 'sciencenews.org', 'bbc.com', 'bbc.co.uk'];
const ehConfiavel = (dominio, extras = []) => ehDe(String(dominio || '').toLowerCase().replace(/^www\d*\./, ''), FONTES_UNICAS_CONFIAVEIS.concat(extras || []));
function ehPrimaria(dominio) {
  const d = String(dominio || '').toLowerCase();
  if (ehDe(d, PRIMARIAS)) return true;
  // terminações de universidades e governos (ex.: usp.br não tem, mas .edu, .gov, .ac.uk, .edu.br, .gov.br, .museum têm)
  return /\.(edu|gov|mil|museum)$/.test(d) || /\.(edu|gov|ac|mil)\.[a-z]{2}$/.test(d) ||
    /(^|\.)(usp|unicamp|unesp|ufrj|ufmg|ufrgs|ufsc|unb|ufpr|ufba|ufpe|ufc|ufg)\.br$/.test(d);
}

// Grupo do site: g1.globo.com e oglobo.globo.com são o mesmo grupo (contam como 1 fonte)
function grupoSite(dominio) {
  const p = String(dominio || '').toLowerCase().split('.');
  if (p.length >= 3 && p[p.length - 1].length === 2 &&
    /^(com|org|net|gov|jus|leg|edu|mil|art|blog|tv|ac|co)$/.test(p[p.length - 2])) return p.slice(-3).join('.');
  return p.slice(-2).join('.');
}

// ------------------------------------------------------------------ assunto repetido
const VAZIAS = new Set(('para pela pelo pelos pelas com sem sobre entre como mais menos muito pode podem esta este essa esse isso ' +
  'que qual quais quando onde porque uma umas uns dos das nos nas aos por ate nao sim seu sua seus suas ele ela eles elas ' +
  'ser sao tem ter foi era voce sabia verdade mundo coisa coisas tipo vez vezes existe existem fato curiosidade curiosidades').split(' '));
const chaves = t => new Set(norm(t).split(' ').filter(w => w.length >= 3 && !/^\d+$/.test(w) && !VAZIAS.has(w)).map(w => w.slice(0, 5)));
// Dois temas são o mesmo assunto? (radicais de 5 letras em comum)
function mesmoAssunto(a, b) {
  const ka = chaves(a), kb = chaves(b);
  let n = 0; for (const w of ka) if (kb.has(w)) n++;
  const menor = Math.min(ka.size, kb.size) || 1;
  return n >= 3 || (n >= 2 && n / menor >= 0.6);
}

// ------------------------------------------------------------------ escolha das ideias
// Nota final = média de surpresa, imagem e facilidade de checar. Tira assunto repetido e categoria fora da lista.
function escolherCandidatas(ideias, usados, categorias, quantas) {
  const cats = new Set((categorias || []).map(norm));
  const escolhidas = [], descartadas = [];
  const ordenadas = (ideias || []).map(i => Object.assign({}, i, {
    nota: Math.round(((+i.nota_surpresa || 0) + (+i.nota_visual || 0) + (+i.nota_checavel || 0)) / 3 * 10) / 10
  })).sort((a, b) => b.nota - a.nota);
  for (const i of ordenadas) {
    const texto = i.tema + ' ' + i.fato;
    let motivo = '';
    if (!cats.has(norm(i.categoria))) motivo = 'categoria fora da lista';
    else if ((usados || []).some(u => mesmoAssunto(texto, u))) motivo = 'assunto já usado';
    else if (escolhidas.some(e => mesmoAssunto(texto, e.tema + ' ' + e.fato))) motivo = 'parecida com outra ideia de hoje';
    else if (escolhidas.length >= quantas) motivo = 'nota menor (ficou de fora)';
    if (motivo) descartadas.push(Object.assign(i, { motivo })); else escolhidas.push(i);
  }
  return { escolhidas, descartadas };
}

// ------------------------------------------------------------------ checagem
const STATUS = ['CONFIRMADO', 'FONTE ÚNICA', 'DIVERGENTE', 'NÃO ENCONTRADO'];
// Confere a resposta da IA: CONFIRMADO só com 2 grupos de sites independentes OU 1 fonte primária.
// O fato central (o primeiro) precisa estar CONFIRMADO, senão a pauta cai.
// confiaveis: nomes a mais para a fonte única confiável (config.yml → fontes_unicas_confiaveis)
function aplicarRegras(c, fontes, confiaveis = []) {
  const porN = new Map(fontes.map(f => [f.n, f]));
  const ajustes = [];
  c.afirmacoes = c.afirmacoes || [];
  for (const a of c.afirmacoes) {
    a.fontes = [...new Set((a.fontes || []).filter(n => porN.has(n) && !naoConta(porN.get(n).dominio)))];
    const grupos = new Set(a.fontes.map(n => grupoSite(porN.get(n).dominio)));
    const primaria = a.fontes.some(n => ehPrimaria(porN.get(n).dominio));
    a.independentes = grupos.size;
    a.primaria = primaria;
    // um site só, e ele é confiável: vale como confirmado (fica anotado em a.fonte_unica_confiavel)
    const unicaConfiavel = grupos.size === 1 && !primaria && a.fontes.some(n => ehConfiavel(porN.get(n).dominio, confiaveis));
    if (unicaConfiavel && (a.status === 'CONFIRMADO' || a.status === 'FONTE ÚNICA')) {
      if (a.status === 'FONTE ÚNICA') ajustes.push('aceitei "' + String(a.texto).slice(0, 50) + '…" com fonte única confiável');
      a.status = 'CONFIRMADO'; a.fonte_unica_confiavel = [...grupos][0];
    } else if (a.status === 'CONFIRMADO' && grupos.size < 2 && !primaria) {
      a.status = grupos.size === 1 ? 'FONTE ÚNICA' : 'NÃO ENCONTRADO';
      ajustes.push('rebaixei "' + String(a.texto).slice(0, 50) + '…" (só ' + grupos.size + ' site independente, sem fonte primária)');
    }
    if (a.status === 'FONTE ÚNICA' && grupos.size === 0) a.status = 'NÃO ENCONTRADO';
  }
  const central = c.afirmacoes[0];
  if (c.veredito === 'PASSA' && (!central || central.status !== 'CONFIRMADO')) {
    c.veredito = 'NÃO PUBLICAR';
    c.motivo = 'O fato central não foi confirmado (2 sites independentes, 1 fonte primária ou 1 fonte única confiável). ' + (c.motivo || '');
    ajustes.push('veredito trocado para NÃO PUBLICAR');
  }
  // o veto da IA (NÃO PUBLICAR) é sempre respeitado
  c.ajustes = ajustes;
  return c;
}

// ------------------------------------------------------------------ roteiro
// Fala em português: uns 2,5 palavras por segundo (150 por minuto). Mais 1,5 s de respiro no fim.
const PALAVRAS_POR_SEG = 2.5;
const falas = r => [r.gancho_fala].concat((r.cenas || []).map(c => c.fala), [r.fechamento_fala]).filter(Boolean);
const telas = r => [r.gancho_tela, r.titulo].concat((r.cenas || []).map(c => c.tela)).filter(Boolean);
function estimarDuracao(roteiro) {
  return Math.round(palavras(falas(roteiro).join(' ')) / PALAVRAS_POR_SEG + 1.5);
}

// Números de um texto, normalizados: "1.000" e "1,000" viram 1000; "3,5" vira 3.5; "70%" vira 70.
function numeros(texto) {
  const saida = new Set();
  for (const m of String(texto || '').matchAll(/\d+(?:[.,]\d+)*/g)) {
    let s = m[0];
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');   // separador de milhar
    else s = s.replace(',', '.');                                       // vírgula decimal
    const v = parseFloat(s);
    if (!isNaN(v)) saida.add(v);
  }
  return saida;
}

// ------------------------------------------------------------------ modelos de roteiro e séries (decisão de 25/11)
// A IA escolhe o modelo que combina com o fato; o código não deixa repetir o das 2 últimas pautas.
const NOME_MODELO = { mito: 'Mito x verdade', porque: 'Por quê?', escala: 'Escala absurda',
  historinha: 'Historinha', ese: 'E se…?', superpoder: 'Superpoder' };
const MODELOS = Object.keys(NOME_MODELO);
const GANCHO_MAX_PALAVRAS = 8;   // ~3 s a 2,5 palavras por segundo

// modelos das pautas mais recentes, da mais velha para a mais nova (ordem do id S<AAMMDD>-<n>)
function modelosRecentes(pautas, n = 2) {
  return pautas.filter(p => p && p.roteiro && p.roteiro.modelo)
    .sort((a, b) => String(a.id).localeCompare(String(b.id), 'pt', { numeric: true }))
    .slice(-n).map(p => p.roteiro.modelo);
}
// série da categoria (config.yml → series); sem série = null
const serieDaCategoria = (cfg, categoria) => ((cfg && cfg.series) || {})[categoria] || null;

// número da série: o próximo depois do maior já usado (dado na produção do vídeo; descartes depois deixam buraco, tudo bem)
function numeroDaSerie(pautas, pauta) {
  const serie = pauta.roteiro && pauta.roteiro.serie;
  if (!serie) return null;
  if (pauta.serie_numero) return pauta.serie_numero;
  const usados = pautas.filter(p => p.id !== pauta.id && p.roteiro && p.roteiro.serie === serie && p.serie_numero).map(p => p.serie_numero);
  return (usados.length ? Math.max(...usados) : 0) + 1;
}
// título que vai para as redes: "O golfinho que não pode dormir | Arquivo Bicho #4"
function tituloFinal(pauta) {
  const k = pauta.roteiro || {};
  const t = String(k.titulo || '').trim();
  return k.serie && pauta.serie_numero ? t + ' | ' + k.serie + ' #' + pauta.serie_numero : t;
}
const FECHO_BATIDO = /\b(e )?voce (ja )?sabia\b|\bsabia (disso|dessa)\b/;

// Travas: devolvem a lista de alertas (⚠️) que aparecem no Telegram. Não bloqueiam: quem decide é você.
// evitar = modelos das últimas pautas (não repetir)
function travas(roteiro, fontes, cfg, evitar = []) {
  const alertas = [];
  const dur = estimarDuracao(roteiro);
  if (dur < cfg.duracao_min_seg || dur > cfg.duracao_max_seg)
    alertas.push('duração estimada de ' + dur + ' s, fora da faixa de ' + cfg.duracao_min_seg + ' a ' + cfg.duracao_max_seg + ' s');
  if (palavras(roteiro.gancho_fala) > GANCHO_MAX_PALAVRAS) alertas.push('gancho longo (' + palavras(roteiro.gancho_fala) +
    ' palavras; o limite é 3 s, umas ' + GANCHO_MAX_PALAVRAS + ' palavras)');
  if (roteiro.gancho_tela && norm(roteiro.gancho_tela).replace(/[^a-z0-9 ]/g, '') === norm(roteiro.gancho_fala).replace(/[^a-z0-9 ]/g, ''))
    alertas.push('a tela do gancho repete a fala: ela devia complementar');
  if (roteiro.modelo && !MODELOS.includes(roteiro.modelo)) alertas.push('modelo de roteiro desconhecido: "' + roteiro.modelo + '"');
  if (roteiro.modelo && evitar.includes(roteiro.modelo)) alertas.push('modelo "' + NOME_MODELO[roteiro.modelo] + '" repetido das últimas pautas');
  if (FECHO_BATIDO.test(norm(roteiro.fechamento_fala))) alertas.push('final batido ("E você, sabia?"): use loop, pergunta ou bônus');
  // fala de conversa: palavras "de livro" (config.yml → palavras_de_livro)
  const fala = ' ' + norm(falas(roteiro).join(' ')).replace(/[^a-z0-9 -]/g, ' ') + ' ';
  const livro = (cfg.palavras_de_livro || []).filter(p => fala.includes(' ' + norm(p) + ' '));
  if (livro.length) alertas.push('fala com cara de livro: ' + livro.map(p => '"' + p + '"').join(', '));
  const comDigito = falas(roteiro).filter(f => /\d/.test(f));
  if (comDigito.length) alertas.push('número em algarismo na fala (a voz precisa de número por extenso): "' + comDigito[0].slice(0, 60) + '"');
  // número na tela tem que aparecer nas fontes
  const nasFontes = numeros(fontes.map(f => f.titulo + ' ' + f.trecho + ' ' + (f.completo || '')).join(' '));
  for (const t of telas(roteiro)) for (const v of numeros(t))
    if (!nasFontes.has(v)) alertas.push('o número ' + v + ' da tela não aparece nas fontes: confira');
  // palavras proibidas
  const tudo = norm(falas(roteiro).concat(telas(roteiro), [roteiro.descricao]).join(' '));
  for (const p of cfg.palavras_proibidas || []) {
    if ((' ' + tudo + ' ').includes(' ' + norm(p) + ' ')) alertas.push('palavra proibida: "' + p + '"');
  }
  if (!(roteiro.cenas || []).length) alertas.push('roteiro sem cenas');
  if (!String(roteiro.gancho_imagem_prompt || '').trim()) alertas.push('gancho sem descrição de imagem');
  for (const [i, c] of (roteiro.cenas || []).entries()) if (!String(c.imagem_prompt || '').trim()) alertas.push('cena ' + (i + 1) + ' sem descrição de imagem');
  return [...new Set(alertas)];
}

// Frase do fim de toda descrição e legenda. 30/12/2026 (pedido do Igor): saiu o "Vídeo feito com IA"; quem avisa que é IA é a
// marcação oficial da plataforma (containsSyntheticMedia no YouTube, isAiGenerated no Buffer), que continua sempre ligada.
const AVISO_FATOS = 'Fatos checados antes da publicação.';

// Descrição final: o código sempre acrescenta as fontes e a frase dos fatos checados (não depende da IA lembrar).
function montarDescricao(texto, fontesUsadas, hashtags) {
  const linhas = [String(texto || '').trim(), '', 'Fontes:'];
  for (const f of fontesUsadas) linhas.push('• ' + f.dominio + ' — ' + f.url);
  linhas.push('', AVISO_FATOS);
  const tags = (hashtags || []).map(h => '#' + String(h).replace(/^#/, '').replace(/\s+/g, '')).filter(h => h.length > 1);
  if (tags.length) linhas.push('', tags.join(' '));
  return linhas.join('\n');
}

// ------------------------------------------------------------------ legenda de cada rede
// Instagram, Facebook e TikTok: link na legenda NÃO abre, então as fontes vão só com o nome do site (curto).
// YouTube: o título vai em campo próprio (não repete) e os links abrem, então as fontes vão com o link completo.
// O começo da legenda é o que aparece antes do "mais": título (menos no YouTube) e a frase com o fato.
const TAG_MARCA = 'sabianao';
const LIMITE_LEGENDA = { youtube: 5000, instagram: 2200, facebook: 2200, tiktok: 2200 };

// até 4 hashtags do assunto + a da marca no fim (máximo 5, sem repetir, sem espaço nem pontuação)
function hashtagsFinais(hashtags) {
  const vistas = new Set(), saida = [];
  for (const h of (hashtags || []).concat([TAG_MARCA])) {
    const tag = String(h || '').replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '');
    const chave = norm(tag).replace(/\s/g, '');
    if (!tag || vistas.has(chave)) continue;
    if (saida.length >= 4 && chave !== TAG_MARCA) continue;
    vistas.add(chave); saida.push('#' + tag);
  }
  return saida;
}

// fontes sem repetir o mesmo site (blog.lifedna.com e lifedna.com contam uma vez só)
function fontesSemRepetir(lista) {
  const grupos = new Set();
  return (lista || []).filter(f => { const g = grupoSite(f.dominio); if (grupos.has(g)) return false; grupos.add(g); return true; });
}

function legendaRede(pauta, rede) {
  const k = pauta.roteiro || {};
  const titulo = tituloFinal(pauta);
  // pauta antiga sem checagem guardada: usa a descrição pronta de antes
  if (!pauta.checagem || !pauta.fontes) {
    const antiga = String(k.descricao_final || k.descricao || '').trim();
    return (rede === 'youtube' ? antiga : titulo + '\n\n' + antiga).slice(0, LIMITE_LEGENDA[rede] || 2200);
  }
  const fontes = fontesSemRepetir(fontesUsadas(pauta.checagem, pauta.fontes));
  const pergunta = String(k.pergunta || '').trim();
  const linhas = [];
  if (rede !== 'youtube') linhas.push(titulo, '');
  linhas.push(String(k.descricao || '').trim());
  if (pergunta) linhas.push('', pergunta);
  linhas.push('');
  if (rede === 'youtube') { linhas.push('Fontes:'); for (const f of fontes) linhas.push('• ' + f.dominio + ' — ' + f.url); }
  else linhas.push('Fontes: ' + fontes.map(f => f.dominio.replace(/^www\./, '')).join(', '));
  // 09/12: fotos reais com licença CC BY / CC BY-SA pedem crédito do autor
  const creditos = require('./fotos').creditosDaLegenda((pauta.video && pauta.video.fotos_banco) || []);
  if (creditos.length) linhas.push('', 'Imagens: ' + creditos.join(' · '));
  linhas.push('', AVISO_FATOS, '', hashtagsFinais(k.hashtags).join(' '));
  let texto = linhas.join('\n');
  if (rede === 'youtube') texto = texto.replace(/[<>]/g, '');   // o YouTube recusa descrição com < ou >
  return texto.slice(0, LIMITE_LEGENDA[rede] || 2200);
}

// Fontes que sustentam as afirmações confirmadas (as que vão na descrição)
function fontesUsadas(checagem, fontes) {
  const ns = new Set();
  for (const a of checagem.afirmacoes || []) if (a.status === 'CONFIRMADO') for (const n of a.fontes) ns.add(n);
  return fontes.filter(f => ns.has(f.n));
}

// A imagem do gancho tem que mostrar o assunto: se a descrição esqueceu, o código põe o assunto na frente.
function promptGancho(roteiro) {
  const assunto = String(roteiro.assunto_visual || '').trim();
  const base = String(roteiro.gancho_imagem_prompt || (roteiro.cenas && roteiro.cenas[0] && roteiro.cenas[0].imagem_prompt) || '').trim();
  const chave = norm(assunto).split(' ').filter(w => w.length > 3).pop();   // ex.: "microwave"
  if (assunto && (!chave || !norm(base).includes(chave))) return 'Close-up of ' + assunto + ' as the clear main subject, ' + base;
  return base;
}

// Imagem das cenas: o gerador (FLUX) não sabe qual é o bicho do vídeo. Se a descrição diz só "um animal",
// "a creature" ou "a grazing animal", ele inventa um (em 04/12 saiu um cavalo num vídeo de cabras).
// Então, quando a descrição fala de um bicho genérico e não cita o assunto, o código diz qual é.
const BICHO_GENERICO = /\b(animal|animals|creature|creatures|beast|beasts|mammal|mammals|critter|critters)\b/;
function promptCena(roteiro, prompt) {
  const base = String(prompt || '').trim();
  const assunto = String((roteiro && roteiro.assunto_visual) || '').trim();
  // a palavra principal do assunto ("a goat with horizontal pupils" → "goat"; "the planet Venus" → "planet")
  const chave = norm(assunto).split(' ').filter(w => w.length > 2 && !['the', 'and'].includes(w))[0];
  if (!assunto || !chave || norm(base).includes(chave) || !BICHO_GENERICO.test(norm(base))) return base;
  return base + '. The animal in this image is ' + assunto + ', no other kind of animal';
}

// O revisor devolve descrições de imagem reescritas: [{ cena: 0 (gancho) ou 1, 2…, imagem_prompt }].
// O código só aceita cena que existe e texto de verdade. Devolve o que trocou (ex.: ["gancho", "cena 2"]).
function aplicarImagensCorrigidas(roteiro, lista) {
  const trocadas = [];
  for (const item of Array.isArray(lista) ? lista : []) {
    const n = Number(item && item.cena);
    const texto = String((item && item.imagem_prompt) || '').trim();
    if (!Number.isInteger(n) || texto.length < 8) continue;
    if (n === 0) { roteiro.gancho_imagem_prompt = texto; trocadas.push('gancho'); continue; }
    const cena = (roteiro.cenas || [])[n - 1];
    if (cena) { cena.imagem_prompt = texto; trocadas.push('cena ' + n); }
  }
  return trocadas;
}

module.exports = { ehConfiavel, FONTES_UNICAS_CONFIAVEIS,
  norm, palavras, host, naoConta, ehPrimaria, grupoSite, chaves, mesmoAssunto, escolherCandidatas,
  STATUS, aplicarRegras, promptGancho, promptCena, aplicarImagensCorrigidas, PALAVRAS_POR_SEG, estimarDuracao, numeros, travas, montarDescricao, fontesUsadas,
  legendaRede, hashtagsFinais, AVISO_FATOS,
  NOME_MODELO, MODELOS, GANCHO_MAX_PALAVRAS, modelosRecentes, serieDaCategoria, numeroDaSerie, tituloFinal,
};
