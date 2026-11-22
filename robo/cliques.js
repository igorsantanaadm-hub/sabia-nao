// 👆 Robô Sabia Não? — CLIQUES DO TELEGRAM (Etapa 3)
// Acorda de 2 em 2 horas (7h–23h), lê os botões e mensagens pendentes e atualiza as pautas.
// Botões: ✅ Aprovar · ✏️ Ajustar (novo gancho, mais curto, instrução livre) · 💾 Guardar · 🗑 Descartar
// Comandos: /tema <assunto> · /guardadas · /fila · /agenda · /ajuda
// Responder a mensagem de uma pauta com um texto = pedir um ajuste livre no roteiro.
// Vídeo aprovado → 📤 Publicar agora · 🕗 Agendar (Instagram e Facebook, pela API oficial da Meta).
// Com a recepção da Cloudflare instalada (cloudflare/endereco.txt), roda na hora do clique e lê a fila de lá.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const ag = require('./agenda');
const F = require('./formatos');

// ------------------------------------------------------------------ recepção da Cloudflare (igual ao Jararaca)
// Endereço gravado pelo workflow "Instalar a recepção". Sem ele, o robô lê o Telegram direto (getUpdates).
const WORKER = String(process.env.SABIA_WORKER_URL ||
  (fs.existsSync(path.join(c.RAIZ, 'cloudflare', 'endereco.txt')) ? fs.readFileSync(path.join(c.RAIZ, 'cloudflare', 'endereco.txt'), 'utf8') : ''))
  .trim().replace(/\/+$/, '');
const ARQ_CONFIRMAR = path.join(c.RAIZ, '.confirmar.json');   // só existe durante a rodada (não vai para o repositório)
async function worker(caminho, corpo) {
  for (let t = 1; t <= 3; t++) {
    try {
      const resp = await c.buscar(WORKER + '/robo' + caminho, {
        method: corpo ? 'POST' : 'GET',
        headers: { authorization: 'Bearer ' + c.segredo('SABIA_WORKER_SECRET').trim(), 'content-type': 'application/json' },
        body: corpo ? JSON.stringify(corpo) : undefined }, 30000);
      const j = await resp.json();
      if (j.ok) return j;
      throw new Error(j.erro || ('HTTP ' + resp.status));
    } catch (e) {
      if (t === 3) throw new Error('recepção da Cloudflare (' + caminho + '): ' + e.message);
      await c.dormir(2000 * t);
    }
  }
}
// o despertador do Worker publica no minuto marcado; sem Worker, quem cuida é a próxima rodada do cron
async function avisarAgenda(id, quando) {
  if (!WORKER) return;
  try { await worker('/agenda', { id, quando }); }
  catch (e) { c.log('⚠️ o Worker não guardou o horário de ' + id + ' (' + e.message + '): fica para a rodada de segurança'); }
}

// ------------------------------------------------------------------ pautas no disco
function lerPauta(id) {
  if (!c.ID_VALIDO.test(id)) return null;   // id fora do padrão: nem tenta abrir arquivo
  return c.lerJson(path.join(c.ARQ.pautas, id + '.json'), null);
}
const salvarPauta = p => c.salvarJson(path.join(c.ARQ.pautas, p.id + '.json'), p);
function todasPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => lerPauta(a.slice(0, -5))).filter(Boolean);
}
// Qual pauta é dona desta mensagem do Telegram? (para quando você responde a mensagem com um pedido)
function pautaDaMensagem(pautas, msgId) {
  return pautas.find(p => p.telegram_msg === msgId || (p.mensagens || []).includes(msgId)) || null;
}

// ------------------------------------------------------------------ botões
const BOTOES = id => ({ inline_keyboard: [
  [{ text: '✅ Aprovar', callback_data: 'ap|' + id }, { text: '✏️ Ajustar', callback_data: 'aj|' + id }],
  [{ text: '💾 Guardar', callback_data: 'gu|' + id }, { text: '🗑 Descartar', callback_data: 'de|' + id }],
] });
const SUBMENU = id => ({ inline_keyboard: [
  [{ text: '🪝 Novo gancho', callback_data: 'gc|' + id }, { text: '✂️ Mais curto', callback_data: 'en|' + id }],
  [{ text: '💬 Instrução livre', callback_data: 'li|' + id }, { text: '🔄 Trocar formato', callback_data: 'fm|' + id }],
  [{ text: '↩️ Voltar', callback_data: 'vo|' + id }],
] });
// formatos que combinam com o fato desta pauta (o atual fica marcado)
const MENU_FORMATOS = pauta => {
  const eleg = F.elegiveis(pauta.checagem);
  const atual = (pauta.roteiro && pauta.roteiro.formato) || 'fato';
  const botoes = Object.entries(F.BOTAO).filter(([, f]) => eleg.includes(f))
    .map(([cod, f]) => ({ text: (f === atual ? '• ' : '') + F.FORMATOS[f].nome, callback_data: cod + '|' + pauta.id }));
  const linhas = [];
  for (let i = 0; i < botoes.length; i += 2) linhas.push(botoes.slice(i, i + 2));
  linhas.push([{ text: '↩️ Voltar', callback_data: 'aj|' + pauta.id }]);
  return { inline_keyboard: linhas };
};
const SEM_BOTOES = { inline_keyboard: [] };
// vídeo aprovado: publicar no Instagram e no Facebook
const PRONTA = id => ({ inline_keyboard: [
  [{ text: '📤 Publicar agora', callback_data: 'pb|' + id }, { text: '🕗 Agendar', callback_data: 'ag|' + id }]] });
// pacote do Buffer (YouTube e TikTok): confirmar que agendou
const BUFFER = id => ({ inline_keyboard: [[{ text: '✅ Agendado no Buffer', callback_data: 'bf|' + id }]] });
// rotulos: { livre: próximo horário do canal (ex.: "qui., 26/11, 19:00"), dia12 / dia19: próximo dia livre às 12h / 19h }
const AGENDA = (id, rotulos = {}) => ({ inline_keyboard: [
  [{ text: '📅 ' + (rotulos.livre || 'próximo horário do canal'), callback_data: 'a3|' + id }],
  [{ text: '🗓️ Dia livre 12h' + (rotulos.dia12 ? ' (' + rotulos.dia12 + ')' : ''), callback_data: 'a4|' + id },
    { text: '🗓️ Dia livre 19h' + (rotulos.dia19 ? ' (' + rotulos.dia19 + ')' : ''), callback_data: 'a5|' + id }],
  [{ text: '🕛 12h', callback_data: 'a1|' + id }, { text: '🕖 19h', callback_data: 'a2|' + id }, { text: '⌨️ Outro', callback_data: 'ah|' + id }],
  [{ text: '✖️ Cancelar agendamento', callback_data: 'a0|' + id }, { text: '↩️ Voltar', callback_data: 'pv|' + id }]] });

