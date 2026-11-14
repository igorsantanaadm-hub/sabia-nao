// 🌐 Serviços externos: Gemini (IA) e Tavily (busca). Aqui sim usa internet e as chaves.
const c = require('./comum');
const r = require('./regras');

// Contador de uso (aparece no resumo do Telegram, para acompanhar a cota grátis)
const USO = { gemini: 0, tavily: 0 };

// ------------------------------------------------------------------ Gemini
// Pede uma resposta em JSON seguindo o "schema" (formato) informado. Tenta até 5 vezes se o Google estiver ocupado.
async function gemini(cfg, sistema, pedido, schema, temperatura, rotulo) {
  const body = {
    systemInstruction: { parts: [{ text: sistema }] },
    contents: [{ role: 'user', parts: [{ text: pedido }] }],
    generationConfig: { temperature: temperatura, responseMimeType: 'application/json', responseSchema: schema },
  };
  let ultimo = '';
  for (let t = 1; t <= 5; t++) {
    await c.dormir((cfg.pausa_ia_seg || 4) * 1000);   // respeita o limite por minuto da cota grátis
    USO.gemini++;
    let resp;
    try {
      resp = await c.buscar('https://generativelanguage.googleapis.com/v1beta/models/' + cfg.modelo + ':generateContent', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': c.segredo('GEMINI_API_KEY') },
        body: JSON.stringify(body),
      }, 240000);
    } catch (e) { ultimo = 'sem conexão ou tempo esgotado (' + e.message + ')'; await c.dormir(20000 * t); continue; }
    if (resp.ok) {
      const j = await resp.json();
      const cand = (j.candidates || [])[0];
      const texto = cand && cand.content ? (cand.content.parts || []).map(p => p.text || '').join('') : '';
      if (!texto) throw new Error(rotulo + ': resposta vazia (' + ((cand && cand.finishReason) || '?') + ')');
      try { return JSON.parse(texto); } catch (e) {
        const m = texto.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]);
        throw new Error(rotulo + ': a resposta da IA não veio em JSON');
      }
    }
    ultimo = 'HTTP ' + resp.status + ' ' + (await resp.text()).slice(0, 300);
    if (resp.status === 400 || resp.status === 403) break;   // chave ou modelo errado: não adianta repetir
    if ([429, 500, 502, 503, 504].includes(resp.status) && t < 5) { c.log(rotulo, 'tentativa', t, 'falhou (' + resp.status + '), esperando'); await c.dormir(30000 * t); continue; }
    break;
  }
  if (/API key|API_KEY|PERMISSION_DENIED/i.test(ultimo)) ultimo += ' → confira o segredo GEMINI_API_KEY';
  if (/not found|NOT_FOUND/i.test(ultimo)) ultimo += ' → o modelo "' + cfg.modelo + '" do config.yml não existe mais; troque por um atual';
  throw new Error(rotulo + ': ' + ultimo);
}

// ------------------------------------------------------------------ Tavily
// Busca geral (curiosidade não é notícia: sem limite de data). Busca básica = 1 crédito.
const limpa = t => String(t || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*_>|`]+/g, ' ').replace(/\s+/g, ' ').trim();
async function pesquisar(consulta) {
  const q = String(consulta || '').slice(0, 380);
  if (!q.trim()) return [];
  USO.tavily += 1;
  const resp = await c.buscar('https://api.tavily.com/search', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.segredo('TAVILY_API_KEY') },
    body: JSON.stringify({ query: q, topic: 'general', search_depth: 'basic', max_results: 8, include_answer: false, include_raw_content: true }),
  }, 90000);
  if (!resp.ok) {
    const txt = (await resp.text()).slice(0, 200);
    throw new Error('Tavily: HTTP ' + resp.status + ' ' + txt + (resp.status === 401 ? ' → confira o segredo TAVILY_API_KEY' : '') +
      (resp.status === 432 || resp.status === 429 ? ' → acabou a cota do mês da Tavily' : ''));
  }
  const j = await resp.json();
  return (j.results || []).filter(x => x && x.url).map(x => ({
    titulo: x.title || '', url: x.url, dominio: r.host(x.url),
    trecho: limpa(x.content).slice(0, 900), completo: limpa(x.raw_content).slice(0, 4000),
  }));
}

module.exports = { USO, gemini, pesquisar };
