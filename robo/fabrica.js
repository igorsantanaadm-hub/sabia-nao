// 🏭 Conferência do MP4 pronto. Peça da fábrica (github.com/igorsantanaadm-hub/fabrica, pasta robos/). Mude lá, não aqui: veja o robos/README.md de lá.
// À parte:  node robo/fabrica.js video.mp4
module.exports = require('fabrica/robos/fabrica');
if (require.main === module) module.exports.medirPelaLinhaDeComando(process.argv[2]);
