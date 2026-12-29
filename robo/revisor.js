// 🤖 Robô Sabia Não? — AGENTE REVISOR, o EDITOR do canal (decisão do Igor em 07/12/2026, portado do Giro 60)
// Faz o trabalho de editor sem depender do Igor: confere a pauta, pede correção, aprova ou descarta, assiste o vídeo.
//   pauta: checagem (veredito, afirmações confirmadas), nota da ideia, alertas das travas (código: palavras proibidas,
//          palavras de livro, número sem fonte...) e da revisão (IA) + uma leitura final de editor (IA).
//          Com problema, pede a correção ao robô (até "revisor_tentativas" vezes). Ainda com problema:
//          NA DÚVIDA, FICA DE FORA — problema de conteúdo (palavra proibida, detalhe sem fonte, isca) → descarta;
//          problema de forma (gancho longo, fala de livro, duração) → aprova e conta o que ficou.
//   vídeo: checagem técnica (código) + o revisor ASSISTE o vídeo (Gemini). Com problema: troca as imagens ruins e
//          refaz (até "revisor_tentativas" vezes). Depois disso: vídeo quebrado ou com problema de conteúdo → descarta;
//          o resto vai ao ar. Se a IA não conseguir assistir, valem só os critérios objetivos (código).
//   agenda: quem faz é o cliques.js (agenda automática 10h/19h, do mais antigo aprovado para o mais novo).
// Modos (config.yml → revisor): "sozinho" faz tudo · "sombra" só diz o que faria, o Igor clica · "desligado" como antes.
// Quem guarda é o código: a IA só aponta problemas; quem decide é a regra abaixo (decidirPauta / decidirVideo).
const c = require('./comum');
const r = require('./regras');
const s = require('./servicos');
const P = require('./prompts');

const MODOS = ['sozinho', 'sombra', 'desligado'];
// sem a linha no config.yml (ou com valor errado), fica desligado: nunca aprova por engano
const modo = cfg => MODOS.includes(String((cfg || {}).revisor || '').trim()) ? String(cfg.revisor).trim() : 'desligado';

// a IA da revisão não respondeu: valem as travas do código
const SEM_IA = /revisão automática não rodou|leitura final do revisor não rodou/i;
const NAO_ASSISTIU = /não conseguiu assistir/i;
// problema de CONTEÚDO (risco para o canal): esse não vai ao ar. O resto é forma.
const GRAVE = /palavra proibida|sem fonte|não aparece nas fontes|contradi|além das afirma|engan|isca|promete|promessa|cura|saúde|médic|medo|marca|logotipo|pessoa real|personagem|sem cenas|sem descrição de imagem/i;
// problema do VÍDEO que não pode ir ao ar mesmo depois de refazer
const QUEBRADO = /sem áudio|sem imagem|tamanho \d|curto demais|longo demais|arquivo grande/i;
// 26/12/2026: "contra o fato" de cor, espécie ou lugar engana quem assiste (ararinha-azul rosa na S261226-1); o tom só refaz
const GRAVE_VIDEO = /contra o fato \((cor|especie|lugar)\)|outr[oa] (bicho|espécie|objeto|animal)|não mostra|não combina|anatomia|duas cabeças|fundid|deformad|rosto|pessoa real|marca|logotipo|personagem|número diferente|diferente das afirma|ilegível|cortad|mud[ao]|tela preta|travad/i;
// quantas correções (pauta) e quantas vezes refazer o vídeo (config.yml → revisor_tentativas; vazio = 2)
const tentativasMax = cfg => (cfg.revisor_tentativas == null || cfg.revisor_tentativas === '') ? 2 : (Number(cfg.revisor_tentativas) || 0);
const unicos = l => [...new Set(l)];