// ------------------------------------------------------------------ publicação: quando pode
const PODE_PUBLICAR = ['video_aprovado', 'no_lote', 'agendada'];   // vídeo aprovado (o YouTube segue no lote de sábado)
const publicadaTudo = p => !!(p.redes && p.redes.instagram && p.redes.facebook);
function motivoNaoPublica(p) {
  if (!p.video || !PODE_PUBLICAR.includes(p.status)) return 'aprove o vídeo primeiro';
  if (publicadaTudo(p)) return 'já está no Instagram e no Facebook';
  return null;
}
// horários já agendados por outras pautas (para o "próximo horário do canal" não repetir)
const ocupados = (pautas, menos) => pautas.filter(p => p.agendado && p.id !== menos).map(p => p.agendado);
// quando cada vídeo saiu (ou sai): agendados + já publicados. Um dia com qualquer um deles não é "dia livre".
const quandoPublicou = p => p.redes && ((p.redes.instagram && p.redes.instagram.quando) || (p.redes.facebook && p.redes.facebook.quando));
const diasOcupados = (pautas, menos) => pautas.filter(p => p.id !== menos).map(p => p.agendado || quandoPublicou(p)).filter(Boolean);
function agendar(pauta, iso, agora) {
  pauta.agendado = iso;
  (pauta.historico = pauta.historico || []).push({ ts: agora, acao: 'agendado para ' + iso });
  return { salvar: true, botoes: 'pronta', agenda: iso,
    mensagem: '🕗 ' + pauta.id + ' agendada para ' + ag.diaHoraBR(iso) + ' no Instagram e no Facebook. Publica sozinha nesse horário.\n' +
      'Para mudar ou desistir: 🕗 Agendar de novo.' };
}
// "✅ Agendado no Buffer": YouTube e TikTok ficam por conta do Buffer (o lote de sábado deixa este vídeo de fora)
function acaoBuffer(pauta, agora) {
  if (!pauta.video || pauta.status === 'descartada') return { aviso: 'esta pauta não tem vídeo aprovado' };
  if (pauta.buffer) return { aviso: 'já estava marcado como agendado no Buffer', botoes: 'nenhum' };
  const quando = pauta.agendado || agora;
  pauta.buffer = { agendado_em: agora, publica_em: quando };
  (pauta.historico = pauta.historico || []).push({ ts: agora, acao: 'agendado no Buffer (YouTube e TikTok)' });
  return { salvar: true, botoes: 'nenhum', mensagem: '✅ ' + pauta.id + ' agendado no Buffer (YouTube e TikTok). Fora do lote de sábado.',
    registros: ['youtube', 'tiktok'].map(rede => ({ arquivo: 'videos', dados: { video_id: pauta.id, data: agora, status: 'agendado', via: 'buffer',
      rede, publica_em: quando, titulo: pauta.roteiro.titulo } })) };
}
// texto do pacote do Buffer (puro, testável)
function textoBuffer(pauta, quandoIso, redes = ['youtube', 'tiktok']) {
  const k = pauta.roteiro || {};
  const nomes = redes.map(r => r === 'tiktok' ? 'TikTok' : r === 'youtube' ? 'YouTube' : r).join(' e ');
  return ['📲 BUFFER — ' + pauta.id + ' (' + nomes + ')',
    quandoIso ? '📅 Agende para: ' + ag.diaHoraBR(quandoIso) + ' (mesmo horário do Instagram e do Facebook)' : '📅 Publique agora (o Instagram e o Facebook já estão saindo)',
    '', '📝 TÍTULO' + (redes.includes('youtube') ? ' DO YOUTUBE' : '') + ' (copie):', k.titulo || '',
    '', '📄 LEGENDA — ' + nomes + ' (copie):', k.descricao_final || k.descricao || '',
    '', '⚙️ No Buffer: anexe o arquivo que vem logo abaixo, marque ' + nomes + ', ligue a marcação de IA, agende e toque em "✅ Agendado no Buffer".',
  ].join('\n');
}

// botões de publicação (contexto: { cfg, ocupados })
function acaoPublicar(pauta, acao, agora, ctx = {}) {
  const motivo = motivoNaoPublica(pauta);
  if (motivo) return { aviso: motivo };
  const quando = new Date(agora);
  if (acao === 'pb') return { publicar: true, botoes: 'nenhum', aviso: 'publicando…' };
  if (acao === 'ag') return { botoes: 'agenda', aviso: 'escolha o horário' };
  if (acao === 'pv') return { botoes: 'pronta', aviso: 'ok' };
  if (acao === 'ah') return { pedirHorario: true, aviso: 'responda a mensagem com o dia e a hora' };
  // vindo da /agenda: manda uma mensagem nova com os botões de horário desta pauta
  if (acao === 'am') return { botoesMensagem: 'agenda', aviso: 'escolha o horário',
    mensagem: '🕗 ' + pauta.id + ' · ' + ((pauta.roteiro && pauta.roteiro.titulo) || '') +
      (pauta.agendado ? '\nHoje marcado para ' + ag.diaHoraBR(pauta.agendado) + '.' : '\nAinda sem horário.') + '\nEscolha:' };
  if (acao === 'a0') {
    if (!pauta.agendado) return { botoes: 'pronta', aviso: 'não havia agendamento' };
    delete pauta.agendado; (pauta.historico = pauta.historico || []).push({ ts: agora, acao: 'agendamento cancelado' });
    return { salvar: true, botoes: 'pronta', agenda: null, mensagem: '✖️ Agendamento de ' + pauta.id + ' cancelado.' };
  }
  if (acao === 'a1') return agendar(pauta, ag.quandoHora(12, quando), agora);
  if (acao === 'a2') return agendar(pauta, ag.quandoHora(19, quando), agora);
  if (acao === 'a4' || acao === 'a5') {
    const iso = ag.proximoDiaLivre(acao === 'a4' ? 12 : 19, ctx.dias || [], quando);
    return iso ? agendar(pauta, iso, agora) : { aviso: 'não achei dia livre nos próximos 60 dias' };
  }
  if (acao === 'a3') {
    const iso = ag.proximoLivre(ctx.cfg || {}, ctx.ocupados || [], quando);
    return iso ? agendar(pauta, iso, agora) : { aviso: 'não achei horário livre nos próximos 60 dias' };
  }
  return { aviso: 'botão desconhecido' };
}


// ------------------------------------------------------------------ regras puras (testáveis sem internet)
function lerCallback(data) {
  const m = String(data || '').match(/^(ap|aj|gu|de|gc|en|li|vo|va|vr|vd|lt|pb|ag|pv|ah|am|a0|a1|a2|a3|a4|a5|bf|fm|ft|fi|fq|f3|fn)\|(S\d{6}-\d+)$/);
  return m ? { acao: m[1], id: m[2] } : null;
}
const fechada = p => p.status === 'descartada' || p.status === 'publicado' || p.status === 'agendada' || p.status === 'no_lote' ||
  (p.status === 'aprovada' && !p.video) || p.status === 'video_aprovado';

function lerComando(texto) {
  const m = String(texto || '').trim().match(/^\/(\w+)(?:@\w+)?\s*([\s\S]*)$/);
  return m ? { comando: m[1].toLowerCase(), resto: m[2].trim() } : null;
}

