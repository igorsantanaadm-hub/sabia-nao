// 📦 Robô Sabia Não? — LOTE SEMANAL DO YOUTUBE (Etapa 5)
// Sábado de manhã: junta os vídeos aprovados da semana (segunda a domingo), monta um zip
// e manda no Telegram uma mensagem por vídeo com data, hora, título, descrição e hashtags.
// Você agenda os 7 no Buffer (YouTube e TikTok), que publica pelas APIs oficiais. O robô não publica nada sozinho.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');

const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const PASTA_SAIDA = path.join(c.RAIZ, 'saida');

// ------------------------------------------------------------------ datas da semana que vem
// A partir de hoje (sábado), devolve as datas de segunda a domingo seguintes.
function semanaSeguinte(agora = new Date()) {
  const p = c.partesBR(agora);
  const base = new Date(Date.UTC(p.ano, p.mes - 1, p.dia));
  const ateSegunda = (8 - p.semana) % 7 || 7;    // próxima segunda-feira
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base.getTime() + (ateSegunda + i) * 86400000);
    return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate(), semana: d.getUTCDay() };
  });
}
const doisDig = n => String(n).padStart(2, '0');
const dataBr = d => doisDig(d.dia) + '/' + doisDig(d.mes) + '/' + d.ano;
const nomeDia = d => c.DIAS[d.semana];

// Nome de arquivo seguro: sem acento, sem espaço, sem caractere estranho
function nomeArquivo(posicao, data, hora, titulo) {
  const limpo = String(titulo).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40);
  return posicao + '-' + DIAS_CURTOS[data.semana] + '-' + hora.replace(':', 'h') + '-' + limpo + '.mp4';
}

// ------------------------------------------------------------------ monta a fila da semana
// Pega os vídeos aprovados, na ordem em que foram aprovados, e casa com os dias da semana.
function montarFila(pautas, cfg, agora = new Date()) {
  // rede de segurança: só o que você NÃO agendou no Buffer durante a semana
  const prontos = pautas.filter(p => p.status === 'video_aprovado' && p.video && !p.buffer)
    .sort((a, b) => String(a.video.aprovado_em || a.id).localeCompare(String(b.video.aprovado_em || b.id)));
  // duas edições por dia (config.yml → edicoes: 10h e 19h): os 7 vídeos ocupam as edições a partir de segunda
  const dias = semanaSeguinte(agora);
  const ed = require('./agenda').edicoes(cfg);
  return prontos.slice(0, 7).map((p, i) => {
    const data = dias[Math.floor(i / ed.length)], hora = ed[i % ed.length];
    return { pauta: p, posicao: i + 1, data, hora, arquivo: nomeArquivo(i + 1, data, hora, p.roteiro.titulo) };
  });
}