// ------------------------------------------------------------------ decisão da pauta (pura, testável)
// tentativas = quantas correções o revisor já pediu nesta pauta.
// Devolve { acao: 'aprovar' (avisos) | 'ajustar' (instrucao) | 'descartar', motivos }
function decidirPauta(pauta, tentativas, cfg) {
  const ch = pauta.checagem || {};
  // critérios objetivos primeiro: a checagem e a nota
  if (ch.veredito && ch.veredito !== 'PASSA') return { acao: 'descartar', motivos: ['a checagem não passou: ' + (ch.motivo || ch.veredito)] };
  if (!(ch.afirmacoes || []).some(a => a.status === 'CONFIRMADO')) return { acao: 'descartar', motivos: ['nenhuma afirmação confirmada pelas fontes'] };
  const minima = Number(cfg.revisor_nota_minima) || 0;
  if (minima && Number(pauta.nota) < minima) return { acao: 'descartar', motivos: ['nota ' + pauta.nota + ' abaixo do mínimo ' + minima + ' (config.yml → revisor_nota_minima)'] };
  const todos = unicos((pauta.alertas || []).concat((pauta.revisor && pauta.revisor.problemas) || []));
  const semIA = todos.filter(m => SEM_IA.test(m));
  const motivos = todos.filter(m => !SEM_IA.test(m));
  if (!motivos.length) return { acao: 'aprovar', motivos: [], avisos: semIA.length ? semIA.concat(['aprovado com as travas do código (a IA da revisão não respondeu)']) : [] };
  if (tentativas < tentativasMax(cfg)) return { acao: 'ajustar', motivos,
    instrucao: 'O revisor do canal achou estes problemas. Corrija TODOS, mudando só o texto (o fato e as fontes não mudam):\n' +
      motivos.map(m => '- ' + m).join('\n') };
  // esgotou as correções: na dúvida, fica de fora
  const graves = motivos.filter(m => GRAVE.test(m));
  if (graves.length) return { acao: 'descartar', motivos: graves };
  return { acao: 'aprovar', motivos: [], avisos: motivos.map(m => 'ficou assim (forma, não conteúdo): ' + m) };
}

// O revisor quebrou no meio (IA fora do ar): decide só pelos alertas que o código já tem (puro, testável)
function decidirSemRevisor(pauta, cfg) {
  const d = decidirPauta(Object.assign({}, pauta, { revisor: null }), tentativasMax(cfg), cfg);
  if (d.acao === 'aprovar') d.avisos = (d.avisos || []).concat(['o revisor não terminou (IA fora do ar): decidido pelas travas do código']);
  return d;
}

// Rodada com várias pautas aprovadas: só as N de nota maior viram vídeo (config.yml → revisor_por_rodada).
// As outras ficam guardadas (dá para aprovar depois pelo /guardadas). Puro, testável. Devolve os ids que ficam guardados.
function excedentes(lista, limite) {
  if (!(limite > 0)) return [];
  return lista.filter(x => x.decisao.acao === 'aprovar')
    .sort((a, b) => (Number(b.pauta.nota) || 0) - (Number(a.pauta.nota) || 0))
    .slice(limite).map(x => x.pauta.id);
}

// ------------------------------------------------------------------ decisão do vídeo (pura, testável)
// res = resultado da produção ({ checagem: { problemas, duracao }, avisosImagem })
// visao = o que o revisor viu assistindo ({ problemas, trocas, avisos }); null = não assistiu
// Devolve { acao: 'aprovar' (avisos) | 'refazer' (trocas) | 'descartar', motivos }
// 11/12/2026: o texto da tela é escrito pelo CÓDIGO, igual ao campo "tela" do roteiro (já conferido pelas travas).
// O Gemini às vezes lê errado: viu "HD 10930 b" e "27 anos-luz" onde a tela dizia "HD 189733 b" e "63 anos-luz"
// (S261209-1) e mandou refazer um vídeo certo; refazer não muda o texto, só gasta tentativa e cota, e no limite
// "diferente das afirmações" descartava o vídeo. Reclamação do CONTEÚDO do texto da tela citando um número que não
// existe em nenhuma tela do roteiro = leitura errada: vira aviso. Defeito de desenho (cortado, ilegível, coberto,
// erro de português) continua valendo, e número que está mesmo na tela também (aí o problema é do roteiro).
const SOBRE_TEXTO_TELA = /texto (na|da|de) tela|na tela/i;
const DEFEITO_DE_DESENHO = /cortad|ilegív|cobert|sobrepost|fora da tela|português|ortogra|acento|digita|pequen|contraste/i;
const numeros = t => (String(t || '').replace(/(\d)[.\s](?=\d{3}\b)/g, '$1').match(/\d+(?:,\d+)?/g) || []);
function leituraErradaDaTela(problema, roteiro) {
  if (!SOBRE_TEXTO_TELA.test(problema) || DEFEITO_DE_DESENHO.test(problema)) return false;
  const k = roteiro || {};
  const naTela = new Set([k.gancho_tela].concat((k.cenas || []).map(x => x.tela)).flatMap(numeros));
  const citados = numeros(String(problema).replace(/no segundo \d+|aos? \d+ ?s\b|\(\d+ ?s\)|\b\d+ ?s\b|cena \d+|parte \d+/gi, ''));
  return citados.some(n => !naTela.has(n));
}

