// 🤔 Robô Sabia Não? — BANCO DE TEMAS (15/12/2026)
// Dois arquivos:
//   banco_temas.yml        → os temas que VOCÊ escreve (saem primeiro; o robô nunca mexe nele)
//   dados/banco_auto.yml   → os temas que o ROBÔ gera sozinho quando o banco está acabando
// A cada rodada o pautas.js pega até "banco_por_rodada" temas que ainda não saíram, um por categoria, começando pela
// categoria que está há mais tempo sem tema do banco. Eles entram como sugestão do dono (mesmo caminho do /tema) e a
// checagem continua valendo. O uso fica em dados/temas.jsonl com origem "banco".
//
// Reabastecimento: se sobrarem menos de "banco_minimo" temas, o robô olha as métricas (visualizações de cada vídeo),
// calcula por CÓDIGO quantos temas novos cada categoria merece (quem rende mais ganha mais) e pede à IA um lote com
// os títulos que mais deram certo como exemplo de estilo. O código confere cada tema (categoria, tamanho, repetição,
// palavras proibidas) antes de guardar. Se a IA falhar, a rodada segue normal com o que tiver.
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const c = require('./comum');

const ARQ_BANCO = path.join(__dirname, '..', 'banco_temas.yml');
const ARQ_AUTO = path.join(__dirname, '..', 'dados', 'banco_auto.yml');
const normalizar = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------ leitura
function lerArquivo(arquivo) {
  if (!fs.existsSync(arquivo)) return {};
  const dados = yaml.load(fs.readFileSync(arquivo, 'utf8')) || {};
  const banco = {};
  for (const [categoria, lista] of Object.entries(dados)) {
    if (Array.isArray(lista)) banco[categoria] = lista.map(x => String(x || '').trim()).filter(Boolean);
  }
  return banco;
}
// Junta os dois: na mesma categoria, os seus vêm antes dos do robô
function juntar(seu, auto) {
  const banco = {};
  for (const [cat, lista] of Object.entries(seu)) banco[cat] = lista.slice();
  for (const [cat, lista] of Object.entries(auto)) banco[cat] = (banco[cat] || []).concat(lista);
  return banco;
}
function lerBanco(arquivo = ARQ_BANCO, arquivoAuto = ARQ_AUTO) { return juntar(lerArquivo(arquivo), lerArquivo(arquivoAuto)); }

// ------------------------------------------------------------------ escolha (puro, testável)
const usadosDoBanco = registros => new Set(registros.filter(x => x.origem === 'banco').map(x => normalizar(x.tema)));

function temasDoBanco(banco, registros = [], quantos = 2) {
  const doBanco = registros.filter(x => x.origem === 'banco');
  const usados = usadosDoBanco(registros);
  const ultimoUso = cat => { let i = -1; doBanco.forEach((x, j) => { if (x.categoria === cat) i = j; }); return i; };
  const categorias = Object.keys(banco).sort((a, b) => ultimoUso(a) - ultimoUso(b));
  const escolhidos = [];
  for (const categoria of categorias) {
    if (escolhidos.length >= quantos) break;
    const tema = banco[categoria].find(x => !usados.has(normalizar(x)));
    if (tema) escolhidos.push({ tema, categoria });
  }
  return escolhidos;
}

function temasRestantes(banco, registros = []) {
  const usados = usadosDoBanco(registros);
  return Object.values(banco).flat().filter(x => !usados.has(normalizar(x))).length;
}

// ------------------------------------------------------------------ desempenho (puro, testável)
// Visualizações de um registro de métrica, qualquer que seja a rede
function viewsDe(m) {
  const n = m.numeros || {};
  return Math.max(0, ...[m.views, m.fb_reels_total_plays, m.blue_reels_play_count, n.visualizacoes, (m.bruto || {})['Video Views']]
    .map(Number).filter(Number.isFinite));
}
// Um total por vídeo: o maior número de cada rede (as métricas são fotos ao longo do tempo), somando as redes
function desempenhoPorVideo(metricas = []) {
  const porVideo = {};
  for (const m of metricas) {
    if (m.erro || !m.video_id) continue;
    const v = porVideo[m.video_id] = porVideo[m.video_id] || { id: m.video_id, titulo: m.titulo, categoria: m.categoria, redes: {} };
    v.redes[m.rede] = Math.max(v.redes[m.rede] || 0, viewsDe(m));
  }
  return Object.values(porVideo).map(v => ({ id: v.id, titulo: v.titulo, categoria: v.categoria,
    views: Object.values(v.redes).reduce((s, x) => s + x, 0) }));
}

// Quantos temas novos cada categoria ganha: todas ganham pelo menos 1; o resto vai na proporção da média de
// visualizações por vídeo da categoria (categoria sem dado conta como a média geral, para ter chance de ser testada).
function cotasPorCategoria(videos, categorias, total) {
  const media = lista => lista.length ? lista.reduce((s, v) => s + v.views, 0) / lista.length : null;
  const geral = media(videos) || 1;
  const peso = {};
  for (const cat of categorias) peso[cat] = Math.max(0.1, media(videos.filter(v => v.categoria === cat)) ?? geral);
  const cotas = Object.fromEntries(categorias.map(cat => [cat, 1]));
  let resto = Math.max(0, total - categorias.length);
  const somaPeso = Object.values(peso).reduce((s, x) => s + x, 0);
  const fracoes = categorias.map(cat => ({ cat, f: resto * peso[cat] / somaPeso }));
  for (const x of fracoes) { const n = Math.floor(x.f); cotas[x.cat] += n; resto -= n; }
  fracoes.sort((a, b) => (b.f % 1) - (a.f % 1));
  for (let i = 0; resto > 0; i++, resto--) cotas[fracoes[i % fracoes.length].cat]++;
  return cotas;
}

