// 🌐 Serviços externos: Gemini (IA) e Tavily (busca). Aqui sim usa internet e as chaves.
const c = require('./comum');
const buscaReserva = require('fabrica/robos/busca')(c);   // Parallel, You.com e Firecrawl (este, só com o segredo)
const r = require('./regras');
const cotas = require('./cotas');   // anota o gasto das cotas grátis em dados/cotas.json (a Central lê)
const contaGemini = () => cotas.apelido('gemini', process.env.GEMINI_API_KEY);

// Contador de uso (aparece no resumo do Telegram, para acompanhar a cota grátis)
const USO = { gemini: 0, tavily: 0 };

// ------------------------------------------------------------------ Gemini
// Pede uma resposta em JSON seguindo o "schema" (formato) informado.
// Se o Google estiver sobrecarregado (503) ou no limite (429), tenta 3 vezes e depois passa para o modelo reserva do config.yml.
// Obs.: a partir do Gemini 3.5 Flash-Lite o Google descontinuou o ajuste de "temperatura"; por isso ele não é mais enviado.
// anexos (opcional): imagens para a IA olhar junto com o pedido, ex.: [{ inlineData: { mimeType: 'image/jpeg', data: base64 } }]
const reservaGroq = require('fabrica/robos/groq')(c, { cotas });
// 01/01/2027: o Gemini falhou de vez? A mesma pergunta (só texto) vai para o Groq, grátis (peça da fábrica). Sem o segredo GROQ_API_KEY,
// nada muda. Para trocar o modelo ou desligar: groq_modelo no config.yml (vazio = desligado).
const gemini = (cfg, sistema, pedido, schema, temperatura, rotulo, anexos) => reservaGroq.comReserva(
  { cfg: Object.assign({ groq_modelo: 'openai/gpt-oss-120b' }, cfg), sistema, pedido, schema, rotulo, anexos },
  () => geminiSo(cfg, sistema, pedido, schema, temperatura, rotulo, anexos));
async function geminiSo(cfg, sistema, pedido, schema, _temperatura, rotulo, anexos) {
  const body = {
    systemInstruction: { parts: [{ text: sistema }] },
    contents: [{ role: 'user', parts: [{ text: pedido }].concat(anexos || []) }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
  };
  const modelos = [cfg.modelo, cfg.modelo_reserva].filter(Boolean);
  let ultimo = '';
  for (const modelo of modelos) {
    for (let t = 1; t <= 3; t++) {
      await c.dormir((cfg.pausa_ia_seg || 4) * 1000);   // respeita o limite por minuto da cota grátis
      USO.gemini++;
      let resp;
      try {
        resp = await c.buscar('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': c.segredo('GEMINI_API_KEY') },
          body: JSON.stringify(body),
        }, 240000);
      } catch (e) { ultimo = modelo + ': sem conexão ou tempo esgotado (' + e.message + ')'; await c.dormir(20000 * t); continue; }
      if (resp.ok) {
        cotas.contar('gemini', 1, contaGemini());
        const j = await resp.json();
        const cand = (j.candidates || [])[0];
        const texto = cand && cand.content ? (cand.content.parts || []).map(p => p.text || '').join('') : '';
        if (!texto) throw new Error(rotulo + ': resposta vazia (' + ((cand && cand.finishReason) || '?') + ')');
        if (modelo !== cfg.modelo) USO.reserva = (USO.reserva || 0) + 1;
        try { return JSON.parse(texto); } catch (e) {
          const m = texto.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]);
          throw new Error(rotulo + ': a resposta da IA não veio em JSON');
        }
      }
      const erro = await resp.text(), acabouHoje = resp.status === 429 && cotas.ehCotaDiariaGoogle(erro);   // o "PerDay" vem no fim do texto do Google
      ultimo = modelo + ': HTTP ' + resp.status + ' ' + erro.slice(0, 300);
      if (resp.status === 429 && cotas.ehCotaDiariaGoogle(ultimo)) cotas.esgotou('gemini', contaGemini());   // acabou a cota do dia
      if (resp.status === 400 || resp.status === 403) {
        if (/API key|API_KEY|PERMISSION_DENIED/i.test(ultimo)) throw new Error(rotulo + ': ' + ultimo + ' → confira o segredo GEMINI_API_KEY');
        break;   // pedido recusado por este modelo: tenta o reserva
      }
      if (resp.status === 404) { ultimo += ' → o modelo "' + modelo + '" do config.yml não existe mais; troque por um atual'; break; }
      if (acabouHoje && modelo !== modelos[modelos.length - 1]) { c.log(rotulo, modelo + ': acabou a cota de hoje deste modelo'); break; }   // esperar não adianta: vai direto para o reserva
      if ([429, 500, 502, 503, 504].includes(resp.status) && t < 3) { c.log(rotulo, modelo, 'tentativa', t, 'falhou (' + resp.status + '), esperando'); await c.dormir(30000 * t); continue; }
      break;
    }
    if (modelos.length > 1 && modelo === cfg.modelo) c.log(rotulo + ': passando para o modelo reserva ' + cfg.modelo_reserva);
  }
  if (/\b(503|429)\b/.test(ultimo)) ultimo += ' → o Google está sobrecarregado agora; o robô tenta de novo sozinho mais tarde';
  throw new Error(rotulo + ': ' + ultimo);
}

