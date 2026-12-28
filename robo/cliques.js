// 👆 Robô Sabia Não? — CLIQUES DO TELEGRAM (Etapa 3)
// Acorda de 2 em 2 horas (7h–23h), lê os botões e mensagens pendentes e atualiza as pautas.
// Botões: ✅ Aprovar · ✏️ Ajustar (novo gancho, mais curto, instrução livre) · 💾 Guardar · 🗑 Descartar
// Comandos: /tema <assunto> · /guardadas · /fila · /ajuda
// Responder a mensagem de uma pauta com um texto = pedir um ajuste livre no roteiro.
// Vídeo aprovado → entra no estoque e a agenda automática publica às 10h/19h; ou 📤 Publicar agora · horários na mão.
// Também aplica as decisões do agente revisor nas pautas sob encomenda (revisor_decidir).
// Com a recepção da Cloudflare instalada (cloudflare/endereco.txt), roda na hora do clique e lê a fila de lá.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const ag = require('./agenda');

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
  [{ text: '💬 Instrução livre', callback_data: 'li|' + id }, { text: '↩️ Voltar', callback_data: 'vo|' + id }],
] });
const SEM_BOTOES = { inline_keyboard: [] };
// vídeo aprovado: publicar agora ou já escolher o horário (como no Jararaca), sem passar por "🕗 Agendar".
// Os dois horários são as edições do canal (config.yml → edicoes: 10h e 19h desde 07/12).
// "10h"/"19h" = hoje (se a hora já passou, vira amanhã). Com agendamento feito, aparece "Cancelar".
// Sem tocar em nada, o vídeo entra sozinho na agenda automática (completarAgenda).
const EDICOES = () => { const e = ag.edicoes(c.lerConfig()); return [ag.horaDe(e[0]), ag.horaDe(e[e.length - 1])]; };
const PRONTA = (id, agendado) => { const [h1, h2] = EDICOES(); return { inline_keyboard: [
  [{ text: '📤 Publicar agora', callback_data: 'pb|' + id }],
  [{ text: '🕙 ' + h1 + 'h', callback_data: 'a1|' + id }, { text: '🕖 ' + h2 + 'h', callback_data: 'a2|' + id }],
  [{ text: '🌅 amanhã ' + h1 + 'h', callback_data: 'a4|' + id }, { text: '🌆 amanhã ' + h2 + 'h', callback_data: 'a5|' + id }],
  [{ text: '⌨️ Outro dia/horário', callback_data: 'ah|' + id }]]
  .concat(agendado ? [[{ text: '✖️ Cancelar agendamento', callback_data: 'a0|' + id }]] : []) }; };
