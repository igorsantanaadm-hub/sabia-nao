// 🧰 Funções comuns do Robô Sabia Não?
// Tudo o que mais de um pedaço do robô usa fica aqui: configuração, arquivos de dados, Telegram e avisos de erro.
// Só Node puro + js-yaml (para ler o config.yml).
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const RAIZ = path.join(__dirname, '..');
const FUSO = 'America/Sao_Paulo';

// ------------------------------------------------------------------ básico
const log = (...a) => console.log(new Date().toISOString(), ...a);
const dormir = ms => new Promise(r => setTimeout(r, ms));

// Lê um segredo do GitHub Secrets (vem como variável de ambiente). Nunca imprime o valor.
function segredo(nome) {
  const v = process.env[nome];
  if (!v) throw new Error('falta o segredo ' + nome + ' (cadastre em Settings → Secrets and variables → Actions)');
  return v;
}

// fetch com tempo máximo (para o robô não ficar preso esperando um site)
async function buscar(url, opcoes = {}, tempo = 60000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), tempo);
  try { return await fetch(url, Object.assign({}, opcoes, { signal: c.signal })); } finally { clearTimeout(t); }
}

// ------------------------------------------------------------------ configuração
function lerConfig(arquivo = path.join(RAIZ, 'config.yml')) {
  return yaml.load(fs.readFileSync(arquivo, 'utf8')) || {};
}

// ------------------------------------------------------------------ datas no horário de Brasília
// Devolve as partes da data em Brasília: { ano, mes, dia, hora, minuto, semana } (semana: 0 = domingo)
function partesBR(data = new Date()) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(data)) p[x.type] = x.value;
  return { ano: +p.year, mes: +p.month, dia: +p.day, hora: +p.hour, minuto: +p.minute,
    semana: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}
const doisDig = n => String(n).padStart(2, '0');
const dataBR = (data = new Date()) => { const p = partesBR(data); return doisDig(p.dia) + '/' + doisDig(p.mes) + '/' + p.ano; };
const horaBR = (data = new Date()) => { const p = partesBR(data); return doisDig(p.hora) + 'h' + doisDig(p.minuto); };

// ID de pauta no padrão S<AAMMDD>-<n>, ex.: S261120-2
function novoId(numero, data = new Date()) {
  const p = partesBR(data);
  return 'S' + String(p.ano).slice(2) + doisDig(p.mes) + doisDig(p.dia) + '-' + numero;
}
const ID_VALIDO = /^S\d{6}-\d+$/;

// Nomes dos dias da semana (os horários de publicação agora são as edições 10h e 19h: agenda.edicoes)
const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

// ------------------------------------------------------------------ arquivos de dados
// JSONL = uma linha JSON por registro. Só acrescenta, nunca apaga (o git guarda o histórico).
function acrescentarJsonl(arquivo, registro) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.appendFileSync(arquivo, JSON.stringify(registro) + '\n');
}
// Lê todas as linhas. Linha estragada é pulada (e avisada no log), para um erro não travar o robô inteiro.
function lerJsonl(arquivo) {
  if (!fs.existsSync(arquivo)) return [];
  const saida = [];
  fs.readFileSync(arquivo, 'utf8').split('\n').forEach((linha, i) => {
    if (!linha.trim()) return;
    try { saida.push(JSON.parse(linha)); } catch (e) { log('⚠️ linha ' + (i + 1) + ' estragada em ' + path.basename(arquivo)); }
  });
  return saida;
}
function lerJson(arquivo, padrao) { try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (e) { return padrao; } }
function salvarJson(arquivo, dados) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, JSON.stringify(dados, null, 2) + '\n');
}
// Caminhos dos arquivos do robô (num lugar só, para ninguém errar o nome)
const ARQ = {
  temas: path.join(RAIZ, 'dados', 'temas.jsonl'),
  fatos: path.join(RAIZ, 'dados', 'fatos.jsonl'),
  videos: path.join(RAIZ, 'dados', 'videos.jsonl'),
  metricas: path.join(RAIZ, 'dados', 'metricas.jsonl'),
  memoria: path.join(RAIZ, 'dados', 'memoria.json'),
  offset: path.join(RAIZ, 'telegram_offset.json'),
  pautas: path.join(RAIZ, 'pautas'),
};

