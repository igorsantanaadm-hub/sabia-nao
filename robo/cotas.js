// 📊 Cotas grátis: o robô anota quanto usou de cada serviço em dados/cotas.json (vigia de riscos da Central, 10/12/2026).
// A Central só LÊ esse arquivo e avisa ANTES de faltar vídeo: cota esgotada, cota perto do fim, produções seguidas falhando.
// Formato combinado em central/docs/formatos.md → "Vigia de riscos" (não mude sem mudar lá também).
//
// Como funciona: durante a rodada, quem chama um serviço avisa aqui (contar / esgotou / producao).
// Quando o programa termina, o que foi anotado é somado ao arquivo, e o workflow faz o commit junto com o resto (pasta dados).
// Nunca grave chave aqui: "conta" é só um apelido (nome do serviço + 6 letras tiradas da chave por um embaralhamento
// que não dá para desfazer). Chave igual em robôs diferentes = mesmo apelido = a Central mostra que a cota é dividida.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const c = require('./comum');

// As cotas que este robô usa (veja docs/custos.md). zera: quando o serviço devolve a cota
//   'utc'      = meia-noite UTC (21h de Brasília) — Cloudflare
//   'pacifico' = meia-noite na Califórnia (5h ou 6h de Brasília) — Google/Gemini
//   'mes'      = dia 1º de cada mês (UTC) — Tavily
//   null       = o serviço não diz; aí o "usado" é contado por dia (UTC) e zera_em fica vazio
const COTAS = {
  imagens: { nome: 'Imagens (Cloudflare)', unidade: 'neurons', limite: 10000, zera: 'utc' },
  gemini: { nome: 'Texto (Gemini)', unidade: 'pedidos', limite: null, zera: 'pacifico' },
  voz: { nome: 'Voz (Gemini TTS)', unidade: 'pedidos', limite: null, zera: 'pacifico' },
  tavily: { nome: 'Busca (Tavily)', unidade: 'créditos', limite: 1000, zera: 'mes' },
  groq: { nome: 'IA reserva (Groq)', unidade: 'pedidos', limite: 1000, zera: null },   // 1.000 por dia em cada modelo (dez/2026)
  pixabay: { nome: 'Fotos (Pixabay)', unidade: 'pedidos', limite: null, zera: null },
};
// Este arquivo é igual no Sabia, Giro 60, VARzeiro e E Você? (mesmo motor): cota que o robô não usa nunca aparece no arquivo.

const CONFIG = { arquivo: path.join(c.RAIZ, 'dados', 'cotas.json'), ligado: true };   // os testes desligam
const USO = {};            // o que ESTA rodada usou: { imagens: { usado, esgotada_em, conta }, ... }
let PRODUCAO = null;       // resultado da produção desta rodada: { ok: true } ou { ok: false, erro }
let ganchoPosto = false;

// Apelido da conta: "gemini-3fa9c1". Mesma chave → mesmo apelido; o apelido não revela a chave.
function apelido(servico, segredo) {
  if (!segredo) return servico + '-sem-chave';
  return servico + '-' + crypto.createHash('sha256').update('vigia:' + String(segredo)).digest('hex').slice(0, 6);
}

// Neurons gastos por uma imagem FLUX.1-schnell 1024×1024 (tabela de preços da Cloudflare: 4,8 por bloco de 512×512,
// 4 blocos, + 9,6 por passo). Com 4 passos = 58, o número anotado em docs/custos.md.
const neuronsFlux = passos => Math.round(4.8 * 4 + 9.6 * (Number(passos) || 4));

// A resposta "429" do Google é de dois tipos: limite por minuto (passa sozinho) ou cota do DIA acabou.
// Só o segundo conta como esgotada (a mensagem traz "PerDay" ou "per_day").
const ehCotaDiariaGoogle = texto => /per_?day|per day/i.test(String(texto));
// Cloudflare: 429 com código 4006 = acabou a cota do dia (o 3040 é só servidor cheio)
const ehCotaDiariaCloudflare = texto => /"code"\s*:\s*4006|daily free allocation/i.test(String(texto));
// Groq: 429 que fala do limite por dia (RPD = pedidos, TPD = tokens); o por minuto passa sozinho
const ehCotaDiariaGroq = texto => /per day|\(RPD\)|\(TPD\)/i.test(String(texto));

function ganchoDeSaida() {
  if (ganchoPosto) return;
  ganchoPosto = true;
  // roda até quando o robô termina com process.exit (o fs aqui é síncrono de propósito)
  process.on('exit', () => salvar());
}
function registro(chave, conta) {
  if (!COTAS[chave]) throw new Error('cota desconhecida: ' + chave);
  const u = USO[chave] = USO[chave] || { usado: 0, esgotada_em: null, conta: null };
  if (conta) u.conta = conta;
  ganchoDeSaida();
  return u;
}
// anota uso: contar('imagens', 58, 'cloudflare-ab12cd')
function contar(chave, qtd = 1, conta) { registro(chave, conta).usado += Number(qtd) || 0; }
// o serviço respondeu "acabou a cota"
function esgotou(chave, conta, agora = new Date()) { registro(chave, conta).esgotada_em = agora.toISOString(); }
// resultado da produção: producao(true) quando o vídeo ficou pronto; producao(false, erro) quando falhou
function producao(ok, erro) { PRODUCAO = ok ? { ok: true } : { ok: false, erro }; ganchoDeSaida(); }