function decidirVideo(pauta, res, cfg, visao = null) {
  const tecnicos = ((res.checagem && res.checagem.problemas) || []).slice()
    .concat(require('fabrica/robos/conserto').motivosParaRefazer(res.checagem, (pauta.revisor_video && pauta.revisor_video.refeitos) || 0))
    .concat((res.avisosImagem || []).map(a => 'imagem com defeito depois da conferência: ' + a));
  const roteiro = (pauta && pauta.roteiro) || {};
  const leuErrado = ((visao && visao.problemas) || []).filter(m => !NAO_ASSISTIU.test(m) && leituraErradaDaTela(m, roteiro));
  const vistos = ((visao && visao.problemas) || []).filter(m => !NAO_ASSISTIU.test(m) && !leuErrado.includes(m));
  const avisos = ((visao && visao.avisos) || []).concat(((visao && visao.problemas) || []).filter(m => NAO_ASSISTIU.test(m)))
    .concat(leuErrado.map(m => 'revisor leu errado o texto da tela (o texto é do roteiro, escrito pelo código): ' + m.replace(/^no vídeo: /, '')));
  const motivos = tecnicos.concat(vistos);
  if (!motivos.length) return { acao: 'aprovar', motivos: [], avisos };
  const refeitos = (pauta.revisor_video && pauta.revisor_video.refeitos) || 0;
  // 09/12: refazer só troca IMAGENS. Se todos os problemas são do arquivo (curto, longo, sem áudio...), refazer daria o
  // mesmo vídeo e só gastaria a cota de imagens: decide já (em 08/12, 8 refazer seguidos esgotaram a cota do dia).
  const soArquivo = motivos.every(m => QUEBRADO.test(m) && !vistos.includes(m));
  if (!soArquivo && refeitos < tentativasMax(cfg)) return { acao: 'refazer', motivos, trocas: (visao && visao.trocas) || [] };
  // esgotou: na dúvida, fica de fora
  const graves = motivos.filter(m => QUEBRADO.test(m) || (vistos.includes(m) && GRAVE_VIDEO.test(m)));
  if (graves.length) return { acao: 'descartar', motivos: graves };
  return { acao: 'aprovar', motivos: [], avisos: avisos.concat(motivos.map(m => 'ficou assim: ' + m)) };
}

// O revisor viu defeito assistindo, mas não disse qual imagem trocar: o refazer não pode reaproveitar
// as imagens guardadas no acervo (não dá para saber qual está ruim). Puro, testável.
function precisaTodasImagens(decisao) {
  const vistos = ((decisao && decisao.motivos) || []).filter(m => /^no vídeo:/.test(m));
  return vistos.length > 0 && !((decisao && decisao.trocas) || []).length;
}

// Em que segundo começa cada parte do vídeo (puro, testável): ajuda a IA a saber de qual cena é cada imagem
function linhaDoTempo(segs) {
  const partes = [];
  let t = 0;
  for (const x of segs || []) {
    const rotulo = x.tipo === 'gancho' ? 'GANCHO (parte 0)' : x.tipo === 'fechamento' ? 'FIM' : 'CENA ' + (x.cena + 1);
    const ultima = partes[partes.length - 1];
    if (ultima && ultima.rotulo === rotulo) ultima.fim = t + x.duracao;
    else partes.push({ rotulo, inicio: t, fim: t + x.duracao });
    t += x.duracao;
  }
  return partes.map(p => p.rotulo + ': ' + p.inicio.toFixed(0) + 's a ' + p.fim.toFixed(0) + 's');
}

