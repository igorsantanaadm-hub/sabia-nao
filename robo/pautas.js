// 🤔 Robô Sabia Não? — PAUTAS DO DIA (Etapa 2)
// Todo dia de manhã: ideias → triagem → pesquisa → checagem → roteiro → travas → Telegram.
// Com o revisor em modo "sozinho" (config.yml), o editor aprova ou descarta; senão, as pautas chegam para você aprovar.
const fs = require('fs');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const s = require('./servicos');
const P = require('./prompts');

const ICONE = { 'CONFIRMADO': '✅', 'FONTE ÚNICA': '🟡', 'DIVERGENTE': '⚠️', 'NÃO ENCONTRADO': '❔' };

// ------------------------------------------------------------------ memória: assuntos já usados
// Vêm do temas.jsonl (pautas enviadas, aprovadas ou guardadas nos últimos X dias) e de todos os fatos aprovados.
function assuntosUsados(cfg, agora = Date.now()) {
  const limite = agora - (cfg.memoria_dias || 60) * 86400000;
  const usados = c.lerJsonl(c.ARQ.temas)
    .filter(t => ['enviada', 'aprovada', 'guardada', 'produzida', 'publicada'].includes(t.status) && Date.parse(t.data) >= limite)
    .map(t => t.tema + ' ' + (t.fato || ''));
  for (const f of c.lerJsonl(c.ARQ.fatos)) usados.push(f.fato);
  return usados;
}

// Temas sugeridos por você com /tema que ainda não entraram numa rodada
function sugestoesPendentes() {
  const temas = c.lerJsonl(c.ARQ.temas);
  const usadas = new Set(temas.filter(t => t.status === 'sugestao_usada').map(t => t.tema));
  return [...new Set(temas.filter(t => t.status === 'sugerida' && !usadas.has(t.tema)).map(t => t.tema))];
}

// Banco de temas (seu + o que o robô gera sozinho): robo/banco.js
const banco_ = require('./banco');
const { lerBanco, temasDoBanco, temasRestantes } = banco_;

// Próximo número de pauta do dia (se o robô rodar duas vezes no mesmo dia, não repete ID)
function proximoNumero(agora = new Date()) {
  const prefixo = c.novoId(0, agora).replace(/-0$/, '-');
  let maior = 0;
  if (fs.existsSync(c.ARQ.pautas)) for (const a of fs.readdirSync(c.ARQ.pautas)) {
    if (a.startsWith(prefixo)) maior = Math.max(maior, parseInt(a.slice(prefixo.length), 10) || 0);
  }
  return maior + 1;
}

// A rodada do dia já entregou? Pautas sob encomenda (/pauta) não contam: elas não substituem as pautas do dia.
function jaTemPautasDoDia(agora = new Date()) {
  const prefixo = c.novoId(0, agora).replace(/-0$/, '-');
  if (!fs.existsSync(c.ARQ.pautas)) return false;
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.startsWith(prefixo) && a.endsWith('.json'))
    .some(a => !(c.lerJson(path.join(c.ARQ.pautas, a), {}) || {}).encomenda);
}

// ------------------------------------------------------------------ 1. ideias
async function ideias(cfg, usados, sugestoes = []) {
  const schema = { type: 'OBJECT', properties: { ideias: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    tema: { type: 'STRING' }, categoria: { type: 'STRING', enum: cfg.categorias }, fato: { type: 'STRING' },
    por_que_surpreende: { type: 'STRING' }, busca: { type: 'STRING' }, sugestao_do_dono: { type: 'BOOLEAN' },
    nota_surpresa: { type: 'INTEGER' }, nota_visual: { type: 'INTEGER' }, nota_checavel: { type: 'INTEGER' },
  }, required: ['tema', 'categoria', 'fato', 'por_que_surpreende', 'busca', 'nota_surpresa', 'nota_visual', 'nota_checavel'] } } },
  required: ['ideias'] };
  const pedido = 'Proponha ' + (cfg.ideias_por_dia || 10) + ' ideias.\nCATEGORIAS: ' + cfg.categorias.join(', ') +
    '\nASSUNTOS JÁ USADOS (não repita):\n' + (usados.slice(-150).map(u => '- ' + u.slice(0, 120)).join('\n') || '(nenhum ainda)') +
    (sugestoes.length ? '\nSUGESTÕES DO DONO DO CANAL (transforme cada uma em uma ideia com fato checável e marque sugestao_do_dono = true):\n' +
      sugestoes.map(t => '- ' + t).join('\n') : '') +
    require('fabrica/robos/aprender').licoesDoRobo(c, 'tema', { ativo: cfg.aprender !== false });
  const resp = await s.gemini(cfg, P.IDEIAS, pedido, schema, 0.9, 'Ideias');
  return resp.ideias || [];
}

