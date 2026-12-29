// 🎯 A hora em que cada palavra é dita, para a legenda andar junto com a voz (29/12/2026). [motor]
// O faster-whisper (grátis, no próprio servidor, sem chave) escuta cada trecho gravado; o texto na tela é sempre o do roteiro.
// Reserva, trecho a trecho: sincronia.js (acha as pausas pelo volume). Falhou tudo: null, e a legenda sai pela conta antiga.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');
const sinc = require('./sincronia');

// textos e wavs na mesma ordem → [[{ p, ini, fim }] | null], em segundos dentro de cada áudio
function medir(textos, wavs, pasta) {
  let sons;
  try { sons = wavs.map(w => sinc.acharPausas(sinc.volumes(w))); }
  catch (e) { c.log('legenda: não consegui medir o áudio (' + e.message.slice(0, 120) + ')'); return textos.map(() => null); }
  let ouvidas = [];
  try {
    const pedido = path.join(pasta, 'pedido-palavras.json');
    fs.writeFileSync(pedido, JSON.stringify(textos.map((texto, i) => ({ wav: wavs[i], texto, ini: sons[i].ini, fim: sons[i].fim, pausas: sons[i].pausas.map(q => [q.a, q.b]) }))));
    const saida = execFileSync(process.env.PYTHON || 'python3', [path.join(__dirname, '..', 'ferramentas', 'palavras.py'), pedido],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], timeout: 10 * 60000, maxBuffer: 1 << 26 });
    ouvidas = JSON.parse(saida.trim().split('\n').pop());
  } catch (e) { c.log('legenda: sem o faster-whisper (' + e.message.slice(0, 120) + '); usando as pausas do áudio'); }
  c.log('legenda: hora das palavras medida em ' + ouvidas.filter(Boolean).length + ' de ' + textos.length + ' trechos (o resto pelas pausas)');
  return textos.map((texto, i) => {
    if (ouvidas[i]) return ouvidas[i].map(([ini, fim, p]) => ({ p, ini, fim }));
    try { return sinc.encaixar(String(texto).trim().split(/\s+/).filter(Boolean), sons[i]); } catch { return null; }
  });
}

// Acerta as legendas de UM bloco: cada uma começa junto com a 1ª palavra dela (a soma continua sendo a duração do áudio).
// Legenda com "ativa" (karaokê do Sabia Não?) vale uma palavra só. Texto que não bate com os horários: fica como estava. Puro, testável.
function acertar(segs, horas, duracao) {
  const n = segs.map(s => s.ativa != null ? 1 : String(s.legenda).trim().split(/\s+/).filter(Boolean).length);
  if (!horas || !segs.length || n.includes(0) || n.reduce((a, b) => a + b, 0) !== horas.length || horas[horas.length - 1].ini >= duracao) return segs;
  let k = 0;
  const primeiras = n.map(x => { const i = k; k += x; return i; });
  segs.forEach((s, i) => {
    const ini = i ? horas[primeiras[i]].ini : 0, fim = i + 1 < segs.length ? horas[primeiras[i + 1]].ini : duracao;
    s.duracao = fim - ini;
    if (s.ativa != null) return;
    const w = horas.slice(primeiras[i], primeiras[i] + n[i]);
    s.palavras = w.map((x, j) => ({ p: x.p, inicio: x.ini - ini, fim: j + 1 < w.length ? w[j + 1].ini - ini : s.duracao }));
  });
  return segs;
}
module.exports = { medir, acertar };
