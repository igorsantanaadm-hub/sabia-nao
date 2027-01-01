// 🎧 Amostras de voz: narra o roteiro de uma pauta com várias vozes e manda os áudios no Telegram,
// para você ouvir e escolher a voz no config.yml (campos voz_gemini e voz). Não gera vídeo.
// Gasta 1 pedido da cota de voz do Gemini por voz do Gemini testada.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');
const voz = require('./voz');
const { montarBlocos } = require('./producao');

function escolherPauta() {
  const pedida = (process.env.PAUTA || '').trim();
  const todas = fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).sort()
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(p => p && p.roteiro);
  if (pedida) { const p = todas.find(x => x.id === pedida); if (!p) throw new Error('pauta ' + pedida + ' não existe'); return p; }
  return todas.filter(p => p.video).pop() || todas.pop();
}

// junta os blocos num MP3 só (o Telegram toca direto no celular)
function mp3(audios, destino) {
  const lista = destino + '.txt';
  fs.writeFileSync(lista, audios.map(a => "file '" + a.destino + "'").join('\n') + '\n');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lista, '-c:a', 'libmp3lame', '-q:a', '3', destino]);
  return destino;
}

async function principal() {
  const cfg = c.lerConfig();
  const p = escolherPauta();
  const blocos = montarBlocos(p.roteiro);
  const vozesGemini = String(process.env.VOZES_GEMINI || 'Kore, Puck, Aoede').split(',').map(x => x.trim()).filter(Boolean);
  // MODELOS_GEMINI (01/01/2027): em vez de comparar vozes, compara modelos do Gemini com a voz do canal (para ouvir as reservas)
  const modelos = String(process.env.MODELOS_GEMINI || '').split(',').map(x => x.trim()).filter(Boolean);
  const testes = modelos.length ? modelos.map(m => ({ nome: m + ' (' + (cfg.voz_gemini || 'Kore') + ')', gerar: pasta => voz.gerarGemini(blocos, Object.assign({}, cfg, { voz_gemini_modelo: m }), pasta) }))
    : vozesGemini.map(v => ({ nome: 'Gemini ' + v, gerar: pasta => voz.gerarGemini(blocos, cfg, pasta, v) }))
    .concat(['pf_dora', 'pm_alex'].map(v => ({ nome: 'Kokoro ' + v, gerar: pasta => voz.gerarKokoro(blocos, cfg, pasta, v) })));
  await c.telegram('🎧 Amostras de voz — pauta ' + p.id + ' (' + p.roteiro.titulo + ')\n' +
    'Vêm ' + testes.length + ' áudios com o mesmo texto. Diga qual gostou mais (ou troque voz_gemini no config.yml).');
  for (const t of testes) {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'amostra-voz-'));
    try {
      const audios = await t.gerar(pasta);
      const arq = mp3(audios, path.join(pasta, t.nome.replace(/\s+/g, '-') + '.mp3'));
      await c.telegramArquivo('sendAudio', { title: t.nome, caption: '🎙️ ' + t.nome }, { audio: arq });
      c.log('enviada: ' + t.nome);
    } catch (e) {
      await c.telegram('⚠️ ' + t.nome + ': não consegui gerar (' + e.message.slice(0, 200) + ')');
    }
  }
}

principal().catch(async e => { await c.avisarErro('amostras de voz', e); process.exit(1); });