// ------------------------------------------------------------------ 2. pesquisa
// Uma busca com a consulta da IA; se vierem menos de 2 sites que contam, mais uma com o próprio fato.
async function pesquisarFontes(ideia) {
  const validas = lista => lista.filter(f => !r.naoConta(f.dominio));
  let lista = validas(await s.pesquisar(ideia.busca || ideia.fato));
  if (new Set(lista.map(f => r.grupoSite(f.dominio))).size < 2) {
    c.log('  poucas fontes (' + lista.length + '), buscando de novo com o fato');
    const urls = new Set(lista.map(f => f.url));
    lista = lista.concat(validas(await s.pesquisar(ideia.fato).catch(() => [])).filter(f => !urls.has(f.url)));
  }
  // as 3 primeiras com texto completo, as outras só com o trecho (economiza IA)
  return lista.slice(0, 7).map((f, i) => Object.assign(f, { n: i + 1, completo: i < 3 ? f.completo : '' }));
}

// ------------------------------------------------------------------ 3. checagem
async function checar(cfg, ideia, fontes) {
  const texto = fontes.map(f => '[' + f.n + '] ' + f.dominio + (r.ehPrimaria(f.dominio) ? ' (FONTE PRIMÁRIA)' : '') +
    ' — ' + f.titulo + '\n' + (f.completo || f.trecho)).join('\n\n');
  const schema = { type: 'OBJECT', properties: {
    afirmacoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      texto: { type: 'STRING' }, status: { type: 'STRING', enum: r.STATUS }, fontes: { type: 'ARRAY', items: { type: 'INTEGER' } },
    }, required: ['texto', 'status', 'fontes'] } },
    fato_corrigido: { type: 'STRING' }, ressalvas: { type: 'STRING' },
    veredito: { type: 'STRING', enum: ['PASSA', 'NÃO PUBLICAR'] }, motivo: { type: 'STRING' },
  }, required: ['afirmacoes', 'fato_corrigido', 'ressalvas', 'veredito', 'motivo'] };
  const resp = await s.gemini(cfg, P.CHECAGEM, 'FATO PROPOSTO: ' + ideia.fato + '\n\nFONTES ENCONTRADAS:\n' + texto, schema, 0.1, 'Checagem');
  return r.aplicarRegras(resp, fontes, c.lerConfig().fontes_unicas_confiaveis || []);
}

