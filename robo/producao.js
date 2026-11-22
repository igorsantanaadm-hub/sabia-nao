// 🎬 Robô Sabia Não? — PRODUÇÃO DO VÍDEO (Etapa 4)
// Pauta aprovada → narração (Gemini ou Kokoro) + imagens (FLUX) + animação (página HTML fotografada) + montagem (FFmpeg) → Telegram.
// Nada é publicado: o vídeo chega para você aprovar.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const im = require('./imagens');
const v = require('./visual');
const voz = require('./voz');
const video = require('./video');

const BOTOES_VIDEO = id => ({ inline_keyboard: [
  [{ text: '✅ Aprovar vídeo', callback_data: 'va|' + id }],
  [{ text: '🔁 Refazer', callback_data: 'vr|' + id }, { text: '🗑 Descartar', callback_data: 'vd|' + id }],
] });

// ------------------------------------------------------------------ roteiro → frases e segmentos
// FRASE = um pedaço de narração (áudio). SEGMENTO = uma legenda na tela.
// Uma frase longa vira 2 ou 3 segmentos, repartindo a duração do áudio dela.
function montarFrases(roteiro) {
  const lista = [];
  const add = (tipo, cena, tela, texto) => voz.frases(texto).forEach(f => lista.push({ tipo, cena, tela, texto: f }));
  add('gancho', -1, roteiro.gancho_tela, roteiro.gancho_fala);
  (roteiro.cenas || []).forEach((cena, i) => add('cena', i, cena.tela, cena.fala));
  add('fechamento', -2, roteiro.fechamento_tela || 'E você, *sabia*?', roteiro.fechamento_fala);
  return lista;
}

// BLOCO = um trecho de narração gravado de uma vez (gancho, cada cena, fechamento): a fala sai corrida.
// Cada bloco guarda as frases dele, que depois ganham a duração repartida pelo tamanho.
function montarBlocos(roteiro) {
  const blocos = [];
  for (const f of montarFrases(roteiro)) {
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && ultimo.tipo === f.tipo && ultimo.cena === f.cena) { ultimo.frases.push(f); ultimo.texto += ' ' + f.texto; }
    else blocos.push({ tipo: f.tipo, cena: f.cena, texto: f.texto, frases: [f] });
  }
  return blocos;
}

// Imagens que o vídeo precisa: gancho + 1 por cena (+ a segunda, nas cenas que têm imagem_prompt_2).
// Quiz (alternativas, contagem, resposta) não usa imagem. Devolve [{ chave, prompt }].
function pedidosDeImagem(roteiro) {
  const F = require('./formatos');
  const lista = [{ chave: 'gancho', prompt: r.promptGancho(roteiro) }];
  (roteiro.cenas || []).forEach((cena, i) => {
    if (F.SEM_IMAGEM.includes(cena.papel)) return;
    lista.push({ chave: 'c' + i + 'a', prompt: cena.imagem_prompt });
    if (String(cena.imagem_prompt_2 || '').trim()) lista.push({ chave: 'c' + i + 'b', prompt: cena.imagem_prompt_2 });
  });
  return lista.filter(x => String(x.prompt || '').trim());
}

// ------------------------------------------------------------------ principal
async function produzir(pauta, pasta, opcoes = {}) {
  const k = pauta.roteiro;
  const blocos = montarBlocos(k);

  // 1. narração: uma gravação por bloco (define a duração de tudo)
  c.log('1/4 narração: ' + blocos.length + ' blocos');
  const narr = await voz.gerar(blocos, c.lerConfig(), pasta);
  blocos.forEach((b, i) => {
    const durs = voz.repartirDuracao(b.frases.map(f => f.texto), narr.audios[i].duracao);
    b.frases.forEach((f, j) => { f.duracao = durs[j]; });
  });

  // 2. imagens (reaproveitadas se já existirem)
  const pedidos = pedidosDeImagem(k);
  const imagens = {};
  for (const [i, p] of pedidos.entries()) {
    const destino = path.join(pasta, 'img-' + p.chave + '.jpg');
    const pronta = (opcoes.imagensProntas || {})[p.chave];
    if (pronta && fs.existsSync(pronta)) { fs.copyFileSync(pronta, destino); imagens[p.chave] = destino; continue; }
    c.log('2/4 imagem ' + (i + 1) + '/' + pedidos.length + ' (' + p.chave + ')');
    imagens[p.chave] = await im.gerarImagem(p.prompt, destino);
  }

  // 3. animação: a linha do tempo vira uma página animada, fotografada quadro a quadro
  const linha = require('./linha').montarLinha(k, blocos, imagens, pauta.categoria);
  c.log('3/4 animação: ' + Math.ceil(linha.duracao * v.FPS) + ' quadros (' + linha.formato + ')');
  const semSom = await v.renderizarVideo(linha, path.join(pasta, 'sem-som.mp4'));

  // 4. montagem: voz + trilha + efeitos sonoros
  c.log('4/4 montagem');
  const trilha = opcoes.semTrilha ? null : video.acharTrilha();
  const mp4 = video.montar(semSom, narr.audios.map(a => a.destino), pasta, path.join(pasta, pauta.id + '.mp4'), trilha, linha.efeitos);
  return { mp4, linha, prompts: pedidos.map(p => p.chave + ': ' + p.prompt), imagens, voz: narr.motor, trilha: trilha && trilha.info,
    checagem: video.conferir(mp4, c.lerConfig()) };
}

