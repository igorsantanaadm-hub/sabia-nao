// 🖼️ Quadro de exemplo: gera 2 imagens reais na Cloudflare e manda uma foto de cada cena do vídeo
// (com o visual animado e o formato da pauta) para você aprovar o visual no Telegram. Não gera vídeo nem voz.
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
  // só 2 imagens de verdade (gancho e a primeira cena com imagem); as outras cenas repetem a segunda (economiza cota)
  const pr = require('./producao');
  const pedidos = pr.pedidosDeImagem(k);
  c.log('pauta ' + p.id + ': gerando 2 imagens');
  const img1 = await im.gerarImagem(pedidos[0].prompt, path.join(pasta, 'img1.jpg'));
  const img2 = pedidos[1] ? await im.gerarImagem(pedidos[1].prompt, path.join(pasta, 'img2.jpg')) : img1;
  const imagens = {};
  pedidos.forEach((x, i) => { imagens[x.chave] = i === 0 ? img1 : img2; });
  // sem voz: a duração de cada frase é estimada pelo tamanho (2,5 palavras por segundo)
  const blocos = pr.montarBlocos(k);
  for (const b of blocos) for (const f of b.frases) f.duracao = Math.max(1, f.texto.split(/\s+/).length / require('./regras').PALAVRAS_POR_SEG);
  const linha = require('./linha').montarLinha(k, blocos, imagens, p.categoria);
  // uma foto no meio de cada cena
  const tempos = linha.cenas.map(x => x.inicio + (x.fim - x.inicio) * 0.6).slice(0, 10);
  const fotos = await v.fotografar(linha, tempos, pasta);
  await c.telegramFotos(fotos, '🎨 Quadro de exemplo — pauta ' + p.id + ' · ' + require('./formatos').FORMATOS[linha.formato].nome +
    '\nUma foto de cada cena. No vídeo tudo se mexe: a imagem tem movimento de câmera, a legenda acende palavra por palavra e o polvo balança.' +
    '\n\nRoteiro usado:\nGANCHO: ' + k.gancho_fala + '\n' + k.cenas.map((x, i) => 'CENA ' + (i + 1) + ': ' + x.fala).join('\n') +
    ((p.alertas || []).length ? '\n\n⚠️ ' + p.alertas.join('\n⚠️ ') : '\n\n✅ Revisão: nenhum detalhe sem fonte.'));
  c.log('enviado; imagens usadas: ' + im.USO.imagens);
}
principal().catch(async e => { await c.avisarErro('quadro de exemplo', e); process.exit(1); });