// ------------------------------------------------------------------ Telegram
// O Telegram aceita até 4096 caracteres por mensagem: quebramos em partes de até 3900, sempre em fim de linha.
function dividirMensagem(texto, limite = 3900) {
  const partes = []; let atual = '';
  for (const l of String(texto).split('\n')) {
    if (atual && (atual + '\n' + l).length > limite) { partes.push(atual); atual = l; }
    else atual = atual ? atual + '\n' + l : l;
  }
  if (atual) partes.push(atual);
  return partes;
}

// Manda uma chamada qualquer para a API do bot, com 3 tentativas.
async function chamarTelegram(metodo, corpo) {
  for (let t = 1; t <= 3; t++) {
    try {
      const r = await buscar('https://api.telegram.org/bot' + segredo('TELEGRAM_TOKEN') + '/' + metodo, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo)
      }, 30000);
      const j = await r.json();
      if (j.ok) return j.result;
      // "muitas mensagens": o Telegram diz quantos segundos esperar
      if (r.status === 429 && t < 3) { await dormir(((j.parameters && j.parameters.retry_after) || 5) * 1000 + 500); continue; }
      // erro "de verdade" do Telegram (ex.: chat errado): não adianta tentar de novo
      if (r.status >= 400 && r.status < 500 && r.status !== 429) {
        let dica = '';
        if (/chat not found/i.test(j.description)) dica = ' → confira o TELEGRAM_CHAT_ID e mande /start para o seu bot no Telegram';
        if (r.status === 401) dica = ' → o TELEGRAM_TOKEN está errado (copie de novo do @BotFather)';
        throw Object.assign(new Error('Telegram: ' + j.description + dica), { definitivo: true });
      }
      throw new Error('Telegram: ' + (j.description || r.status));
    } catch (e) {
      if (e.definitivo || t === 3) throw e;
      await dormir(3000 * t);
    }
  }
}

// Manda texto (e botões opcionais, só na última parte). Devolve os IDs das mensagens.
async function telegram(texto, botoes) {
  const partes = dividirMensagem(texto);
  const ids = [];
  for (let i = 0; i < partes.length; i++) {
    if (i) await dormir(1200);   // dá tempo de o Telegram entregar as partes na ordem
    const corpo = { chat_id: segredo('TELEGRAM_CHAT_ID'), text: partes[i], link_preview_options: { is_disabled: true } };
    if (botoes && i === partes.length - 1) corpo.reply_markup = botoes;
    const r = await chamarTelegram('sendMessage', corpo);
    ids.push(r && r.message_id);
  }
  return ids;
}

// Manda fotos (álbum de até 10) ou um vídeo, enviando o arquivo do disco. Devolve o resultado do Telegram.
// 3 tentativas: o vídeo levou minutos para ficar pronto, não pode se perder por uma falha de rede.
// Campos do formulário enviado ao Telegram (puro, testável). Campo vazio (undefined/null) NÃO vai.
// 11/12/2026 (igual ao Giro 60 desde 02/12): o vídeo aprovado sozinho pelo editor ia com reply_markup = "undefined"
// e o Telegram recusava ("can't parse reply keyboard markup"): a produção falhava depois do vídeo pronto e aprovado.
function camposDoFormulario(campos) {
  return Object.entries(campos || {}).filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]);
}