// ------------------------------------------------------------------ 4. roteiro
// evitar = modelos usados nas últimas pautas (o código passa; a trava confere depois)
async function escrever(cfg, ideia, checagem, extra, evitar = []) {
  const schema = { type: 'OBJECT', properties: {
    modelo: { type: 'STRING', enum: r.MODELOS },
    gancho_fala: { type: 'STRING' }, gancho_tela: { type: 'STRING' }, fechamento_tela: { type: 'STRING' },
    assunto_visual: { type: 'STRING' }, gancho_imagem_prompt: { type: 'STRING' },
    cenas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      fala: { type: 'STRING' }, tela: { type: 'STRING' }, imagem_prompt: { type: 'STRING' },
    }, required: ['fala', 'tela', 'imagem_prompt'] } },
    fechamento_fala: { type: 'STRING' }, titulo: { type: 'STRING' }, descricao: { type: 'STRING' }, pergunta: { type: 'STRING' },
    hashtags: { type: 'ARRAY', items: { type: 'STRING' } }, produto: { type: 'STRING' },
  }, required: ['modelo', 'gancho_fala', 'gancho_tela', 'assunto_visual', 'gancho_imagem_prompt', 'cenas', 'fechamento_fala',
    'fechamento_tela', 'titulo', 'descricao', 'pergunta', 'hashtags', 'produto'] };
  const confirmadas = checagem.afirmacoes.filter(a => a.status === 'CONFIRMADO').map(a => '- ' + a.texto).join('\n');
  const pedido = 'FATO CHECADO: ' + checagem.fato_corrigido + '\nAFIRMAÇÕES CONFIRMADAS:\n' + confirmadas +
    (checagem.ressalvas ? '\nRESSALVAS (não afirme o contrário disso): ' + checagem.ressalvas : '') + '\nCATEGORIA: ' + ideia.categoria +
    (evitar.length ? '\nEVITE estes modelos: ' + evitar.join(', ') : '') +
    require('fabrica/robos/aprender').licoesDoRobo(c, 'abertura', { ativo: cfg.aprender !== false }) +
    (extra ? '\n\n' + extra : '');
  const sistema = P.ROTEIRO.replace('{MIN}', cfg.duracao_min_seg).replace('{MAX}', cfg.duracao_max_seg);
  return s.gemini(cfg, sistema, pedido, schema, 0.7, 'Roteiro');
}

// ------------------------------------------------------------------ 5. revisão do roteiro
// Uma IA confere se o roteiro inventou detalhe que as fontes não dizem e se as imagens batem com a fala.
// O resultado vira alerta ⚠️ na mensagem (quem decide é você).
// O revisor também reescreve as descrições de imagem que o gerador costuma errar (bicho sem nome, bichos parecidos
// colados, conceito abstrato): essas ele conserta direto no roteiro, sem alerta.
async function revisar(cfg, roteiro, checagem) {
  const schema = { type: 'OBJECT', properties: {
    detalhes_sem_fonte: { type: 'ARRAY', items: { type: 'STRING' } },
    imagem_diferente: { type: 'ARRAY', items: { type: 'STRING' } },
    imagens_corrigidas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      cena: { type: 'INTEGER' }, imagem_prompt: { type: 'STRING' },
    }, required: ['cena', 'imagem_prompt'] } },
  }, required: ['detalhes_sem_fonte', 'imagem_diferente', 'imagens_corrigidas'] };
  const confirmadas = checagem.afirmacoes.filter(a => a.status === 'CONFIRMADO').map(a => '- ' + a.texto).join('\n');
  const k = roteiro;
  const texto = ['GANCHO: fala "' + k.gancho_fala + '" | tela "' + k.gancho_tela + '" | imagem: ' + k.gancho_imagem_prompt]
    .concat((k.cenas || []).map((c2, i) => 'CENA ' + (i + 1) + ': fala "' + c2.fala + '" | tela "' + c2.tela + '" | imagem: ' + c2.imagem_prompt))
    .concat(['FIM: "' + k.fechamento_fala + '"', 'TÍTULO: ' + k.titulo]).join('\n');
  try {
    const r2 = await s.gemini(cfg, P.REVISAO, 'AFIRMAÇÕES CONFIRMADAS:\n' + confirmadas + '\n\nROTEIRO:\n' + texto, schema, 0, 'Revisão');
    const trocadas = r.aplicarImagensCorrigidas(roteiro, r2.imagens_corrigidas);
    if (trocadas.length) c.log('revisor reescreveu a imagem de: ' + trocadas.join(', '));
    return (r2.detalhes_sem_fonte || []).map(d => 'detalhe sem fonte: ' + d)
      .concat((r2.imagem_diferente || []).map(d => 'imagem não bate com a fala: ' + d));
  } catch (e) {
    return ['revisão automática não rodou (' + e.message.slice(0, 80) + '): confira o roteiro com atenção'];
  }
}