// ------------------------------------------------------------------ fila de produção
// Uma pauta precisa de vídeo quando foi aprovada e ainda não tem vídeo, ou quando você pediu para
// refazer (🔁 ou "cena 2: ...") depois do último vídeo. O pedido fica gravado na pauta (producao_pedida),
// então nenhum clique se perde mesmo que o GitHub cancele uma execução.
function precisaVideo(p) {
  if (!p || !['aprovada', 'com_video'].includes(p.status)) return false;
  if (p.status === 'aprovada' && !p.video) return true;
  return !!p.producao_pedida && (!p.video || String(p.video.produzido_em || '') < String(p.producao_pedida));
}
function filaDeProducao(pautas) {
  return pautas.filter(precisaVideo).sort((a, b) => String(a.producao_pedida || a.aprovada_em || a.id)
    .localeCompare(String(b.producao_pedida || b.aprovada_em || b.id)));
}
function lerPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).sort()
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}
function escolherPauta() {
  const pedida = (process.env.PAUTA || '').trim();
  const todas = lerPautas();
  if (pedida) { const p = todas.find(x => x.id === pedida); if (!p) throw new Error('pauta ' + pedida + ' não existe'); return p; }
  const fila = filaDeProducao(todas);
  if (!fila.length) throw new Error('nenhuma pauta aprovada esperando vídeo');
  return fila[0];
}

async function principal() {
  // Modo "só olhar a fila": o workflow usa para não instalar FFmpeg/Python à toa quando não há nada a fazer.
  if (process.argv.includes('--tem-fila')) {
    const tem = (process.env.PAUTA || '').trim() || filaDeProducao(lerPautas()).length ? 'sim' : 'nao';
    c.log('fila de produção: ' + tem);
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'tem=' + tem + '\n');
    return;
  }
  let pauta;
  try {
    pauta = escolherPauta();
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'video-'));
    c.log('produzindo ' + pauta.id + ' — ' + pauta.tema);
    const inicio = Date.now();
    const res = await produzir(pauta, pasta);
    const minutos = ((Date.now() - inicio) / 60000).toFixed(1);

    const legenda = ['🎬 ' + pauta.id + ' · ' + pauta.categoria,
      '📌 ' + pauta.roteiro.titulo,
      '⏱️ ' + res.checagem.duracao.toFixed(1) + ' s · ' + res.checagem.tamanho_mb + ' MB · feito em ' + minutos + ' min',
      '🎙️ Voz: ' + res.voz + (res.trilha ? ' · 🎵 ' + res.trilha.titulo : ' · sem trilha'),
      res.checagem.problemas.length ? '⚠️ ' + res.checagem.problemas.join(' · ') : '✅ Checagem técnica: tudo certo',
      (pauta.alertas || []).length ? '⚠️ Da pauta: ' + pauta.alertas.join(' · ') : '',
      '🎞️ Formato: ' + require('./formatos').FORMATOS[res.linha.formato].nome,
      '', 'Para trocar uma imagem, responda esta mensagem: "cena 2: um micro-ondas antigo" (a segunda imagem da cena: "cena 2b: ...")'].filter(Boolean).join('\n');
    const msg = await c.telegramArquivo('sendVideo', { caption: legenda.slice(0, 1000), supports_streaming: true, width: v.LARGURA, height: v.ALTURA,
      duration: Math.round(res.checagem.duracao), reply_markup: BOTOES_VIDEO(pauta.id) }, { video: res.mp4 });

    pauta.status = 'com_video';
    pauta.video = {
      produzido_em: new Date().toISOString(), duracao: res.checagem.duracao, tamanho_mb: res.checagem.tamanho_mb,
      file_id: msg.video && msg.video.file_id, telegram_msg: msg.message_id, prompts: res.prompts,
      minutos_producao: Number(minutos), voz: res.voz, trilha: res.trilha || null, problemas: res.checagem.problemas, versao: (pauta.video ? pauta.video.versao : 0) + 1,
    };
    (pauta.mensagens = pauta.mensagens || []).push(msg.message_id);
    (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'vídeo produzido' });
    c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
    c.acrescentarJsonl(c.ARQ.videos, {
      video_id: pauta.id, data: new Date().toISOString(), status: 'aguardando_aprovacao', categoria: pauta.categoria,
      duracao: res.checagem.duracao, gancho: pauta.roteiro.gancho_fala, titulo: pauta.roteiro.titulo,
      cenas: (pauta.roteiro.cenas || []).length, imagens: Object.keys(res.imagens).length, minutos_producao: Number(minutos),
      formato: res.linha.formato,
      trilha: res.trilha ? res.trilha.arquivo : null,
    });
    // conta ao workflow onde está o arquivo, para ele guardar como artefato
    if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'VIDEO_ID=' + pauta.id + '\nVIDEO_MP4=' + res.mp4 + '\n');
    c.log('pronto: ' + res.checagem.duracao.toFixed(1) + ' s, ' + res.checagem.tamanho_mb + ' MB, ' + im.USO.imagens + ' imagens');
    // Ainda tem pauta esperando vídeo? Pede a próxima produção (ela começa quando esta terminar de salvar).
    // Um vídeo por execução: assim cada vídeo fica guardado com o próprio nome para o lote de sábado.
    const resto = filaDeProducao(lerPautas());
    if (resto.length) {
      c.log('ainda há ' + resto.length + ' na fila de produção: chamando a próxima');
      await c.dispararWorkflow('producao.yml', {});
    }
  } catch (e) {
    await c.avisarErro('produção do vídeo' + (pauta ? ' (' + pauta.id + ')' : ''), e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { montarFrases, montarBlocos, pedidosDeImagem, produzir, precisaVideo, filaDeProducao, BOTOES_VIDEO };
