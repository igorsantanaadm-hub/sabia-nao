// 🧪 TESTE do HyperFrames: conteúdo (videos/<id>/conteudo.json) + visual (template/index.html) → MP4.
// Uso: node montar.js S261215-1      (só --projeto = para antes do render)
// Aproveita do robô, sem mudar nada lá: a voz Kokoro (robo/voz.js), a divisão da fala em blocos (robo/producao.js)
// e o horário de cada palavra (robo/sincronia.js).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const RAIZ = path.resolve(__dirname, '..', '..');
const { montarBlocos } = require(path.join(RAIZ, 'robo', 'producao.js'));
const voz = require(path.join(RAIZ, 'robo', 'voz.js'));
const { horarios } = require(path.join(RAIZ, 'robo', 'sincronia.js'));

const FPS = 30;
const rodar = (cmd, args, op = {}) => execFileSync(cmd, args, Object.assign({ stdio: 'inherit' }, op));
const tempos = {};
async function medir(nome, fn) { const t = Date.now(); const r = await fn(); tempos[nome] = +((Date.now() - t) / 1000).toFixed(1); return r; }

// Cada bloco de fala vira uma cena, com a hora de cada palavra; a legenda usa o mesmo corte de frases do robô
function montarTempos(conteudo, blocos, audios) {
  let t = 0;
  const cenas = [], legendas = [];
  blocos.forEach((b, i) => {
    const parte = b.tipo === 'cena' ? conteudo.cenas[b.cena] : conteudo[b.tipo];
    const inicio = t, fim = t + audios[i].duracao;
    cenas.push({ tipo: b.tipo, inicio, fim, tela: parte.tela, imagem: parte.imagem || null });
    const horas = horarios(b.texto, audios[i].destino);
    let n = 0;
    for (const f of b.frases) for (const pedaco of voz.dividirLegenda(f.texto)) {
      const palavras = pedaco.trim().split(/\s+/).map(p => { const h = horas[n++]; return { p, ini: inicio + h.ini, fim: inicio + h.fim }; });
      legendas.push({ palavras });
    }
    t = fim;
  });
  // cada legenda fica na tela até a próxima começar
  legendas.forEach((l, i) => { l.inicio = i ? l.palavras[0].ini : 0; if (i) legendas[i - 1].fim = l.inicio; });
  legendas[legendas.length - 1].fim = t;
  return { total: Math.ceil(t * FPS) / FPS, cenas, legendas };
}

// Voz + trilha com a MESMA receita do motor atual (robo/video.js → finalizar), para a comparação ser justa
function misturarAudio(audios, trilha, total, pasta) {
  const lista = path.join(pasta, 'audios.txt'), narracao = path.join(pasta, 'narracao.wav'), destino = path.join(pasta, 'audio.wav');
  fs.writeFileSync(lista, audios.map(a => "file '" + a.destino + "'").join('\n') + '\n');
  rodar('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', narracao]);
  const filtro = '[0:a]apad=whole_dur=' + total + ',aformat=channel_layouts=stereo,asplit=2[voz][guia];' +
    '[1:a]aformat=channel_layouts=stereo,volume=0.22,afade=t=in:d=0.3,afade=t=out:st=' + (total - 1.2) + ':d=1.2[musica];' +
    '[musica][guia]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=350[cama];' +
    '[voz][cama]amix=inputs=2:duration=first:dropout_transition=0,loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=out:st=' + (total - 0.4) + ':d=0.4';
  rodar('ffmpeg', ['-y', '-v', 'error', '-i', narracao, '-stream_loop', '-1', '-i', trilha, '-filter_complex', filtro, '-t', String(total), '-ar', '44100', destino]);
  return destino;
}

