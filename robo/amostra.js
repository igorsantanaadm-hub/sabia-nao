// 🖼️ Quadro de exemplo (Etapa 4): gera 2 imagens reais na Cloudflare e monta 3 telas do vídeo
// (gancho, cena e fechamento) para você aprovar o visual no Telegram. Não gera vídeo ainda.
// Usa a pauta do segredo/entrada PAUTA ou, se vazio, a pauta aprovada mais recente (ou a mais recente).
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const im = require('./imagens');
const v = require('./visual');

function escolherPauta() {
  const pedida = (process.env.PAUTA || '').trim();
  const todas = fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).sort().map(a => c.lerJson(path.join(c.ARQ.pautas, a)));
  if (pedida) { const p = todas.find(x => x.id === pedida); if (!p) throw new Error('pauta ' + pedida + ' não existe'); return p; }
  return todas.filter(p => p.status === 'aprovada').pop() || todas.pop();
}

async function principal() {
  const p = escolherPauta();
  // pauta antiga, de antes do campo "imagem do gancho": refaz só o roteiro (em memória, não salva)
  if (!p.roteiro.gancho_imagem_prompt && process.env.GEMINI_API_KEY) {
    c.log('pauta sem imagem de gancho: refazendo o roteiro com as regras novas');
    p.roteiro = await require('./pautas').escrever(c.lerConfig(), p.ideia, p.checagem);
    p.alertas = await require('./pautas').revisar(c.lerConfig(), p.roteiro, p.checagem);
  }
  const k = p.roteiro;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'amostra-'));
  c.log('pauta ' + p.id + ': gerando imagens');
  const promptG = require('./regras').promptGancho(k);
  c.log('imagem do gancho: ' + promptG);
  const img1 = await im.gerarImagem(promptG, path.join(pasta, 'img1.jpg'));
  const img2 = await im.gerarImagem((k.cenas[1] || k.cenas[0]).imagem_prompt, path.join(pasta, 'img2.jpg'));
  const primeiraFrase = t => String(t || '').split(/(?<=[.!?])\s/)[0];
  const telas = await v.renderizar([
    { html: v.htmlTela('gancho', { tela: k.gancho_tela, legenda: k.gancho_fala, imagem: img1 }), destino: path.join(pasta, '1-gancho.png') },
    { html: v.htmlTela('cena', { tela: (k.cenas[1] || k.cenas[0]).tela, legenda: primeiraFrase((k.cenas[1] || k.cenas[0]).fala), imagem: img2 }), destino: path.join(pasta, '2-cena.png') },
    { html: v.htmlTela('fechamento', {}), destino: path.join(pasta, '3-fechamento.png') },
  ]);
  await c.telegramFotos(telas, '🎨 Quadro de exemplo — pauta ' + p.id + '\n1) gancho · 2) cena · 3) fechamento\n' +
    'No vídeo, a legenda aparece aos poucos, sincronizada com a voz. Me diga o que mudar no visual.' +
    '\n\nRoteiro usado:\nGANCHO: ' + k.gancho_fala + '\n' + k.cenas.map((x, i) => 'CENA ' + (i + 1) + ': ' + x.fala).join('\n') +
    ((p.alertas || []).length ? '\n\n⚠️ ' + p.alertas.join('\n⚠️ ') : '\n\n✅ Revisão: nenhum detalhe sem fonte.'));
  c.log('enviado; imagens usadas: ' + im.USO.imagens);
}
principal().catch(async e => { await c.avisarErro('quadro de exemplo', e); process.exit(1); });