// Aplica um clique à pauta e diz o que fazer no Telegram (aqui dentro não tem internet):
// { salvar, botoes: 'principal'|'submenu'|'nenhum'|null, aviso (balãozinho), mensagem (mensagem nova), reescrever, registros }
function aplicarAcao(pauta, acao, hora, agora = new Date().toISOString(), ctx = {}) {
  if (!pauta) return { aviso: 'pauta não encontrada no repositório' };
  if (['pb', 'ag', 'pv', 'ah', 'am', 'a0', 'a1', 'a2', 'a3', 'a4', 'a5'].includes(acao)) return acaoPublicar(pauta, acao, agora, ctx);
  if (acao === 'bf') return acaoBuffer(pauta, agora);
  if (fechada(pauta) && acao !== 'vo' && !(acao === 'lt' && pauta.status === 'no_lote')) return { aviso: 'já ' + pauta.status + ': clique sem efeito', botoes: 'nenhum' };
  const marca = a => (pauta.historico = pauta.historico || []).push({ ts: agora, acao: a });
  const tema = { data: agora, id: pauta.id, tema: pauta.tema, categoria: pauta.categoria, fato: pauta.checagem.fato_corrigido };

  // --- botão do lote semanal: marca TODAS as pautas daquele lote como agendadas
  if (acao === 'lt') {
    if (!pauta.publicacao) return { aviso: 'esta pauta não está num lote' };
    return { botoes: 'nenhum', lote: pauta.publicacao.lote, mensagem: '📦 Lote de ' + pauta.publicacao.lote + ' marcado como agendado no Buffer (YouTube e TikTok).' };
  }

  // --- botões do vídeo
  if (acao === 'va' || acao === 'vr' || acao === 'vd') {
    if (!pauta.video) return { aviso: 'esta pauta ainda não tem vídeo' };
    if (acao === 'va') {
      pauta.status = 'video_aprovado'; pauta.video.aprovado_em = agora; marca('vídeo aprovado');
      return { salvar: true, botoes: 'nenhum', botoesMensagem: 'pronta',
        mensagem: '✅ Vídeo de ' + pauta.id + ' aprovado às ' + hora + '. Entrou na fila do YouTube (lote de sábado).\n\n' +
          '📲 Instagram e Facebook: publicar agora ou agendar?\n\n✍️ LEGENDA (vai assim):\n' + require('./meta').legendaDaPauta(pauta),
        registros: [{ arquivo: 'videos', dados: { video_id: pauta.id, data: agora, status: 'aprovado', titulo: pauta.roteiro.titulo,
          duracao: pauta.video.duracao, categoria: pauta.categoria } }] };
    }
    if (acao === 'vd') {
      pauta.status = 'descartada'; marca('vídeo descartado');
      return { salvar: true, botoes: 'nenhum', mensagem: '🗑 Vídeo de ' + pauta.id + ' descartado.',
        registros: [{ arquivo: 'videos', dados: { video_id: pauta.id, data: agora, status: 'descartado' } }] };
    }
    marca('refazer vídeo'); pauta.producao_pedida = agora;
    return { salvar: true, botoes: 'nenhum', produzir: true,
      mensagem: '🔁 Refazendo o vídeo de ' + pauta.id + ' com imagens novas. Chega em alguns minutos.\n' +
        'Dica: para trocar só uma imagem, responda a mensagem do vídeo com "cena 2: o que você quer ver".' };
  }

  if (acao === 'ap') {
    pauta.status = 'aprovada'; pauta.aprovada_em = agora; pauta.producao_pedida = agora; marca('aprovada');
    const alertas = (pauta.alertas || []).length;
    return { salvar: true, botoes: 'nenhum', produzir: true,
      mensagem: '✅ ' + pauta.id + ' aprovada às ' + hora + (alertas ? ' (tinha ' + alertas + ' alerta' + (alertas > 1 ? 's' : '') + ')' : '') +
        '. Começando a produção do vídeo — chega em alguns minutos.',
      registros: [{ arquivo: 'temas', dados: Object.assign(tema, { status: 'aprovada' }) }, { arquivo: 'fatos', dados: registroFato(pauta, agora) }] };
  }
  if (acao === 'de') {
    pauta.status = 'descartada'; marca('descartada');
    return { salvar: true, botoes: 'nenhum', mensagem: '🗑 ' + pauta.id + ' descartada às ' + hora + '. O assunto não volta tão cedo.',
      registros: [{ arquivo: 'temas', dados: Object.assign(tema, { status: 'descartada', motivo: 'você descartou' }) }] };
  }
  if (acao === 'gu') {
    if (pauta.status === 'guardada') return { aviso: 'já está guardada' };
    pauta.status = 'guardada'; marca('guardada');
    return { salvar: true, botoes: 'principal', mensagem: '💾 ' + pauta.id + ' guardada. Os botões continuam valendo; /guardadas mostra a lista.',
      registros: [{ arquivo: 'temas', dados: Object.assign(tema, { status: 'guardada' }) }] };
  }
  if (acao === 'aj') return { botoes: 'submenu', aviso: 'escolha o ajuste' };
  if (acao === 'vo') return { botoes: fechada(pauta) ? 'nenhum' : 'principal', aviso: 'ok' };
  if (acao === 'fm') return { botoes: 'formatos', aviso: 'escolha o formato' };
  if (F.BOTAO[acao]) {
    const f = F.BOTAO[acao];
    if (!F.elegiveis(pauta.checagem).includes(f)) return { aviso: F.FORMATOS[f].nome + ' não combina com este fato' };
    return { reescrever: 'Reescreva o roteiro no formato "' + f + '", seguindo a estrutura desse formato. Mantenha o fato e o tom.',
      formato: f, aviso: 'refazendo no formato ' + F.FORMATOS[f].nome + '…' };
  }
  if (acao === 'gc') return { reescrever: 'Troque SÓ o gancho (gancho_fala e gancho_tela) por um bem mais forte, de até 5 palavras. Mantenha o resto igual.', aviso: 'gerando novo gancho…' };
  if (acao === 'en') return { reescrever: 'Deixe o roteiro uns 30% mais curto, mantendo o gancho e o fato central. Corte o que for menos surpreendente.', aviso: 'encurtando…' };
  if (acao === 'li') return { aviso: 'Responda a mensagem da pauta com o que quer mudar',
    mensagem: '💬 Para um ajuste livre em ' + pauta.id + ': toque e segure a mensagem da pauta, escolha "Responder" e escreva o que quer mudar (ex.: "fale do cobre no sangue" ou "tom mais engraçado"). O robô refaz o roteiro na próxima leitura.' };
  return { aviso: 'botão desconhecido' };
}

// O que vai para o banco de fatos (matéria-prima do livro no futuro)
function registroFato(pauta, agora) {
  return {
    id: pauta.id, aprovado_em: agora, data_checagem: pauta.criada_em,
    fato: pauta.checagem.fato_corrigido, explicacao: pauta.roteiro.descricao, ressalvas: pauta.checagem.ressalvas || '',
    categoria: pauta.categoria, tags: pauta.roteiro.hashtags || [],
    fontes: r.fontesUsadas(pauta.checagem, pauta.fontes).map(f => ({ site: f.dominio, url: f.url, titulo: f.titulo })),
    video_id: pauta.id,
  };
}

