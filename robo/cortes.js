// ✂️ Cortes que seguram quem está assistindo (01/01/2027). Cada um tem a sua chave no config.yml; sem a chave, o vídeo sai como antes.
//   corte_zero: true   → tira o silêncio antes da 1ª palavra: o vídeo começa já na fala;
//   corte_j_seg: 0.4   → "corte em J": a voz da próxima cena começa e a imagem só troca 0,4 s depois (vale de 0,3 a 0,5).
//                        O áudio não muda de lugar: quem atrasa é a imagem. Só nas montagens palco e palito.
const path = require('path');
const { execFileSync } = require('child_process');
const sinc = require('./sincronia');

const PASSO = 0.01;          // sincronia.volumes mede o volume a cada 10 milésimos de segundo
const FOLGA = 0.03;          // sobra antes da 1ª sílaba, para não comer o começo dela
const CONSOANTE = 0.12;      // até onde procurar uma consoante fraca (s, f, p) antes do som forte
const CENA_MIN = 1.5;        // a imagem de cada cena fica na tela pelo menos isto; cena curta atrasa menos, ou nada
const ULTIMA_MIN = 2.2;      // a última precisa de mais: nela cabem o convite para seguir e a volta ao 1º quadro

// ------------------------------------------------------------------ corte zero
// volumes do áudio → segundo em que o vídeo deve começar (puro, testável). 0 = não há o que tirar
function inicioDaFala(v) {
  const o = v.slice().sort((a, b) => a - b), alto = o[Math.floor(o.length * 0.85)] || 0;
  if (!alto) return 0;
  // fala de verdade = 3 medidas fortes seguidas (um estalo sozinho não conta)
  let i = v.findIndex((_, k) => k + 2 < v.length && [0, 1, 2].every(n => v[k + n] > alto * 0.15));
  if (i < 0) return 0;
  // volta um pouco enquanto ainda houver som: é a consoante que abre a palavra
  for (let n = 0; n < CONSOANTE / PASSO && i > 0 && v[i - 1] > alto * 0.03; n++) i--;
  return Math.max(0, +(i * PASSO - FOLGA).toFixed(3));
}
// audio = { destino, duracao } do 1º bloco → o mesmo, sem o silêncio do começo
function tirarSilencioInicial(audio, pasta) {
  const tirar = inicioDaFala(sinc.volumes(audio.destino));
  if (tirar < 0.02 || audio.duracao - tirar < 0.5) return Object.assign({ tirado: 0 }, audio);
  const destino = path.join(pasta, 'voz-inicio.wav');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', audio.destino, '-af', 'atrim=start=' + tirar + ',asetpts=PTS-STARTPTS,afade=t=in:d=0.005', '-c:a', 'pcm_s16le', destino]);
  return { destino, duracao: audio.duracao - tirar, tirado: tirar };
}

// ------------------------------------------------------------------ corte em J
const segundosDoJ = cfg => { const n = Number((cfg || {}).corte_j_seg); return n > 0 ? Math.min(0.5, Math.max(0.3, n)) : 0; };
// linha do tempo (palco.linhaDoTempo) → a mesma, com cada imagem entrando "atraso" segundos depois da 1ª palavra da cena.
// A soma não muda. "proximas" = palavras da cena seguinte, que já se ouvem com esta imagem na tela. Puro, testável.
function atrasarImagem(linha, atraso) {
  if (!atraso || linha.length < 2) return linha;
  const ult = linha.length - 1, total = linha[ult].ini + linha[ult].dur;
  const inis = linha.map((x, i) => {
    if (!i || !x.palavras.length) return x.ini;
    const limite = x.ini + x.dur - (i === ult ? ULTIMA_MIN : CENA_MIN);
    return +Math.max(x.ini, Math.min(x.palavras[0].ini + atraso, limite)).toFixed(3);
  });
  return linha.map((x, i) => Object.assign({}, x, { ini: inis[i], dur: (i === ult ? total : inis[i + 1]) - inis[i], corte_j: true,
    proximas: i === ult ? [] : linha[i + 1].palavras }));
}
// hora da palavra dentro da cena (o objeto entra 0,08 s antes dela). No corte em J as 1ªs palavras vêm antes da imagem: entra logo no começo
const naCena = (x, palavra) => { const s = +(palavra.ini - x.ini - 0.08).toFixed(3); return x.corte_j ? Math.max(0.05, s) : s; };
// o que se ouve enquanto a imagem está na tela (boca do polvo), contado do começo dela
const falasDaCena = x => x.palavras.concat((x.proximas || []).filter(p => p.ini < x.ini + x.dur)).map(p => [+(p.ini - x.ini).toFixed(2), +(p.fim - x.ini).toFixed(2)]);
// a legenda segue a VOZ: a da próxima cena já aparece com a imagem desta. cortar = palco.legendas
function legendasDaCena(x, cortar) {
  const minhas = cortar(x.palavras), prox = x.proximas && x.proximas.length ? cortar(x.proximas) : [];
  if (!prox.length) return minhas;
  return minhas.map(l => Object.assign({}, l, { fim: Math.min(l.fim, prox[0].ini) })).concat(prox.filter(l => l.ini - 0.04 < x.ini + x.dur));
}
module.exports = { inicioDaFala, tirarSilencioInicial, segundosDoJ, atrasarImagem, naCena, falasDaCena, legendasDaCena, FOLGA, CENA_MIN, ULTIMA_MIN };
