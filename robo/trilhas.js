// 🎵 Trilhas sonoras grátis: busca no Openverse (acervo aberto do WordPress, API oficial e sem chave)
// músicas em DOMÍNIO PÚBLICO (CC0 ou "public domain mark"): servem para uso comercial e dispensam crédito.
// Decisão do Igor (22/11/2026): o robô escolhe sozinho, sem aprovação de cada música.
// Cada faixa baixada fica em assets/trilhas/ (cortada em até 90 s) e anotada em assets/trilhas/catalogo.json
// com a licença e o link da fonte. A produção sorteia uma por vídeo, sem repetir as últimas.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const c = require('./comum');

const PASTA = path.join(c.RAIZ, 'assets', 'trilhas');
const CATALOGO = path.join(PASTA, 'catalogo.json');
const LICENCAS = ['cc0', 'pdm'];            // só domínio público: sem crédito, uso comercial liberado
const MAXIMO = 25;                          // tamanho máximo da biblioteca (as mais antigas saem)
const POR_RODADA = 3;                       // quantas faixas novas por rodada
const BUSCAS = ['upbeat', 'happy', 'playful', 'instrumental', 'ukulele', 'piano', 'acoustic guitar', 'fun', 'cheerful',
  'background music', 'loop', 'children', 'quirky', 'corporate', 'electronic'];
// palavras no título/etiquetas que indicam voz cantada ou clima errado para curiosidade leve
const EVITAR = /\b(vocal|vocals|voice|lyrics|singing|song with|rap|scream|horror|scary|dark|sad|funeral|noise|ambient drone|field recording)\b/i;

const lerCatalogo = () => c.lerJson(CATALOGO, []) || [];

// Por que um resultado não serve? (null = serve) — puro, testável
function motivoRecusa(r, jaTem = new Set()) {
  if (!r || !r.id || !r.url) return 'sem arquivo';
  // só MÚSICA: efeito sonoro (porta, whoosh, inseto…) nunca serve de trilha (erro da 1ª busca em 22/11)
  if (String(r.category || '').toLowerCase() !== 'music') return 'não é música (' + (r.category || 'sem categoria') + ')';
  if (!LICENCAS.includes(String(r.license || '').toLowerCase())) return 'licença ' + r.license;
  if (r.mature) return 'conteúdo adulto';
  if (jaTem.has(r.id)) return 'já está na biblioteca';
  // duração em milissegundos; muitas faixas vêm sem ela: aí a conferência é feita depois de baixar
  const d = Number(r.duration);
  if (d && (d < 25000 || d > 600000)) return 'duração ' + Math.round(d / 1000) + ' s';
  if (EVITAR.test(String(r.title || '') + ' ' + (r.tags || []).map(t => t && t.name).join(' '))) return 'voz ou clima errado';
  return null;
}
const filtrarResultados = (resultados, jaTem = new Set()) => (resultados || []).filter(r => !motivoRecusa(r, jaTem));

// Sorteia a trilha do vídeo, sem repetir as últimas usadas (puro, testável)
function sortearTrilha(catalogo, ultimas = [], aleatorio = Math.random) {
  const disponiveis = catalogo.filter(t => fs.existsSync(path.join(PASTA, t.arquivo)));
  if (!disponiveis.length) return null;
  const evitar = new Set(ultimas.slice(-Math.min(3, disponiveis.length - 1)));
  const opcoes = disponiveis.filter(t => !evitar.has(t.arquivo));
  const lista = opcoes.length ? opcoes : disponiveis;
  return lista[Math.floor(aleatorio() * lista.length)];
}
// últimas trilhas usadas, pelo registro dos vídeos
const ultimasUsadas = () => c.lerJsonl(c.ARQ.videos).filter(v => v.trilha).map(v => v.trilha);

async function buscar(termo, pagina) {
  const params = { q: termo, license: LICENCAS.join(','), category: 'music', mature: 'false', page_size: '20', page: String(pagina) };
  const url = 'https://api.openverse.org/v1/audio/?' + new URLSearchParams(params);
  const r = await c.buscar(url, { headers: { 'user-agent': 'robo-sabia-nao (trilhas de video)' } }, 60000);
  if (!r.ok) throw new Error('Openverse: HTTP ' + r.status + ' ' + (await r.text()).slice(0, 150));
  return (await r.json()).results || [];
}