async function telegramArquivo(metodo, campos, arquivos) {
  let ultimo;
  for (let t = 1; t <= 3; t++) {
    const form = new FormData();
    form.append('chat_id', segredo('TELEGRAM_CHAT_ID'));
    for (const [k, v] of camposDoFormulario(campos)) form.append(k, v);
    for (const [nome, caminho] of Object.entries(arquivos)) form.append(nome, new Blob([fs.readFileSync(caminho)]), path.basename(caminho));
    let r, j;
    try {
      r = await buscar('https://api.telegram.org/bot' + segredo('TELEGRAM_TOKEN') + '/' + metodo, { method: 'POST', body: form }, 180000);
      j = await r.json().catch(() => ({ description: 'HTTP ' + r.status }));
    } catch (e) { ultimo = new Error('Telegram (' + metodo + '): sem conexão (' + e.message + ')'); }
    if (j && j.ok) return j.result;
    if (j) {
      ultimo = new Error('Telegram (' + metodo + '): ' + j.description);
      // erro "de verdade" (ex.: arquivo grande demais): não adianta repetir
      if (r.status >= 400 && r.status < 500 && r.status !== 429) throw ultimo;
    }
    if (t < 3) await dormir(10000 * t);
  }
  throw ultimo;
}

// O vídeo pronto no Telegram. Com o editor aprovando sozinho, a mensagem é só um aviso: se o Telegram estiver fora, o vídeo segue
// (fica guardado no GitHub e é agendado). 22/12/2026: a V261222-5 do VARzeiro ficou pronta e se perdeu por "sem conexão".
// Quando é o Igor que aprova, o erro continua valendo: sem a mensagem não há botão para ele clicar.
async function videoNoTelegram(campos, mp4, soAviso, enviar = telegramArquivo) {
  try { return await enviar('sendVideo', campos, { video: mp4 }); }
  catch (e) {
    if (!soAviso) throw e;
    log('o Telegram não recebeu o vídeo (' + e.message + '); ele segue guardado no GitHub');
    return {};
  }
}
async function telegramFotos(caminhos, legenda) {
  const midia = caminhos.map((c, i) => Object.assign({ type: 'photo', media: 'attach://f' + i }, i === 0 && legenda ? { caption: legenda.slice(0, 1000) } : {}));
  const arquivos = {}; caminhos.forEach((c, i) => { arquivos['f' + i] = c; });
  return telegramArquivo('sendMediaGroup', { media: midia }, arquivos);
}

// Pede ao GitHub para rodar um workflow agora (ex.: produzir o vídeo logo depois de aprovar a pauta).
// Só funciona dentro do GitHub Actions, com permissão actions: write.
async function dispararWorkflow(arquivo, entradas) {
  const repo = process.env.GITHUB_REPOSITORY, token = process.env.GITHUB_TOKEN;
  if (!repo || !token) { log('sem GITHUB_TOKEN: não dá para disparar ' + arquivo); return false; }
  const r = await buscar('https://api.github.com/repos/' + repo + '/actions/workflows/' + arquivo + '/dispatches', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'content-type': 'application/json' },
    body: JSON.stringify({ ref: process.env.GITHUB_REF_NAME || 'main', inputs: entradas || {} }),
  }, 30000);
  if (!r.ok) { log('não consegui disparar ' + arquivo + ': HTTP ' + r.status + ' ' + (await r.text()).slice(0, 150)); return false; }
  return true;
}

// Aviso de erro no Telegram. Se nem o aviso conseguir sair, pelo menos fica no log do Actions.
async function avisarErro(passo, erro) {
  const msg = '⚠️ Robô Sabia Não? — erro no passo "' + passo + '"\n' + (erro && erro.message || erro) +
    '\n\nAbra a aba Actions no GitHub e clique na execução com ❌ para ver os detalhes.';
  console.error(msg);
  try { await telegram(msg); } catch (e) { console.error('não consegui avisar no Telegram:', e.message); }
}

module.exports = {
  RAIZ, FUSO, ARQ, ID_VALIDO, DIAS,
  log, dormir, segredo, buscar, lerConfig,
  partesBR, dataBR, horaBR, novoId,
  acrescentarJsonl, lerJsonl, lerJson, salvarJson,
  dividirMensagem, chamarTelegram, telegram, telegramArquivo, videoNoTelegram, camposDoFormulario, telegramFotos, dispararWorkflow, avisarErro,
};