// "cena 2: um micro-ondas antigo" → troca a descrição da imagem daquela cena (1 = primeira cena).
// "cena 2b: ..." troca a SEGUNDA imagem da cena (as cenas mais longas têm duas).
// Devolve o aviso para o Telegram, ou null se o texto não for um pedido de imagem.
function trocarImagem(pauta, texto) {
  const m = String(texto || '').match(/^\s*(gancho|cena\s*(\d+)\s*(b?))\s*[:\-–]\s*(.+)$/is);
  if (!m) return null;
  const desc = m[4].trim().slice(0, 400);
  if (m[1].toLowerCase().startsWith('gancho')) { pauta.roteiro.gancho_imagem_prompt = desc; return 'Imagem do gancho trocada.'; }
  const i = Number(m[2]) - 1;
  const cenas = pauta.roteiro.cenas || [];
  if (!(i >= 0 && i < cenas.length)) return 'A pauta tem ' + cenas.length + ' cenas; não achei a cena ' + m[2] + '.';
  if (m[3]) { cenas[i].imagem_prompt_2 = desc; return 'Segunda imagem da cena ' + (i + 1) + ' trocada.'; }
  cenas[i].imagem_prompt = desc;
  return 'Imagem da cena ' + (i + 1) + ' trocada.';
}

// Resumo da fila (comando /fila e mensagem depois de aprovar)
function resumoFila(pautas) {
  const conta = s => pautas.filter(p => p.status === s).length;
  return '📦 Fila: ' + conta('aprovada') + ' aprovada(s) esperando vídeo · ' + conta('guardada') + ' guardada(s) · ' + conta('aguardando') + ' esperando sua decisão.';
}

// ------------------------------------------------------------------ /agenda
// O que sai nos próximos dias, rede por rede, com os dias vazios à mostra. Pura (testável).
// Devolve { texto, teclado }. O teclado tem: 🗓️ 12h/19h no próximo dia livre para cada vídeo pronto sem data,
// 🕗 para mudar cada agendado e 🔄 para atualizar.
const ROTULO_AGENDA = '📅 AGENDA';
const NOME_REDE = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube' };
function redesDoBuffer(cfg) {
  const auto = Object.keys(cfg.buffer_auto || {}).filter(k => String(cfg.buffer_auto[k] || '').trim());
  return [...new Set(auto.concat(cfg.buffer_manual || []))];
}
function statusRedes(p, cfg) {
  const s = ['instagram', 'facebook'].map(r => NOME_REDE[r] + ' ' + (p.redes && p.redes[r] ? '✅ no ar' : p.agendado ? '🕗' : '—'));
  for (const r of redesDoBuffer(cfg)) {
    const ok = (p.buffer_auto && p.buffer_auto[r]) || p.buffer || (p.status === 'agendada' && p.publicacao);
    s.push(NOME_REDE[r] + ' (Buffer) ' + (ok ? '✅' : '⚠️ falta agendar'));
  }
  return s.join(' · ');
}
function montarAgenda(pautas, cfg, agora = new Date(), diasMin = 7) {
  const t0 = agora.getTime();
  // o que tem data: agendado (daqui para frente) ou publicado hoje em diante
  const itens = [];
  for (const p of pautas) {
    if (p.agendado && Date.parse(p.agendado) > t0 - 3600000) itens.push({ p, quando: p.agendado });
    else if (quandoPublicou(p) && ag.diaBR(quandoPublicou(p)) >= ag.diaBR(agora.toISOString())) itens.push({ p, quando: quandoPublicou(p) });
  }
  itens.sort((a, b) => String(a.quando).localeCompare(String(b.quando)));
  const ultimo = itens.length ? Date.parse(itens[itens.length - 1].quando) : 0;
  const nDias = Math.min(ag.MAX_DIAS, Math.max(diasMin, Math.ceil((ultimo - t0) / 86400000) + 1));
  const l = [ROTULO_AGENDA + ' — atualizada às ' + c.horaBR(agora), ''];
  let vazios = 0;
  for (let i = 0; i < nDias; i++) {
    const dia = new Date(t0 + i * 86400000).toISOString();
    const doDia = itens.filter(x => ag.diaBR(x.quando) === ag.diaBR(dia));
    if (!doDia.length) { vazios++; l.push(ag.diaCurtoBR(dia) + ' · (vazio)'); continue; }
    for (const x of doDia) {
      l.push(ag.diaCurtoBR(x.quando) + ' ' + ag.horaCurtaBR(x.quando) + ' · ' + x.p.id + ' · ' + String((x.p.roteiro || {}).titulo || '').slice(0, 45));
      l.push('   ' + statusRedes(x.p, cfg));
    }
  }
  const prontos = pautas.filter(p => !motivoNaoPublica(p) && !p.agendado).sort((a, b) => a.id.localeCompare(b.id));
  const esperando = pautas.filter(p => p.status === 'aprovada' || p.status === 'com_video').length;
  l.push('');
  if (vazios) l.push('🕳️ ' + vazios + ' dia(s) vazio(s) nos próximos ' + nDias + '.');
  l.push('📦 Prontos sem data: ' + prontos.length + (prontos.length ? ' (' + prontos.map(p => p.id).join(', ') + ')' : '') +
    ' · ⏳ Esperando vídeo ou sua aprovação: ' + esperando);
  if (prontos.length) l.push('Toque em 🗓️ para pôr um vídeo pronto no próximo dia livre, às 12h ou às 19h.');
  const teclado = [];
  for (const p of prontos.slice(0, 6))
    teclado.push([{ text: '🗓️ ' + p.id + ' · 12h', callback_data: 'a4|' + p.id }, { text: '🗓️ ' + p.id + ' · 19h', callback_data: 'a5|' + p.id }]);
  for (const x of itens.filter(x => x.p.agendado).slice(0, 6))
    teclado.push([{ text: '🕗 mudar ' + x.p.id + ' (' + ag.diaCurtoBR(x.quando) + ' ' + ag.horaCurtaBR(x.quando) + ')', callback_data: 'am|' + x.p.id }]);
  teclado.push([{ text: '🔄 Atualizar', callback_data: 'agenda' }]);
  return { texto: l.join('\n'), teclado: { inline_keyboard: teclado } };
}
const ehMensagemDaAgenda = msg => String((msg && msg.text) || '').startsWith(ROTULO_AGENDA);
async function atualizarAgenda(msgId, cfg) {
  const a = montarAgenda(todasPautas(), cfg);
  try {
    await c.chamarTelegram('editMessageText', { chat_id: c.segredo('TELEGRAM_CHAT_ID'), message_id: msgId, text: a.texto.slice(0, 4000),
      reply_markup: a.teclado, link_preview_options: { is_disabled: true } });
  } catch (e) { if (!/not modified/i.test(e.message)) await c.telegram(a.texto, a.teclado); }
}