// baixa, corta em 90 s, converte para MP3 estéreo e confere se tem som de verdade
async function baixar(item, destino) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-'));
  try {
    const r = await c.buscar(item.url, {}, 120000);
    if (!r.ok) throw new Error('download HTTP ' + r.status);
    const bruto = path.join(tmp, 'bruto');
    fs.writeFileSync(bruto, Buffer.from(await r.arrayBuffer()));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', bruto, '-t', '90', '-vn', '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', destino]);
    // música quase toda em silêncio ou baixíssima não serve
    const med = spawnSync('ffmpeg', ['-i', destino, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '';
    const media = Number((med.match(/mean_volume:\s*(-?[\d.]+)/) || [])[1]);
    if (!Number.isFinite(media) || media < -40) throw new Error('quase sem som (' + media + ' dB)');
    // duração real (a API às vezes não informa): menos de 20 s não serve de cama para o vídeo
    const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', destino], { encoding: 'utf8' }).trim());
    if (!(dur >= 20)) throw new Error('curta demais depois de baixar (' + (dur || 0).toFixed(1) + ' s)');
  } catch (e) {
    if (fs.existsSync(destino)) fs.unlinkSync(destino);
    throw e;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

async function principal() {
  try {
    fs.mkdirSync(PASTA, { recursive: true });
    const catalogo = lerCatalogo();
    const jaTem = new Set(catalogo.map(t => t.id));
    const novas = [];
    const termos = BUSCAS.slice().sort(() => Math.random() - 0.5);
    for (const termo of termos) {
      if (novas.length >= POR_RODADA) break;
      let brutos = [];
      try {
        brutos = await buscar(termo, 1);   // sempre na categoria "música" (sem plano B: ele trazia efeitos sonoros)
      } catch (e) { c.log('busca "' + termo + '" falhou: ' + e.message); continue; }
      const motivos = {};
      for (const r of brutos) { const m = motivoRecusa(r, jaTem); if (m) motivos[m] = (motivos[m] || 0) + 1; }
      const lista = filtrarResultados(brutos, jaTem);
      c.log('busca "' + termo + '": ' + brutos.length + ' resultado(s), ' + lista.length + ' servem' +
        (Object.keys(motivos).length ? ' · recusados: ' + JSON.stringify(motivos) : ''));
      for (const item of lista) {
        if (novas.length >= POR_RODADA) break;
        const arquivo = 'ov-' + String(item.id).slice(0, 8) + '.mp3';
        try {
          await baixar(item, path.join(PASTA, arquivo));
          const reg = { arquivo, id: item.id, titulo: item.title || '', autor: item.creator || '', licenca: item.license,
            licenca_url: item.license_url || '', fonte: item.foreign_landing_url || '', acervo: item.source || item.provider || '',
            busca: termo, adicionada_em: new Date().toISOString() };
          catalogo.push(reg); jaTem.add(item.id); novas.push(reg);
          c.log('nova trilha: ' + reg.titulo + ' (' + reg.licenca + ', ' + reg.acervo + ')');
        } catch (e) { c.log('pulei "' + (item.title || item.id) + '": ' + e.message); }
      }
    }
    // biblioteca com no máximo MAXIMO faixas: as mais antigas saem
    while (catalogo.length > MAXIMO) {
      const velha = catalogo.shift();
      try { fs.unlinkSync(path.join(PASTA, velha.arquivo)); } catch (e) { /* já não existia */ }
    }
    c.salvarJson(CATALOGO, catalogo);
    await c.telegram('🎵 Trilhas: ' + novas.length + ' nova(s) nesta semana (domínio público, sem crédito)' +
      (novas.length ? ':\n' + novas.map(t => '• ' + t.titulo + ' — ' + (t.autor || '?') + ' (' + t.licenca.toUpperCase() + ')').join('\n') : '.') +
      '\nBiblioteca: ' + catalogo.length + ' faixa(s). O robô sorteia uma por vídeo.');
  } catch (e) {
    await c.avisarErro('trilhas sonoras', e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { filtrarResultados, motivoRecusa, sortearTrilha, ultimasUsadas, lerCatalogo, PASTA, LICENCAS };
