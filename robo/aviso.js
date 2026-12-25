// 🚨 Aviso no Telegram quando um passo do workflow falha. Peça da fábrica (github.com/igorsantanaadm-hub/fabrica, pasta robos/). Mude lá, não aqui: veja o robos/README.md de lá.
// Uso: node robo/aviso.js "nome do passo" "o que aconteceu"
require('fabrica/robos/aviso')(require('./comum'));
