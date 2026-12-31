// 📲 Buffer (TikTok e reserva do YouTube). Peça da fábrica (github.com/igorsantanaadm-hub/fabrica, pasta robos/). Mude lá, não aqui: veja o robos/README.md de lá.
// Uso manual: node robo/buffer.js teste → lista os canais e confere o link público (NÃO publica nada).
const c = require('./comum');
module.exports = require('fabrica/robos/buffer')(c, {
  agente: 'robo-sabia-nao', workerUrl: 'SABIA_WORKER_URL', workerSegredo: 'SABIA_WORKER_SECRET',
  categoria: '27',   // Educação
  youtubeExtra: { privacy: 'public', notifySubscribers: true }, tituloPadrao: 'Sabia Não?',
  guardado: () => require('./lote'),
  arquivoTeste: require('path').join(c.RAIZ, 'assets', 'marca', 'logo-texto.png'),
});
if (require.main === module) module.exports.linhaDeComando();