// ------------------------------------------------------------------ 6. pauta pronta
// Roteiro + série + descrição + travas + revisão. Usado pela rodada do dia e pela pauta sob encomenda (encomenda.js).
async function montarPauta(cfg, ideia, fontes, checagem, id, hoje, evitar = []) {
  const roteiro = await escrever(cfg, ideia, checagem, '', evitar);
  roteiro.serie = r.serieDaCategoria(cfg, ideia.categoria);   // quem decide a série é o código, pela categoria
  const usadas = r.fontesUsadas(checagem, fontes);
  roteiro.descricao_final = r.montarDescricao(roteiro.descricao, usadas, roteiro.hashtags);
  return {
    id, criada_em: hoje, status: 'aguardando', tema: ideia.tema, categoria: ideia.categoria, nota: ideia.nota,
    ideia, checagem, // "completo" fica guardado: a trava de números confere nele de novo quando você pede um ajuste
    fontes: fontes.map(({ n, titulo, url, dominio, trecho, completo }) => ({ n, titulo, url, dominio, trecho, completo })),
    roteiro, duracao_estimada: r.estimarDuracao(roteiro), alertas: r.travas(roteiro, fontes, cfg, evitar).concat(await revisar(cfg, roteiro, checagem)),
    historico: [{ ts: hoje, acao: 'criada' }],
  };
}

// Reescreve o roteiro com um pedido de ajuste (botões ✏️, resposta do dono ou correção pedida pelo revisor)
// e roda de novo as travas e a revisão. Não manda nada no Telegram.
async function refazerRoteiro(cfg, pauta, instrucao) {
  const novo = await escrever(cfg, pauta.ideia, pauta.checagem,
    'ROTEIRO ATUAL (JSON):\n' + JSON.stringify(pauta.roteiro) + '\n\nPEDIDO DE AJUSTE DO DONO DO CANAL: ' + instrucao +
    '\nMantenha todas as regras (só o fato checado, números por extenso na fala).');
  novo.descricao_final = r.montarDescricao(novo.descricao, r.fontesUsadas(pauta.checagem, pauta.fontes), novo.hashtags);
  novo.serie = pauta.roteiro.serie || r.serieDaCategoria(cfg, pauta.categoria);   // a série é do código, não da IA
  pauta.roteiro = novo;
  pauta.versao = (pauta.versao || 1) + 1;
  pauta.duracao_estimada = r.estimarDuracao(novo);
  pauta.alertas = r.travas(novo, pauta.fontes, cfg).concat(await revisar(cfg, novo, pauta.checagem));
  (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'ajuste: ' + instrucao.slice(0, 120) });
}

// ------------------------------------------------------------------ mensagem do Telegram
function formatarPauta(p, ordem, total) {
  const k = p.roteiro;
  const l = [];
  l.push('🤔 PAUTA ' + ordem + '/' + total + ' — ' + p.id + ' · ' + p.categoria);
  l.push('');
  l.push('📌 ' + p.checagem.fato_corrigido);
  l.push('');
  l.push('🔎 Checagem:');
  for (const a of p.checagem.afirmacoes) {
    l.push(ICONE[a.status] + ' ' + a.texto + (a.fontes.length ? ' [' + a.fontes.join(', ') + ']' : ''));
  }
  if (p.checagem.ressalvas) l.push('⚖️ Ressalvas: ' + p.checagem.ressalvas);
  l.push('');
  l.push('📚 Fontes:');
  for (const f of p.fontes) l.push('[' + f.n + '] ' + f.dominio + (r.ehPrimaria(f.dominio) ? ' (primária)' : '') + ' — ' + f.url);
  l.push('');
  l.push('🎬 Roteiro (~' + p.duracao_estimada + ' s)' + (k.modelo ? ' · modelo ' + r.NOME_MODELO[k.modelo] : '') +
    (k.serie ? ' · série ' + k.serie : '') + ':');
  l.push('GANCHO: ' + k.gancho_fala + '  |  tela: ' + k.gancho_tela);
  k.cenas.forEach((cena, i) => l.push('CENA ' + (i + 1) + ': ' + cena.fala + '  |  tela: ' + cena.tela));
  l.push('FIM: ' + k.fechamento_fala + (k.fechamento_tela ? '  |  tela: ' + k.fechamento_tela : ''));
  l.push('');
  l.push('📝 Título: ' + k.titulo);
  if (k.produto) l.push('🛒 Produto sugerido: ' + k.produto);
  if (p.alertas.length) { l.push(''); l.push('⚠️ Alertas:'); for (const a of p.alertas) l.push('• ' + a); }
  return l.join('\n');
}
const { BOTOES } = require('./cliques');

