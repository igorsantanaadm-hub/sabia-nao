// 🎬 Montagem do vídeo com FFmpeg: imagens animadas (MP4 sem som, do robo/visual.js) + narração (WAV)
// + trilha opcional + efeitos sonoros → MP4 vertical.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');
const v = require('./visual');

const FADE = 0.25;          // fade de entrada e saída, em segundos
const VOLUME_TRILHA = 0.22; // volume da trilha nas pausas; enquanto a voz fala, ela abaixa sozinha (ducking)
const VOLUME_EFEITOS = 0.35; // "whoosh", "pop" e tique-taque: baixinhos, para não brigar com a voz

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

// ------------------------------------------------------------------ 1. efeitos sonoros (feitos aqui, sem arquivo de ninguém)
// Sons curtinhos sintetizados pelo próprio FFmpeg: nada é baixado, então não há direito autoral.
const SONS = {
  whoosh: ['-f', 'lavfi', '-i', 'anoisesrc=d=0.45:c=pink:a=0.5:seed=7', '-af', 'bandpass=f=1400:width_type=o:w=2.5,afade=t=in:d=0.22,afade=t=out:st=0.22:d=0.23,volume=0.55'],
  pop: ['-f', 'lavfi', '-i', "aevalsrc='0.8*sin(2*PI*(420+2600*t)*t)*exp(-28*t)':d=0.16:s=44100"],
  tique: ['-f', 'lavfi', '-i', "aevalsrc='0.6*sin(2*PI*1900*t)*exp(-70*t)':d=0.07:s=44100"],
  acerto: ['-f', 'lavfi', '-i', "aevalsrc='0.45*(sin(2*PI*1046*t)+0.7*sin(2*PI*1568*t)*gt(t,0.09))*exp(-5*t)':d=0.7:s=44100"],
};
// Junta todos os efeitos da linha do tempo numa faixa só, do tamanho do vídeo. efeitos = [{ t, tipo }]
function faixaDeEfeitos(efeitos, total, pasta) {
  const lista = (efeitos || []).filter(e => SONS[e.tipo] && e.t >= 0 && e.t < total);
  if (!lista.length) return null;
  const arquivos = {};
  for (const tipo of new Set(lista.map(e => e.tipo))) {
    arquivos[tipo] = path.join(pasta, 'efeito-' + tipo + '.wav');
    ff(SONS[tipo].concat(['-ar', '44100', '-ac', '2', arquivos[tipo]]), 'efeito ' + tipo);
  }
  const args = ['-f', 'lavfi', '-t', total.toFixed(3), '-i', 'anullsrc=r=44100:cl=stereo'];
  let filtro = '';
  lista.forEach((e, i) => {
    args.push('-i', arquivos[e.tipo]);
    const ms = Math.round(e.t * 1000);
    filtro += '[' + (i + 1) + ':a]adelay=' + ms + '|' + ms + '[e' + i + '];';
  });
  filtro += '[0:a]' + lista.map((e, i) => '[e' + i + ']').join('') + 'amix=inputs=' + (lista.length + 1) + ':duration=first:normalize=0[sai]';
  const destino = path.join(pasta, 'efeitos.wav');
  ff(args.concat(['-filter_complex', filtro, '-map', '[sai]', destino]), 'faixa de efeitos');
  return destino;
}

// ------------------------------------------------------------------ 2. monta o vídeo completo
// semSom: MP4 com as imagens (robo/visual.js) · audios: WAVs da narração, na ordem
// trilha: { caminho } de acharTrilha() (opcional) · efeitos: [{ t, tipo }] da linha do tempo (opcional)
function montar(semSom, audios, pasta, destino, trilha, efeitos) {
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
      '[voz2][cama]amix=inputs=2:duration=first:dropout_transition=0[base];';
  } else filtro += '[1:a]aformat=channel_layouts=stereo[base];';
  const sfx = faixaDeEfeitos(efeitos, total, pasta);
  if (sfx) {
    args.push('-i', sfx);
    filtro += '[' + (args.filter(a => a === '-i').length - 1) + ':a]volume=' + VOLUME_EFEITOS + '[sfx];[base][sfx]amix=inputs=2:duration=first:normalize=0[mix];';
  } else filtro += '[base]anull[mix];';
  // volume parelho entre os vídeos (padrão de streaming) e fade no fim
  filtro += '[mix]loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=out:st=' + Math.max(0, total - 0.4).toFixed(2) + ':d=0.4[audio];' +
    '[0:v]fade=t=in:st=0:d=' + FADE + ',fade=t=out:st=' + Math.max(0, total - FADE).toFixed(2) + ':d=' + FADE + '[video]';
  ff(args.concat(['-filter_complex', filtro, '-map', '[video]', '-map', '[audio]',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.1',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', '-shortest', destino]), 'montagem final');
  return destino;
}

// ------------------------------------------------------------------ 3. checagem técnica
// Confere o que as redes exigem. Devolve a lista de problemas (vazia = tudo certo).
function conferir(arquivo, cfg) {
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
  if (dur < cfg.duracao_min_seg) problemas.push('curto demais: ' + dur.toFixed(1) + ' s');
  if (dur > cfg.duracao_max_seg + 5) problemas.push('longo demais: ' + dur.toFixed(1) + ' s');
  if (mb > 45) problemas.push('arquivo grande: ' + mb.toFixed(1) + ' MB (o bot do Telegram envia até 50 MB)');
  return { problemas, duracao: dur, tamanho_mb: Number(mb.toFixed(1)) };
}

module.exports = { montar, conferir, acharTrilha, sonda, faixaDeEfeitos };