// ------------------------------------------------------------------ datas de "zera"
// meia-noite seguinte num fuso (para a Califórnia, que muda de horário no verão de lá)
function proximaMeiaNoite(agora, fuso) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(agora)) p[x.type] = Number(x.value);
  // diferença entre o relógio de lá e o UTC, em ms
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(agora.getTime() / 1000) * 1000;
  return new Date(Date.UTC(p.year, p.month - 1, p.day + 1) - offset);
}
function zeraEm(tipo, agora) {
  if (tipo === 'utc') return new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() + 1)).toISOString();
  if (tipo === 'pacifico') return proximaMeiaNoite(agora, 'America/Los_Angeles').toISOString();
  if (tipo === 'mes') return new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() + 1, 1)).toISOString();
  return null;
}
const diaUTC = iso => (iso ? String(iso).slice(0, 10) : '');

// Erro curto e sem segredo: tira chave de endereço (key=...), qualquer sequência longa que pareça chave, e corta em 120.
function limparErro(texto) {
  return String((texto && texto.message) || texto || '')
    .replace(/([?&](key|token|api_key)=)[^&\s]+/gi, '$1…')
    .replace(/(Bearer\s+)\S+/gi, '$1…')
    .replace(/[A-Za-z0-9_\-]{24,}/g, '…')
    .replace(/\s+/g, ' ').trim().slice(0, 120);
}

// ------------------------------------------------------------------ juntar o arquivo antigo com o uso desta rodada
// Puro (sem arquivo nem internet): é o que os testes conferem.
function mesclar(anterior, uso, resultado, agora = new Date(), defs = COTAS) {
  anterior = anterior && typeof anterior === 'object' ? anterior : {};
  const antigas = {};
  for (const q of anterior.cotas || []) if (q && q.nome) antigas[q.nome] = q;
  const cotas = [];
  for (const [chave, d] of Object.entries(defs)) {
    const a = antigas[d.nome], u = uso[chave];
    if (!a && !u) continue;   // cota que este robô nunca usou não aparece
    let usado = Number(a && a.usado) || 0;
    // já passou da hora de zerar? (sem hora conhecida: zera quando muda o dia UTC)
    const zerou = a && (a.zera_em ? agora.getTime() >= Date.parse(a.zera_em) : diaUTC(anterior.atualizado_em) !== diaUTC(agora.toISOString()));
    if (zerou) usado = 0;
    if (u) usado += u.usado || 0;
    cotas.push({ nome: d.nome, usado, limite: d.limite, unidade: d.unidade, zera_em: zeraEm(d.zera, agora),
      esgotada_em: (u && u.esgotada_em) || (a && a.esgotada_em) || null, conta: (u && u.conta) || (a && a.conta) || null });
  }
  const p = Object.assign({ ultima_ok: null, falhas_seguidas: 0, ultimo_erro: '' }, anterior.producao || {});
  if (resultado && resultado.ok) Object.assign(p, { ultima_ok: agora.toISOString(), falhas_seguidas: 0, ultimo_erro: '' });
  else if (resultado) Object.assign(p, { falhas_seguidas: (Number(p.falhas_seguidas) || 0) + 1, ultimo_erro: limparErro(resultado.erro) || 'erro sem mensagem' });
  return { atualizado_em: agora.toISOString(), cotas, producao: p };
}

// grava o arquivo (chamado sozinho no fim do programa). Nunca derruba o robô: se der erro, só anota no log.
function salvar(agora = new Date()) {
  if (!CONFIG.ligado || (!Object.keys(USO).length && !PRODUCAO)) return null;
  try {
    const novo = mesclar(c.lerJson(CONFIG.arquivo, {}), USO, PRODUCAO, agora);
    fs.mkdirSync(path.dirname(CONFIG.arquivo), { recursive: true });
    fs.writeFileSync(CONFIG.arquivo, JSON.stringify(novo, null, 2) + '\n');
    for (const k of Object.keys(USO)) delete USO[k];
    PRODUCAO = null;
    return novo;
  } catch (e) { console.log('cotas: não consegui gravar dados/cotas.json (' + e.message + ')'); return null; }
}

module.exports = { COTAS, CONFIG, USO, apelido, neuronsFlux, ehCotaDiariaGoogle, ehCotaDiariaCloudflare, ehCotaDiariaGroq, contar, esgotou, producao, zeraEm, limparErro, mesclar, salvar };