// ------------------------------------------------------------------ Tavily
// Busca geral (curiosidade não é notícia: sem limite de data). Busca básica = 1 crédito.
const limpa = t => String(t || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*_>|`]+/g, ' ').replace(/\s+/g, ' ').trim();
async function pesquisar(consulta) {
  const q = String(consulta || '').slice(0, 380);
  if (!q.trim()) return [];
  // 31/12/2026: a Tavily falhou (cota, fora do ar)? Entram as buscas grátis da fábrica, no mesmo formato.
  const j = await buscaReserva.comReserva({ consulta: q }, async () => {
    USO.tavily += 1;
    const resp = await c.buscar('https://api.tavily.com/search', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.segredo('TAVILY_API_KEY') },
      body: JSON.stringify({ query: q, topic: 'general', search_depth: 'basic', max_results: 8, include_answer: false, include_raw_content: true }),
    }, 90000);
    cotas.contar('tavily', 1, cotas.apelido('tavily', process.env.TAVILY_API_KEY));
    if (!resp.ok) {
      const txt = (await resp.text()).slice(0, 200);
      if (resp.status === 432) cotas.esgotou('tavily', cotas.apelido('tavily', process.env.TAVILY_API_KEY));   // 432 = acabou o plano do mês
      throw new Error('Tavily: HTTP ' + resp.status + ' ' + txt + (resp.status === 401 ? ' → confira o segredo TAVILY_API_KEY' : '') +
        (resp.status === 432 || resp.status === 429 ? ' → acabou a cota do mês da Tavily' : ''));
    }
    return resp.json();
  });
  return (j.results || []).filter(x => x && x.url).map(x => ({
    titulo: x.title || '', url: x.url, dominio: r.host(x.url),
    trecho: limpa(x.content).slice(0, 900), completo: limpa(x.raw_content).slice(0, 4000),
  }));
}

// ------------------------------------------------------------------ arquivos para o Gemini (o revisor ASSISTE o vídeo)
// Copiado do Giro 60 (07/12/2026). Sobe o MP4 pela File API do Gemini (grátis, mesma chave), espera o Google processar
// e devolve a "parte" para mandar junto do pedido. O arquivo some sozinho em 48 h; o revisor apaga logo depois de usar.
const BASE_GEMINI = 'https://generativelanguage.googleapis.com';
async function enviarArquivo(arquivo, mime, nome) {
  const fs = require('fs');
  const dados = fs.readFileSync(arquivo);
  const chave = c.segredo('GEMINI_API_KEY');
  // 1. avisa o tamanho e recebe o endereço de envio
  const ini = await c.buscar(BASE_GEMINI + '/upload/v1beta/files', { method: 'POST', headers: { 'x-goog-api-key': chave,
    'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(dados.length),
    'X-Goog-Upload-Header-Content-Type': mime, 'content-type': 'application/json' }, body: JSON.stringify({ file: { display_name: nome } }) }, 60000);
  const destino = ini.headers.get('x-goog-upload-url');
  if (!ini.ok || !destino) throw new Error('envio do arquivo ao Gemini: HTTP ' + ini.status + ' ' + (await ini.text()).slice(0, 200));
  // 2. manda o arquivo inteiro
  const env = await c.buscar(destino, { method: 'POST', headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' }, body: dados }, 240000);
  if (!env.ok) throw new Error('envio do arquivo ao Gemini: HTTP ' + env.status + ' ' + (await env.text()).slice(0, 200));
  let f = (await env.json()).file;
  // 3. o Google precisa "processar" o vídeo antes de a IA poder assistir (uns segundos a 1 minuto)
  for (let t = 0; f && f.state === 'PROCESSING' && t < 40; t++) {
    await c.dormir(5000);
    const r2 = await c.buscar(BASE_GEMINI + '/v1beta/' + f.name, { headers: { 'x-goog-api-key': chave } }, 30000);
    if (r2.ok) f = await r2.json();
  }
  if (!f || f.state !== 'ACTIVE') throw new Error('o Gemini não terminou de processar o vídeo (' + (f ? f.state : 'sem resposta') + ')');
  return { uri: f.uri, mime: f.mimeType || mime, name: f.name };
}
// a "parte" que vai junto do pedido ao Gemini (anexos da função gemini)
const parteArquivo = a => ({ file_data: { mime_type: a.mime, file_uri: a.uri } });
async function apagarArquivo(a) {
  try { await c.buscar(BASE_GEMINI + '/v1beta/' + a.name, { method: 'DELETE', headers: { 'x-goog-api-key': c.segredo('GEMINI_API_KEY') } }, 30000); }
  catch (e) { c.log('não apaguei o arquivo do Gemini (some sozinho em 48 h): ' + e.message); }
}

module.exports = { USO, gemini, pesquisar, enviarArquivo, apagarArquivo, parteArquivo };