async function principal() {
  const id = process.argv[2];
  if (!/^S\d{6}-\d+$/.test(id || '')) throw new Error('diga o id do vídeo (ex.: S261215-1)');
  const origem = path.join(__dirname, 'videos', id);
  const conteudo = JSON.parse(fs.readFileSync(path.join(origem, 'conteudo.json'), 'utf8'));
  const saida = path.join(__dirname, 'saida', id), projeto = path.join(saida, 'projeto'), assets = path.join(projeto, 'assets');
  fs.rmSync(saida, { recursive: true, force: true });
  fs.mkdirSync(assets, { recursive: true });

  // 1. voz, um áudio por bloco
  const blocos = montarBlocos({ gancho_tela: conteudo.gancho.tela, gancho_fala: conteudo.gancho.fala, cenas: conteudo.cenas,
    fechamento_tela: conteudo.fechamento.tela, fechamento_fala: conteudo.fechamento.fala });
  const audios = await medir('voz', () => voz.gerarKokoro(blocos, { voz: conteudo.voz.nome, velocidade_voz: conteudo.voz.velocidade }, saida));

  // 2. horários e projeto do HyperFrames (template + dados + arquivos)
  await medir('preparo', () => {
    const tempo = montarTempos(conteudo, blocos, audios);
    fs.writeFileSync(path.join(saida, 'tempos.json'), JSON.stringify(tempo, null, 1));
    fs.copyFileSync(misturarAudio(audios, path.join(RAIZ, 'assets', 'trilhas', conteudo.trilha), tempo.total, saida), path.join(assets, 'audio.wav'));
    for (const foto of new Set(tempo.cenas.map(c => c.imagem).filter(Boolean))) fs.copyFileSync(path.join(origem, foto), path.join(assets, foto));
    for (const p of [500, 600, 700]) fs.copyFileSync(path.join(RAIZ, 'assets', 'fontes', 'fredoka-latin-' + p + '-normal.woff2'), path.join(assets, 'fredoka-' + p + '.woff2'));
    fs.copyFileSync(path.join(RAIZ, 'assets', 'marca', 'logo-texto.png'), path.join(assets, 'logo-texto.png'));
    fs.copyFileSync(require.resolve('gsap/dist/gsap.min.js'), path.join(assets, 'gsap.min.js'));
    fs.copyFileSync(require.resolve('lottie-web/build/player/lottie_light.min.js'), path.join(assets, 'lottie.min.js'));
    const json = o => JSON.stringify(o).replace(/</g, '\\u003c');
    const dados = Object.assign({ serie: conteudo.serie, chamada: conteudo.fechamento.chamada }, tempo);
    fs.writeFileSync(path.join(assets, 'dados.js'), 'window.VIDEO = ' + json(dados) + ';\nwindow.POLVO = ' +
      json(JSON.parse(fs.readFileSync(path.join(RAIZ, 'assets', 'marca', 'polvo-animado.json'), 'utf8'))) + ';\n');
    fs.writeFileSync(path.join(projeto, 'index.html'), fs.readFileSync(path.join(__dirname, 'template', 'index.html'), 'utf8').replaceAll('{{DURACAO}}', String(tempo.total)));
  });
  if (process.argv.includes('--projeto')) return console.log('projeto pronto em ' + projeto);

  // 3. render local. CRF 23 = a mesma qualidade final do motor atual. Sem telemetria.
  const mp4 = path.join(saida, id + '-hyperframes.mp4');
  await medir('render', () => rodar(path.join(__dirname, 'node_modules', '.bin', 'hyperframes'),
    ['render', projeto, '--output', mp4, '--fps', String(FPS), '--crf', '23', '--strict', '--no-best-effort'],
    { env: Object.assign({}, process.env, { HYPERFRAMES_NO_TELEMETRY: '1' }) }));
  fs.writeFileSync(path.join(saida, 'medidas.json'), JSON.stringify({ id, segundos: tempos, tamanho_mb: +(fs.statSync(mp4).size / 1048576).toFixed(2) }, null, 1));
  console.log(fs.readFileSync(path.join(saida, 'medidas.json'), 'utf8'));
}
principal().catch(e => { console.error(e); process.exit(1); });