// ------------------------------------------------------------------ revisor + Telegram
// desligado: manda cada pauta com os botões, como sempre.
// sombra: manda cada pauta com os botões e com o que o editor faria (você decide).
// sozinho: o editor decide (aprova até "revisor_por_rodada", guarda o resto, descarta o que tem problema)
//          e manda UMA mensagem curta, sem botões. Devolve true se aprovou alguma (aí a produção é chamada).
async function entregar(cfg, prontas) {
  const rv = require('./revisor');
  const k = require('./cliques');
  const modoRev = rv.modo(cfg);
  const salvar = p => c.salvarJson(path.join(c.ARQ.pautas, p.id + '.json'), p);
  const lista = [];
  for (const p of prontas) {
    let decisao = null;
    if (modoRev !== 'desligado') {
      // se o revisor quebrar (IA fora do ar), decide pelas travas do código: a pauta não fica esperando ninguém
      try { decisao = await rv.revisarPauta(cfg, p); }
      catch (e) { c.log('revisor quebrou: ' + e.message); decisao = rv.decidirSemRevisor(p, cfg); }
      salvar(p);
    }
    lista.push({ pauta: p, decisao });
  }
  if (modoRev !== 'sozinho') {
    for (const [i, x] of lista.entries()) {
      const ids = await c.telegram(formatarPauta(x.pauta, i + 1, lista.length) + (x.decisao ? '\n\n' + rv.textoDecisao(x.decisao, modoRev) : ''), BOTOES(x.pauta.id));
      x.pauta.telegram_msg = ids[ids.length - 1];
      x.pauta.mensagens = ids;
      salvar(x.pauta);
      await c.dormir(1200);
    }
    return false;
  }
  // sozinho: o mesmo caminho dos botões (✅ / 💾 / 🗑), feito pelo editor
  const guardar = rv.excedentes(lista, Number(cfg.revisor_por_rodada) || 0);
  const linhas = ['🤖 Editor — pautas de ' + c.dataBR()];
  let aprovadas = 0;
  for (const { pauta, decisao } of lista) {
    const acao = decisao.acao !== 'aprovar' ? 'de' : guardar.includes(pauta.id) ? 'gu' : 'ap';
    const res = k.aplicarAcao(pauta, acao, c.horaBR(), new Date().toISOString());
    if (!res.salvar) { linhas.push('⚠️ ' + pauta.id + ': ' + res.aviso); continue; }
    for (const reg of res.registros || []) {
      if (acao === 'de' && reg.arquivo === 'temas') reg.dados.motivo = 'editor: ' + decisao.motivos.join(' · ').slice(0, 200);
      c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
    }
    pauta.historico.push({ ts: new Date().toISOString(), acao: { ap: 'aprovada', gu: 'guardada', de: 'descartada' }[acao] + ' pelo agente revisor' });
    salvar(pauta);
    const nome = pauta.id + ' · ' + pauta.roteiro.titulo;
    if (acao === 'ap') { aprovadas++; linhas.push('✅ ' + nome + ((decisao.avisos || []).length ? '\n   ℹ️ ' + decisao.avisos.join(' · ').slice(0, 200) : '')); }
    if (acao === 'gu') linhas.push('💾 ' + nome + ' (guardada: limite de ' + cfg.revisor_por_rodada + ' por rodada; /guardadas)');
    if (acao === 'de') linhas.push('🗑 ' + pauta.id + ' · ' + pauta.tema + ': ' + decisao.motivos.join(' · ').slice(0, 200));
  }
  if (aprovadas) linhas.push('🎬 Produção dos vídeos pedida. O editor confere cada vídeo e ele entra na agenda (10h e 19h).');
  await c.telegram(linhas.join('\n'));
  return aprovadas > 0;
}

