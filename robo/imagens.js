// 🖼️ Imagens geradas por IA: FLUX.1-schnell no Cloudflare Workers AI (cota grátis diária).
// Sai uma imagem quadrada (1024×1024) em JPG. O estilo fixo é acrescentado pelo código, para todas as cenas combinarem.
// Depois de pronta, a imagem é conferida pelo Gemini (gerarConferida, mais abaixo).
const fs = require('fs');
const path = require('path');
const c = require('./comum');
const cotas = require('./cotas');   // anota o gasto da cota grátis em dados/cotas.json (a Central lê)

const MODELO = '@cf/black-forest-labs/flux-1-schnell';
// O FLUX.1-schnell não aceita "prompt negativo" (lista do que NÃO pode aparecer): por isso a anatomia vai aqui, dita em positivo.
// 10/12/2026: o estilo NÃO cita mais "animals". O FLUX desenha tudo o que lê: com "anatomically correct animals"
// no fim de toda descrição, punha bichos em cena sem bicho (lua Hyperion com peixes, núcleo da Terra com animais).
// O revisor reprovava e mandava refazer: em 09/12 foram 12 vídeos refeitos seguidos e a cota da Cloudflare acabou.
// "subject" (o que a cena descreve) pede anatomia normal sem convidar bicho novo.
const ESTILO = ', vibrant colorful digital illustration, soft lighting, clean simple composition, high detail, ' +
  'only the subjects described and nothing else, each subject complete with natural proportions and a single head, ' +
  'no text, no letters, no words, no logos, no watermark, no real people';
// Na segunda tentativa em diante, reforça o que mais dá errado (bichos fundidos ou deformados), sem citar animais
const REFORCO = '. Only the subjects described, each one complete, clearly separate from the others, with correct natural anatomy';

const USO = { imagens: 0 };

// Conta da Cloudflare para as imagens (07/12): a conta antiga é dividida com E Você?, Giro 60 e Varzeiro,
// e a cota grátis de 10 mil neurons/dia acabava antes do vídeo do Sabia. Se existirem os segredos
// CF_IMAGENS_ACCOUNT_ID e CF_IMAGENS_TOKEN (conta só do Sabia), usa eles; senão, a conta antiga.
// A recepção dos cliques continua na conta antiga (CF_ACCOUNT_ID + CF_WORKERS_TOKEN).
function contaImagens(env = process.env) {
  if (env.CF_IMAGENS_ACCOUNT_ID && env.CF_IMAGENS_TOKEN)
    return { conta: env.CF_IMAGENS_ACCOUNT_ID, token: env.CF_IMAGENS_TOKEN, nome: 'conta só do Sabia', segredos: 'CF_IMAGENS_TOKEN e CF_IMAGENS_ACCOUNT_ID' };
  return { conta: c.segredo('CF_ACCOUNT_ID'), token: c.segredo('CF_API_TOKEN'), nome: 'conta dividida', segredos: 'CF_API_TOKEN e CF_ACCOUNT_ID' };
}
// 11/12/2026: SEGUNDA CONTA (reserva). Se existirem CF_IMAGENS2_ACCOUNT_ID e CF_IMAGENS2_TOKEN, quando a 1ª conta diz
// "acabou a cota" o robô passa para a 2ª (mais 10 mil neurons/dia, ~170 imagens). Sem os dois segredos, só a 1ª, como antes.
function contasImagens(env = process.env) {
  const lista = [contaImagens(env)];
  if (env.CF_IMAGENS2_ACCOUNT_ID && env.CF_IMAGENS2_TOKEN)
    lista.push({ conta: env.CF_IMAGENS2_ACCOUNT_ID, token: env.CF_IMAGENS2_TOKEN, nome: 'segunda conta (reserva)',
      segredos: 'CF_IMAGENS2_TOKEN e CF_IMAGENS2_ACCOUNT_ID' });
  return lista;
}
const CONTAS_ESGOTADAS = new Set();   // contas que disseram "acabou a cota" nesta execução (não chama de novo)

