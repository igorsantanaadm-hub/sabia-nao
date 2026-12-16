// Autoriza o robô a subir vídeos no canal do YouTube (uma vez só; roda no SEU computador).
// Uso, na pasta do Sabia Não? (sabia-nao):  node ferramentas/youtube-autorizar.js
// Pergunta o ID e a chave secreta do cliente (Google Cloud → Clientes), abre o navegador para você escolher o canal
// e, no fim, COPIA o YOUTUBE_REFRESH_TOKEN para a área de transferência (é só colar no GitHub).
// Passo a passo completo: docs/youtube-automatico.md
const http = require('http');
const readline = require('readline');
const { execFile, spawn } = require('child_process');
const { ESCOPOS } = require('../robo/youtube_envio');

// uma pergunta no terminal; se a entrada acabar (janela fechada), encerra em vez de ficar esperando
const pergunta = texto => new Promise(ok => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let respondeu = false;
  rl.on('close', () => { if (!respondeu) { console.log('\nSem resposta: rode de novo.'); process.exit(1); } });
  rl.question(texto, r => { respondeu = true; rl.close(); ok(String(r || '').trim()); });
});

// copia para a área de transferência (Windows: clip; Mac: pbcopy; Linux: xclip)
function copiar(texto) {
  return new Promise(ok => {
    const [cmd, args] = process.platform === 'win32' ? ['clip', []] : process.platform === 'darwin' ? ['pbcopy', []] : ['xclip', ['-selection', 'clipboard']];
    try {
      const p = spawn(cmd, args, { stdio: ['pipe', 'ignore', 'ignore'] });
      p.on('error', () => ok(false)); p.on('close', c => ok(c === 0));
      p.stdin.end(texto);
    } catch (e) { ok(false); }
  });
}

async function principal() {
  let [clientId, clientSecret] = process.argv.slice(2).map(s => String(s || '').trim());
  console.log('Os dois dados estão no Google Cloud → Google Auth Platform → Clientes → robo-sabia-nao.');
  console.log('(Para colar no PowerShell: clique com o botão direito.)\n');
  while (!/\.apps\.googleusercontent\.com$/.test(clientId || '')) {
    if (clientId) console.log('⚠️  Isso não parece um ID de cliente (ele termina em .apps.googleusercontent.com).');
    clientId = await pergunta('ID do cliente: ');
  }
  // a chave secreta começa com GOCSPX- (colar o ID de novo aqui foi o erro de 08/12)
  while (!/^GOCSPX-/.test(clientSecret || '')) {
    if (clientSecret) console.log('⚠️  Isso não é a chave secreta: ela começa com GOCSPX- (fica em "Chaves secretas do cliente", logo abaixo do ID).');
    clientSecret = await pergunta('Chave secreta do cliente: ');
  }

  let redirect = '';
  const servidor = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname !== '/') { res.writeHead(404); return res.end(); }
    const code = url.searchParams.get('code'), erro = url.searchParams.get('error');
    const fim = (txt, ok) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<h2>' + txt + '</h2><p>Pode fechar esta aba e voltar ao terminal.</p>'); servidor.close(); if (!ok) process.exitCode = 1; };
    if (erro || !code) { console.log('\n❌ Autorização recusada: ' + (erro || 'sem código')); return fim('Autorização recusada.', false); }
    try {
      const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirect, grant_type: 'authorization_code' }) }).then(r => r.json());
      if (!t.refresh_token) throw new Error(t.error_description || t.error || 'o Google não devolveu o refresh_token');
      const c = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { authorization: 'Bearer ' + t.access_token } }).then(r => r.json());
      const canal = ((c.items || [])[0] || {}).snippet;
      console.log('\n✅ Autorizado. Canal: ' + (canal ? canal.title : '(não consegui ler o nome)'));
      if (canal && !/sabia/i.test(canal.title)) console.log('⚠️  Esse não parece o canal do Sabia Não? ("Canal Sabia Não"). Se for o errado, rode de novo e escolha o canal certo na tela do Google.');
      const copiado = await copiar(t.refresh_token);
      console.log('\nAgora grave no GitHub (sabia-nao → Settings → Secrets and variables → Actions → New repository secret):');
      console.log('  YOUTUBE_CLIENT_ID      = ' + clientId);
      console.log('  YOUTUBE_CLIENT_SECRET  = a chave secreta que você colou aqui');
      if (copiado) console.log('  YOUTUBE_REFRESH_TOKEN  = ✅ JÁ COPIADO: no campo "Secret" do GitHub, só aperte Ctrl+V');
      else console.log('  YOUTUBE_REFRESH_TOKEN  = ' + t.refresh_token);
      console.log('\nNão mande o YOUTUBE_REFRESH_TOKEN para ninguém: com ele dá para publicar no canal.');
      fim('✅ Autorizado' + (canal ? ': ' + canal.title : '') + '. O token foi copiado — cole no GitHub.', true);
    } catch (e) {
      console.log('\n❌ ' + e.message);
      fim('Deu erro: ' + e.message, false);
    }
  });

  servidor.listen(0, '127.0.0.1', () => {
    redirect = 'http://127.0.0.1:' + servidor.address().port;
    const link = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'code',
      scope: ESCOPOS.join(' '), access_type: 'offline', prompt: 'consent select_account' });
    console.log('\nAbrindo o navegador. Se não abrir, copie este link:\n\n' + link + '\n');
    console.log('Na tela do Google: escolha a conta e o CANAL do Sabia Não? Se aparecer "O Google não verificou este app",');
    console.log('clique em Avançado → Acessar (não seguro) e depois em Continuar/Permitir. É o seu próprio app.\n');
    if (process.platform === 'win32') execFile('cmd', ['/c', 'start', '', link.replace(/&/g, '^&')]);
    else execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [link]);
  });
}

principal();
