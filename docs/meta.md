# Publicar e agendar no Instagram e no Facebook (passo a passo)

Tudo grátis, sem cartão. São duas partes, e cada uma você faz uma vez só:
1. **Token da Meta**: deixa o robô publicar na Página e no Instagram do Sabia Não? (~10 min).
2. **Recepção na Cloudflare**: os cliques chegam na hora e o agendamento publica no minuto marcado (~10 min).

Depois disso, todo vídeo aprovado traz os botões **📤 Publicar agora** e os botões de horário (12h, 19h, amanhã 12h, amanhã 19h, outro).
O YouTube continua igual: lote de sábado, agendado à mão no Studio.

---

## Parte 1 — Token da Meta (mesmo app do Jararaca)

> ⚠️ **Cuidado com o Jararaca:** quando a Meta perguntar quais Páginas e contas do Instagram o app pode usar,
> deixe marcadas as **duas**: a do Jararaca **e** a do Sabia Não?. Se desmarcar a do Jararaca, ele para de publicar.

1. Abra <https://developers.facebook.com/tools/explorer> (Explorador da Graph API).
2. À direita, em **Aplicativo da Meta**, escolha o app do Jararaca. Em **Usuário ou Página**, deixe **Token do usuário**.
3. Em **Permissões**, adicione: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`,
   `instagram_basic`, `instagram_content_publish`, `business_management`,
   `instagram_manage_insights`, `read_insights` (estas duas são só para LER visualizações e tempo assistido: robo/metricas.js).
4. Clique em **Generate Access Token**. Na janela da Meta, clique em **Editar acesso** e marque as Páginas
   **Sabia Não?** e **Jararaca** e as contas do Instagram das duas. Conclua.
5. Clique no **ⓘ** ao lado do token → **Abrir na ferramenta de token de acesso** → botão **Estender token de acesso**
   (no fim da página). Copie o token longo que aparece.
6. Volte ao Explorador, cole o token longo no campo **Token de acesso**, escreva no campo de consulta
   `me/accounts?fields=name,access_token,instagram_business_account` e clique em **Enviar**.
7. Na resposta, ache o bloco com `"name": "Sabia Não?"` e copie o valor de **`access_token`** dele
   (é o token de Página: começa com `EAA` e não vence).
7b. **Confira antes de gravar:** cole o token em <https://developers.facebook.com/tools/debug/accesstoken>.
   O campo **"Expira"** tem de dizer **"Nunca"**. Se mostrar data, ele saiu de um token curto: refaça a partir do
   passo 5 e, no passo 6, cole o token **estendido** antes de rodar `me/accounts`. (Em 22/11 um token com data
   venceu em poucas horas e a publicação agendada falhou.)
8. No GitHub: repositório **sabia-nao** → **Settings** → **Secrets and variables** → **Actions** →
   **New repository secret**. Nome: `META_TOKEN`. Valor: o token do passo 7. **Add secret**.
9. Aba **Actions** → **Teste da Meta (Instagram e Facebook)** → **Run workflow**. Chega no Telegram
   "✅ Meta conectada" com o nome da Página e o @ do Instagram. Nada é publicado nesse teste.

Se o teste disser que o token "não é um token de Página com Instagram ligado": o Instagram @canal.sabia.nao
precisa ser conta **profissional** (Criador de conteúdo ou Empresa) e estar ligado à Página no Facebook
(Configurações da Página → Contas vinculadas → Instagram).

---

## Parte 2 — Recepção na Cloudflare (igual à do Jararaca, mas instalada por um botão)

São três segredos no GitHub e um clique. Todos em **sabia-nao → Settings → Secrets and variables → Actions → New repository secret**.

**1. `CF_WORKERS_TOKEN`: licença para o GitHub publicar o Worker**
- Abra <https://dash.cloudflare.com/profile/api-tokens> → **Create Token**.
- Ao lado de **Edit Cloudflare Workers**, clique em **Use template**.
- Em **Account Resources**, escolha a sua conta. Em **Zone Resources**, deixe **All zones**.
- **Continue to summary** → **Create Token** → copie e grave no GitHub como `CF_WORKERS_TOKEN`.

**2. `SABIA_PAT`: licença para o Worker chamar o robô**
- GitHub → sua foto → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
- Nome: `sabia-nao-worker`. Expiração: a maior que aceitar (**anote a data**: quando vencer, os cliques voltam a esperar a rodada de 2 em 2 horas).
- **Repository access** → **Only select repositories** → **sabia-nao**.
- **Permissions** → **Repository permissions** → **Contents: Read and write**.
- **Generate token** → copie e grave como `SABIA_PAT`.

**3. `SABIA_WORKER_SECRET`: senha entre o robô e o Worker**
- Invente um texto longo, só com letras e números, **sem espaços**, com pelo menos 30 caracteres
  (ex.: misture letras e números à vontade). Grave como `SABIA_WORKER_SECRET`. Não precisa anotar.

**4. Instalar**
- Aba **Actions** → **Instalar a recepção (Cloudflare)** → **Run workflow** (deixe "instalar") → **Run workflow**.
- Em 1 a 2 minutos chega no Telegram: "✅ Recepção instalada".
- Teste: toque em qualquer botão de uma pauta. Aparece "⏳ recebido" na hora, e a resposta chega em 1 a 2 min.

Se der erro "não achei o endereço do Worker": abra **Workers & Pages** uma vez no painel da Cloudflare
(ela cria o seu endereço `…workers.dev`) e rode o passo 4 de novo.

**Desligar** (voltar ao jeito antigo): mesmo workflow, escolhendo **desinstalar**.

---

## Como fica no dia a dia
- Desde 07/12 a publicação é automática: todo vídeo aprovado entra num estoque e o robô agenda sozinho as edições
  das **10h e 19h**, do mais antigo para o mais novo (até 4 agendados por vez). Sem precisar tocar em nada.
- Para escolher na mão, os botões do vídeo continuam: **📤 Publicar agora** · 🕙 10h · 🕖 19h (hoje; se já passou,
  amanhã) · 🌅 amanhã 10h · 🌆 amanhã 19h · ⌨️ Outro dia/horário ("sex 18h30", "22/11 9h"). Depois de agendar,
  aparece ✖️ Cancelar agendamento (o vídeo cancelado sai da agenda automática).
- O mesmo horário vale para o YouTube e o TikTok (pelo Buffer).
- No minuto marcado, a Cloudflare acorda o robô e ele publica nas duas redes. Deu certo: sem mensagem (o "🚀 no ar"
  saiu em 07/12). Alguma rede falhou: chega um ⚠️ dizendo qual, e ele tenta de novo em 20 min (até 3 vezes).
- O /fila mostra quantos estão agendados e quantos estão no estoque.
- Se o robô estiver produzindo um vídeo na hora marcada, a publicação espera ele terminar (alguns minutos).
- A legenda leva as fontes e "Fatos checados antes da publicação." (desde 30/12/2026, sem a frase de IA). O robô não manda
  marcação de IA para a Meta. Na primeira publicação, confira no app se a Meta mostrou o
  rótulo "Informações de IA"; se não, dá para marcar à mão no post.