// pacote do Buffer (YouTube e TikTok): confirmar que agendou
const BUFFER = id => ({ inline_keyboard: [[{ text: '✅ Agendado no Buffer', callback_data: 'bf|' + id }]] });
// menu antigo (só para mensagens de antes de 26/11 que ainda têm o botão "🕗 Agendar")
// rotuloLivre: o próximo horário do canal ainda livre (ex.: "qui., 26/11, 19:00")
const AGENDA = (id, rotuloLivre) => ({ inline_keyboard: [
  [{ text: '📅 ' + (rotuloLivre || 'próximo horário do canal'), callback_data: 'a3|' + id }],
  [{ text: '🕙 ' + EDICOES()[0] + 'h', callback_data: 'a1|' + id }, { text: '🕖 ' + EDICOES()[1] + 'h', callback_data: 'a2|' + id }, { text: '⌨️ Outro', callback_data: 'ah|' + id }],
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
function agendar(pauta, iso, agora) {
  pauta.agendado = iso;
  (pauta.historico = pauta.historico || []).push({ ts: agora, acao: 'agendado para ' + iso });
  return { salvar: true, botoes: 'pronta', agenda: iso,
    mensagem: '🕗 ' + pauta.id + ' agendada para ' + ag.diaHoraBR(iso) + ' no Instagram e no Facebook. Publica sozinha nesse horário.\n' +
      'Para mudar: toque em outro horário. Para desistir: ✖️ Cancelar agendamento.' };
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
    '', '📝 TÍTULO' + (redes.includes('youtube') ? ' DO YOUTUBE' : '') + ' (copie):', r.tituloFinal(pauta),
    // uma legenda por rede (YouTube com links completos; TikTok só com o nome dos sites)
    ...[].concat(...redes.map(rd => ['', '📄 LEGENDA DO ' + (rd === 'tiktok' ? 'TIKTOK' : rd === 'youtube' ? 'YOUTUBE' : rd.toUpperCase()) + ' (copie):',
      r.legendaRede(pauta, rd)])),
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
  if (acao === 'a0') {
    if (!pauta.agendado) return { botoes: 'pronta', aviso: 'não havia agendamento' };
    delete pauta.youtube_pendente; delete pauta.agendado; (pauta.historico = pauta.historico || []).push({ ts: agora, acao: 'agendamento cancelado' });
    // você cancelou: a agenda automática não põe este vídeo de volta sozinha (para publicar, escolha um horário)
    pauta.fora_da_agenda = 'você cancelou o agendamento';
    return { salvar: true, botoes: 'pronta', agenda: null, mensagem: '✖️ Agendamento de ' + pauta.id + ' cancelado. ' +
      'Ele sai da agenda automática; para publicar, escolha um horário nos botões.' };
  }
  const [h1, h2] = EDICOES();
  if (acao === 'a1') return agendar(pauta, ag.quandoHora(h1, quando), agora);
  if (acao === 'a2') return agendar(pauta, ag.quandoHora(h2, quando), agora);
  if (acao === 'a4') return agendar(pauta, ag.amanhaHora(h1, quando), agora);
  if (acao === 'a5') return agendar(pauta, ag.amanhaHora(h2, quando), agora);
  if (acao === 'a3') {
    const iso = ag.proximoLivre(ctx.cfg || {}, ctx.ocupados || [], quando);
    return iso ? agendar(pauta, iso, agora) : { aviso: 'não achei horário livre nos próximos 60 dias' };
  }
  return { aviso: 'botão desconhecido' };
}


// ------------------------------------------------------------------ regras puras (testáveis sem internet)
function lerCallback(data) {
  const m = String(data || '').match(/^(ap|aj|gu|de|gc|en|li|vo|va|vr|vd|lt|pb|ag|pv|ah|a0|a1|a2|a3|a4|a5|bf)\|(S\d{6}-\d+)$/);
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
  if (['pb', 'ag', 'pv', 'ah', 'a0', 'a1', 'a2', 'a3', 'a4', 'a5'].includes(acao)) return acaoPublicar(pauta, acao, agora, ctx);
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
        mensagem: '✅ Vídeo de ' + pauta.id + ' aprovado às ' + hora + '.\n\n' +
          '🗓️ Ele entra sozinho na agenda automática (' + ag.edicoes(c.lerConfig()).join(' e ') + ', do mais antigo aprovado para o mais novo). ' +
          'Se quiser outro horário, escolha abaixo (Instagram e Facebook direto; YouTube e TikTok pelo Buffer, no mesmo horário).\n\n' +
          '✍️ LEGENDA DO INSTAGRAM E DO FACEBOOK (vai assim; YouTube e TikTok têm a versão de cada rede):\n' + require('./meta').legendaDaPauta(pauta),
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
// Devolve o aviso para o Telegram, ou null se o texto não for um pedido de imagem.
function trocarImagem(pauta, texto) {
  const m = String(texto || '').match(/^\s*(gancho|cena\s*(\d+))\s*[:\-–]\s*(.+)$/is);
  if (!m) return null;
  const desc = m[3].trim().slice(0, 400);
  if (m[1].toLowerCase().startsWith('gancho')) { pauta.roteiro.gancho_imagem_prompt = desc; return 'Imagem do gancho trocada.'; }
  const i = Number(m[2]) - 1;
  const cenas = pauta.roteiro.cenas || [];
  if (!(i >= 0 && i < cenas.length)) return 'A pauta tem ' + cenas.length + ' cenas; não achei a cena ' + m[2] + '.';
  cenas[i].imagem_prompt = desc;
  return 'Imagem da cena ' + (i + 1) + ' trocada.';
}

// Resumo da fila (comando /fila e mensagem depois de aprovar)
function resumoFila(pautas, agora = new Date(), cfg = c.lerConfig()) {
  const conta = s => pautas.filter(p => p.status === s).length;
  const agendados = pautas.filter(p => p.agendado && Date.parse(p.agendado) > agora.getTime()).sort((a, b) => a.agendado.localeCompare(b.agendado));
  const estoque = pautas.filter(p => ag.noEstoque(p) && !ag.curto(p, cfg));
  const fora = pautas.filter(p => p.status === 'video_aprovado' && p.video && !p.agendado && !ag.jaSaiu(p) &&
    (ag.curto(p, cfg) || (p.fora_da_agenda && !/^curto/.test(p.fora_da_agenda)))).map(p => p.id);
  return '📦 Fila: ' + conta('aprovada') + ' aprovada(s) esperando vídeo · ' + conta('guardada') + ' guardada(s) · ' + conta('aguardando') + ' esperando sua decisão.\n' +
    '🗓️ Agenda: ' + agendados.length + ' agendado(s)' + (agendados.length ? ' (próximo: ' + agendados[0].id + ', ' + ag.diaHoraBR(agendados[0].agendado) + ')' : '') +
    ' · estoque: ' + estoque.length + ' vídeo(s)' + (fora.length ? ' · fora da agenda: ' + fora.join(', ') : '') + '.';
}

const AJUDA = ['🤖 Comandos do Robô Sabia Não?',
  '/pauta <assunto> — o robô faz uma pauta com esse assunto AGORA (ex.: /pauta o coração do polvo)',
  '/tema <assunto> — sugere um tema para as próximas pautas (ex.: /tema por que o mar é salgado)',
  '/guardadas — mostra as pautas guardadas, com os botões de novo',
  '/fila — pautas aprovadas, guardadas e esperando; vídeos agendados e o estoque',
  '/ajuda — esta lista',
  '',
  '🗓️ Publicação: todo dia às 10h e às 19h, sozinha. Os vídeos aprovados formam um estoque e o robô agenda',
  'o próximo horário livre, do mais antigo para o mais novo (até 4 agendados por vez). Vídeo mais curto que o',
  'mínimo do config.yml fica de fora. Os botões de horário do vídeo continuam valendo para escolher na mão.',
  '🤖 Editor: com "revisor: sozinho" no config.yml, o robô aprova ou descarta pautas e vídeos sem você.',
  '',
  'Para ajustar um roteiro com suas palavras: responda a mensagem da pauta.',
  'Os cliques chegam na hora (recepção da Cloudflare); a rodada de segurança roda de 3 em 3 horas.'].join('\n');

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

// Reescreve o roteiro (novo gancho, mais curto ou instrução livre) e manda a versão nova
async function reescrever(cfg, pauta, instrucao) {
  const { refazerRoteiro, formatarPauta } = require('./pautas');
  await refazerRoteiro(cfg, pauta, instrucao);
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
      } catch (e) {
        c.log(rede + ' falhou: ' + e.message);
        erros.push(rede + ': ' + e.message.slice(0, 300));
      }
    }
    // Plano B (10/12, S261126-3): o envio do arquivo ao Instagram falhou 3 vezes ("Request processing failed")
    // e o Facebook aceitou o mesmo vídeo. Então o Instagram busca o vídeo pelo link do Reel que já está no Facebook.
    if (!pauta.redes.instagram && pauta.redes.facebook && pauta.redes.facebook.id) {
      try {
        const url = await meta.linkDoVideoFacebook(pauta.redes.facebook.id);
        pauta.redes.instagram = await meta.publicarInstagramPorLink(url, legenda);
        (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'publicado no instagram (pelo link do Facebook)' });
        salvarPauta(pauta);
        c.acrescentarJsonl(c.ARQ.videos, { video_id: pauta.id, data: new Date().toISOString(), status: 'publicado', rede: 'instagram',
          url: pauta.redes.instagram.permalink || '', agendada: !!agendada, titulo: pauta.roteiro.titulo });
        erros.splice(0, erros.length, ...erros.filter(x => !x.startsWith('instagram:')));
      } catch (e) {
        c.log('instagram pelo link do Facebook falhou: ' + e.message);
        erros.push('instagram (plano B, pelo link do Facebook): ' + e.message.slice(0, 200));
      }
    }
  } catch (e) { erros.push('vídeo: ' + e.message.slice(0, 300)); }
  finally { fs.rmSync(pasta, { recursive: true, force: true }); }

  const links = ['instagram', 'facebook'].filter(x => pauta.redes[x]).map(x => (x === 'instagram' ? '📸 ' : '📘 ') + (pauta.redes[x].permalink || 'publicado'));
  if (!erros.length) {
    // deu tudo certo: sem mensagem (o "🚀 no ar" saiu em 07/12, a pedido do Igor). Só falha vira aviso.
    delete pauta.agendado; delete pauta.falhas_publicacao;
    salvarPauta(pauta);
    c.log(pauta.id + ' no ar: ' + links.join(' '));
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
  PRONTA(pauta.id, pauta.agendado));
}

