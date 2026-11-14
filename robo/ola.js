// 👋 Teste da Etapa 1: manda uma mensagem de "olá" no Telegram.
// Serve para conferir se os segredos TELEGRAM_TOKEN e TELEGRAM_CHAT_ID estão certos.
const c = require('./comum');

async function principal() {
  const cfg = c.lerConfig();
  const texto = [
    '👋 Olá, sou o Robô Sabia Não?',
    '',
    'Se esta mensagem chegou, o Telegram está configurado certo.',
    '📅 Hoje: ' + c.dataBR() + ' — horário de publicação do dia: ' + c.horarioDoDia(cfg),
    '🗂️ Categorias: ' + (cfg.categorias || []).join(', '),
    '',
    'Próximo passo: Etapa 2 (pautas).',
  ].join('\n');
  await c.telegram(texto);
  c.log('mensagem enviada');
}

principal().catch(async e => { await c.avisarErro('teste do Telegram', e); process.exit(1); });
