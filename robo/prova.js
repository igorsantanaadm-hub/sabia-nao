// 🧪 PROVA da montagem: refaz o vídeo de uma pauta no formato escolhido (MONTAGEM = palco, palito ou animada) e manda no Telegram para comparar.
// NÃO muda a pauta, NÃO publica, NÃO entra na fila. Gera a narração de novo (gasta 1 voz do Gemini) e,
// na palco, até 3 pedidos de texto; na animada, as imagens da Cloudflare, como um 🔁 Refazer.
// Uso: MONTAGEM=palco PAUTA=S261125-3 node robo/prova.js   (workflow "Prova da montagem")
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const pr = require('./producao');

async function principal() {
  const id = (process.env.PAUTA || '').trim();
  if (!c.ID_VALIDO.test(id)) throw new Error('escreva o ID da pauta (ex.: S261125-3)');
  const arq = path.join(c.ARQ.pautas, id + '.json');
  const pauta = c.lerJson(arq, null);
  if (!pauta || !pauta.roteiro) throw new Error('pauta ' + id + ' não existe ou não tem roteiro');
  // número da série só para a etiqueta da prova (não é gravado)
  if (!pauta.serie_numero && pauta.roteiro.serie) {
    const todas = fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
    pauta.serie_numero = r.numeroDaSerie(todas, pauta);
  }
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-'));
  const inicio = Date.now();
  const montagem = ['animada', 'palito'].includes(process.env.MONTAGEM) ? process.env.MONTAGEM : 'palco';
  c.log('prova da montagem ' + montagem + ': ' + id + ' — ' + pauta.tema);
  const res = await pr.produzir(pauta, pasta, { montagem });
  const minutos = ((Date.now() - inicio) / 60000).toFixed(1);
  const legenda = ['🧪 PROVA — montagem ' + (res.montagem || montagem) + ' · ' + id,
    '📌 ' + (pauta.roteiro.titulo || ''),
    '⏱️ ' + res.checagem.duracao.toFixed(1) + ' s · ' + res.checagem.tamanho_mb + ' MB · feito em ' + minutos + ' min',
    res.checagem.problemas.length ? '⚠️ ' + res.checagem.problemas.join(' · ') : '✅ Checagem técnica: tudo certo',
    res.avisoPalco ? '⚠️ ' + res.avisoPalco : '', 'Só para comparar com o vídeo de antes: nada foi publicado e a pauta não mudou.'].join('\n');
  await c.telegramArquivo('sendVideo', { caption: legenda.slice(0, 1000), supports_streaming: true, width: 1080, height: 1920,
    duration: Math.round(res.checagem.duracao) }, { video: res.mp4 });
  // o MP4 também fica como artefato do Actions (qualidade original, para baixar)
  if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'VIDEO_MP4=' + res.mp4 + '\n');
  c.log('prova enviada em ' + minutos + ' min');
}

if (require.main === module) principal().catch(async e => { await c.avisarErro('prova da montagem', e); process.exit(1); });
module.exports = { principal };