// texto do roteiro para a IA (gancho, cenas, fim, título...)
function textoRoteiro(k) {
  return ['GANCHO: fala "' + k.gancho_fala + '" | tela "' + k.gancho_tela + '" | imagem: ' + (k.gancho_imagem_prompt || '')]
    .concat((k.cenas || []).map((x, i) => 'CENA ' + (i + 1) + ': fala "' + x.fala + '" | tela "' + x.tela + '" | imagem: ' + (x.imagem_prompt || '')))
    .concat(['FIM: "' + k.fechamento_fala + '"', 'TÍTULO: ' + k.titulo, 'PERGUNTA: ' + (k.pergunta || ''), 'DESCRIÇÃO: ' + (k.descricao || '')]).join('\n');
}
const confirmadas = pauta => ((pauta.checagem || {}).afirmacoes || []).filter(a => a.status === 'CONFIRMADO').map(a => '- ' + a.texto).join('\n');

// Imagem x fato (26/12/2026): o revisor aponta por tipo o que a imagem contradiz; aqui vira motivo de refazer (puro, testável).
// Cor, espécie e lugar errados não vão ao ar nem depois das tentativas (GRAVE_VIDEO); tom errado refaz, mas não descarta.
const TIPOS_CONTRA = ['cor', 'especie', 'lugar', 'tom'];
function contraFato(lista, roteiro) {
  const total = ((roteiro && roteiro.cenas) || []).length;
  return (lista || []).filter(x => x && TIPOS_CONTRA.includes(x.tipo) && Number.isInteger(x.parte) && x.parte >= 0 && x.parte <= total + 1 &&
      String(x.fato || '').trim() && String(x.aparece || '').trim())
    .map(x => 'no vídeo: ' + (x.parte === 0 ? 'gancho' : x.parte > total ? 'fim' : 'cena ' + x.parte) + ' contra o fato (' + x.tipo + '): o fato pede ' +
      String(x.fato).trim().slice(0, 90) + '; aparece ' + String(x.aparece).trim().slice(0, 90));
}

