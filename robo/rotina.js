// 🗓️ Robô Sabia Não? — ALERTAS DA NOITE (21h37)
// Até 07/12/2026 mandava todo dia o "🌙 Resumo" (fila, métricas, token). A pedido do Igor o resumo saiu:
// agora a rodada da noite só grava as métricas (passo anterior do workflow, robo/metricas.js) e manda mensagem
// SÓ quando há problema: META_TOKEN inválido ou vencendo, falta de permissão de insights, produção travada,
// agenda vazia (nada agendado e nada no estoque).
const fs = require('fs');
const path = require('path');
const c = require('./comum');

// Lista de problemas (puro, testável). Vazia = nada a dizer, nenhuma mensagem.
// aviso = dados/metricas_aviso.json (gravado pelas métricas); validade = resultado de meta.validadeToken() ou null
function alertas(pautas, cfg, aviso = {}, validade = null, agora = new Date()) {
  const ag = require('./agenda');
  const l = [];
  // token da Meta: inválido, ou com data para vencer (o certo é "nunca expira": venceu em 22/11 e 03/12 sem ninguém perceber)
  if (validade && (!validade.valido || !validade.nunca)) l.push(require('./meta').textoValidade(validade));
  if (aviso && aviso.falta_permissao) l.push('⚠️ Métricas sem visualizações e tempo assistido: falta dar ao META_TOKEN as permissões ' +
    'instagram_manage_insights e read_insights (docs/meta.md, passo 3).');
  // pauta aprovada há mais de 3 horas sem vídeo = a produção travou ou foi cancelada pelo GitHub.
  // Só conta quem está de fato na fila de produção (16/12): com o estoque cheio, ou esperando depois de uma
  // falha, a pauta espera DE PROPÓSITO e o alerta saía toda noite sem nada ter travado.
  const naFila = new Set(require('./producao').filaDeProducao(pautas, cfg).map(p => p.id));
  const travadas = pautas.filter(p => p.status === 'aprovada' && !p.video && p.aprovada_em && naFila.has(p.id) &&
    agora - Date.parse(p.aprovada_em) > 3 * 3600000).map(p => p.id);
  if (travadas.length) l.push('⚠️ Aprovadas há mais de 3 h e ainda sem vídeo: ' + travadas.join(', ') +
    '. Abra a aba Actions → "Produzir vídeo" → "Run workflow" (deixe o campo vazio: ele faz a fila toda, um por vez).');
  // agenda automática sem nada para publicar
  if (cfg.agenda_automatica !== false) {
    const agendados = pautas.filter(p => p.agendado && Date.parse(p.agendado) > agora.getTime()).length;
    if (!agendados && !ag.planoAgenda(pautas, cfg, agora).agendar.length)
      l.push('⚠️ Nenhum vídeo agendado e o estoque está vazio: nada vai ao ar nas próximas edições (' + ag.edicoes(cfg).join(' e ') + ').');
  }
  return l;
}

async function principal() {
  try {
    const pautas = fs.existsSync(c.ARQ.pautas)
      ? fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean)
      : [];
    const aviso = c.lerJson(path.join(c.RAIZ, 'dados', 'metricas_aviso.json'), {});
    // confere todo dia se o token da Meta ainda vale
    const validade = process.env.META_TOKEN ? await require('./meta').validadeToken() : null;
    const lista = alertas(pautas, c.lerConfig(), aviso, validade);
    if (!lista.length) { c.log('nada a avisar'); return; }
    await c.telegram('🔔 Sabia Não? — alerta de ' + c.dataBR() + '\n' + lista.join('\n\n'));
  } catch (e) {
    await c.avisarErro('alertas da noite', e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { alertas };
