// 📺 Robô Sabia Não? — COMPILADO DA SEMANA (vídeo longo do YouTube, 16/12/2026, pedido do Igor)
// Todo domingo: junta as curiosidades que FORAM AO AR nos últimos 7 dias (Shorts já checados e aprovados pelo editor) e
// faz um vídeo LONGO e DEITADO (16:9), um capítulo por curiosidade. Nada de pesquisa nova e nada de fato novo:
// a narração e as telas de cada capítulo são AS MESMAS do Short. A IA só escreve a costura: a abertura, a ordem,
// os títulos dos capítulos, uma ponte curta antes de cada capítulo e os textos do YouTube (título, descrição, capa).
// O código confere a costura (travas + revisor); o que tiver problema sai e fica o texto padrão do código.
// A produção de sempre faz o vídeo em pé (robo/producao.js) e robo/horizontal.js monta o vídeo deitado e a capa.
// Publicação: direto na API do YouTube (robo/youtube_envio.js), porque o Buffer só publica Shorts. Sem os segredos
// do YouTube, ou com algum problema, o vídeo vai para o Telegram e fica na aba Actions para você subir à mão.
// Liga/desliga e limites: config.yml → semana. Registro de cada compilado: semana/C<AAMMDD>.json
// (C de compilado: o S<AAMMDD>-<n> já é das pautas).
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const P = require('./prompts');

const PASTA = path.join(c.RAIZ, 'semana');
const PADRAO = {
  ligado: true,
  publicar: 'youtube',       // youtube = sobe sozinho (com os segredos do YouTube) · telegram = só manda para você subir
  dias: 7,                   // janela: curiosidades que foram ao ar nos últimos X dias
  curiosidades_min: 5,       // com menos do que isso na semana, não sai compilado (avisa no Telegram)
  curiosidades_max: 14,      // capítulos, no máximo
  duracao_min_seg: 180,      // abaixo disso não sobe sozinho
  duracao_max_seg: 600,      // acima disso o código tira os últimos capítulos
  imagens_por_capitulo: 3,   // cenas seguidas da mesma curiosidade são juntadas até sobrar X imagens (economiza cota)
  montagem: 'animada',       // animada = vídeo em pé + painel · palco = tela deitada inteira, cenas desenhadas pela IA (palco-longo.js)
  blocos_por_voz: 8,         // a narração é gravada em partes de X blocos (um pedido de 5 min ao Gemini é arriscado)
};
const cfgSemana = cfg => Object.assign({}, PADRAO, (cfg && cfg.semana) || {});

