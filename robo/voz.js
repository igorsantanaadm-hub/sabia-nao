// 🎙️ Narração com Kokoro-82M. O modelo roda no próprio servidor (CPU), sem custo e sem API.
// Este arquivo só prepara os trechos e chama o script Python ferramentas/voz.py.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');

// Arquivos do modelo (baixados do GitHub oficial do kokoro-onnx; ficam em cache no servidor)
const PASTA_MODELO = process.env.KOKORO_DIR || path.join(c.RAIZ, '.kokoro');
const ARQUIVOS = {
  modelo: { nome: 'kokoro-v1.0.int8.onnx', url: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx' },
  vozes: { nome: 'voices-v1.0.bin', url: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin' },
};

function caminhos() {
  return { modelo: path.join(PASTA_MODELO, ARQUIVOS.modelo.nome), vozes: path.join(PASTA_MODELO, ARQUIVOS.vozes.nome) };
}
async function baixarModelo() {
  fs.mkdirSync(PASTA_MODELO, { recursive: true });
  for (const { nome, url } of Object.values(ARQUIVOS)) {
    const destino = path.join(PASTA_MODELO, nome);
    if (fs.existsSync(destino) && fs.statSync(destino).size > 1e6) continue;
    c.log('baixando ' + nome + ' (só na primeira vez)');
    const r = await c.buscar(url, {}, 600000);
    if (!r.ok) throw new Error('não consegui baixar ' + nome + ': HTTP ' + r.status);
    fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
  }
}

// ------------------------------------------------------------------ divisão do texto
// A NARRAÇÃO é gerada por frase (assim a entonação fica natural).
// A LEGENDA é dividida em pedaços curtos, fáceis de ler, e a duração de cada pedaço
// é proporcional ao tamanho dele dentro da frase.
const PALAVRAS_MAX = 7;
// Palavras que não podem ficar sozinhas no fim de uma linha de legenda
const FRACAS = new Set(('de da do das dos em no na nos nas por pelo pela para pra com sem sob sobre entre ate ' +
  'que quem qual e ou mas nem se a o as os um uma uns umas ao aos à às seu sua seus suas').split(' '));
const semAcento = w => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function frases(texto) {
  return String(texto || '').trim().split(/(?<=[.!?…])\s+/).map(f => f.trim()).filter(Boolean);
}

// Divide UMA frase em pedaços de legenda, cortando em lugar natural (depois de vírgula,
// e nunca deixando preposição ou artigo sozinho no fim da linha).
function dividirLegenda(frase) {
  const palavras = String(frase || '').trim().split(/\s+/).filter(Boolean);
  if (palavras.length <= PALAVRAS_MAX) return [frase.trim()];
  const partes = Math.ceil(palavras.length / PALAVRAS_MAX);
  const alvo = Math.ceil(palavras.length / partes);
  const saida = [];
  let i = 0;
  while (i < palavras.length) {
    let fim = Math.min(i + alvo, palavras.length);
    if (fim < palavras.length) {
      // prefere cortar logo depois de uma vírgula perto do alvo
      const virgula = palavras.slice(i, fim + 2).findIndex((w, j) => j >= alvo - 3 && /[,;:]$/.test(w));
      if (virgula >= 0) fim = i + virgula + 1;
      // nunca termina em palavra fraca
      while (fim > i + 2 && FRACAS.has(semAcento(palavras[fim - 1].replace(/[^\wÀ-ÿ]/g, '')))) fim--;
    }
    saida.push(palavras.slice(i, fim).join(' '));
    i = fim;
  }
  return saida;
}

// Reparte a duração de uma frase entre os pedaços de legenda, pelo tamanho de cada um
function repartirDuracao(pedacos, duracao) {
  const pesos = pedacos.map(p => Math.max(4, p.length));
  const total = pesos.reduce((a, b) => a + b, 0);
  const durs = pesos.map(p => (p / total) * duracao);
  // acerta o arredondamento no último pedaço, para a soma bater exatamente
  const somaMenosUm = durs.slice(0, -1).reduce((a, b) => a + b, 0);
  durs[durs.length - 1] = duracao - somaMenosUm;
  return durs;
}

// ------------------------------------------------------------------ geração
// trechos = [{ texto, destino }] → devolve [{ destino, duracao }]
async function gerar(trechos, cfg, pasta) {
  await baixarModelo();
  const pedido = path.join(pasta, 'pedido-voz.json');
  c.salvarJson(pedido, Object.assign(caminhos(), { voz: cfg.voz || 'pf_dora', velocidade: cfg.velocidade_voz || 1.0, trechos }));
  const saida = execFileSync('python3', [path.join(c.RAIZ, 'ferramentas', 'voz.py'), pedido],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 10 * 1024 * 1024 });
  return JSON.parse(saida.trim().split('\n').pop());
}

module.exports = { gerar, frases, dividirLegenda, repartirDuracao, baixarModelo, caminhos, PASTA_MODELO, PALAVRAS_MAX };