// Pacote do Buffer: texto + MP4 original (documento, sem recompressão) + botão "✅ Agendado no Buffer".
// Se já está no Buffer e o horário mudou, só avisa para ajustar lá.
// silencioso: deu certo, não manda mensagem (agenda automática); falha sempre avisa.
async function pacoteBuffer(pauta, quandoIso, silencioso = false) {
  const cfg = c.lerConfig();
  const b = require('./buffer');
  let auto = process.env.BUFFER_API_KEY ? b.redesAutomaticas(cfg) : [];
  // 28/12/2026: YouTube pela API oficial primeiro (o Buffer grátis só aceita 1 vídeo por dia lá); o Buffer fica de reserva
  if (cfg.youtube_direto && !youtubeDireto(cfg)) c.log('YouTube direto ligado, mas faltam os 3 segredos (docs/youtube-automatico.md): o YouTube vai pelo Buffer');
  if (youtubeDireto(cfg) && await marcarYoutube(pauta, quandoIso, b.apagarPost)) { salvarPauta(pauta); auto = auto.filter(a => a.servico !== 'youtube'); }
  const manuais = (cfg.buffer_manual || []).filter(r => !auto.some(a => a.servico === r));
  if (auto.length) {
    try {
      // uma rede recusada (ex.: o Buffer só aceita 1 vídeo por dia no YouTube) não derruba mais a outra
      const recusadas = await bufferAutomatico(pauta, quandoIso, auto, silencioso);
      if (recusadas.length) {
        await c.telegram('⚠️ ' + pauta.id + ': o Buffer recusou ' + recusadas.map(x => x.servico + ' (' + x.motivo.slice(0, 200) + ')').join(' e ') + '. Segue o pacote para subir à mão.');
        recusadas.forEach(x => manuais.includes(x.servico) || manuais.push(x.servico));
      }
    }
    catch (e) {
      // o automático falhou: não deixa o vídeo sem TikTok — manda o pacote manual dessas redes
      await c.telegram('⚠️ ' + pauta.id + ': o Buffer (YouTube/TikTok) falhou (' + e.message.slice(0, 200) + '). Segue o pacote para agendar à mão.');
      auto.forEach(a => manuais.includes(a.servico) || manuais.push(a.servico));
    }
  }
  if (manuais.length) await pacoteManual(pauta, quandoIso, manuais);
}