const AJUDA = ['🤖 Comandos do Robô Sabia Não?',
  '/tema <assunto> — sugere um tema para as próximas pautas (ex.: /tema por que o mar é salgado)',
  '/guardadas — mostra as pautas guardadas, com os botões de novo',
  '/fila — quantas pautas estão aprovadas, guardadas e esperando',
  '/agenda — o que sai nos próximos dias (Instagram, Facebook e Buffer), dias vazios e botões para agendar',
  '/ajuda — esta lista',
  '',
  'Para ajustar um roteiro com suas palavras: responda a mensagem da pauta.',
  'Para trocar uma imagem do vídeo: responda a mensagem do vídeo com "cena 2: o que você quer ver".',
  'Os cliques chegam na hora pela recepção da Cloudflare (sem ela, o robô lê de 3 em 3 horas).'].join('\n');

// ------------------------------------------------------------------ Telegram
async function botoesNaMensagem(msgId, botoes) {
  if (!msgId) return;
  try { await c.chamarTelegram('editMessageReplyMarkup', { chat_id: c.segredo('TELEGRAM_CHAT_ID'), message_id: msgId, reply_markup: botoes }); }
  catch (e) { if (!/not modified/i.test(e.message)) c.log('não consegui trocar os botões:', e.message); }
}
async function responderClique(cbId, texto) {
  // clique antigo (mais de algumas horas) não aceita resposta: tudo bem, a mensagem nova avisa
  try { await c.chamarTelegram('answerCallbackQuery', { callback_query_id: cbId, text: String(texto || '').slice(0, 190) }); } catch (e) { /* ignora */ }
}

// Reescreve o roteiro (novo gancho, mais curto, instrução livre ou outro formato) e manda a versão nova.
// formato: o formato pedido no 🔄 Trocar formato; sem ele, o roteiro continua no formato que já tinha.
async function reescrever(cfg, pauta, instrucao, formato) {
  const { escrever, revisar, formatarPauta, alertasDoRoteiro } = require('./pautas');
  const novo = await escrever(cfg, pauta.ideia, pauta.checagem,
    'ROTEIRO ATUAL (JSON):\n' + JSON.stringify(pauta.roteiro) + '\n\nPEDIDO DE AJUSTE DO DONO DO CANAL: ' + instrucao +
    '\nMantenha todas as regras (só o fato checado, números por extenso na fala).', [formato || (pauta.roteiro && pauta.roteiro.formato) || 'fato']);
  novo.descricao_final = r.montarDescricao(novo.descricao, r.fontesUsadas(pauta.checagem, pauta.fontes), novo.hashtags);
  pauta.roteiro = novo;
  pauta.versao = (pauta.versao || 1) + 1;
  pauta.duracao_estimada = r.estimarDuracao(novo);
  pauta.alertas = alertasDoRoteiro(novo, pauta.fontes, cfg).concat(await revisar(cfg, novo, pauta.checagem));
  (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'ajuste: ' + instrucao.slice(0, 120) });
  await botoesNaMensagem(pauta.telegram_msg, SEM_BOTOES);   // a versão antiga perde os botões
  const ids = await c.telegram('✏️ VERSÃO ' + pauta.versao + '\n' + formatarPauta(pauta, 1, 1), BOTOES(pauta.id));
  pauta.mensagens = (pauta.mensagens || []).concat(pauta.telegram_msg ? [pauta.telegram_msg] : [], ids);
  pauta.telegram_msg = ids[ids.length - 1];
  salvarPauta(pauta);
}

// ------------------------------------------------------------------ publicar (Instagram + Facebook)
// Baixa o MP4 guardado (artefato do GitHub, ou a cópia do Telegram) e publica nas duas redes.
// Uma falha no Facebook nunca desfaz o Instagram; cada rede que deu certo fica gravada na pauta e não repete.
async function publicarPauta(pauta, agendada) {
  const meta = require('./meta');
  const { buscarVideo } = require('./lote');
  pauta.redes = pauta.redes || {};
  const erros = [];
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'publicar-'));
  try {
    const arquivo = (await buscarVideo(pauta, path.join(pasta, pauta.id + '.mp4'))).arquivo;
    const legenda = meta.legendaDaPauta(pauta);
    for (const [rede, publicar] of [['instagram', meta.publicarInstagram], ['facebook', meta.publicarFacebook]]) {
      if (pauta.redes[rede]) continue;
      try {
        pauta.redes[rede] = await publicar(arquivo, legenda);
        (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'publicado no ' + rede });
        salvarPauta(pauta);
        c.acrescentarJsonl(c.ARQ.videos, { video_id: pauta.id, data: new Date().toISOString(), status: 'publicado', rede,
          url: pauta.redes[rede].permalink || '', agendada: !!agendada, titulo: pauta.roteiro.titulo });
      } catch (e) { erros.push(rede + ': ' + e.message.slice(0, 300)); }
    }
  } catch (e) { erros.push('vídeo: ' + e.message.slice(0, 300)); }
  finally { fs.rmSync(pasta, { recursive: true, force: true }); }

  const links = ['instagram', 'facebook'].filter(x => pauta.redes[x]).map(x => (x === 'instagram' ? '📸 ' : '📘 ') + (pauta.redes[x].permalink || 'publicado'));
  if (!erros.length) {
    delete pauta.agendado; delete pauta.falhas_publicacao;
    salvarPauta(pauta);
    await c.telegram('🚀 ' + pauta.id + ' no ar' + (agendada ? ' (agendada)' : '') + '!\n' + links.join('\n'));
    return;
  }
  // deu erro: agendada tenta de novo em 20 min (até 3 vezes); "publicar agora" devolve os botões
  const falhas = (pauta.falhas_publicacao || 0) + 1;
  const desiste = !agendada || falhas >= 3;
  if (agendada && !desiste) pauta.agendado = new Date(Date.now() + 20 * 60000).toISOString();
  else delete pauta.agendado;
  pauta.falhas_publicacao = desiste ? 0 : falhas;
  salvarPauta(pauta);
  if (agendada) await avisarAgenda(pauta.id, pauta.agendado || null);
  await c.telegram('⚠️ ' + pauta.id + ': a publicação não completou.\n' + erros.join('\n') + (links.length ? '\nJá no ar: ' + links.join(' · ') : '') +
    (agendada && !desiste ? '\n\n🔁 Tento de novo em 20 minutos (tentativa ' + falhas + ' de 3).' : '\n\nA pauta continua pronta: toque em 📤 para tentar de novo.'),
  PRONTA(pauta.id));
}

