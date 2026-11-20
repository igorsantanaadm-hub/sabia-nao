// 🚨 Aviso usado pelos workflows quando um passo FORA do robô falha (ex.: salvar no repositório).
// Uso: node robo/aviso.js "nome do passo" "o que aconteceu"
// Assim nenhuma falha fica em silêncio: sempre chega uma mensagem no Telegram.
const c = require('./comum');

const [passo, texto] = process.argv.slice(2);
c.avisarErro(passo || 'workflow', texto || 'um passo do workflow falhou').catch(() => {});