// ------------------------------------------------------------------ busca o MP4 guardado na produção
// Cada produção guarda o vídeo como "artefato" da execução no GitHub (sem perda de qualidade).
async function baixarArtefato(nome, destino) {
  const repo = process.env.GITHUB_REPOSITORY, token = process.env.GITHUB_TOKEN;
  if (!repo || !token) throw new Error('sem GITHUB_TOKEN para buscar o vídeo guardado');
  const cab = { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' };
  const lista = await (await c.buscar('https://api.github.com/repos/' + repo + '/actions/artifacts?name=' + nome + '&per_page=1', { headers: cab })).json();
  const art = (lista.artifacts || [])[0];
  if (!art) throw new Error('não achei o vídeo guardado "' + nome + '" (pode ter passado dos 30 dias)');
  if (art.expired) throw new Error('o vídeo guardado "' + nome + '" expirou');
  const r = await c.buscar('https://api.github.com/repos/' + repo + '/actions/artifacts/' + art.id + '/zip', { headers: cab }, 300000);
  if (!r.ok) throw new Error('não consegui baixar "' + nome + '": HTTP ' + r.status);
  // descompacta numa pasta só deste vídeo (na pasta do lote já tem os vídeos anteriores, que não podem ser trocados)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'artefato-'));
  const zip = path.join(tmp, 'video.zip');
  fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
  execFileSync('unzip', ['-o', '-j', zip, '-d', tmp], { stdio: 'ignore' });
  const mp4 = fs.readdirSync(tmp).find(a => a.endsWith('.mp4'));
  if (!mp4) throw new Error('o vídeo guardado "' + nome + '" veio sem MP4');
  fs.copyFileSync(path.join(tmp, mp4), destino);
  fs.rmSync(tmp, { recursive: true, force: true });
  return destino;
}

// Plano B: baixar o vídeo do próprio Telegram (o bot guarda o arquivo pelo file_id).
// Serve quando o artefato do GitHub já expirou (passou dos 30 dias).
async function baixarDoTelegram(fileId, destino) {
  if (!fileId) throw new Error('sem cópia no Telegram');
  const info = await c.chamarTelegram('getFile', { file_id: fileId });
  const r = await c.buscar('https://api.telegram.org/file/bot' + c.segredo('TELEGRAM_TOKEN') + '/' + info.file_path, {}, 300000);
  if (!r.ok) throw new Error('download do Telegram: HTTP ' + r.status);
  fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
  return destino;
}

// Busca o vídeo: primeiro o original guardado no GitHub, senão a cópia do Telegram.
async function buscarVideo(pauta, destino) {
  try { return { arquivo: await baixarArtefato('video-' + pauta.id, destino), origem: 'original' }; }
  catch (e) {
    c.log('artefato indisponível (' + e.message + '); tentando o Telegram');
    return { arquivo: await baixarDoTelegram(pauta.video && pauta.video.file_id, destino), origem: 'cópia do Telegram' };
  }
}

// ------------------------------------------------------------------ mensagens do Telegram
function mensagemDoVideo(item) {
  const p = item.pauta, k = p.roteiro;
  return ['📅 ' + item.posicao + '/7 — ' + nomeDia(item.data).toUpperCase() + ' ' + dataBr(item.data) + ' às ' + item.hora,
    '🎬 Arquivo: ' + item.arquivo,
    '', '📝 TÍTULO DO YOUTUBE (copie):', require('./regras').tituloFinal(p),
    '', '📄 LEGENDA DO YOUTUBE (copie; já tem as fontes, o aviso de IA e as hashtags):', require('./regras').legendaRede(p, 'youtube'),
    '', '📄 LEGENDA DO TIKTOK (copie):', require('./regras').legendaRede(p, 'tiktok'),
    '', '⚙️ No Buffer: suba o arquivo que vem logo abaixo, marque YouTube e TikTok (cada um com a sua legenda) e agende para o dia e a hora acima.',
    'YouTube: tipo Short, público. TikTok: ligue "Conteúdo gerado por IA" se o Buffer mostrar a opção.',
  ].join('\n');
}
const BOTAO_LOTE = id => ({ inline_keyboard: [[{ text: '✅ Lote agendado no Buffer', callback_data: 'lt|' + id }]] });

// ------------------------------------------------------------------ principal
async function principal() {
  try {
    const cfg = c.lerConfig();
    const agora = new Date();
    const pautas = fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json'))
      .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
    // sem nenhuma rede no pacote manual (tudo vai sozinho pelo Buffer), o lote não tem o que entregar.
    // Sem mensagem: o "📦 Lote da semana… Nada a fazer" saiu em 07/12, a pedido do Igor (fica só no log).
    if (Array.isArray(cfg.buffer_manual) && !cfg.buffer_manual.length) {
      c.log('lote: nada a fazer (as redes do Buffer estão no automático: config.yml → buffer_auto)');
      return;
    }
    const fila = montarFila(pautas, cfg, agora);

    if (!fila.length) {
      c.log('lote: nada pendente para o YouTube e o TikTok');
      return;
    }

    fs.mkdirSync(PASTA_SAIDA, { recursive: true });
    const faltando = [], copias = [];
    for (const item of fila) {
      try {
        const res = await buscarVideo(item.pauta, path.join(PASTA_SAIDA, item.arquivo));
        if (res.origem !== 'original') copias.push(item.pauta.id);
      } catch (e) { faltando.push(item.pauta.id + ': ' + e.message); c.log('⚠️ ' + e.message); }
    }

    const semana = dataBr(fila[0].data) + ' a ' + dataBr(fila[6] ? fila[6].data : fila[fila.length - 1].data);
    await c.telegram('📦 LOTE DA SEMANA (' + semana + ')\n' + fila.length + ' de 7 vídeos prontos.' +
      (faltando.length ? '\n⚠️ Sem arquivo: ' + faltando.join(' · ') : '') +
      (copias.length ? '\nℹ️ ' + copias.join(', ') + ': usei a cópia do Telegram (o original guardado expirou).' : '') +
      '\n\nCada vídeo vem a seguir: o texto e, logo abaixo, o arquivo original (salve e suba no Buffer, para YouTube e TikTok). ' +
      'Se preferir o computador, o zip com todos está na aba Actions (execução "Lote semanal", em "Artifacts").');

    for (const item of fila) {
      const ids = await c.telegram(mensagemDoVideo(item));
      // o arquivo original vai como documento (o Telegram não recomprime), para salvar no celular e subir no Buffer
      const mp4 = path.join(PASTA_SAIDA, item.arquivo);
      if (fs.existsSync(mp4)) {
        try { const m = await c.telegramArquivo('sendDocument', { caption: '🎬 ' + item.arquivo }, { document: mp4 }); ids.push(m.message_id); }
        catch (e) { c.log('⚠️ não consegui mandar ' + item.arquivo + ': ' + e.message); }
      }
      item.pauta.publicacao = { lote: semana, posicao: item.posicao, arquivo: item.arquivo,
        data: dataBr(item.data), hora: item.hora, montado_em: agora.toISOString() };
      item.pauta.status = 'no_lote';
      (item.pauta.mensagens = item.pauta.mensagens || []).push(...ids);
      c.salvarJson(path.join(c.ARQ.pautas, item.pauta.id + '.json'), item.pauta);
      await c.dormir(1200);
    }
    await c.telegram('👆 Depois de agendar os ' + fila.length + ' no Buffer (YouTube e TikTok), toque no botão abaixo.', BOTAO_LOTE(fila[0].pauta.id));
    c.log('lote de ' + fila.length + ' vídeos montado');
  } catch (e) {
    await c.avisarErro('lote semanal', e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { semanaSeguinte, montarFila, buscarVideo, nomeArquivo, mensagemDoVideo, BOTAO_LOTE, dataBr, nomeDia, PASTA_SAIDA };