// o post do Buffer já foi publicado? (pura, testável) Publicar agora (quando = null) ou horário que já passou.
function jaSaiuNoBuffer(atual, agora = Date.now()) {
  if (!atual || !atual.id) return false;
  if (!atual.quando) return true;
  return Date.parse(atual.quando) <= agora;
}

// Agenda sozinho pelo Buffer (API): guarda o vídeo na Cloudflare (link público) e cria um post por rede.
// Horário mudou: apaga o post antigo no Buffer e cria outro. quandoIso = null → publica agora.
// Devolve as redes que o Buffer recusou: [{ servico, motivo }]. m = peças trocáveis no teste.
async function bufferAutomatico(pauta, quandoIso, auto, silencioso = false, m = {}) {
  const b = m.buffer || require('./buffer'), recusadas = [];
  pauta.buffer_auto = pauta.buffer_auto || {};
  const pendentes = [];
  for (const a of auto) {
    const atual = pauta.buffer_auto[a.servico];
    if (atual && quandoIso && atual.quando === quandoIso) continue;              // já está agendado nesse horário
    // já saiu pelo Buffer (horário passou ou foi "agora"): não apaga nem manda de novo (10/12: o 📤 do S261126-3
    // reenviou TikTok e YouTube que já tinham ido ao ar em 09/12 19h → vídeo repetido nas duas redes)
    if (jaSaiuNoBuffer(atual)) { c.log(a.servico + ': já saiu pelo Buffer em ' + (atual.quando || atual.criado_em) + ', não repete'); continue; }
    if (atual && atual.id) { try { await b.apagarPost(atual.id); } catch (e) { c.log('não apaguei o post antigo ' + atual.id + ': ' + e.message); } }
    delete pauta.buffer_auto[a.servico];
    pendentes.push(a);
  }
  if (!pendentes.length) return recusadas;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'buffer-'));
  try {
    const buscarVideo = m.buscarVideo || require('./lote').buscarVideo;
    const arq = (await buscarVideo(pauta, path.join(pasta, pauta.id + '.mp4'))).arquivo;
    const url = await b.linkPublico(arq, pauta.id + '-v' + ((pauta.video && pauta.video.versao) || 1) + '.mp4');
    const lista = await b.canais();
    const feitos = [];
    for (const a of pendentes) {
      const ch = lista.find(x => x.service === a.servico && x.name === a.nome);
      if (!ch) throw new Error('não achei no Buffer a conta ' + a.servico + ' "' + a.nome + '" (confira buffer_auto no config.yml e o Teste do Buffer)');
      let post;
      try { post = await b.criarPost({ canalId: ch.id, servico: a.servico, texto: r.legendaRede(pauta, a.servico),
        titulo: r.tituloFinal(pauta), videoUrl: url, quando: quandoIso, categoria: c.lerConfig().youtube_categoria }); }
      catch (e) { c.log('Buffer recusou ' + a.servico + ' de ' + pauta.id + ': ' + e.message); recusadas.push({ servico: a.servico, motivo: e.message }); continue; }
      pauta.buffer_auto[a.servico] = { id: post.id, quando: quandoIso, conta: a.nome, criado_em: new Date().toISOString() };
      (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: a.servico + ' agendado pelo Buffer' });
      c.acrescentarJsonl(c.ARQ.videos, { video_id: pauta.id, data: new Date().toISOString(), status: quandoIso ? 'agendado' : 'publicando',
        via: 'buffer_api', rede: a.servico, publica_em: quandoIso, titulo: pauta.roteiro.titulo });
      feitos.push(a.servico);
    }
    (m.salvar || salvarPauta)(pauta);
    const redes = feitos.map(r => r === 'tiktok' ? 'TikTok' : r === 'youtube' ? 'YouTube' : r).join(' e ');
    if (!silencioso && feitos.length) await (m.avisar || c.telegram)('📲 ' + pauta.id + ': ' + redes + (quandoIso ? ' agendado pelo Buffer para ' + ag.diaHoraBR(quandoIso) : ' publicando agora pelo Buffer') +
      ', com a marcação de conteúdo feito com IA.');
    return recusadas;
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
}