// ------------------------------------------------------------------ principal
async function principal() {
  const cfg = c.lerConfig();
  const agora = new Date();
  const hoje = agora.toISOString();
  // As rodadas de 7h37 e 9h37 são "repescagem": só trabalham se a das 6h07 não entregou pautas.
  // Rodando pelo botão (Run workflow), FORCAR=true e sempre gera.
  if (process.env.FORCAR !== 'true' && jaTemPautasDoDia(agora)) { c.log('já tem pautas de hoje; nada a fazer'); return; }
  let passo = 'ideias';
  try {
    // 1. ideias e triagem
    const usados = assuntosUsados(cfg);
    const sugestoes = sugestoesPendentes();
    // banco de temas: entra junto com as sugestões do /tema (banco_por_rodada: 0 desliga)
    // banco acabando? o robô gera um lote novo a partir das métricas (se a IA falhar, segue com o que tiver)
    try {
      const rb = await banco_.reabastecer(cfg);
      if (rb.novos.length) c.log('banco de temas reabastecido: ' + rb.novos.length + ' temas novos (' + Object.entries(rb.cotas).map(x => x.join(' ')).join(', ') + ')');
    } catch (e) { c.log('reabastecer o banco de temas falhou (a rodada segue): ' + e.message.slice(0, 200)); }
    const banco = lerBanco();
    const registrosTemas = c.lerJsonl(c.ARQ.temas);
    const doBanco = temasDoBanco(banco, registrosTemas, Number(cfg.banco_por_rodada ?? 2));
    const restantes = temasRestantes(banco, registrosTemas) - doBanco.length;
    if (Object.keys(banco).length) c.log('banco de temas: ' + doBanco.length + ' nesta rodada, ' + restantes + ' ainda guardados');
    const lista = await ideias(cfg, usados, sugestoes.concat(doBanco.map(x => x.tema + ' (categoria: ' + x.categoria + ')')));
    for (const ideia of lista) if (ideia.sugestao_do_dono) { ideia.nota_surpresa = (+ideia.nota_surpresa || 0) + 3; ideia.origem = 'você'; }
    for (const t of sugestoes) c.acrescentarJsonl(c.ARQ.temas, { data: hoje, tema: t, origem: 'você', status: 'sugestao_usada' });
    for (const x of doBanco) c.acrescentarJsonl(c.ARQ.temas, { data: hoje, tema: x.tema, categoria: x.categoria, origem: 'banco', status: 'sugestao_usada' });
    const { escolhidas, descartadas } = r.escolherCandidatas(lista, usados, cfg.categorias, 5);
    c.log(lista.length + ' ideias; ' + escolhidas.length + ' candidatas');
    for (const d of descartadas) c.acrescentarJsonl(c.ARQ.temas, { data: hoje, tema: d.tema, categoria: d.categoria, fato: d.fato, nota: d.nota, origem: d.origem || 'ia', status: 'descartada', motivo: d.motivo });

    // 2 a 4. para cada candidata: pesquisa, checagem e roteiro, até juntar as pautas do dia
    const prontas = [];
    let numero = proximoNumero(agora);
    // modelos de roteiro das últimas pautas: a IA não repete os 2 mais recentes
    const existentes = fs.existsSync(c.ARQ.pautas) ? fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json'))
      .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean) : [];
    const recentes = r.modelosRecentes(existentes);
    for (const ideia of escolhidas) {
      const registro = { data: hoje, tema: ideia.tema, categoria: ideia.categoria, fato: ideia.fato, nota: ideia.nota, origem: ideia.origem || 'ia' };
      if (prontas.length >= cfg.pautas_por_dia) { c.acrescentarJsonl(c.ARQ.temas, Object.assign(registro, { status: 'reserva', motivo: 'sobrou (já tinha as pautas do dia)' })); continue; }
      c.log('→ ' + ideia.tema + ' (nota ' + ideia.nota + ')');
      passo = 'pesquisa';
      const fontes = await pesquisarFontes(ideia);
      if (!fontes.length) { c.acrescentarJsonl(c.ARQ.temas, Object.assign(registro, { status: 'descartada', motivo: 'sem fonte' })); continue; }
      passo = 'checagem';
      const checagem = await checar(cfg, ideia, fontes);
      if (checagem.veredito !== 'PASSA') {
        c.log('  barrada: ' + checagem.motivo);
        c.acrescentarJsonl(c.ARQ.temas, Object.assign(registro, { status: 'descartada', motivo: 'checagem: ' + checagem.motivo.slice(0, 200) }));
        continue;
      }
      passo = 'roteiro';
      const pauta = await montarPauta(cfg, ideia, fontes, checagem, c.novoId(numero++, agora), hoje, recentes.slice(-2));
      recentes.push(pauta.roteiro.modelo);
      const id = pauta.id;
      c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
      prontas.push(pauta);
      c.acrescentarJsonl(c.ARQ.temas, Object.assign(registro, { id, fato: checagem.fato_corrigido, status: 'enviada' }));
    }

    // 5. Telegram
    passo = 'Telegram';
    if (!prontas.length) {
      await c.telegram('🤔 Sabia Não? — ' + c.dataBR() + '\nHoje nenhuma ideia passou na checagem (todas sem fonte suficiente). ' +
        'Nada foi perdido: os motivos ficaram em dados/temas.jsonl. Amanhã o robô tenta de novo.');
    }
    // 6. agente revisor (config.yml → revisor) e Telegram
    passo = 'revisor';
    if (await entregar(cfg, prontas)) {
      // a produção espera esta rodada salvar no repositório (mesmo grupo "sabia-dados") e então começa
      if (!(await c.dispararWorkflow('producao.yml', {})))
        await c.avisarErro('revisor — chamar a produção', 'o editor aprovou pautas, mas não consegui começar a produção. ' +
          'Abra a aba Actions, escolha "Produzir vídeo" e clique em "Run workflow". (A rede de segurança dos cliques também chama em até 3 h.)');
    }
    // uso da IA e da Tavily: só no log (a mensagem "📊 Uso desta rodada" saiu em 07/12, a pedido do Igor)
    c.log('uso: ' + s.USO.gemini + ' chamadas à IA' + (s.USO.reserva ? ' (' + s.USO.reserva + ' no modelo reserva)' : '') + ' · ' + s.USO.tavily + ' créditos da Tavily');
    c.log('fim: ' + prontas.length + ' pautas enviadas');
  } catch (e) {
    const repescagem = c.partesBR().hora < 9 ? '\n🔁 Repescagem automática às 7h37 e 9h37 (se ainda não tiver pautas).' : '';
    await c.avisarErro('pautas — ' + passo, new Error(e.message + repescagem));
    process.exitCode = 1;
  }
}

if (require.main === module) principal();
module.exports = { lerBanco, temasDoBanco, temasRestantes, formatarPauta, BOTOES, entregar, escrever, revisar, refazerRoteiro, assuntosUsados, sugestoesPendentes, proximoNumero, jaTemPautasDoDia,
  pesquisarFontes, checar, montarPauta };