const doisDig = n => String(n).padStart(2, '0');
const minuscula = s => s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
const semEmoji = s => String(s || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
const copia = x => JSON.parse(JSON.stringify(x));
// corta no fim de uma palavra (título de capítulo não pode acabar em "diferen")
const cortar = (t, n) => { t = String(t || '').trim(); if (t.length <= n) return t; const p = t.slice(0, n + 1); const i = p.lastIndexOf(' ');
  return (i > n * 0.5 ? p.slice(0, i) : t.slice(0, n)).replace(/[\s,;:–-]+$/, ''); };

// ================================================================== regras puras (testáveis sem internet)

// "C261220" (domingo de 20/12/2026)
function idCompilado(agora = new Date()) {
  const p = c.partesBR(agora);
  return 'C' + String(p.ano).slice(2) + doisDig(p.mes) + doisDig(p.dia);
}
// "14 a 20/12" (ou "28/11 a 04/12" quando vira o mês)
function rotuloSemana(agora = new Date(), dias = 7) {
  const fim = c.partesBR(agora), ini = c.partesBR(new Date(agora.getTime() - (dias - 1) * 86400000));
  return ini.mes === fim.mes ? doisDig(ini.dia) + ' a ' + doisDig(fim.dia) + '/' + doisDig(fim.mes)
    : doisDig(ini.dia) + '/' + doisDig(ini.mes) + ' a ' + doisDig(fim.dia) + '/' + doisDig(fim.mes);
}

// Quando a curiosidade foi ao ar (ms) ou null. Vale o 1º horário JÁ PASSADO entre: publicado no Instagram/Facebook
// (redes.*.quando), agendado no Buffer para YouTube/TikTok (buffer_auto.*.quando) e o agendamento (agendado).
// Status "video_aprovado" sozinho não basta: o estoque tem vídeos aprovados que ainda esperam horário.
function quandoFoiAoAr(p, agora = new Date()) {
  if (!p || p.status !== 'video_aprovado') return null;
  const lista = Object.values(p.redes || {}).concat(Object.values(p.buffer_auto || {})).map(x => x && x.quando).concat([p.agendado]);
  const ts = lista.map(x => Date.parse(String(x || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2')))
    .filter(t => Number.isFinite(t) && t <= agora.getTime());
  return ts.length ? Math.min(...ts) : null;
}

// Curiosidades da semana (as que foram ao ar nos últimos "dias"), do mais antigo ao mais novo, sem repetir assunto
// (se o mesmo assunto saiu duas vezes, fica o mais novo). Numeradas de 1 a N.
function curiosidadesDaSemana(pautas, agora = new Date(), dias = 7) {
  const lista = (pautas || []).map(p => ({ p, t: quandoFoiAoAr(p, agora) }))
    .filter(x => x.t && x.t >= agora.getTime() - dias * 86400000 && x.p.roteiro && (x.p.roteiro.cenas || []).length)
    .sort((a, b) => a.t - b.t);
  const ficam = [];
  for (const x of lista.slice().reverse()) {
    if (ficam.some(f => r.mesmoAssunto(f.p.tema || '', x.p.tema || ''))) continue;
    ficam.push(x);
  }
  return ficam.reverse().map((x, i) => ({ n: i + 1, pauta: x.p, ao_ar: new Date(x.t).toISOString() }));
}

// O que a IA recebe de cada curiosidade: o tema, o fato checado e a narração do Short (que NÃO muda)
function blocoParaIA(curiosidades) {
  const dias = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  return (curiosidades || []).map(x => {
    const p = x.pauta, k = p.roteiro || {}, d = c.partesBR(new Date(x.ao_ar));
    return 'CURIOSIDADE ' + x.n + ' [' + p.categoria + '] · foi ao ar ' + (d.semana % 6 === 0 ? 'no ' : 'na ') + dias[d.semana] + ', ' + doisDig(d.dia) + '/' + doisDig(d.mes) +
      '\nTema: ' + p.tema + '\nTítulo do Short: ' + (k.titulo || '') +
      ((p.checagem || {}).fato_corrigido ? '\nFato checado: ' + p.checagem.fato_corrigido : '') +
      '\nNarração do Short: "' + [k.gancho_fala].concat((k.cenas || []).map(cn => cn.fala)).filter(Boolean).join(' ') + '"';
  }).join('\n\n');
}

// Divide "total" itens em "grupos" partes seguidas, o mais parelho possível (puro): (5, 3) → [[0,1],[2,3],[4]]
function dividir(total, grupos) {
  const g = Math.max(1, Math.min(total, grupos)), saida = [];
  let i = 0;
  for (let k = 0; k < g; k++) {
    const tam = Math.ceil((total - i) / (g - k));
    saida.push(Array.from({ length: tam }, (_, j) => i + j));
    i += tam;
  }
  return saida;
}

// As cenas de UM capítulo, tiradas do Short sem mudar uma palavra: o gancho do Short vira a 1ª cena e depois vêm as
// cenas dele (o fechamento do Short, que é pergunta ou "loop", fica de fora). Cenas seguidas são juntadas até sobrar
// "maxImagens" (a fala fica igual, só junta; a tela e a imagem são as da 1ª cena do grupo).
// Cada cena guarda a origem da imagem (pauta, posição e descrição) para reaproveitar a imagem já aprovada do acervo.
const semTexto = d => require('./revisor').semTextoNaImagem(d);
function cenasDoCapitulo(pauta, n, maxImagens = 3) {
  const k = pauta.roteiro || {};
  const itens = [{ fala: k.gancho_fala, tela: k.gancho_tela, prompt: semTexto(r.promptGancho(k)), imagem: 0 }]
    .concat((k.cenas || []).map((cn, j) => ({ fala: cn.fala, tela: cn.tela, prompt: semTexto(r.promptCena(k, cn.imagem_prompt)), imagem: j + 1 })))
    .filter(x => String(x.fala || '').trim());
  return dividir(itens.length, maxImagens).map(g => {
    const pri = itens[g[0]];
    return { capitulo_n: n, fala_short: g.map(i => String(itens[i].fala).trim()).join(' '), tela: pri.tela, imagem_prompt: pri.prompt,
      assunto_visual: k.assunto_visual || '', origem: { pauta: pauta.id, imagem: pri.imagem, prompt: pri.prompt } };
  });
}

// Ponte entre capítulos: frase curta, sem algarismo (senão, fica de fora). Devolve a ponte limpa ou ''.
function ponteValida(texto) {
  const t = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!t || /\d/.test(t) || r.palavras(t) > 12) return '';
  return /[.!?…]$/.test(t) ? t : t + '.';
}

const ABERTURA_PADRAO = n => 'Juntei aqui as ' + n + ' curiosidades da semana. Fica até o fim, porque tem cada uma!';
const TITULO_PADRAO = 'Curiosidades da semana';
const SUFIXO = ' | Sabia Não?';
const FIM_TELA = 'Uma curiosidade *por dia*';
const falaFim = pergunta => 'Essas foram as curiosidades da semana. Todo dia tem curiosidade nova no Sabia Não, e no domingo tem compilado. ' +
  'Se inscreve no canal e conta nos comentários: ' + minuscula(semEmoji(pergunta).replace(/\d/g, '') || 'qual dessas você não sabia?');
const numeroPorExtenso = n => ['zero', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze',
  'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte'][n] || String(n);

// Recalcula as falas: ponte do capítulo (se houver) + a fala do Short. Chamado sempre que uma ponte muda.
function costurar(roteiro) {
  const vistos = new Set();
  for (const cn of roteiro.cenas || []) {
    const cap = (roteiro.capitulos || [])[cn.capitulo_n] || {};
    const primeira = !vistos.has(cn.capitulo_n);
    vistos.add(cn.capitulo_n);
    cn.fala = (primeira && cap.ponte ? cap.ponte + ' ' : '') + cn.fala_short;
  }
  return roteiro;
}

// Monta o roteiro do compilado com o que a IA devolveu (k) e as curiosidades. O código confere: só curiosidades que
// existem, sem repetir, todas entram (a que a IA esqueceu vai para o fim, na ordem dos dias), no máximo curiosidades_max.
function montarCompilado(k, curiosidades, sc = PADRAO) {
  const porN = new Map((curiosidades || []).map(x => [x.n, x]));
  const ordem = [];
  for (const n of ((k && k.ordem) || []).map(Number)) if (porN.has(n) && !ordem.includes(n)) ordem.push(n);
  for (const x of curiosidades || []) if (!ordem.includes(x.n)) ordem.push(x.n);
  const daIA = new Map(((k && k.capitulos) || []).map(x => [Number(x.curiosidade), x]));
  const capitulos = [], cenas = [];
  for (const n of ordem.slice(0, sc.curiosidades_max)) {
    const x = porN.get(n), ia = daIA.get(n) || {}, cap = capitulos.length;
    const original = String((x.pauta.roteiro || {}).titulo || x.pauta.tema || '').trim();
    const titulo = cortar(String(ia.titulo || '').replace(/\*/g, '').replace(/\s+/g, ' '), 50) || cortar(original, 50);
    capitulos.push({ curiosidade: n, pauta: x.pauta.id, titulo, titulo_original: cortar(original, 50), ponte: cap ? ponteValida(ia.ponte) : '' });
    cenas.push(...cenasDoCapitulo(x.pauta, cap, sc.imagens_por_capitulo));
  }
  let titulo = String((k && k.titulo) || '').replace(/\s*\|\s*Sabia N[ãa]o\??\s*$/i, '').trim() || TITULO_PADRAO;
  titulo = titulo.slice(0, 100 - SUFIXO.length) + SUFIXO;
  // imagem da abertura: a do 1º trecho do ÚLTIMO capítulo (longe dela no vídeo, para não repetir a imagem colada)
  const ultima = cenas.filter(cn => cn.capitulo_n === capitulos.length - 1)[0] || cenas[0] || {};
  const roteiro = {
    gancho_fala: String((k && k.gancho_fala) || '').trim() || ABERTURA_PADRAO(numeroPorExtenso(capitulos.length)),
    gancho_tela: String((k && k.gancho_tela) || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'As curiosidades da semana',
    gancho_imagem_prompt: ultima.imagem_prompt || '', gancho_assunto_visual: ultima.assunto_visual || '', gancho_origem: ultima.origem || null,
    assunto_visual: '',   // cada cena tem o seu (é de uma curiosidade diferente)
    capitulos, cenas, fechamento_fala: falaFim(k && k.pergunta), fechamento_tela: FIM_TELA, serie: 'Compilado da semana',
    titulo, capa_texto: String((k && k.capa_texto) || '').replace(/\*/g, '').trim().slice(0, 40) || (capitulos[0] ? capitulos[0].titulo : TITULO_PADRAO),
    descricao: String((k && k.descricao) || '').trim(), pergunta: String((k && k.pergunta) || '').trim() || 'Qual dessas você não sabia? 👇',
    hashtags: Array.isArray(k && k.hashtags) && k.hashtags.length ? k.hashtags.slice(0, 4) : ['curiosidades', 'compiladodasemana'],
  };
  return costurar(roteiro);
}

// Na dúvida, fica de fora: volta tudo o que a IA escreveu para o texto padrão do código (sem pontes, títulos dos
// Shorts, abertura padrão, título padrão). Sobra só o que já foi ao ar.
function semCostura(roteiro) {
  for (const cap of roteiro.capitulos || []) { cap.ponte = ''; cap.titulo = cap.titulo_original; }
  roteiro.gancho_fala = ABERTURA_PADRAO(numeroPorExtenso((roteiro.capitulos || []).length));
  roteiro.gancho_tela = 'As curiosidades da semana';
  roteiro.titulo = TITULO_PADRAO + SUFIXO;
  roteiro.capa_texto = ((roteiro.capitulos || [])[0] || {}).titulo || TITULO_PADRAO;
  roteiro.descricao = '';
  roteiro.pergunta = 'Qual dessas você não sabia? 👇';
  roteiro.fechamento_fala = falaFim(roteiro.pergunta);
  return costurar(roteiro);
}

// Longo demais? Tira os últimos capítulos (os menos fortes, pela ordem da IA) até caber, sem ficar abaixo do mínimo.
function cortarExcesso(roteiro, sc = PADRAO) {
  const cortados = [];
  while (r.estimarDuracao(roteiro) > sc.duracao_max_seg && roteiro.capitulos.length > sc.curiosidades_min) {
    const ultimo = roteiro.capitulos.length - 1;
    cortados.push(roteiro.capitulos.pop().curiosidade);
    roteiro.cenas = roteiro.cenas.filter(cn => cn.capitulo_n !== ultimo);
  }
  return cortados;
}

// Alertas das travas do código: os GRAVES impedem o envio automático (só a costura da IA costuma causar: algarismo,
// palavra proibida, número no título que não está nas fontes, detalhe sem fonte). Duração, abertura longa, palavra
// "de livro" e afins são só avisos (a fala dos Shorts já foi aprovada assim).
const GRAVE = /detalhe sem fonte|algarismo|palavra proibida|n[ãa]o aparece nas fontes/i;
function separarAlertas(alertas) {
  const lista = [...new Set(alertas || [])];
  const grave = a => GRAVE.test(a) && !/^herdado/.test(a);
  return { graves: lista.filter(grave), avisos: lista.filter(a => !grave(a) && !/gancho longo/.test(a)) };
}

// Travas do código no vídeo inteiro, menos as HERDADAS: o alerta que também aparece no roteiro sem costura (só o que
// já foi ao ar nos Shorts, aprovado pelo editor) vira aviso ("herdado do Short"). Assim um número de tela antigo não
// segura o compilado inteiro; só o que a IA escreveu agora pode travar o envio.
function travasNovas(roteiro, fontes, cfg, sc = PADRAO) {
  const cfgT = Object.assign({}, cfg, { duracao_min_seg: sc.duracao_min_seg, duracao_max_seg: sc.duracao_max_seg });
  const base = new Set(r.travas(semCostura(copia(roteiro)), fontes, cfgT));
  return r.travas(roteiro, fontes, cfgT).map(a => base.has(a) && GRAVE.test(a) ? 'herdado do Short (já foi ao ar): ' + a : a);
}

// Revisor apontou "detalhe sem fonte" na costura: tira a peça apontada ("cena N" = ponte/título do capítulo N; gancho;
// título). Devolve o que não deu para localizar (esses fazem a IA reescrever ou, no fim, voltar tudo ao padrão).
function tirarApontados(roteiro, graves) {
  const resto = [];
  for (const g of graves || []) {
    const txt = r.norm(g);
    const cn = String(g).match(/\bcena (\d+)/i);
    const cap = cn && (roteiro.capitulos || [])[Number(cn[1]) - 1];
    if (cap) { cap.ponte = ''; cap.titulo = cap.titulo_original; continue; }
    if (/\bgancho\b|abertura/.test(txt)) { roteiro.gancho_fala = ABERTURA_PADRAO(numeroPorExtenso(roteiro.capitulos.length)); continue; }
    if (/\btitulo\b/.test(txt)) { roteiro.titulo = TITULO_PADRAO + SUFIXO; continue; }
    resto.push(g);
  }
  costurar(roteiro);
  return resto;
}

// Fontes das curiosidades usadas (as que sustentam as afirmações confirmadas), sem repetir o mesmo link
function fontesDoCompilado(pautas) {
  const vistas = new Set(), saida = [];
  for (const p of pautas || []) {
    if (!p.checagem || !p.fontes) continue;
    for (const f of r.fontesUsadas(p.checagem, p.fontes)) if (!vistas.has(f.url)) { vistas.add(f.url); saida.push(f); }
  }
  return saida;
}

// Descrição do YouTube: o texto da IA, os capítulos, as fontes (com link: no YouTube o link abre), créditos e avisos
function descricaoYoutube(roteiro, capitulosTexto, fontes, creditos) {
  const fim = [];
  if ((creditos || []).length) fim.push('Imagens: ' + creditos.join(' · '));
  fim.push(r.AVISO_FATOS + ' Cada curiosidade já saiu em Short no canal, com 2 fontes independentes ou 1 fonte primária.');
  if (roteiro.pergunta) fim.push(roteiro.pergunta);
  fim.push(r.hashtagsFinais(roteiro.hashtags).join(' '));
  const montar = nFontes => {
    const partes = [roteiro.descricao || 'As curiosidades que saíram no Sabia Não? nesta semana, todas num vídeo só.'];
    if (capitulosTexto) partes.push('Capítulos:\n' + capitulosTexto);
    if (nFontes) partes.push('Fontes:\n' + fontes.slice(0, nFontes).map(f => '• ' + f.dominio + ' — ' + f.url).join('\n'));
    return partes.concat(fim).join('\n\n').replace(/[<>]/g, '');
  };
  // o YouTube aceita até 5.000 caracteres: se passar, vão menos fontes (os links mais longos ficam de fora primeiro)
  let n = Math.min((fontes || []).length, 40), texto = montar(n);
  while (texto.length > 5000 && n > 0) texto = montar(--n);
  return texto.slice(0, 5000);
}

// De onde vem cada imagem do vídeo (0 = abertura, 1.. = cenas): a pauta e a chave do acervo da imagem já aprovada
function origensDasImagens(roteiro) {
  return [roteiro.gancho_origem].concat((roteiro.cenas || []).map(cn => cn.origem));
}

// ================================================================== IA (internet)

async function escrever(cfg, sc, curiosidades, extra) {
  const s = require('./servicos');
  const schema = { type: 'OBJECT', properties: {
    ordem: { type: 'ARRAY', items: { type: 'INTEGER' } },
    gancho_fala: { type: 'STRING' }, gancho_tela: { type: 'STRING' },
    capitulos: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      curiosidade: { type: 'INTEGER' }, titulo: { type: 'STRING' }, ponte: { type: 'STRING' },
    }, required: ['curiosidade', 'titulo', 'ponte'] } },
    titulo: { type: 'STRING' }, capa_texto: { type: 'STRING' }, descricao: { type: 'STRING' }, pergunta: { type: 'STRING' },
    hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
  }, required: ['ordem', 'gancho_fala', 'gancho_tela', 'capitulos', 'titulo', 'capa_texto', 'descricao', 'pergunta', 'hashtags'] };
  const pedido = 'SEMANA: ' + rotuloSemana(new Date(), sc.dias) + '\n\n' + blocoParaIA(curiosidades) + (extra ? '\n\n' + extra : '');
  return s.gemini(cfg, P.COMPILADO, pedido, schema, 0.6, 'Compilado da semana');
}

// Confere o roteiro: travas do código no vídeo inteiro + revisor (o mesmo das pautas) só na COSTURA escrita pela IA
// (abertura, pontes e títulos), comparada com as afirmações confirmadas de todas as curiosidades usadas.
async function conferir(cfg, sc, roteiro, curiosidades) {
  const pa = require('./pautas');
  const usadas = curiosidades.filter(x => roteiro.capitulos.some(cap => cap.curiosidade === x.n)).map(x => x.pauta);
  const fontes = [].concat(...usadas.map(p => p.fontes || []));
  const alertas = travasNovas(roteiro, fontes, cfg, sc);
  const costura = {
    gancho_fala: roteiro.gancho_fala, gancho_tela: roteiro.gancho_tela, gancho_imagem_prompt: roteiro.gancho_imagem_prompt,
    cenas: roteiro.capitulos.map((cap, i) => ({ fala: cap.ponte || '(sem ponte)', tela: cap.titulo,
      imagem_prompt: ((roteiro.cenas.find(cn => cn.capitulo_n === i)) || {}).imagem_prompt || '' })),
    fechamento_fala: roteiro.fechamento_fala, titulo: roteiro.titulo,
  };
  const checagem = { afirmacoes: [].concat(...usadas.map(p => ((p.checagem || {}).afirmacoes || []).filter(a => a.status === 'CONFIRMADO'))) };
  // só "detalhe sem fonte" interessa aqui (as imagens são as dos Shorts, já conferidas)
  const revisao = (await pa.revisar(cfg, costura, checagem)).filter(a => /detalhe sem fonte|n[ãa]o rodou/.test(a));
  return alertas.concat(revisao.map(a => /n[ãa]o rodou/.test(a) ? 'detalhe sem fonte (revisão não rodou): ' + a : a));
}

// ================================================================== principal

function lerPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).sort()
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}

