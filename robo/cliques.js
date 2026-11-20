// 👆 Robô Sabia Não? — CLIQUES DO TELEGRAM (Etapa 3)
// Acorda de 2 em 2 horas (7h–23h), lê os botões e mensagens pendentes e atualiza as pautas.
// Botões: ✅ Aprovar · ✏️ Ajustar (novo gancho, mais curto, instrução livre) · 💾 Guardar · 🗑 Descartar
// Comandos: /tema <assunto> · /guardadas · /fila · /ajuda
// Responder a mensagem de uma pauta com um texto = pedir um ajuste livre no roteiro.
const fs = require('fs');
const path = require('path');
const c = require('./comum');
const r = require('./regras');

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

// ------------------------------------------------------------------ regras puras (testáveis sem internet)
function lerCallback(data) {
  const m = String(data || '').match(/^(ap|aj|gu|de|gc|en|li|vo|va|vr|vd|lt)\|(S\d{6}-\d+)$/);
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
function aplicarAcao(pauta, acao, hora, agora = new Date().toISOString()) {
  if (!pauta) return { aviso: 'pauta não encontrada no repositório' };
  if (fechada(pauta) && acao !== 'vo' && !(acao === 'lt' && pauta.status === 'no_lote')) return { aviso: 'já ' + pauta.status + ': clique sem efeito', botoes: 'nenhum' };
  const marca = a => (pauta.historico = pauta.historico || []).push({ ts: agora, acao: a });
  const tema = { data: agora, id: pauta.id, tema: pauta.tema, categoria: pauta.categoria, fato: pauta.checagem.fato_corrigido };

  // --- botão do lote semanal: marca TODAS as pautas daquele lote como agendadas
  if (acao === 'lt') {
    if (!pauta.publicacao) return { aviso: 'esta pauta não está num lote' };
    return { botoes: 'nenhum', lote: pauta.publicacao.lote, mensagem: '📦 Lote de ' + pauta.publicacao.lote + ' marcado como agendado no YouTube.' };
  }

  // --- botões do vídeo
  if (acao === 'va' || acao === 'vr' || acao === 'vd') {
    if (!pauta.video) return { aviso: 'esta pauta ainda não tem vídeo' };
    if (acao === 'va') {
      pauta.status = 'video_aprovado'; pauta.video.aprovado_em = agora; marca('vídeo aprovado');
      return { salvar: true, botoes: 'nenhum', mensagem: '✅ Vídeo de ' + pauta.id + ' aprovado às ' + hora + '. Entrou na fila da semana.',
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
function resumoFila(pautas) {
  const conta = s => pautas.filter(p => p.status === s).length;
  return '📦 Fila: ' + conta('aprovada') + ' aprovada(s) esperando vídeo · ' + conta('guardada') + ' guardada(s) · ' + conta('aguardando') + ' esperando sua decisão.';
}

const AJUDA = ['🤖 Comandos do Robô Sabia Não?',
  '/tema <assunto> — sugere um tema para as próximas pautas (ex.: /tema por que o mar é salgado)',
  '/guardadas — mostra as pautas guardadas, com os botões de novo',
  '/fila — quantas pautas estão aprovadas, guardadas e esperando',
  '/ajuda — esta lista',
  '',
  'Para ajustar um roteiro com suas palavras: responda a mensagem da pauta.',
  'O robô lê o Telegram de 2 em 2 horas (7h às 23h).'].join('\n');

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
  const { escrever, revisar, formatarPauta } = require('./pautas');
  const novo = await escrever(cfg, pauta.ideia, pauta.checagem,
    'ROTEIRO ATUAL (JSON):\n' + JSON.stringify(pauta.roteiro) + '\n\nPEDIDO DE AJUSTE DO DONO DO CANAL: ' + instrucao +
    '\nMantenha todas as regras (só o fato checado, números por extenso na fala).');
  novo.descricao_final = r.montarDescricao(novo.descricao, r.fontesUsadas(pauta.checagem, pauta.fontes), novo.hashtags);
  pauta.roteiro = novo;
  pauta.versao = (pauta.versao || 1) + 1;
  pauta.duracao_estimada = r.estimarDuracao(novo);
  pauta.alertas = r.travas(novo, pauta.fontes, cfg).concat(await revisar(cfg, novo, pauta.checagem));
  (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'ajuste: ' + instrucao.slice(0, 120) });
  await botoesNaMensagem(pauta.telegram_msg, SEM_BOTOES);   // a versão antiga perde os botões
  const ids = await c.telegram('✏️ VERSÃO ' + pauta.versao + '\n' + formatarPauta(pauta, 1, 1), BOTOES(pauta.id));
  pauta.mensagens = (pauta.mensagens || []).concat(pauta.telegram_msg ? [pauta.telegram_msg] : [], ids);
  pauta.telegram_msg = ids[ids.length - 1];
  salvarPauta(pauta);
}

// ------------------------------------------------------------------ principal
async function principal() {
  const cfg = c.lerConfig();
  const meuChat = String(c.segredo('TELEGRAM_CHAT_ID'));
  const offset = (c.lerJson(c.ARQ.offset, {}) || {}).offset || 0;
  const updates = await c.chamarTelegram('getUpdates', { offset, timeout: 0, allowed_updates: ['callback_query', 'message'] }) || [];
  c.log(updates.length + ' novidade(s) no Telegram');
  let ultimo = offset - 1;
  let produzir = false;   // a produção é chamada UMA vez no fim (várias chamadas seguidas o GitHub cancela)

  for (const u of updates) {
    ultimo = Math.max(ultimo, u.update_id);
    // marca como lida já agora: se o robô travar no meio, a mesma novidade não é processada duas vezes
    c.salvarJson(c.ARQ.offset, { offset: ultimo + 1, atualizado: new Date().toISOString() });
    try {
      // --- clique em botão
      if (u.callback_query) {
        const q = u.callback_query;
        if (String(q.from && q.from.id) !== meuChat && String(q.message && q.message.chat.id) !== meuChat) continue;  // só você manda no robô
        const cb = lerCallback(q.data);
        if (!cb) { await responderClique(q.id, 'botão antigo ou inválido'); continue; }
        const pauta = lerPauta(cb.id);
        const res = aplicarAcao(pauta, cb.acao, c.horaBR());
        await responderClique(q.id, res.aviso || 'ok');
        if (res.salvar) salvarPauta(pauta);
        for (const reg of res.registros || []) c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
        const alvo = q.message && q.message.message_id;
        if (res.botoes === 'principal') await botoesNaMensagem(alvo, BOTOES(cb.id));
        if (res.botoes === 'submenu') await botoesNaMensagem(alvo, SUBMENU(cb.id));
        if (res.botoes === 'nenhum') await botoesNaMensagem(alvo, SEM_BOTOES);
        if (res.mensagem) await c.telegram(res.mensagem + (cb.acao === 'ap' ? '\n' + resumoFila(todasPautas()) : ''));
        if (res.produzir) produzir = true;
        if (res.lote) {
          for (const p2 of todasPautas()) {
            if (p2.publicacao && p2.publicacao.lote === res.lote && p2.status === 'no_lote') {
              p2.status = 'agendada';
              p2.publicacao.agendado_em = new Date().toISOString();
              (p2.historico = p2.historico || []).push({ ts: p2.publicacao.agendado_em, acao: 'agendada no YouTube' });
              salvarPauta(p2);
              c.acrescentarJsonl(c.ARQ.videos, { video_id: p2.id, data: p2.publicacao.agendado_em, status: 'agendado',
                rede: 'youtube', publica_em: p2.publicacao.data + ' ' + p2.publicacao.hora, titulo: p2.roteiro.titulo });
            }
          }
        }
        if (res.reescrever) await reescrever(cfg, pauta, res.reescrever);
        continue;
      }
      // --- mensagem de texto
      const m = u.message;
      if (!m || String(m.chat && m.chat.id) !== meuChat || !m.text) continue;
      const cmd = lerComando(m.text);
      if (cmd && cmd.comando === 'tema') {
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
  // pede a produção dos vídeos (ela começa depois que esta leitura salvar tudo no repositório)
  if (produzir && !(await c.dispararWorkflow('producao.yml', {})))
    await c.avisarErro('cliques — chamar a produção', 'não consegui começar a produção do vídeo. Abra a aba Actions, ' +
      'escolha "Produzir vídeo" e clique em "Run workflow" (ele pega todas as pautas aprovadas sem vídeo).');
}

if (require.main === module) principal().catch(async e => { await c.avisarErro('cliques', e); process.exit(1); });
module.exports = { lerCallback, lerComando, aplicarAcao, trocarImagem, registroFato, resumoFila, pautaDaMensagem, BOTOES, SUBMENU };