// Pacote do Buffer: texto + MP4 original (documento, sem recompressão) + botão "✅ Agendado no Buffer".
// Se já está no Buffer e o horário mudou, só avisa para ajustar lá.
async function pacoteBuffer(pauta, quandoIso) {
  const cfg = c.lerConfig();
  const b = require('./buffer');
  const auto = process.env.BUFFER_API_KEY ? b.redesAutomaticas(cfg) : [];
  const manuais = (cfg.buffer_manual || []).filter(r => !auto.some(a => a.servico === r));
  if (auto.length) {
    try { await bufferAutomatico(pauta, quandoIso, auto); }
    catch (e) {
      // o automático falhou: não deixa o vídeo sem TikTok — manda o pacote manual dessas redes
      await c.telegram('⚠️ ' + pauta.id + ': não consegui agendar sozinho no Buffer (' + e.message.slice(0, 200) + '). Segue o pacote para agendar à mão.');
      auto.forEach(a => manuais.includes(a.servico) || manuais.push(a.servico));
    }
  }
  if (manuais.length) await pacoteManual(pauta, quandoIso, manuais);
}

// Agenda sozinho pelo Buffer (API): guarda o vídeo na Cloudflare (link público) e cria um post por rede.
// Horário mudou: apaga o post antigo no Buffer e cria outro. quandoIso = null → publica agora.
async function bufferAutomatico(pauta, quandoIso, auto) {
  const b = require('./buffer');
  pauta.buffer_auto = pauta.buffer_auto || {};
  const pendentes = [];
  for (const a of auto) {
    const atual = pauta.buffer_auto[a.servico];
    if (atual && quandoIso && atual.quando === quandoIso) continue;              // já está agendado nesse horário
    if (atual && atual.id) { try { await b.apagarPost(atual.id); } catch (e) { c.log('não apaguei o post antigo ' + atual.id + ': ' + e.message); } }
    delete pauta.buffer_auto[a.servico];
    pendentes.push(a);
  }
  if (!pendentes.length) return;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'buffer-'));
  try {
    const { buscarVideo } = require('./lote');
    const arq = (await buscarVideo(pauta, path.join(pasta, pauta.id + '.mp4'))).arquivo;
    const url = await b.linkPublico(arq, pauta.id + '-v' + ((pauta.video && pauta.video.versao) || 1) + '.mp4');
    const lista = await b.canais();
    const feitos = [];
    for (const a of pendentes) {
      const ch = lista.find(x => x.service === a.servico && x.name === a.nome);
      if (!ch) throw new Error('não achei no Buffer a conta ' + a.servico + ' "' + a.nome + '" (confira buffer_auto no config.yml e o Teste do Buffer)');
      const post = await b.criarPost({ canalId: ch.id, servico: a.servico, texto: require('./meta').legendaDaPauta(pauta),
        titulo: pauta.roteiro.titulo, videoUrl: url, quando: quandoIso });
      pauta.buffer_auto[a.servico] = { id: post.id, quando: quandoIso, conta: a.nome, criado_em: new Date().toISOString() };
      (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: a.servico + ' agendado pelo Buffer' });
      c.acrescentarJsonl(c.ARQ.videos, { video_id: pauta.id, data: new Date().toISOString(), status: quandoIso ? 'agendado' : 'publicando',
        via: 'buffer_api', rede: a.servico, publica_em: quandoIso, titulo: pauta.roteiro.titulo });
      feitos.push(a.servico);
    }
    salvarPauta(pauta);
    const redes = feitos.map(r => r === 'tiktok' ? 'TikTok' : r === 'youtube' ? 'YouTube' : r).join(' e ');
    await c.telegram('📲 ' + pauta.id + ': ' + redes + (quandoIso ? ' agendado pelo Buffer para ' + ag.diaHoraBR(quandoIso) : ' publicando agora pelo Buffer') +
      ', com a marcação de conteúdo feito com IA.');
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
}

// Cancelou o agendamento: apaga os posts automáticos no Buffer
async function cancelarBufferAuto(pauta) {
  const b = require('./buffer');
  const redes = Object.keys(pauta.buffer_auto || {});
  for (const r of redes) {
    try { await b.apagarPost(pauta.buffer_auto[r].id); delete pauta.buffer_auto[r]; }
    catch (e) { await c.telegram('⚠️ Não consegui cancelar o ' + r + ' de ' + pauta.id + ' no Buffer (' + e.message.slice(0, 120) + '). Apague à mão no Buffer.'); }
  }
  if (redes.length) { salvarPauta(pauta); await c.telegram('✖️ ' + pauta.id + ': cancelado também no Buffer (' + redes.join(', ') + ').'); }
}

// Pacote manual: texto + MP4 original (documento, sem recompressão) + botão "✅ Agendado no Buffer".
// Se já está no Buffer e o horário mudou, só avisa para ajustar lá.
async function pacoteManual(pauta, quandoIso, redes) {
  if (pauta.buffer) {
    if (quandoIso && quandoIso !== pauta.buffer.publica_em)
      await c.telegram('📲 ' + pauta.id + ' já está no Buffer para ' + ag.diaHoraBR(pauta.buffer.publica_em) + '. Mude lá para ' + ag.diaHoraBR(quandoIso) + ', para as redes saírem juntas.');
    return;
  }
  await c.telegram(textoBuffer(pauta, quandoIso, redes));
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'buffer-'));
  try {
    const { buscarVideo } = require('./lote');
    const arq = (await buscarVideo(pauta, path.join(pasta, pauta.id + '.mp4'))).arquivo;
    await c.telegramArquivo('sendDocument', { caption: '🎬 ' + pauta.id + ' — vídeo original para o Buffer', reply_markup: BUFFER(pauta.id) }, { document: arq });
  } catch (e) {
    await c.telegram('⚠️ Não consegui mandar o arquivo de ' + pauta.id + ' (' + e.message.slice(0, 150) + '). Use o vídeo da mensagem de aprovação e depois toque aqui:', BUFFER(pauta.id));
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
}

// agendadas cujo horário chegou (roda em toda rodada; o despertador do Worker chama na hora certa)
async function agendadasVencidas() {
  const agora = Date.now();
  for (const p of todasPautas()) {
    if (p.agendado && Date.parse(p.agendado) <= agora + 60000 && !motivoNaoPublica(p)) {
      c.log('agendamento vencido: ' + p.id + ' (' + p.agendado + ') — publicando');
      try { await publicarPauta(p, true); } catch (e) { await c.avisarErro('publicar ' + p.id, e); process.exitCode = 1; }
    }
  }
}

