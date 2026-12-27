// 🎬 Montagem do vídeo com FFmpeg: telas (PNG) + narração (WAV) + trilha opcional → MP4 vertical.
// Cada segmento é uma legenda na tela. O zoom é lento e contínuo dentro da mesma cena.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');
const v = require('./visual');

const FPS = 30;
const ZOOM = 0.07;          // 7% de aproximação ao longo da cena
const VOLUME_TRILHA = 0.22; // volume da trilha nas pausas; enquanto a voz fala, ela abaixa sozinha (ducking)

const ff = (args, rotulo) => {
  try { return execFileSync('ffmpeg', ['-y', '-v', 'error'].concat(args), { encoding: 'utf8', maxBuffer: 1e8 }); }
  catch (e) { throw new Error('FFmpeg (' + rotulo + '): ' + String(e.stderr || e.message).slice(0, 400)); }
};
const sonda = (arquivo, campo = 'format=duration') => Number(execFileSync('ffprobe',
  ['-v', 'error', '-show_entries', campo, '-of', 'csv=p=0', arquivo], { encoding: 'utf8' }).trim().split(',')[0]);

// Lista de arquivos para o FFmpeg juntar (formato "concat")
function listaConcat(arquivos, destino) {
  fs.writeFileSync(destino, arquivos.map(a => "file '" + path.resolve(a).replace(/'/g, "'\\''") + "'").join('\n') + '\n');
  return destino;
}

// Trilha em domínio público, sorteada da biblioteca assets/trilhas/ (robo/trilhas.js), sem repetir as últimas.
// Devolve { caminho, info } ou null (sem trilha, o vídeo sai só com a voz).
function acharTrilha() {
  const t = require('./trilhas');
  const escolhida = t.sortearTrilha(t.lerCatalogo(), t.ultimasUsadas());
  return escolhida ? { caminho: path.join(t.PASTA, escolhida.arquivo), info: escolhida } : null;
}

// ------------------------------------------------------------------ 1. cada segmento vira um clipe com zoom
function clipeDoSegmento(seg, destino) {
  // seg.quadros vem calculado pelo tempo acumulado (producao.js → quadrosAcumulados), para a soma dos clipes
  // bater com o áudio mesmo com muitos clipes curtos (legenda palavra por palavra)
  const quadros = seg.quadros || Math.max(2, Math.round(seg.duracao * FPS));
  // zoom contínuo: o segmento começa onde o anterior da mesma cena parou
  const z0 = 1 + ZOOM * seg.zoomInicio, z1 = 1 + ZOOM * seg.zoomFim;
  const z = z0 === z1 || quadros < 2 ? z0.toFixed(4) : z0.toFixed(4) + '+' + (z1 - z0).toFixed(4) + '*on/' + (quadros - 1);
  ff(['-loop', '1', '-i', seg.tela, '-t', (quadros / FPS).toFixed(4),
    '-filter_complex', 'scale=' + (v.LARGURA * 2) + ':' + (v.ALTURA * 2) + ':flags=lanczos,' +
      "zoompan=z='" + z + "':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=" + quadros + ':s=' + v.LARGURA + 'x' + v.ALTURA + ':fps=' + FPS,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', destino], 'clipe ' + path.basename(seg.tela));
  return destino;
}

// ------------------------------------------------------------------ 2. monta o vídeo completo
// segmentos: [{ tela, duracao, zoomInicio, zoomFim }] (legendas) · audios: WAVs da narração, na ordem
// trilha: { caminho } de acharTrilha() (opcional)
function montar(segmentos, audios, pasta, destino, trilha) {
  const clipes = segmentos.map((s, i) => clipeDoSegmento(s, path.join(pasta, 'clipe' + String(i).padStart(3, '0') + '.mp4')));
  const semSom = path.join(pasta, 'sem-som.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', listaConcat(clipes, path.join(pasta, 'clipes.txt')), '-c', 'copy', semSom], 'juntar clipes');
  return finalizar(semSom, audios, pasta, destino, trilha);
}

// montagem ANIMADA: os quadros já vêm prontos (robo/animacao.js); aqui só viram vídeo e ganham voz e trilha
function montarDeQuadros(padrao, audios, pasta, destino, trilha) {
  const semSom = path.join(pasta, 'sem-som.mp4');
  ff(['-framerate', String(FPS), '-i', padrao, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', semSom], 'juntar quadros');
  return finalizar(semSom, audios, pasta, destino, trilha);
}

// Filtro da imagem na montagem final: SEM escurecer o começo nem o fim (25/12/2026, veio do Giro 60).
// O quadro 0 é a capa e a 1ª imagem no feed (saía preto), e as redes repetem o vídeo: o preto do fim virava um corte seco.
// O som continua terminando com um fade curto (sem estalo).
const filtroImagem = () => '[0:v]null[video]';

// voz + trilha (abaixa quando a voz fala) + volume parelho + fade só no som, por cima do vídeo sem som
function finalizar(semSom, audios, pasta, destino, trilha) {
  const narracao = path.join(pasta, 'narracao.wav');
  ff(['-f', 'concat', '-safe', '0', '-i', listaConcat(audios, path.join(pasta, 'audios.txt')),
    '-c', 'copy', narracao], 'juntar narração');

  const total = sonda(semSom);
  const args = ['-i', semSom, '-i', narracao];
  let filtro = '';
  if (trilha && trilha.caminho && fs.existsSync(trilha.caminho)) {
    args.push('-stream_loop', '-1', '-i', trilha.caminho);
    // a voz comanda o volume da música: quando ela fala, a trilha abaixa (sidechain); nas pausas, volta
    filtro += '[1:a]asplit=2[voz][guia];' +
      '[2:a]aformat=channel_layouts=stereo,volume=' + VOLUME_TRILHA + ',afade=t=in:d=0.3,afade=t=out:st=' + Math.max(0, total - 1.2).toFixed(2) + ':d=1.2[musica];' +
      '[guia]aformat=channel_layouts=stereo[guia2];' +
      '[musica][guia2]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=350[cama];' +
      '[voz]aformat=channel_layouts=stereo[voz2];' +
      '[voz2][cama]amix=inputs=2:duration=first:dropout_transition=0[mix];';
  } else filtro += '[1:a]anull[mix];';
  // volume parelho entre os vídeos (padrão de streaming) e fade no fim
  filtro += '[mix]loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=out:st=' + Math.max(0, total - 0.4).toFixed(2) + ':d=0.4[audio];' +
    filtroImagem();
  ff(args.concat(['-filter_complex', filtro, '-map', '[video]', '-map', '[audio]',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.1',
    ...require('./fabrica').tetoDeTamanho(total),   // 26/12/2026: estilo pontilhado passava dos 50 MB do Telegram e o vídeo era refeito sem o estilo
    '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', '-shortest', destino]), 'montagem final');
  return destino;
}

// ------------------------------------------------------------------ 3. checagem técnica
// Confere o que as redes exigem. Devolve a lista de problemas (vazia = tudo certo).
function conferir(arquivo, cfg) {
  // 25/12/2026: a fábrica arruma o que dá (tela preta, imagem parada, volume) ANTES da conferência; o que sobrar volta em "refazer"
  const conserto = require('fabrica/robos/conserto').consertar(arquivo);
  const problemas = [];
  const dados = execFileSync('ffprobe', ['-v', 'error', '-show_entries',
    'stream=width,height,codec_type,codec_name,r_frame_rate:format=duration,size', '-of', 'json', arquivo], { encoding: 'utf8' });
  const j = JSON.parse(dados);
  const video = (j.streams || []).find(s => s.codec_type === 'video');
  const audio = (j.streams || []).find(s => s.codec_type === 'audio');
  const dur = Number(j.format.duration), mb = Number(j.format.size) / 1048576;
  if (!video) problemas.push('vídeo sem imagem');
  else if (video.width !== v.LARGURA || video.height !== v.ALTURA) problemas.push('tamanho ' + video.width + 'x' + video.height + ' (deveria ser ' + v.LARGURA + 'x' + v.ALTURA + ')');
  if (!audio) problemas.push('vídeo sem áudio');
  // 09/12: o mínimo é o da agenda (agenda_min_seg, decisão do Igor em 08/12: os vídeos de 14-24 s entram na fila).
  // Antes valia duracao_min_seg (25) e o revisor mandava refazer vídeo curto, o que não muda a duração e só gastava cota.
  const minimo = Number(cfg.agenda_min_seg) > 0 ? Math.min(Number(cfg.agenda_min_seg), cfg.duracao_min_seg) : cfg.duracao_min_seg;
  if (dur < minimo) problemas.push('curto demais: ' + dur.toFixed(1) + ' s');
  if (dur > cfg.duracao_max_seg + 5) problemas.push('longo demais: ' + dur.toFixed(1) + ' s');
  if (mb > 45) problemas.push('arquivo grande: ' + mb.toFixed(1) + ' MB (o bot do Telegram envia até 50 MB)');
  return { problemas, duracao: dur, tamanho_mb: Number(mb.toFixed(1)), avisos: conserto.avisos, consertos: conserto.consertos, refazer: conserto.refazer };
}

module.exports = { montar, montarDeQuadros, finalizar, filtroImagem, conferir, acharTrilha, sonda, FPS };
