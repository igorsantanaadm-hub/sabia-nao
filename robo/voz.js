// 🎙️ Narração (Gemini, com o Kokoro de reserva). Peça da fábrica (github.com/igorsantanaadm-hub/fabrica, pasta robos/). Mude lá, não aqui: veja o robos/README.md de lá.
module.exports = require('fabrica/robos/voz')(require('./comum'), {
  cotas: require('./cotas'),
  // 31/12/2026: outros modelos de voz do Gemini, antes do Kokoro (cada um tem a cota dele)
  reservas: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts'],
  // o jeito de falar do Sabia Não? (vale quando o config.yml não tem voz_gemini_estilo)
  estilo: 'Narre em português do Brasil, com voz animada e natural, ritmo de vídeo curto de curiosidades, ' +
    'como quem conta uma novidade surpreendente para um amigo. Faça uma pausa curta entre os parágrafos.',
});