// a produção está rodando ou na fila do GitHub? (para não pedir de novo à toa)
async function producaoRodando() {
  const repo = process.env.GITHUB_REPOSITORY, token = process.env.GITHUB_TOKEN;
  if (!repo || !token) return false;
  try {
    const resp = await c.buscar('https://api.github.com/repos/' + repo + '/actions/workflows/producao.yml/runs?per_page=5',
      { headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' } }, 30000);
    const j = await resp.json();
    return (j.workflow_runs || []).some(x => x.status !== 'completed');
  } catch (e) { return false; }
}

// rótulos dos botões de horário: próximo horário do canal e próximo dia livre às 12h e às 19h
function rotulosAgenda(cfg, todas, id, agora = new Date()) {
  const livre = ag.proximoLivre(cfg, ocupados(todas, id), agora);
  const d12 = ag.proximoDiaLivre(12, diasOcupados(todas, id), agora), d19 = ag.proximoDiaLivre(19, diasOcupados(todas, id), agora);
  return { livre: livre && ag.diaHoraBR(livre) + ' (horário do canal)', dia12: d12 && ag.diaCurtoBR(d12), dia19: d19 && ag.diaCurtoBR(d19) };
}

// "🕗 horário para S…": resposta escrita com o dia e a hora
function lerHorarioEscrito(m) {
  const alvo = m && m.reply_to_message;
  if (!alvo || !/🕗 horário para/.test(String(alvo.text || ''))) return null;
  const id = (String(alvo.text).match(/S\d{6}-\d+/) || [])[0];
  const texto = String(m.text || '').trim();
  return id && texto ? { id, texto: texto.slice(0, 80) } : null;
}
const pedirHorario = (id, erro) => c.telegram('🕗 horário para ' + id + '\n\n' + (erro ? '⚠️ ' + erro + '\n\n' : '') +
  'Responda ESTA mensagem com o dia e a hora. Exemplos: "19h", "amanhã 12h", "sex 18h30", "22/11 9h".',
{ force_reply: true, input_field_placeholder: 'quando publicar ' + id });

// ------------------------------------------------------------------ principal
async function principal() {
  const cfg = c.lerConfig();
  const meuChat = String(c.segredo('TELEGRAM_CHAT_ID'));
  // Lê TUDO o que ainda não foi confirmado e só confirma (apaga) DEPOIS de salvar no repositório (passo --confirmar).
  // Com a recepção da Cloudflare, a fila fica lá; sem ela, no próprio Telegram.
  // Antes o robô pedia "a partir do offset X": quando o Telegram recomeçou a numeração abaixo de X (20/11/2026,
  // como no Jararaca em 16/11), cada leitura apagava os cliques novos sem ler. Por isso: sem offset na leitura.
  const updates = WORKER ? (await worker('/fila')).result || []
    : await c.chamarTelegram('getUpdates', { timeout: 0, allowed_updates: ['callback_query', 'message'] }) || [];
  c.log(updates.length + ' novidade(s) ' + (WORKER ? 'na recepção da Cloudflare' : 'no Telegram'));
  if (!updates.length) await diagnosticoFilaVazia();
  let ultimo = -1;
  let produzir = false;   // a produção é chamada UMA vez no fim (várias chamadas seguidas o GitHub cancela)

  for (const u of updates) {
    ultimo = Math.max(ultimo, u.update_id);
    // anota até onde já leu (a confirmação de verdade só acontece depois de salvar no repositório)
    c.salvarJson(ARQ_CONFIRMAR, { ate: ultimo });
    c.salvarJson(c.ARQ.offset, { ultimo_lido: ultimo, atualizado: new Date().toISOString() });   // só registro
    try {
      // --- clique em botão
      if (u.callback_query) {
        const q = u.callback_query;
        if (String(q.from && q.from.id) !== meuChat && String(q.message && q.message.chat.id) !== meuChat) continue;  // só você manda no robô
        const daAgenda = ehMensagemDaAgenda(q.message);
        if (q.data === 'agenda') { await responderClique(q.id, 'atualizando'); await atualizarAgenda(q.message && q.message.message_id, cfg); continue; }
        const cb = lerCallback(q.data);
        if (!cb) { await responderClique(q.id, 'botão antigo ou inválido'); continue; }
        const pauta = lerPauta(cb.id);
        const todas = todasPautas();
        const res = aplicarAcao(pauta, cb.acao, c.horaBR(), new Date().toISOString(),
          { cfg, ocupados: ocupados(todas, cb.id), dias: diasOcupados(todas, cb.id) });
        await responderClique(q.id, res.aviso || 'ok');
        // com a recepção, o balãozinho já foi o "⏳ recebido": um aviso sem mais nada vira mensagem
        if (WORKER && res.aviso && !res.botoes && !res.mensagem && !res.publicar && !res.pedirHorario && !res.reescrever)
          await c.telegram('ℹ️ ' + cb.id + ': ' + res.aviso);
        if (res.salvar) salvarPauta(pauta);
        for (const reg of res.registros || []) c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
        if ('agenda' in res) await avisarAgenda(cb.id, res.agenda);
        if ('agenda' in res && res.agenda === null && pauta && pauta.buffer_auto) await cancelarBufferAuto(pauta);
        const alvo = q.message && q.message.message_id;
        const teclado = tipo => tipo === 'principal' ? BOTOES(cb.id) : tipo === 'submenu' ? SUBMENU(cb.id) : tipo === 'pronta' ? PRONTA(cb.id)
          : tipo === 'formatos' && pauta ? MENU_FORMATOS(pauta)
          : tipo === 'agenda' ? AGENDA(cb.id, rotulosAgenda(cfg, todas, cb.id)) : SEM_BOTOES;
        // clique vindo da /agenda: os botões dela não mudam; no fim a própria agenda é redesenhada
        if (res.botoes && !daAgenda) await botoesNaMensagem(alvo, teclado(res.botoes));
        if (res.mensagem) await c.telegram(res.mensagem + (cb.acao === 'ap' ? '\n' + resumoFila(todasPautas()) : ''),
          res.botoesMensagem ? teclado(res.botoesMensagem) : undefined);
        if (res.produzir) produzir = true;
        if (res.pedirHorario) await pedirHorario(cb.id);
        if (res.publicar) await publicarPauta(pauta, false);
        if ((res.agenda || res.publicar) && pauta) await pacoteBuffer(pauta, res.agenda || null);
        if (res.lote) {
          for (const p2 of todasPautas()) {
            if (p2.publicacao && p2.publicacao.lote === res.lote && p2.status === 'no_lote') {
              p2.status = 'agendada';
              p2.publicacao.agendado_em = new Date().toISOString();
              (p2.historico = p2.historico || []).push({ ts: p2.publicacao.agendado_em, acao: 'agendada no Buffer (YouTube e TikTok)' });
              salvarPauta(p2);
              for (const rede of ['youtube', 'tiktok'])
                c.acrescentarJsonl(c.ARQ.videos, { video_id: p2.id, data: p2.publicacao.agendado_em, status: 'agendado', via: 'buffer',
                  rede, publica_em: p2.publicacao.data + ' ' + p2.publicacao.hora, titulo: p2.roteiro.titulo });
            }
          }
        }
        if (res.reescrever) await reescrever(cfg, pauta, res.reescrever, res.formato);
        if (daAgenda && res.salvar) await atualizarAgenda(alvo, cfg);
        continue;
      }
      // --- mensagem de texto
      const m = u.message;
      if (!m || String(m.chat && m.chat.id) !== meuChat || !m.text) continue;
      const hor = lerHorarioEscrito(m);
      const cmd = lerComando(m.text);
      if (hor) {
        const pauta = lerPauta(hor.id);
        const motivo = pauta ? motivoNaoPublica(pauta) : 'não achei a pauta';
        if (motivo) { await c.telegram('⚠️ ' + hor.id + ': ' + motivo + '.'); continue; }
        const h = ag.interpretarHorario(hor.texto);
        if (h.erro) { await pedirHorario(hor.id, '"' + hor.texto + '": ' + h.erro); continue; }
        const res = agendar(pauta, h.iso, new Date().toISOString());
        salvarPauta(pauta);
        await avisarAgenda(pauta.id, pauta.agendado);
        await c.telegram(res.mensagem, PRONTA(pauta.id));
        await pacoteBuffer(pauta, pauta.agendado);
      } else if (cmd && cmd.comando === 'tema') {
        if (!cmd.resto) { await c.telegram('Escreva o assunto depois do comando. Ex.: /tema por que o mar é salgado'); continue; }
        c.acrescentarJsonl(c.ARQ.temas, { data: new Date().toISOString(), tema: cmd.resto.slice(0, 200), origem: 'você', status: 'sugerida' });
        await c.telegram('📝 Anotado: "' + cmd.resto.slice(0, 200) + '". Entra nas ideias da próxima rodada de pautas (6h07).');
      } else if (cmd && cmd.comando === 'guardadas') {
        const g = todasPautas().filter(p => p.status === 'guardada');
        if (!g.length) await c.telegram('💾 Nenhuma pauta guardada.');
        for (const p of g) {
          const ids = await c.telegram('💾 ' + p.id + ' · ' + p.categoria + '\n' + p.checagem.fato_corrigido + '\n(~' + p.duracao_estimada + ' s · título: ' + p.roteiro.titulo + ')', BOTOES(p.id));
          p.mensagens = (p.mensagens || []).concat(ids); salvarPauta(p);
        }
      } else if (cmd && cmd.comando === 'fila') {
        await c.telegram(resumoFila(todasPautas()));
      } else if (cmd && cmd.comando === 'agenda') {
        const a = montarAgenda(todasPautas(), cfg);
        await c.telegram(a.texto, a.teclado);
      } else if (m.reply_to_message) {
        const pauta = pautaDaMensagem(todasPautas(), m.reply_to_message.message_id);
        if (!pauta) await c.telegram('Não achei a pauta dessa mensagem. Responda a mensagem que tem os botões.');
        else if (fechada(pauta)) await c.telegram('A pauta ' + pauta.id + ' já está ' + pauta.status + '; não dá mais para ajustar.');
        else {
          const img = trocarImagem(pauta, m.text);
          if (img && /trocada/.test(img) && ['aprovada', 'com_video'].includes(pauta.status)) {
            pauta.producao_pedida = new Date().toISOString();
            (pauta.historico = pauta.historico || []).push({ ts: pauta.producao_pedida, acao: 'imagem trocada: ' + img });
            salvarPauta(pauta);
            await c.telegram('🖼️ ' + img + ' Refazendo o vídeo de ' + pauta.id + '.');
            produzir = true;
          } else if (img && /trocada/.test(img)) {
            // pauta ainda não aprovada: só guarda a imagem nova, sem gastar produção
            salvarPauta(pauta);
            await c.telegram('🖼️ ' + img + ' Ela vale quando você aprovar a pauta ' + pauta.id + '.');
          } else if (img) {
            await c.telegram('🖼️ ' + img);
          } else if (pauta.video) {
            await c.telegram('Para trocar uma imagem, escreva assim: "cena 2: um micro-ondas antigo numa bancada".\n' +
              'Para mudar o texto do roteiro, responda a mensagem da PAUTA (não a do vídeo).');
          } else await reescrever(cfg, pauta, m.text.slice(0, 500));
        }
      } else {
        await c.telegram(AJUDA);
      }
    } catch (e) {
      // um erro numa novidade não trava as outras
      await c.avisarErro('cliques — novidade ' + u.update_id, e);
      process.exitCode = 1;
    }
  }

  // publicações agendadas cujo horário chegou
  await agendadasVencidas();

  // pede a produção dos vídeos (ela começa depois que esta leitura salvar tudo no repositório).
  // Rede de segurança: se há pauta esperando vídeo e nenhuma produção rodando (o GitHub cancelou), pede de novo.
  const fila = require('./producao').filaDeProducao(todasPautas());
  if (produzir || (fila.length && !(await producaoRodando()))) {
    if (!produzir) c.log('há ' + fila.length + ' pauta(s) esperando vídeo e nenhuma produção rodando: chamando');
    if (!(await c.dispararWorkflow('producao.yml', {})))
      await c.avisarErro('cliques — chamar a produção', 'não consegui começar a produção do vídeo. Abra a aba Actions, ' +
        'escolha "Produzir vídeo" e clique em "Run workflow" (ele pega todas as pautas aprovadas sem vídeo).');
  }
}

// fila vazia: confere com o Telegram se há cliques parados que a leitura não pegou (e avisa, em vez de calar)
async function diagnosticoFilaVazia() {
  let info = {};
  try { info = await c.chamarTelegram('getWebhookInfo', {}) || {}; } catch (e) { return; }
  let problema = '';
  if (WORKER && !info.url) problema = 'o webhook do Telegram está desligado: os cliques ficam presos. Rode "Instalar a recepção (Cloudflare)" de novo.';
  else if (WORKER && info.url.indexOf(WORKER) !== 0) problema = 'o webhook do Telegram aponta para ' + info.url + ', não para a recepção do Sabia.';
  else if (!WORKER && info.url) problema = 'há um webhook ligado neste bot (' + info.url + '): os cliques vão para lá, não para o robô.';
  else if (!WORKER && info.pending_update_count > 0) problema = 'o Telegram diz ter ' + info.pending_update_count + ' clique(s) parado(s), mas a leitura voltou vazia.';
  c.log('webhook: ' + (info.url || 'nenhum') + ' · pendentes no Telegram: ' + (info.pending_update_count || 0));
  if (problema) { await c.avisarErro('cliques — leitura do Telegram', problema); process.exitCode = 1; }
}

// Passo final do workflow (node robo/cliques.js --confirmar), só DEPOIS de salvar no repositório:
// apaga da fila (Cloudflare ou Telegram) os cliques já processados. Se o salvamento falhou, eles voltam na próxima rodada.
async function confirmar() {
  const { ate } = c.lerJson(ARQ_CONFIRMAR, {}) || {};
  if (!Number.isFinite(ate) || ate < 0) { c.log('nada a confirmar'); return; }
  if (WORKER) await worker('/fila/confirmar', { ate });
  else await c.chamarTelegram('getUpdates', { offset: ate + 1, limit: 1, timeout: 0, allowed_updates: ['callback_query', 'message'] });
  fs.unlinkSync(ARQ_CONFIRMAR);
  c.log('cliques confirmados até ' + ate);
}

if (require.main === module) {
  (process.argv.includes('--confirmar') ? confirmar() : principal())
    .catch(async e => { await c.avisarErro('cliques', e); process.exit(1); });
}
module.exports = { lerCallback, lerComando, aplicarAcao, trocarImagem, registroFato, resumoFila, pautaDaMensagem, lerHorarioEscrito,
  motivoNaoPublica, textoBuffer, montarAgenda, diasOcupados, principal, confirmar, BOTOES, SUBMENU, PRONTA, AGENDA, BUFFER };