// Confere a lista que a IA devolveu e devolve só o que pode entrar (puro, testável)
function filtrarNovos(propostos, { categorias, cotas, jaExistem = [], proibidas = [] }) {
  const vistos = new Set(jaExistem.map(normalizar));
  const conta = {};
  const aceitos = [];
  for (const p of propostos || []) {
    const tema = String((p && p.tema) || '').replace(/\s+/g, ' ').trim();
    const cat = p && p.categoria;
    if (!categorias.includes(cat) || tema.length < 10 || tema.length > 120) continue;
    if (vistos.has(normalizar(tema))) continue;
    if (proibidas.some(w => normalizar(tema).includes(normalizar(w)))) continue;
    if ((conta[cat] || 0) >= (cotas[cat] || 0)) continue;
    conta[cat] = (conta[cat] || 0) + 1;
    vistos.add(normalizar(tema));
    aceitos.push({ tema, categoria: cat });
  }
  return aceitos;
}

// Grava dados/banco_auto.yml: só o que ainda não saiu + os novos
function gravarAuto(auto, registros, novos, arquivo = ARQ_AUTO) {
  const usados = usadosDoBanco(registros);
  const saida = {};
  for (const [cat, lista] of Object.entries(auto)) saida[cat] = lista.filter(x => !usados.has(normalizar(x)));
  for (const n of novos) (saida[n.categoria] = saida[n.categoria] || []).push(n.tema);
  for (const cat of Object.keys(saida)) if (!saida[cat].length) delete saida[cat];
  const topo = '# 🤖 Temas gerados pelo robô quando o banco_temas.yml estava acabando (robo/banco.js).\n' +
    '# O robô reescreve este arquivo: para guardar um tema seu, use o banco_temas.yml. Pode apagar daqui o que não gostar.\n\n';
  fs.writeFileSync(arquivo, topo + yaml.dump(saida, { lineWidth: 200 }));
  return saida;
}

// ------------------------------------------------------------------ reabastecer (usa a IA)
const SISTEMA = `Você é o pauteiro do canal "Sabia Não?", de Shorts de curiosidades em português do Brasil.
Monte um banco de temas para as próximas semanas.
Regras:
- Cada tema é uma pergunta ou assunto curto (até 15 palavras), de curiosidade REAL e checável em fontes confiáveis.
- Siga o ESTILO dos títulos que deram mais visualizações (o tipo de pergunta, o objeto do cotidiano, o bicho curioso),
  mas com assuntos NOVOS. Evite o estilo dos que renderam pouco.
- Nada de saúde com conselho, política, religião, apostas, tragédia, marca registrada, celebridade ou personagem.
- Não repita nem parafraseie os assuntos já usados ou já guardados.
- Respeite exatamente quantos temas cada categoria pede.`;

// (arquivo, arquivoAuto e gemini só mudam nos testes)
async function reabastecer(cfg, { registros = c.lerJsonl(c.ARQ.temas), metricas = c.lerJsonl(c.ARQ.metricas), gemini = null,
  arquivo = ARQ_BANCO, arquivoAuto = ARQ_AUTO } = {}) {
  const minimo = Number(cfg.banco_minimo ?? 10);
  const banco = lerBanco(arquivo, arquivoAuto);
  const restam = temasRestantes(banco, registros);
  if (!minimo || restam >= minimo) return { restam, novos: [] };

  const categorias = cfg.categorias || [];
  const videos = desempenhoPorVideo(metricas);
  const cotas = cotasPorCategoria(videos, categorias, Number(cfg.banco_lote ?? 24));
  const ordenados = videos.slice().sort((a, b) => b.views - a.views);
  const lista = vs => vs.map(v => '- ' + v.titulo + ' (' + v.categoria + ', ' + v.views + ' visualizações)').join('\n') || '(sem dados ainda)';
  const usados = registros.map(x => x.tema).filter(Boolean).slice(-200);
  const guardados = Object.values(banco).flat();
  const pedido = 'QUANTOS TEMAS POR CATEGORIA:\n' + categorias.map(cat => '- ' + cat + ': ' + cotas[cat]).join('\n') +
    '\n\nOS QUE MAIS DERAM CERTO:\n' + lista(ordenados.slice(0, 8)) +
    '\n\nOS QUE RENDERAM POUCO:\n' + lista(ordenados.slice(-5).filter(v => !ordenados.slice(0, 8).includes(v))) +
    '\n\nJÁ USADOS OU GUARDADOS (não repita):\n' + usados.concat(guardados).map(u => '- ' + String(u).slice(0, 100)).join('\n');
  const schema = { type: 'OBJECT', properties: { temas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    categoria: { type: 'STRING', enum: categorias }, tema: { type: 'STRING' } }, required: ['categoria', 'tema'] } } }, required: ['temas'] };
  const chamar = gemini || require('./servicos').gemini;
  const resp = await chamar(cfg, SISTEMA, pedido, schema, 0.9, 'Banco de temas');
  const novos = filtrarNovos(resp.temas, { categorias, cotas, jaExistem: usados.concat(guardados), proibidas: cfg.palavras_proibidas || [] });
  gravarAuto(lerArquivo(arquivoAuto), registros, novos, arquivoAuto);
  return { restam, novos, cotas };
}

module.exports = { ARQ_BANCO, ARQ_AUTO, lerArquivo, juntar, lerBanco, temasDoBanco, temasRestantes, viewsDe, desempenhoPorVideo,
  cotasPorCategoria, filtrarNovos, gravarAuto, reabastecer, normalizar };