async function principal() {
  const cfg = c.lerConfig();
  const sc = cfgSemana(cfg);
  const teste = process.env.SO_TESTE === 'true';
  const forcar = process.env.FORCAR === 'true';
  const agora = new Date();
  const id = idCompilado(agora) + (teste ? '-teste' : '');
  const arquivo = path.join(PASTA, id + '.json');
  let reg = null;
  // no teste nada é gravado no repositório (só o Telegram recebe)
  const guardar = () => { if (!teste) c.salvarJson(arquivo, reg); };
  try {
    if (sc.ligado === false && !forcar && !teste) { c.log('compilado da semana desligado (config.yml → semana.ligado)'); return; }
    const anterior = c.lerJson(arquivo, null);
    if (anterior && anterior.status === 'publicado' && !forcar) { c.log(id + ' já foi publicado: ' + (anterior.youtube || {}).url); return; }

    // 1. o material da semana (só o que já foi ao ar)
    const curiosidades = curiosidadesDaSemana(lerPautas(), agora, sc.dias);
    c.log('1/5 semana ' + rotuloSemana(agora, sc.dias) + ': ' + curiosidades.length + ' curiosidades foram ao ar');
    if (curiosidades.length < sc.curiosidades_min) {
      await c.telegram('📺 Compilado da semana: só ' + curiosidades.length + ' curiosidade(s) foram ao ar nos últimos ' + sc.dias +
        ' dias (mínimo ' + sc.curiosidades_min + '). Esta semana fica sem compilado.');
      return;
    }

    // 2. costura (IA) + conferência; problema grave → tira a peça apontada → reescreve 1 vez → ainda sobrou: texto padrão
    c.log('2/5 roteiro');
    let roteiro = montarCompilado(await escrever(cfg, sc, curiosidades), curiosidades, sc);
    const cortados = cortarExcesso(roteiro, sc);
    let { graves, avisos } = separarAlertas(await conferir(cfg, sc, roteiro, curiosidades));
    let resto = tirarApontados(roteiro, graves);
    if (resto.length) {
      c.log('revisor: ' + resto.length + ' problema(s) na costura; reescrevendo — ' + resto.join(' | ').slice(0, 300));
      roteiro = montarCompilado(await escrever(cfg, sc, curiosidades, 'COSTURA ANTERIOR (JSON):\n' + JSON.stringify({ gancho_fala: roteiro.gancho_fala,
        capitulos: roteiro.capitulos, titulo: roteiro.titulo }) + '\n\nPROBLEMAS QUE O REVISOR ACHOU (corrija todos, sem criar outros):\n' +
        resto.map(g => '- ' + g).join('\n')), curiosidades, sc);
      cortarExcesso(roteiro, sc);
      ({ graves, avisos } = separarAlertas(await conferir(cfg, sc, roteiro, curiosidades)));
      resto = tirarApontados(roteiro, graves);
    }
    if (resto.length) {
      avisos.push('Na dúvida, fica de fora: a costura da IA saiu toda (' + resto.join(' · ').slice(0, 200) + ')');
      semCostura(roteiro);
      // sem a costura, sobra só o que já foi ao ar: confere de novo só pelas travas do código (sem IA)
      const usadas = curiosidades.filter(x => roteiro.capitulos.some(cap => cap.curiosidade === x.n)).map(x => x.pauta);
      graves = separarAlertas(travasNovas(roteiro, [].concat(...usadas.map(p => p.fontes || [])), cfg, sc)).graves;
    } else graves = [];
    // redator final (29/12/2026, robo/redator.js): as curiosidades já foram ao ar; o que ele não consegue consertar vira aviso
    const rd = await require('./redator').passar(roteiro, { cfg, log: c.log, fatos: blocoParaIA(curiosidades), ia: (a, b, e) => require('./servicos').gemini(cfg, a, b, e, 0, 'Redator final') });
    avisos.push(...rd.graves, ...rd.avisos);
    if (cortados.length) avisos.push('longo demais: ficaram de fora as curiosidades ' + cortados.join(', '));
    const usadas = curiosidades.filter(x => roteiro.capitulos.some(cap => cap.curiosidade === x.n));

    reg = {
      id, formato: 'compilado', criada_em: agora.toISOString(), status: 'produzindo', semana: rotuloSemana(agora, sc.dias),
      tema: 'Compilado da semana ' + rotuloSemana(agora, sc.dias),
      curiosidades: usadas.map(x => ({ n: x.n, pauta: x.pauta.id, tema: x.pauta.tema, ao_ar: x.ao_ar })),
      roteiro, duracao_estimada: r.estimarDuracao(roteiro), alertas: graves.concat(avisos),
      historico: [{ ts: agora.toISOString(), acao: 'roteiro montado' + (teste ? ' (teste)' : '') }],
    };
    guardar();
    c.log('roteiro: ' + roteiro.capitulos.length + ' capítulos, ' + roteiro.cenas.length + ' cenas, ~' + reg.duracao_estimada + ' s' +
      (graves.length ? ' · ⚠️ ' + graves.join(' | ') : ''));

    // 3. vídeo em pé (produção de sempre), reaproveitando as imagens já aprovadas dos Shorts que ainda estão no acervo
    const pr = require('./producao');
    const hz = require('./horizontal');
    const video = require('./video');
    const acervo = require('./acervo');
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'compilado-'));
    const imagensProntas = {}, fotosProntas = {};
    origensDasImagens(roteiro).forEach((o, i) => {
      if (!o) return;
      const lida = acervo.ler(o.pauta, acervo.chave(o.imagem, o.prompt), path.join(pasta, 'pronta' + i + '.jpg'));
      if (lida) { imagensProntas[i] = lida.arquivo; if (lida.foto) fotosProntas[i] = lida.foto; }
    });
    const inicio = Date.now();
    // 25/12: montagem "palco" = tela deitada inteira, com cenas desenhadas pela IA (robo/palco-longo.js). Falhou? Segue na
    // montagem de sempre, com a MESMA narração. MONTAGEM vem do botão "Run workflow" (só vale no teste).
    const montagem = (teste && process.env.MONTAGEM) || sc.montagem;
    let res = null, narracao;
    if (montagem === 'palco') {
      const blocos = pr.montarBlocos(roteiro);
      narracao = await pr.narrarEmPartes(blocos, cfg, pasta, sc.blocos_por_voz);
      c.log('3/5 vídeo deitado no palco: ' + blocos.length + ' blocos de fala');
      try { res = await require('./palco-longo').produzir(reg, blocos, narracao, pasta, cfg); }
      catch (e) { c.log('palco falhou: ' + e.message); avisos.push('palco falhou, saiu na montagem de sempre: ' + e.message.slice(0, 160)); }
    }
    const noPalco = !!res;
    if (!res) {
      c.log('3/5 vídeo em pé (produção de sempre): ' + Object.keys(imagensProntas).length + ' imagem(ns) do acervo dos Shorts');
      res = await pr.produzir(reg, pasta, { blocosPorVoz: sc.blocos_por_voz, imagensProntas, fotosProntas, narracao });
    }

    // 4. vídeo deitado com painel de capítulos + capa
    c.log('4/5 vídeo deitado e capa');
    const caps = hz.capitulos(res.segs, roteiro);
    const titulos = roteiro.capitulos.map(cap => cap.titulo);
    const mp4 = noPalco ? res.mp4 : await hz.montar({ vertical: res.mp4, caps, titulos, semana: reg.semana, pasta, destino: path.join(pasta, id + '-16x9.mp4') });
    const duracao = video.sonda(mp4);
    const capa = await hz.capa({ imagem: res.imagens[0], texto: roteiro.capa_texto, semana: 'Semana de ' + reg.semana, destino: path.join(pasta, id + '-capa.jpg') });
    const minutos = ((Date.now() - inicio) / 60000).toFixed(1);
    // checagem técnica: as regras do Short (1080×1920, 25 a 45 s, 45 MB) não valem aqui
    const problemas = res.checagem.problemas.filter(p => !/arquivo grande|^tamanho|curto demais|longo demais/.test(p));
    if (duracao < sc.duracao_min_seg) problemas.push('curto demais: ' + duracao.toFixed(0) + ' s');
    if (duracao > sc.duracao_max_seg + 90) problemas.push('longo demais: ' + duracao.toFixed(0) + ' s');
    // imagem que continuou com defeito depois de todas as tentativas: na dúvida, não sobe sozinho
    if ((res.avisosImagem || []).length) problemas.push('imagem com defeito: ' + res.avisosImagem.join(' · '));
    const creditos = require('./fotos').creditosDaLegenda(res.fotosBanco || []);
    const descricao = descricaoYoutube(roteiro, hz.textoCapitulos(caps.youtube), fontesDoCompilado(usadas.map(x => x.pauta)), creditos);
    reg.video = { produzido_em: new Date().toISOString(), duracao: Number(duracao.toFixed(1)), minutos_producao: Number(minutos), voz: res.voz,
      trilha: res.trilha || null, montagem: noPalco ? 'palco' : 'animada', palco: res.palco, capitulos: caps.youtube, problemas, fotos_banco: res.fotosBanco || [], imagens_do_acervo: Object.keys(imagensProntas).length };
    reg.descricao_youtube = descricao;
    if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'VIDEO_ID=' + id + '\nVIDEO_MP4=' + mp4 + '\nVIDEO_CAPA=' + capa + '\n');

    // 5. publicação: sozinho no YouTube só com tudo limpo; senão, para você subir
    const yt = require('./youtube_envio');
    const motivoManual = teste ? 'teste (não publica)' : sc.publicar !== 'youtube' ? 'config.yml → semana.publicar: ' + sc.publicar
      : !yt.configurado() ? 'faltam os segredos do YouTube (docs/youtube-automatico.md)' : graves.length ? 'problema no roteiro: ' + graves.join(' · ')
      : problemas.length ? 'problema técnico: ' + problemas.join(' · ') : '';
    let publicado = null, erroEnvio = '';
    if (!motivoManual) {
      c.log('5/5 enviando ao YouTube');
      try {
        publicado = await yt.publicar({ arquivo: mp4, titulo: roteiro.titulo, descricao, capa, categoria: cfg.youtube_categoria || '27',
          tags: (roteiro.hashtags || []).concat(['curiosidades', 'Sabia Não', 'compilado da semana']), canalEsperado: 'sabia' });
      } catch (e) { erroEnvio = e.message; c.log('⚠️ envio ao YouTube falhou: ' + e.message); }
    } else c.log('5/5 sem envio automático: ' + motivoManual);
    reg.status = publicado ? 'publicado' : 'para_subir';
    if (publicado) reg.youtube = Object.assign({ publicado_em: new Date().toISOString() }, publicado);
    reg.historico.push({ ts: new Date().toISOString(), acao: publicado ? 'publicado no YouTube: ' + publicado.url : 'para subir à mão (' + (erroEnvio || motivoManual) + ')' });

    // Telegram: prévia leve (o bot só manda até 50 MB) + a capa + o pacote (título e descrição prontos para copiar)
    const prev = hz.previa(mp4, duracao, path.join(pasta, id + '-previa.mp4'));
    const linhas = [(teste ? '🧪 TESTE — ' : '') + '📺 Compilado da semana (' + reg.semana + ') · ' + hz.tempo(duracao) + ' · ' +
        roteiro.capitulos.length + ' curiosidades · feito em ' + minutos + ' min',
      '📌 ' + roteiro.titulo,
      publicado ? (publicado.repetido ? '✅ Já estava no YouTube: ' : '✅ Publicado no YouTube: ') + publicado.url + (publicado.capa_erro ? '\n🖼️ Capa não entrou (o canal precisa estar verificado por telefone)' : '')
        : '📦 Para subir à mão: ' + (erroEnvio ? 'o envio falhou (' + erroEnvio.slice(0, 200) + ')' : motivoManual) +
          '\nVídeo em alta: aba Actions → "Compilado da semana" → Artifacts (fica 7 dias). Esta prévia é leve, só para conferir.',
      '🎙️ ' + res.voz + (res.trilha ? ' · 🎵 ' + res.trilha.titulo : ''),
      avisos.length ? 'ℹ️ ' + avisos.join(' · ').slice(0, 300) : ''].filter(Boolean).join('\n');
    try {
      await c.telegramArquivo('sendVideo', { caption: linhas.slice(0, 1000), supports_streaming: true, width: 960, height: 540,
        duration: Math.round(duracao) }, { video: prev });
    } catch (e) { await c.telegram(linhas + '\n(a prévia não foi: ' + e.message.slice(0, 120) + ')'); }
    try { await c.telegramArquivo('sendPhoto', { caption: '🖼️ Capa do compilado' }, { photo: capa }); } catch (e) { c.log('capa no Telegram: ' + e.message); }
    if (!publicado) await c.telegram('TÍTULO:\n' + roteiro.titulo + '\n\nDESCRIÇÃO:\n' + descricao);
    guardar();
    c.log('pronto: ' + hz.tempo(duracao) + ' · ' + reg.status);
  } catch (e) {
    if (reg) { reg.status = 'falhou'; reg.erro = e.message; guardar(); }
    await c.avisarErro('compilado da semana', e);
    process.exit(1);
  }
}

module.exports = { PADRAO, cfgSemana, idCompilado, rotuloSemana, quandoFoiAoAr, curiosidadesDaSemana, blocoParaIA, dividir, cenasDoCapitulo,
  ponteValida, costurar, montarCompilado, travasNovas, semCostura, cortarExcesso, separarAlertas, tirarApontados, fontesDoCompilado, descricaoYoutube,
  origensDasImagens, falaFim, escrever, conferir, lerPautas, principal };

if (require.main === module) principal();
