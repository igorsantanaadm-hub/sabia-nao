// 🎬 Montagem do vídeo com FFmpeg. Peça da fábrica (github.com/igorsantanaadm-hub/fabrica, pasta robos/). Mude lá, não aqui: veja o robos/README.md de lá.
module.exports = require('fabrica/robos/video')({ tela: require('./visual'), trilhas: () => require('./trilhas') });