// ------------------------------------------------------------------ YouTube direto (28/12/2026, veio do E Você?)
// O Buffer grátis passou a aceitar só 1 vídeo por dia no YouTube. Com config.yml → youtube_direto e os 3 segredos
// (docs/youtube-automatico.md), o vídeo curto sobe pela API oficial, como o vídeo longo de domingo.
// O Google não aceita mais agendar por aqui (vídeo de app não auditado não pode ficar privado até a hora), então a pauta
// ganha a marca "youtube_pendente" com o horário, e a rodada dos cliques que passa depois dele envia.
const youtubeDireto = cfg => !!cfg.youtube_direto && require('./youtube_envio').configurado();
// → true: o YouTube desta pauta não vai pelo Buffer · false: já está no Buffer nesse horário (deixa lá)
async function marcarYoutube(pauta, quandoIso, apagar) {
  const y = (pauta.buffer_auto || {}).youtube;
  if (y && (y.quando === null || (quandoIso && y.quando === quandoIso))) return false;
  // só troca o Buffer pelo envio direto se o post antigo saiu mesmo de lá: na dúvida, o YouTube fica com o Buffer (não duplica)
  if (y) { try { await apagar(y.id); } catch (e) { c.log('não apaguei o post antigo do YouTube (' + e.message + '): segue no Buffer'); return false; } delete pauta.buffer_auto.youtube; }
  if (!(pauta.redes || {}).youtube) pauta.youtube_pendente = { quando: quandoIso || new Date().toISOString() };
  return true;
}
// Erros da API que não passam tentando de novo: token revogado, canal errado, cota ou limite de envios do dia
const semJeitoNaApi = msg => /invalid_grant|unauthorized|canal|quota|limit|forbidden|\b40[13]\b/i.test(String(msg || ''));
const TENTATIVAS_API = 3;
// Reserva: o YouTube desta pauta vai pelo Buffer, publicando agora. → { ok, motivo }
async function youtubePeloBuffer(p, cfg, m = {}) {
  if (!process.env.BUFFER_API_KEY && !m.buffer) return { ok: false, motivo: 'sem a chave do Buffer' };
  const auto = require('./buffer').redesAutomaticas(cfg).filter(a => a.servico === 'youtube');
  if (!auto.length) return { ok: false, motivo: 'o YouTube não está em buffer_auto no config.yml' };
  try {
    const recusadas = await bufferAutomatico(p, null, auto, true, m);
    if (recusadas.length) return { ok: false, motivo: recusadas[0].motivo.slice(0, 200) };
    return (p.buffer_auto || {}).youtube ? { ok: true } : { ok: false, motivo: 'a conta do YouTube não apareceu no Buffer' };
  } catch (e) { return { ok: false, motivo: e.message.slice(0, 200) }; }
}
// m = peças trocáveis no teste; no robô, as de verdade
async function enviarYoutube(cfg, agora = new Date(), m = {}) {
  const yt = require('./youtube_envio'), salvar = m.salvar || salvarPauta, avisar = m.avisar || (t => c.telegram(t));
  for (const p of m.pautas || todasPautas()) {
    const pend = p.youtube_pendente;
    if (!pend || !p.video || !PODE_PUBLICAR.includes(p.status) || Date.parse(pend.quando) > agora.getTime() + 60000) continue;
    if (p.vence_em && agora.getTime() > Date.parse(p.vence_em)) {   // curiosidade quase nunca vence; vale se tiver data
      delete p.youtube_pendente; salvar(p);
      await avisar('⚠️ Não entrou no YouTube: ' + p.id + ' passou da validade.' + (pend.erro ? '\nMotivo: ' + pend.erro : ''));
      continue;
    }
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'youtube-'));
    try {
      const arquivo = (await (m.buscarVideo || require('./lote').buscarVideo)(p, path.join(pasta, p.id + '.mp4'))).arquivo;
      const v = await (m.publicar || yt.publicar)({ arquivo, titulo: r.tituloFinal(p), descricao: r.legendaRede(p, 'youtube'),
        categoria: cfg.youtube_categoria, tags: p.roteiro.hashtags });   // canal conferido pelo youtube_envio (trava de canal certo)
      const ts = agora.toISOString();
      (p.redes = p.redes || {}).youtube = { id: v.id, permalink: v.url, quando: ts, via: 'youtube' };
      delete p.youtube_pendente;
      (p.historico = p.historico || []).push({ ts, acao: 'publicado no youtube' });
      salvar(p);
      (m.registrar || (d => c.acrescentarJsonl(c.ARQ.videos, d)))({ video_id: p.id, data: ts, status: 'publicado', rede: 'youtube', url: v.url, via: 'youtube_api', titulo: r.tituloFinal(p) });
      c.log('▶️ ' + p.id + ' no YouTube: ' + v.url);
    } catch (e) {
      // 28/12/2026: a API é o 1º caminho e o Buffer é a reserva. Erro que não se resolve sozinho (autorização, canal
      // errado, cota ou limite do dia) passa na hora para o Buffer; outro erro tenta de novo e, na 3ª falha, também passa.
      pend.falhas = (pend.falhas || 0) + 1; pend.erro = e.message.slice(0, 300);
      c.log('⚠️ YouTube de ' + p.id + ' falhou (' + pend.falhas + 'ª vez): ' + e.message);
      if (semJeitoNaApi(e.message) || pend.falhas >= TENTATIVAS_API) {
        delete p.youtube_pendente; salvar(p);
        const res = await (m.reservaBuffer || youtubePeloBuffer)(p, cfg, m);
        await avisar('⚠️ ' + p.id + ' — ' + p.roteiro.titulo + ': a API do YouTube recusou (' + pend.erro + ').\n' +
          (res.ok ? '📲 Mandei pelo Buffer, publicando agora.' : 'O Buffer também não deu (' + res.motivo + '): segue o pacote para subir à mão.'));
        if (!res.ok) await (m.pacoteManual || pacoteManual)(p, null, ['youtube']);
      } else {
        salvar(p);
        if (pend.falhas === 1) await avisar('⚠️ Não entrou no YouTube: ' + p.id + ' — ' + p.roteiro.titulo + '\nMotivo: ' + pend.erro +
          '\nTento de novo sozinho nas próximas rodadas; se não der, vai pelo Buffer.');
      }
    } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
  }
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