// respostas da Cloudflare (texto do corpo do erro)
const ehCotaDoDia = texto => /"code"\s*:\s*4006|daily free allocation|neurons/i.test(String(texto));
const ehBarradaComoImpropria = texto => /"code"\s*:\s*8007|NSFW/i.test(String(texto));

async function gerarImagem(prompt, destino, { seed, passos } = {}, { contas = contasImagens(), naConta = gerarNaConta } = {}) {
  let ultimoErro = null;
  for (const cf of contas) {
    if (CONTAS_ESGOTADAS.has(cf.conta)) continue;
    try { return await naConta(cf, prompt, destino, { seed, passos }); } catch (e) {
      if (!/acabou a cota/.test(e.message)) throw e;
      CONTAS_ESGOTADAS.add(cf.conta);
      ultimoErro = e;
      if (contas.length > 1) c.log('cota da Cloudflare acabou na ' + cf.nome + (contas.some(x => !CONTAS_ESGOTADAS.has(x.conta)) ? ': passando para a próxima conta' : ''));
    }
  }
  throw ultimoErro || new Error('Cloudflare: HTTP 429 → acabou a cota grátis de imagens (volta em até 24 h)');
}

async function gerarNaConta(cf, prompt, destino, { seed, passos } = {}) {
  passos = passos || c.lerConfig().passos_imagem || 4;
  if (!USO.contas) USO.contas = new Set();
  if (!USO.contas.has(cf.conta)) { USO.contas.add(cf.conta); c.log('imagens na Cloudflare: ' + cf.nome); }
  const url = 'https://api.cloudflare.com/client/v4/accounts/' + cf.conta + '/ai/run/' + MODELO;
  const corpo = { prompt: String(prompt).slice(0, 1700) + ESTILO, steps: passos };
  if (seed) corpo.seed = seed;
  let ultimo = '';
  for (let t = 1; t <= 3; t++) {
    USO.imagens++;
    const r = await c.buscar(url, {
      method: 'POST', headers: { authorization: 'Bearer ' + cf.token, 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    }, 120000).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
    if (r.ok) {
      const j = await r.json();
      const b64 = j.result && j.result.image;
      if (!b64) throw new Error('Cloudflare: resposta sem imagem');
      cotas.contar('imagens', cotas.neuronsFlux(passos), cotas.apelido('cloudflare', cf.conta));   // vigia de riscos (10/12)
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.writeFileSync(destino, Buffer.from(b64, 'base64'));
      return destino;
    }
    const texto = String(await r.text());
    ultimo = 'HTTP ' + r.status + ' ' + texto.slice(0, 200);
    if (r.status === 401 || r.status === 403) throw new Error('Cloudflare: ' + ultimo + ' → confira os segredos ' + cf.segredos);
    // 08/12: o filtro da Cloudflare às vezes barra descrição inocente ("morango cortado ao meio") como imprópria.
    // Não adianta repetir o mesmo texto: quem chamou troca a descrição ou usa foto de banco.
    if (ehBarradaComoImpropria(texto)) { const e = new Error('Cloudflare: ' + ultimo); e.impropria = true; throw e; }
    // 429 é de dois tipos: cota do dia acabou (código 4006) ou servidor cheio no momento (3040). Só o primeiro é cota.
    if (r.status === 429 && ehCotaDoDia(texto)) cotas.esgotou('imagens', cotas.apelido('cloudflare', cf.conta));
    if (r.status === 429 && ehCotaDoDia(texto)) throw new Error('Cloudflare: ' + ultimo + ' → acabou a cota grátis de imagens (volta em até 24 h)');
    await c.dormir((r.status === 429 ? 30000 : 5000) * t);
  }
  throw new Error('Cloudflare: sem resposta boa em 3 tentativas (' + ultimo + ')');
}

// ------------------------------------------------------------------ reserva quando a cota da Cloudflare acaba (10/12/2026)
// Antes: cota esgotada no meio do vídeo = vídeo inteiro parado. Agora, depois do 1º "acabou a cota":
//  1) as próximas cenas nem chamam a Cloudflare (não adianta);
//  2) se config.yml → imagem_reserva_modelo tiver um modelo do Gemini que gera imagem, ele desenha no lugar;
//  3) sem reserva (ou se ela falhar), a cena tenta uma FOTO MAIS SOLTA (gerarConferida).
const COTA_CF = { esgotada: false };

// Gemini gerando imagem (mesma chave GEMINI_API_KEY). Só roda se o modelo estiver no config.yml (testado antes no
// workflow "Teste de imagem do Gemini"). Devolve o caminho do arquivo ou lança erro.
async function gerarImagemGemini(prompt, destino, modelo) {
  const r = await c.buscar('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': c.segredo('GEMINI_API_KEY') },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Create an image: ' + String(prompt).slice(0, 1700) + ESTILO }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }),
  }, 180000);
  const texto = r.ok ? '' : String(await r.text()).slice(0, 300);
  if (!r.ok) throw new Error('Gemini (imagem, ' + modelo + '): HTTP ' + r.status + ' ' + texto);
  const img = imagemDaResposta(await r.json());
  if (!img) throw new Error('Gemini (imagem, ' + modelo + '): a resposta não trouxe imagem');
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, Buffer.from(img.data, 'base64'));
  return destino;
}
// acha a imagem na resposta do Gemini (pura, testável): parts[].inlineData = { mimeType: 'image/png', data: base64 }
function imagemDaResposta(j) {
  for (const cand of (j && j.candidates) || [])
    for (const p of ((cand.content || {}).parts) || []) {
      const d = p.inlineData || p.inline_data;
      if (d && d.data && /^image\//.test(d.mimeType || d.mime_type || '')) return d;
    }
  return null;
}

// Cloudflare primeiro; acabou a cota → reserva do Gemini (se houver). Erro de cota sai marcado com e.cota = true.
async function gerarComReserva(prompt, destino, opcoes = {}, { cloudflare = gerarImagem, reserva = gerarImagemGemini, cfg } = {}) {
  cfg = cfg || c.lerConfig();
  let erroCota = null;
  if (!COTA_CF.esgotada) {
    try { return await cloudflare(prompt, destino, opcoes); } catch (e) {
      if (!/acabou a cota/.test(e.message)) throw e;
      COTA_CF.esgotada = true;
      erroCota = e;
      c.log('cota da Cloudflare acabou: as próximas cenas usam a reserva');
    }
  }
  const modelo = String(cfg.imagem_reserva_modelo || '').trim();
  if (modelo) {
    try { const arq = await reserva(prompt, destino, modelo); USO.reserva_gemini = (USO.reserva_gemini || 0) + 1; return arq; }
    catch (e) { c.log('reserva do Gemini falhou: ' + e.message.slice(0, 200)); }
  }
  const e = erroCota || new Error('Cloudflare: HTTP 429 → acabou a cota grátis de imagens (volta em até 24 h)');
  e.cota = true;
  throw e;
}

// ------------------------------------------------------------------ conferência da imagem
// O Gemini (o mesmo da pauta, cota grátis) olha a imagem pronta e diz se ela bate com a descrição:
// bicho certo, nenhum bicho a mais, anatomia normal, sem letras. Reprovou: gera de novo (até tentativas_imagem do config.yml).
// Se a conferência não responder (cota, internet), a imagem volta marcada (semConferencia) e a produção DESENHA a cena pela
// fala no lugar dela (28/12/2026: sem conferência, sem imagem). Antes ela ia ao ar sem ninguém olhar.
const CONFERENCIA = { desligada: false };
const SCHEMA_CONFERE = { type: 'OBJECT', properties: {
  aprovada: { type: 'BOOLEAN' },
  problemas: { type: 'ARRAY', items: { type: 'STRING' } },
  busca_foto: { type: 'STRING' },
}, required: ['aprovada', 'problemas', 'busca_foto'] };

// Arruma a resposta da IA: só aprova se ela disse "aprovada" com todas as letras.
// busca = 1 a 3 palavras em inglês para achar uma foto de verdade disso, se a IA não conseguir desenhar.
function lerVeredito(resp) {
  const problemas = (Array.isArray(resp && resp.problemas) ? resp.problemas : []).map(x => String(x).trim()).filter(Boolean);
  const aprovada = !!resp && resp.aprovada === true;
  const busca = String((resp && resp.busca_foto) || '').replace(/[^\p{L}\p{N} -]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return { aprovada, problemas: aprovada ? [] : (problemas.length ? problemas : ['imagem reprovada pela conferência']), busca };
}

// tipo do arquivo pelos primeiros bytes (a imagem do Gemini vem em PNG mesmo com nome .jpg)
const mimePelosBytes = buf => buf[0] === 0x89 && buf[1] === 0x50 ? 'image/png' : buf[0] === 0x52 && buf[8] === 0x57 ? 'image/webp' : 'image/jpeg';
async function conferirImagem(arquivo, prompt, cfg, mime) {
  const s = require('./servicos');
  const P = require('./prompts');
  const buf = fs.readFileSync(arquivo);
  const foto = { inlineData: { mimeType: mime || mimePelosBytes(buf), data: buf.toString('base64') } };
  const resp = await s.gemini(cfg, P.CONFERE_IMAGEM, 'DESCRIÇÃO PEDIDA:\n' + prompt, SCHEMA_CONFERE, 0, 'Conferência da imagem', [foto]);
  return lerVeredito(resp);
}

// ------------------------------------------------------------------ fotos de banco (reserva)
// Quando a IA não acerta a imagem depois de todas as tentativas, o robô procura uma FOTO de verdade no Openverse
// (o mesmo acervo aberto das trilhas: API oficial, grátis e sem chave). Só fotos em DOMÍNIO PÚBLICO (CC0 ou
// "public domain mark"): uso comercial liberado e sem crédito obrigatório. A foto também passa pela conferência do Gemini.
const LICENCAS_FOTO = ['cc0', 'pdm'];
const TIPOS_FOTO = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const tipoFoto = f => String(f.filetype || (String(f.url || '').match(/\.(jpe?g|png|webp)(?:\?|$)/i) || [])[1] || '').toLowerCase();

// Quais resultados servem (puro, testável): domínio público, sem conteúdo adulto, formato de imagem comum, tamanho bom.
function filtrarFotos(resultados) {
  return (resultados || []).filter(f => f && f.url && LICENCAS_FOTO.includes(String(f.license || '').toLowerCase()) && !f.mature &&
    TIPOS_FOTO[tipoFoto(f)] && !(Number(f.width) && Number(f.width) < 700) && !(Number(f.height) && Number(f.height) < 700));
}

async function buscarFotos(termo) {
  const params = { q: termo, license: LICENCAS_FOTO.join(','), mature: 'false', page_size: '20' };
  const r = await c.buscar('https://api.openverse.org/v1/images/?' + new URLSearchParams(params),
    { headers: { 'user-agent': 'robo-sabia-nao (imagens de video)' } }, 60000);
  if (!r.ok) throw new Error('Openverse: HTTP ' + r.status + ' ' + (await r.text()).slice(0, 150));
  return (await r.json()).results || [];
}

async function baixarFoto(url, destino) {
  const r = await c.buscar(url, { headers: { 'user-agent': 'robo-sabia-nao (imagens de video)' } }, 60000);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const dados = Buffer.from(await r.arrayBuffer());
  if (dados.length < 20000 || dados.length > 15e6) throw new Error('tamanho estranho (' + dados.length + ' bytes)');
  fs.writeFileSync(destino, dados);
}

// Procura, baixa e confere até 4 fotos. A primeira aprovada substitui a imagem da IA. Devolve os dados da foto, ou null.
// buscar, baixar e conferir podem ser trocados nos testes.
async function fotoDeBanco(termo, destino, prompt, cfg, { buscar = buscarFotos, baixar = baixarFoto, conferir = conferirImagem } = {}) {
  if (!String(termo || '').trim()) return null;
  const fotos = filtrarFotos(await buscar(termo)).slice(0, 4);
  c.log('fotos de banco para "' + termo + '": ' + fotos.length + ' candidatas');
  const tmp = destino + '.banco';
  for (const f of fotos) {
    try { await baixar(f.url, tmp); } catch (e) { c.log('foto não baixou (' + e.message + ')'); continue; }
    const v = await conferir(tmp, prompt, cfg, TIPOS_FOTO[tipoFoto(f)]);
    if (v.aprovada) {
      fs.copyFileSync(tmp, destino); fs.rmSync(tmp, { force: true });
      return { titulo: f.title || '', autor: f.creator || '', licenca: f.license, pagina: f.foreign_landing_url || f.url, acervo: f.source || '' };
    }
    c.log('foto reprovada: ' + v.problemas.join('; '));
  }
  fs.rmSync(tmp, { force: true });
  return null;
}

// Gera a imagem e confere. Devolve { arquivo, tentativas, problemas, foto } (problemas vazio = imagem aprovada ou sem conferir;
// foto = dados da foto de banco, quando ela entrou no lugar da IA). busca = termo de reserva para a foto (ex.: o assunto_visual).
// gerar, conferir e banco podem ser trocados nos testes (rodam sem internet).
// descrição curta e neutra a partir do assunto do vídeo (usada quando o filtro barra a descrição da cena)
const descricaoSimples = assunto => 'A friendly educational illustration about ' + String(assunto || '').trim();

// FOTO MAIS SOLTA (10/12/2026): só quando a cota de imagens acabou. Confere a foto contra o ASSUNTO da cena
// ("a clear real photo of an octopus"), não contra todos os detalhes da descrição, e olha mais candidatas
// (config.yml → fotos_conferencias_solta, padrão 8). Continua barrando rosto de pessoa, marca e letras (a conferência é a mesma).
// As candidatas já reprovadas na busca normal (evitar) não voltam. Devolve { arquivo, foto } ou null.
async function fotoSolta(busca, destino, cfg, { conferir, fotoReal, evitar }) {
  if (cfg.foto_solta_sem_cota === false || CONFERENCIA.desligada || cfg.conferir_imagens === false) return null;
  const assunto = String(busca || '').trim();
  if (!assunto) return null;
  const cfgSolta = Object.assign({}, cfg, { fotos_conferencias: Number(cfg.fotos_conferencias_solta) || 8 });
  try {
    const achada = await fotoReal(assunto, destino, 'a clear real photo of ' + assunto, cfgSolta, { conferir, evitar });
    if (achada) c.log('  sem cota de imagem: foto mais solta (' + achada.foto.acervo + ')');
    return achada;
  } catch (e) { c.log('foto mais solta indisponível (' + e.message + ')'); return null; }
}

async function gerarConferida(prompt, destino, { cfg, busca, gerar = gerarComReserva, conferir = conferirImagem, banco = fotoDeBanco,
  fotoReal = require('./fotos').fotoConferida, evitar = new Set() } = {}) {
  cfg = cfg || c.lerConfig();
  const usar = cfg.conferir_imagens !== false && !CONFERENCIA.desligada;
  // 09/12: FOTO REAL PRIMEIRO (config.yml → foto_primeiro). Só com a conferência ligada: foto sem conferir pode ser qualquer coisa.
  if (usar && cfg.foto_primeiro !== false && String(busca || '').trim()) {
    try {
      const achada = await fotoReal(busca, destino, prompt, cfg, { conferir, evitar });
      if (achada) return { arquivo: achada.arquivo, tentativas: 0, problemas: [], foto: achada.foto };
    } catch (e) {
      CONFERENCIA.desligada = true;   // a conferência falhou: sem ela, nem foto nem refazer (segue com a IA sem conferir)
      c.log('conferência indisponível na busca de foto (' + e.message + '): segue com a IA');
    }
  }
  const max = usar ? Math.max(1, Math.min(8, Number(cfg.tentativas_imagem) || 3)) : 1;
  let problemas = [];
  let buscaFoto = '';
  let gerou = false;
  let barrada = false;   // o filtro da Cloudflare barrou a descrição: tenta uma descrição simples e depois a foto de banco
  for (let t = 1; t <= max; t++) {
    try {
      await gerar(barrada ? descricaoSimples(busca) : (t === 1 ? prompt : prompt + REFORCO), destino);
      gerou = true;
    } catch (e) {
      if (e.cota) {
        // sem cota de imagem: em vez de parar o vídeo, tenta uma FOTO MAIS SOLTA (10/12, pedido do Igor)
        const solta = await fotoSolta(busca, destino, cfg, { conferir, fotoReal, evitar });
        if (solta) return { arquivo: solta.arquivo, tentativas: t, problemas: [], foto: solta.foto };
        throw e;
      }
      if (!e.impropria) throw e;
      c.log('descrição barrada pelo filtro da Cloudflare (tentativa ' + t + '): ' + e.message.slice(0, 160));
      if (barrada || !String(busca || '').trim()) { barrada = true; problemas = ['o filtro da Cloudflare barrou a descrição']; break; }
      barrada = true; continue;
    }
    if (!usar || CONFERENCIA.desligada) return { arquivo: destino, tentativas: t, problemas: [], semConferencia: cfg.conferir_imagens !== false };
    let v;
    try { v = await conferir(destino, prompt, cfg); } catch (e) {
      CONFERENCIA.desligada = true;   // não insiste nas próximas imagens deste vídeo
      c.log('conferência das imagens indisponível (' + e.message + '): as cenas serão desenhadas pela fala');
      return { arquivo: destino, tentativas: t, problemas: [], semConferencia: true };
    }
    if (v.aprovada) return { arquivo: destino, tentativas: t, problemas: [] };
    problemas = v.problemas;
    buscaFoto = buscaFoto || v.busca;
    c.log('imagem reprovada na tentativa ' + t + '/' + max + ': ' + problemas.join('; '));
  }
  // a IA não acertou: tenta uma foto de banco (config.yml → fotos_banco: false desliga)
  if (cfg.fotos_banco !== false) {
    for (const termo of [...new Set([buscaFoto, busca].filter(Boolean))]) {
      try {
        const foto = await banco(termo, destino, prompt, cfg, { conferir });
        if (foto) { c.log('foto de banco no lugar da imagem da IA: ' + foto.pagina); return { arquivo: destino, tentativas: max, problemas: [], foto }; }
      } catch (e) { c.log('fotos de banco indisponíveis (' + e.message + ')'); break; }
    }
  }
  if (!gerou) throw new Error('imagem barrada pelo filtro da Cloudflare e sem foto de banco que sirva: troque a cena respondendo "cena N: ..." (' + prompt.slice(0, 80) + ')');
  return { arquivo: destino, tentativas: max, problemas };   // fica a última da IA, com o aviso no Telegram
}

module.exports = { ehCotaDoDia, ehBarradaComoImpropria, descricaoSimples, contaImagens, contasImagens, CONTAS_ESGOTADAS, gerarImagem, gerarConferida, gerarComReserva, gerarImagemGemini, imagemDaResposta, fotoSolta, mimePelosBytes, COTA_CF, conferirImagem, lerVeredito, filtrarFotos, fotoDeBanco, USO, ESTILO, REFORCO, CONFERENCIA };

// ------------------------------------------------------------------ teste manual do Gemini gerando imagem (10/12/2026)
// Workflow "Teste de imagem do Gemini" (botão Run workflow): lista os modelos do Gemini que geram imagem com a SUA chave,
// tenta gerar 1 imagem simples com cada um (no máximo 4) e diz qual funcionou. Não publica nada; a imagem fica como artefato.
async function testeGemini() {
  const cfg = c.lerConfig();
  const r = await c.buscar('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
    { headers: { 'x-goog-api-key': c.segredo('GEMINI_API_KEY') } }, 30000);
  if (!r.ok) throw new Error('não consegui listar os modelos do Gemini: HTTP ' + r.status);
  const todos = ((await r.json()).models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => String(m.name).replace(/^models\//, ''));
  const candidatos = [...new Set([String(cfg.imagem_reserva_modelo || '').trim(), ...todos.filter(n => /image/i.test(n) && !/imagen/i.test(n))]
    .filter(Boolean))].slice(0, 4);
  console.log('modelos com "image" no nome: ' + (candidatos.join(', ') || 'nenhum'));
  const linhas = [];
  let certo = '';
  for (const m of candidatos) {
    try {
      await gerarImagemGemini('a red apple on a wooden kitchen table', '/tmp/teste-gemini/' + m + '.png', m);
      linhas.push('✅ ' + m + ': gerou a imagem');
      certo = certo || m;
    } catch (e) {
      const cota = /\b429\b/.test(e.message) ? ' (sem cota grátis ou cota do dia esgotada)' : '';
      linhas.push('❌ ' + m + cota + ': ' + e.message.replace(/^Gemini \(imagem, [^)]*\): /, '').slice(0, 160));
    }
    await c.dormir(5000);
  }
  const msg = ['🧪 Teste de imagem do Gemini (nada foi publicado)', ...(linhas.length ? linhas : ['nenhum modelo de imagem disponível para esta chave']), '',
    certo ? 'Funcionou: dá para usar como reserva (config.yml → imagem_reserva_modelo: ' + certo + ').'
      : 'Nenhum funcionou: a reserva do Gemini fica desligada.'].join('\n');
  console.log(msg);
  await c.telegram(msg);
  if (!certo) process.exitCode = 1;
}

if (require.main === module && process.argv.includes('--teste-gemini'))
  testeGemini().catch(async e => { await c.avisarErro('teste de imagem do Gemini', e); process.exit(1); });

// ------------------------------------------------------------------ teste manual das contas da Cloudflare (11/12/2026)
// Workflow "Teste das contas de imagem" (botão Run workflow): gera 1 imagem simples em CADA conta (a principal e, se os
// segredos CF_IMAGENS2_* existirem, a segunda), para confirmar que os tokens funcionam antes do dia em que a 1ª esgota.
// Gasta ~58 neurons por conta (menos de 1% da cota do dia). Não publica nada; o resultado chega no Telegram.
async function testeContas() {
  const contas = contasImagens();
  const linhas = [];
  let falhou = false;
  for (const cf of contas) {
    try {
      await gerarNaConta(cf, 'a red apple on a wooden kitchen table', '/tmp/teste-contas/' + contas.indexOf(cf) + '.png');
      linhas.push('✅ ' + cf.nome + ': gerou a imagem');
    } catch (e) {
      falhou = true;
      linhas.push('❌ ' + cf.nome + ': ' + e.message.slice(0, 200));
    }
  }
  if (contas.length < 2) linhas.push('ℹ️ segunda conta: os segredos CF_IMAGENS2_ACCOUNT_ID e CF_IMAGENS2_TOKEN não foram encontrados');
  const msg = ['🧪 Teste das contas de imagem da Cloudflare (nada foi publicado)', ...linhas].join('\n');
  console.log(msg);
  await c.telegram(msg);
  if (falhou || contas.length < 2) process.exitCode = 1;
}

if (require.main === module && process.argv.includes('--teste-contas'))
  testeContas().catch(async e => { await c.avisarErro('teste das contas de imagem', e); process.exit(1); });
