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

// respostas da Cloudflare (texto do corpo do erro)
const ehCotaDoDia = texto => /"code"\s*:\s*4006|daily free allocation|neurons/i.test(String(texto));
const ehBarradaComoImpropria = texto => /"code"\s*:\s*8007|NSFW/i.test(String(texto));

async function gerarImagem(prompt, destino, { seed, passos } = {}) {
  passos = passos || c.lerConfig().passos_imagem || 4;
  const cf = contaImagens();
  if (!USO.imagens) c.log('imagens na Cloudflare: ' + cf.nome);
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

// ------------------------------------------------------------------ conferência da imagem
// O Gemini (o mesmo da pauta, cota grátis) olha a imagem pronta e diz se ela bate com a descrição:
// bicho certo, nenhum bicho a mais, anatomia normal, sem letras. Reprovou: gera de novo (até tentativas_imagem do config.yml).
// Se a conferência não responder (cota, internet), o vídeo segue sem ela: melhor imagem sem conferir do que vídeo parado.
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

async function conferirImagem(arquivo, prompt, cfg, mime = 'image/jpeg') {
  const s = require('./servicos');
  const P = require('./prompts');
  const foto = { inlineData: { mimeType: mime, data: fs.readFileSync(arquivo).toString('base64') } };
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

async function gerarConferida(prompt, destino, { cfg, busca, gerar = gerarImagem, conferir = conferirImagem, banco = fotoDeBanco,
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
      if (!e.impropria) throw e;
      c.log('descrição barrada pelo filtro da Cloudflare (tentativa ' + t + '): ' + e.message.slice(0, 160));
      if (barrada || !String(busca || '').trim()) { barrada = true; problemas = ['o filtro da Cloudflare barrou a descrição']; break; }
      barrada = true; continue;
    }
    if (!usar || CONFERENCIA.desligada) return { arquivo: destino, tentativas: t, problemas: [] };
    let v;
    try { v = await conferir(destino, prompt, cfg); } catch (e) {
      CONFERENCIA.desligada = true;   // não insiste nas próximas imagens deste vídeo
      c.log('conferência das imagens indisponível (' + e.message + '): o vídeo segue sem ela');
      return { arquivo: destino, tentativas: t, problemas: [] };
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

module.exports = { ehCotaDoDia, ehBarradaComoImpropria, descricaoSimples, contaImagens, gerarImagem, gerarConferida, conferirImagem, lerVeredito, filtrarFotos, fotoDeBanco, USO, ESTILO, REFORCO, CONFERENCIA };