// ------------------------------------------------------------------ agenda automática (07/12/2026)
// Todo dia às 10h e às 19h (config.yml → edicoes) sai um vídeo do ESTOQUE (aprovados que ainda não foram ao ar
// nem estão agendados), do mais antigo aprovado para o mais novo. O robô mantém só as próximas "agenda_vagas"
// publicações agendadas (o Buffer grátis aceita 10 posts na fila por canal) e completa a cada rodada.
// Vídeos mais curtos que duracao_min_seg ficam de fora (marcados com "fora_da_agenda" e avisados 1 vez).
async function completarAgenda(cfg) {
  if (cfg.agenda_automatica === false) return;
  const todas = todasPautas();
  const plano = ag.planoAgenda(todas, cfg);
  const porId = id => todas.find(p => p.id === id);
  if (plano.curtos.length) {
    const nomes = [];
    for (const id of plano.curtos) {
      const p = porId(id);
      p.fora_da_agenda = 'curto: ' + Number(p.video.duracao).toFixed(1) + ' s (mínimo ' + ag.minimoAgenda(cfg) + ' s)';
      (p.historico = p.historico || []).push({ ts: new Date().toISOString(), acao: 'fora da agenda automática: ' + p.fora_da_agenda });
      salvarPauta(p);
      nomes.push(p.id + ' (' + Number(p.video.duracao).toFixed(0) + ' s)');
    }
    // 08/12/2026: sem mensagem no Telegram (o dono não quer avisos da agenda automática); fica no log e no /fila
    c.log('fora da agenda automática, mais curtos que ' + ag.minimoAgenda(cfg) + ' s: ' + nomes.join(', '));
  }
  const feitos = [];
  for (const { id, iso } of plano.agendar) {
    const p = porId(id);
    try {
      agendar(p, iso, new Date().toISOString());
      (p.historico = p.historico || []).push({ ts: new Date().toISOString(), acao: 'agenda automática' });
      salvarPauta(p);
      await avisarAgenda(p.id, p.agendado);
      await pacoteBuffer(p, p.agendado, true);   // YouTube e TikTok no mesmo horário; falha avisa
      feitos.push('• ' + ag.diaHoraBR(iso) + ' — ' + p.id + ' · ' + p.roteiro.titulo);
    } catch (e) { await c.avisarErro('agenda automática — ' + id, e); process.exitCode = 1; }
  }
  // 08/12/2026: agendar deu certo → só log (o dono vê a agenda no /fila); falha continua avisando
  c.log('agenda automática: ' + feitos.length + ' agendado(s), ' + plano.estoque + ' no estoque' + (feitos.length ? '\n' + feitos.join('\n') : ''));
}