// ------------------------------------------------------------------ o revisor ASSISTE o vídeo (IA)
// Sobe o MP4 para o Gemini (grátis, mesma chave), pede a opinião de editor e apaga o arquivo.
// Sem reserva de vídeo aqui (o Sabia não usa Groq): se falhar, devolve um aviso "não conseguiu assistir" e
// a decisão fica com a checagem técnica do código.
async function assistirVideo(cfg, pauta, mp4, segs, montagem) {
  const k = pauta.roteiro || {};
  const pedido = ['AFIRMAÇÕES CONFIRMADAS:', confirmadas(pauta), '', 'ROTEIRO:', textoRoteiro(k), '', require('./estilos').avisoAoRevisor(pauta.estilo), 'LINHA DO TEMPO:']
    .concat(linhaDoTempo(segs), ['palco', 'palito'].includes(montagem) ? ['', 'VISUAL DESTE VÍDEO: desenho animado, com ' + (montagem === 'palito' ? 'bonecos de palito num papel quadriculado, figuras' : 'figuras') + ' e o polvo do canal embaixo, de propósito. Não aponte o estilo de desenho',
      'nem a falta de foto. O desenho pode ser simples, mas cor, espécie, lugar e tom têm de respeitar o fato. Aponte cena que não explica a fala, objeto que engana, objeto cortado ou tapado e tom errado (figura alegre em fato sério).'] : []).join('\n');
  const schema = { type: 'OBJECT', properties: {
    problemas: { type: 'ARRAY', items: { type: 'STRING' } },
    trocar_imagem: { type: 'ARRAY', items: { type: 'OBJECT', properties: { parte: { type: 'INTEGER' }, descricao: { type: 'STRING' } }, required: ['parte', 'descricao'] } },
    contra_fato: { type: 'ARRAY', items: { type: 'OBJECT', properties: { parte: { type: 'INTEGER' }, tipo: { type: 'STRING', enum: TIPOS_CONTRA },
      fato: { type: 'STRING' }, aparece: { type: 'STRING' } }, required: ['parte', 'tipo', 'fato', 'aparece'] } },
  }, required: ['problemas', 'trocar_imagem', 'contra_fato'] };
  let arquivo = null;
  try {
    arquivo = await s.enviarArquivo(mp4, 'video/mp4', pauta.id + '.mp4');
    const v = await s.gemini(cfg, P.REVISOR_VIDEO, pedido, schema, 0, 'Revisor do vídeo', [s.parteArquivo(arquivo)]);
    return { problemas: (v.problemas || []).map(p => 'no vídeo: ' + String(p).slice(0, 200)).concat(contraFato(v.contra_fato, k)), avisos: [], trocas: trocasValidas(v.trocar_imagem, k) };
  } catch (e) {
    return { problemas: [], trocas: [], avisos: ['o revisor não conseguiu assistir o vídeo (' + e.message.slice(0, 120) + '): decidido pela checagem técnica'] };
  } finally { if (arquivo) await s.apagarArquivo(arquivo); }
}
// Tira da descrição de imagem qualquer pedido de texto escrito ("with text 5400 graus Celsius", "labeled 'Sun'").
// 11/12/2026: o revisor viu "4969 graus" desenhado pela IA na S261121-1 e pediu a troca com "with text 5400 graus
// Celsius". O gerador (FLUX) não escreve número certo: pedir texto repete o erro e gasta as tentativas. O número
// certo já aparece por cima, no texto da tela feito pelo código; a imagem tem que vir sem letra nenhuma.
const PEDIDO_DE_TEXTO = /,?\s*\b(with|showing|displaying|containing|featuring|and)\s+(the\s+|a\s+|an\s+)?(text|words?|letters?|numbers?|labels?|captions?|titles?|signs?|writing|inscriptions?)\b[^,.;]*/gi;
const ROTULO = /,?\s*\b(labeled|labelled|captioned|titled|reading|that says|which says|saying)\b[^,.;]*/gi;
function semTextoNaImagem(descricao) {
  return String(descricao || '')
    .replace(PEDIDO_DE_TEXTO, '').replace(ROTULO, '')
    .replace(/["“”][^"“”]*["“”]/g, '')       // trecho entre aspas é texto para escrever
    .replace(/\s{2,}/g, ' ').replace(/\s+([,.;])/g, '$1').replace(/^[\s,.;]+|[\s,;]+$/g, '').trim();
}

// pedidos de troca de imagem que fazem sentido (parte 0 = gancho; 1..N = cenas). Vira "gancho: ..." / "cena 2: ..."
function trocasValidas(lista, roteiro) {
  const total = ((roteiro && roteiro.cenas) || []).length;
  return (lista || []).map(x => Object.assign({}, x, { descricao: semTextoNaImagem(x && x.descricao) }))
    .filter(x => Number.isInteger(x.parte) && x.parte >= 0 && x.parte <= total && x.descricao)
    .map(x => (x.parte === 0 ? 'gancho' : 'cena ' + x.parte) + ': ' + x.descricao.slice(0, 300));
}

// ------------------------------------------------------------------ leitura final de editor (IA)
async function leituraFinal(cfg, pauta) {
  const schema = { type: 'OBJECT', properties: { problemas: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['problemas'] };
  try {
    const v = await s.gemini(cfg, P.REVISOR_FINAL, 'AFIRMAÇÕES CONFIRMADAS:\n' + confirmadas(pauta) + '\n\nROTEIRO:\n' + textoRoteiro(pauta.roteiro || {}), schema, 0, 'Revisor');
    return (v.problemas || []).map(p => 'revisor: ' + String(p).slice(0, 200));
  } catch (e) {
    return ['leitura final do revisor não rodou (' + e.message.slice(0, 80) + ')'];
  }
}

// ------------------------------------------------------------------ redator final (29/12/2026, robo/redator.js)
// Última leitura do texto já aprovado: conserta português e frase sem sentido, trecho por trecho. Achou algo que contradiz os
// fatos? Volta para o editor como problema grave: na 1ª vez pede correção; depois valem as regras de sempre (corta ou descarta).
async function redatorFinal(cfg, pauta, d, vez) {
  const rd = require('./redator');
  if (d.acao !== 'aprovar' || modo(cfg) !== 'sozinho' || vez > 3 || !rd.ligado(cfg)) return null;
  const x = await rd.passar(pauta.roteiro, { cfg, log: c.log, fatos: confirmadas(pauta), pistas: d.avisos,
    travas: k => r.travas(k, pauta.fontes || [], cfg), ia: (sistema, pedido, esquema) => s.gemini(cfg, sistema, pedido, esquema, 0, 'Redator final') });
  pauta.redator = Object.assign(rd.registro(x), { vez });
  if (x.feitas.length) {
    pauta.duracao_estimada = r.estimarDuracao(pauta.roteiro);
    (pauta.historico = pauta.historico || []).push({ ts: pauta.redator.em, acao: 'redator final: ' + x.feitas.length + ' correção(ões)' });
  }
  return x;
}

// ------------------------------------------------------------------ o agente da pauta
// Revisa, pede correção e decide. Grava tudo em pauta.revisor (fica no histórico da pauta).
// No modo sombra não corrige nada: só diz o que faria (o Igor decide pelos botões).
async function revisarPauta(cfg, pauta) {
  const { refazerRoteiro } = require('./pautas');
  const m = modo(cfg);
  let tentativas = m === 'sozinho' ? 0 : tentativasMax(cfg);
  let leituras = 0;   // do redator final
  const passos = [];
  for (let volta = 0; volta < 6; volta++) {
    pauta.revisor = { modo: m, problemas: await leituraFinal(cfg, pauta) };
    let d = decidirPauta(pauta, tentativas, cfg);
    const rd = await redatorFinal(cfg, pauta, d, leituras + 1);
    if (rd) leituras++;   // só conta quando ele leu de verdade
    if (rd && rd.graves.length) {   // 1ª vez: dá uma chance de corrigir, mesmo que o editor já tenha gasto as dele
      pauta.revisor.problemas = rd.graves;
      d = decidirPauta(pauta, leituras === 1 ? Math.max(0, tentativasMax(cfg) - 1) : tentativasMax(cfg), cfg);
    }
    if (d.acao === 'aprovar' && rd && rd.avisos.length) d.avisos = (d.avisos || []).concat(rd.avisos);
    passos.push(d.acao + (d.motivos.length ? ' (' + d.motivos.length + ')' : ''));
    if (d.acao === 'ajustar') {
      tentativas++;
      c.log('revisor: corrigindo (' + tentativas + '): ' + d.motivos.join(' | ').slice(0, 300));
      await refazerRoteiro(cfg, pauta, d.instrucao);   // reescreve e roda de novo as travas e a revisão
      continue;
    }
    Object.assign(pauta.revisor, { decisao: d.acao, motivos: d.motivos, avisos: d.avisos || [], correcoes: tentativas, em: new Date().toISOString() });
    (pauta.historico = pauta.historico || []).push({ ts: pauta.revisor.em, acao: 'revisor (' + m + '): ' + d.acao });
    c.log('revisor ' + pauta.id + ': ' + passos.join(' → '));
    return d;
  }
  return { acao: 'descartar', motivos: ['o revisor deu voltas demais sem fechar a pauta'] };
}

// texto curto para o Telegram
function textoDecisao(d, m) {
  const lista = l => (l || []).map(x => '• ' + x).join('\n');
  if (m === 'sombra') return '🤖 Revisor (modo sombra, você decide): ' + (d.acao === 'aprovar' ? 'eu APROVARIA.' +
    ((d.avisos || []).length ? '\n' + lista(d.avisos) : '') : 'eu faria "' + d.acao + '":\n' + lista(d.motivos));
  if (d.acao === 'aprovar') return '🤖 Editor aprovou.' + ((d.avisos || []).length ? '\nℹ️ ' + d.avisos.join(' · ').slice(0, 300) : '');
  if (d.acao === 'descartar') return '🤖 Editor descartou (na dúvida, fica de fora):\n' + lista(d.motivos);
  return '🤖 Editor: ' + d.acao + '\n' + lista(d.motivos);
}

module.exports = { contraFato, precisaTodasImagens, MODOS, modo, GRAVE, tentativasMax, decidirPauta, decidirSemRevisor, excedentes, decidirVideo, linhaDoTempo,
  trocasValidas, semTextoNaImagem, leituraErradaDaTela, assistirVideo, leituraFinal, redatorFinal, revisarPauta, textoDecisao };