// Decisões do editor anotadas pela pauta sob encomenda (revisor_decidir): aplica aqui, no grupo "sabia-dados".
// Devolve true se aprovou alguma (aí a produção é chamada).
function decisoesDoRevisor(agora = new Date().toISOString()) {
  let produzir = false;
  for (const p of todasPautas()) {
    if (!p.revisor_decidir) continue;
    const acao = p.revisor_decidir === 'aprovar' ? 'ap' : 'de';
    delete p.revisor_decidir;
    if (p.status !== 'aguardando') { salvarPauta(p); continue; }   // você já decidiu antes: vale o seu clique
    const res = aplicarAcao(p, acao, c.horaBR(), agora);
    for (const reg of res.registros || []) {
      if (acao === 'de' && reg.arquivo === 'temas') reg.dados.motivo = 'editor: ' + ((p.revisor && p.revisor.motivos) || []).join(' · ').slice(0, 200);
      c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
    }
    (p.historico = p.historico || []).push({ ts: agora, acao: (acao === 'ap' ? 'aprovada' : 'descartada') + ' pelo agente revisor' });
    salvarPauta(p);
    if (res.produzir) produzir = true;
  }
  return produzir;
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
        const cb = lerCallback(q.data);
        if (!cb) { await responderClique(q.id, 'botão antigo ou inválido'); continue; }
        const pauta = lerPauta(cb.id);
        const todas = todasPautas();
        const res = aplicarAcao(pauta, cb.acao, c.horaBR(), new Date().toISOString(), { cfg, ocupados: ocupados(todas, cb.id) });
        await responderClique(q.id, res.aviso || 'ok');
        // com a recepção, o balãozinho já foi o "⏳ recebido": um aviso sem mais nada vira mensagem
        if (WORKER && res.aviso && !res.botoes && !res.mensagem && !res.publicar && !res.pedirHorario && !res.reescrever)
          await c.telegram('ℹ️ ' + cb.id + ': ' + res.aviso);
        if (res.salvar) salvarPauta(pauta);
        for (const reg of res.registros || []) c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
        if ('agenda' in res) await avisarAgenda(cb.id, res.agenda);
        if ('agenda' in res && res.agenda === null && pauta && pauta.buffer_auto) await cancelarBufferAuto(pauta);
        const alvo = q.message && q.message.message_id;
        const livre = ag.proximoLivre(cfg, ocupados(todas, cb.id));
        const teclado = tipo => tipo === 'principal' ? BOTOES(cb.id) : tipo === 'submenu' ? SUBMENU(cb.id) : tipo === 'pronta' ? PRONTA(cb.id, pauta && pauta.agendado)
          : tipo === 'agenda' ? AGENDA(cb.id, livre && ag.diaHoraBR(livre) + ' (horário do canal)') : SEM_BOTOES;
        if (res.botoes) await botoesNaMensagem(alvo, teclado(res.botoes));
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
        if (res.reescrever) await reescrever(cfg, pauta, res.reescrever);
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
        await c.telegram(res.mensagem, PRONTA(pauta.id, pauta.agendado));
        await pacoteBuffer(pauta, pauta.agendado);
      } else if (cmd && cmd.comando === 'tema') {
        if (!cmd.resto) { await c.telegram('Escreva o assunto depois do comando. Ex.: /tema por que o mar é salgado'); continue; }
        c.acrescentarJsonl(c.ARQ.temas, { data: new Date().toISOString(), tema: cmd.resto.slice(0, 200), origem: 'você', status: 'sugerida' });
        await c.telegram('📝 Anotado: "' + cmd.resto.slice(0, 200) + '". Entra nas ideias da próxima rodada de pautas (6h07).');
      } else if (cmd && cmd.comando === 'pauta') {
        // pauta sob encomenda: chama o workflow "Pauta sob encomenda", que faz UMA pauta com esse assunto agora
        const pedido = require('./encomenda').limparPedido(cmd.resto);
        if (!pedido) { await c.telegram('Escreva a pauta depois do comando. Ex.: /pauta por que o mar é salgado'); continue; }
        if (await c.dispararWorkflow('encomenda.yml', { pauta: pedido, origem: 'telegram' })) {
          await c.telegram('📝 Pauta recebida: "' + pedido.slice(0, 200) + '".\nO robô vai pesquisar e checar agora; a pauta chega aqui em uns 3 a 5 minutos, com os botões de sempre. ' +
            'Se não passar na checagem, ele explica o motivo.');
        } else {
          // não deu para chamar agora: não perde o pedido, vira sugestão para a próxima rodada
          c.acrescentarJsonl(c.ARQ.temas, { data: new Date().toISOString(), tema: pedido.slice(0, 200), origem: 'você', status: 'sugerida' });
          await c.telegram('⚠️ Não consegui começar a pauta agora. Guardei "' + pedido.slice(0, 200) + '" como sugestão para a próxima rodada de pautas (6h07). ' +
            'Para fazer na hora: aba Actions → "Pauta sob encomenda" → "Run workflow".');
        }
      } else if (cmd && cmd.comando === 'guardadas') {
        const g = todasPautas().filter(p => p.status === 'guardada');
        if (!g.length) await c.telegram('💾 Nenhuma pauta guardada.');
        for (const p of g) {
          const ids = await c.telegram('💾 ' + p.id + ' · ' + p.categoria + '\n' + p.checagem.fato_corrigido + '\n(~' + p.duracao_estimada + ' s · título: ' + p.roteiro.titulo + ')', BOTOES(p.id));
          p.mensagens = (p.mensagens || []).concat(ids); salvarPauta(p);
        }
      } else if (cmd && cmd.comando === 'fila') {
        await c.telegram(resumoFila(todasPautas()));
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

  // decisões do editor nas pautas sob encomenda
  if (decisoesDoRevisor()) produzir = true;

  // publicações agendadas cujo horário chegou
  await agendadasVencidas();
  try { await enviarYoutube(c.lerConfig()); } catch (e) { await c.avisarErro('envio ao YouTube', e); process.exitCode = 1; }

  // agenda automática: completa as próximas vagas das 10h e 19h com o estoque
  try { await completarAgenda(cfg); } catch (e) { await c.avisarErro('agenda automática', e); process.exitCode = 1; }

  // pede a produção dos vídeos (ela começa depois que esta leitura salvar tudo no repositório).
  // Rede de segurança: se há pauta esperando vídeo e nenhuma produção rodando (o GitHub cancelou), pede de novo.
  const pr = require('./producao');
  const fila = pr.filaDeProducao(todasPautas(), cfg);
  const pausa = pr.cotaPausada();
  if (pausa && (produzir || fila.length)) {
    // cota de imagens da Cloudflare esgotada há pouco: não adianta chamar (falharia em 1 minuto)
    c.log('cota de imagens esgotada: produção em espera até ' + c.horaBR(pausa));
    // 08/12: sem mensagem (o Igor não quer aviso de tentativa); o robô tenta de novo sozinho
  } else if (produzir || (fila.length && !(await producaoRodando()))) {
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

// node robo/cliques.js --vencidos: só publica o que já passou da hora (chamado pela produção, 10/12/2026).
// Motivo: o GitHub deixa só 1 execução esperando a vez no grupo "sabia-dados". Quando a produção chama a próxima
// produção, essa chamada nova CANCELA a publicação que estava esperando (o post das 19h de 09/12 saiu só às 11h49
// do dia seguinte). Como a produção sempre roda depois, ela mesma publica o que ficou para trás antes de começar.
async function soVencidas() {
  await agendadasVencidas();
  try { await enviarYoutube(c.lerConfig()); } catch (e) { await c.avisarErro('envio ao YouTube', e); process.exitCode = 1; }
}

if (require.main === module) {
  (process.argv.includes('--confirmar') ? confirmar() : process.argv.includes('--vencidos') ? soVencidas() : principal())
    .catch(async e => { await c.avisarErro('cliques', e); process.exit(1); });
}
module.exports = { bufferAutomatico, marcarYoutube, enviarYoutube, youtubePeloBuffer, semJeitoNaApi, lerCallback, lerComando, aplicarAcao, trocarImagem, registroFato, resumoFila, pautaDaMensagem, lerHorarioEscrito,
  motivoNaoPublica, textoBuffer, jaSaiuNoBuffer, principal, confirmar, completarAgenda, decisoesDoRevisor, BOTOES, SUBMENU, PRONTA, AGENDA, BUFFER };
