# Auditoria da API do YouTube (para o robô publicar sozinho)

**Por quê:** sem a auditoria, todo vídeo que um app novo envia pela API fica "Privado (bloqueado)" e não dá para
tornar público. Com a auditoria aprovada, o robô sobe e agenda os Shorts sozinho, e o Buffer deixa de ser
necessário para o YouTube. É grátis. O Google leva semanas para responder e pode pedir ajustes ou recusar;
enquanto isso, o YouTube segue pelo Buffer.

> Os nomes das telas do Google mudam com frequência. Se algo estiver diferente, mande print no chat.

---

## Parte 1 — Projeto no Google Cloud (~10 min, grátis, sem cartão)

1. Abra <https://console.cloud.google.com> com a conta do Google **dona do canal Sabia Não?**.
2. No topo, clique no seletor de projeto → **Novo projeto**. Nome: `sabia-nao-robo`. **Criar**.
3. Menu ☰ → **APIs e serviços** → **Biblioteca** → procure **YouTube Data API v3** → **Ativar**.
4. Menu ☰ → **APIs e serviços** → **Tela de consentimento OAuth** (às vezes "Google Auth Platform"):
   - Tipo de usuário: **Externo**.
   - Nome do app: `Robô Sabia Não?` · e-mail de suporte: o seu · e-mail do desenvolvedor: o seu.
   - Em **Público-alvo / Usuários de teste**, adicione o seu e-mail.
   - Em **Status de publicação**, clique em **Publicar app** (fica "Em produção"). Não precisa da
     verificação do Google para uso próprio: só aparece um aviso de "app não verificado" no login, que você aceita.
     (Em "teste", a autorização vence a cada 7 dias; em produção, não.)
5. Menu ☰ → **APIs e serviços** → **Credenciais** → **Criar credenciais** → **ID do cliente OAuth**:
   - Tipo: **Aplicativo da Web**. Nome: `robo-sabia-nao`.
   - Em **URIs de redirecionamento autorizados**, adicione: `https://developers.google.com/oauthplayground`
   - **Criar**. Anote o **ID do cliente** e a **Chave secreta do cliente** (não mande no chat).
6. Anote também o **número do projeto**: menu ☰ → **Visão geral do Cloud** → **Painel** ("Número do projeto").

## Parte 2 — Página de privacidade (o formulário pede um link público)

Crie uma página pública grátis (por exemplo no **Google Sites**: <https://sites.google.com>) com este texto:

> **Política de privacidade — Robô Sabia Não?**
> O Robô Sabia Não? é uma ferramenta interna, usada apenas pelo dono do canal Sabia Não? para enviar e agendar os
> próprios vídeos no próprio canal do YouTube. Não é oferecida a outras pessoas. A ferramenta usa a YouTube Data API
> somente para enviar vídeos e definir título, descrição e horário de publicação. Não coleta, não vende e não
> compartilha dados de nenhum usuário. Guarda apenas o identificador e o link de cada vídeo publicado, para controle
> interno. A autorização pode ser revogada a qualquer momento em https://myaccount.google.com/permissions.
> Contato: industria.digital.go+sabianao@gmail.com
>
> **Termos de uso:** ferramenta de uso exclusivo do dono do canal; segue os Termos de Serviço do YouTube
> (https://www.youtube.com/t/terms) e as Políticas dos Serviços de API do YouTube.

Publique e anote o link.

## Parte 3 — O formulário

Abra <https://support.google.com/youtube/contact/yt_api_form> (formulário "YouTube API Services — Audit and Quota
Extension Form"). Ele é em inglês; use as respostas abaixo, adaptando aos campos que aparecerem.

- **Organization / company name:** Sabia Não? (individual creator)
- **Contact email:** industria.digital.go+sabianao@gmail.com
- **Organization website / privacy policy URL:** o link da Parte 2
- **Google Cloud project number:** o número da Parte 1, passo 6
- **Is this request for a compliance audit or more quota?** Compliance audit (the default quota is enough: about 1 upload per day)
- **API client name:** Robô Sabia Não?
- **Who uses the API client?** Only the channel owner (internal tool, single user, single channel). Not offered to the public.
- **Description of the API client (copie):**

> Robô Sabia Não? is a private, internal tool used only by the owner of the YouTube channel "Sabia Não?" to upload
> and schedule the channel's own Shorts. Every video is reviewed and approved by the channel owner in a private
> Telegram chat before it is uploaded. The tool calls videos.insert with the youtube.upload scope to upload the
> approved MP4, setting title, description and a scheduled publish time (status.privacyStatus=private plus
> status.publishAt). Descriptions always include the sources of the facts, and every upload sets YouTube's
> official altered or synthetic content disclosure (status.containsSyntheticMedia=true). The tool does not read, store or display data
> from other users or channels, does not download content from YouTube, and stores only the video ID and URL of
> each upload for internal tracking. It runs in GitHub Actions; credentials are kept in encrypted secrets.

- **Which API features do you use?** videos.insert (upload with scheduled publishing). Nothing else.
- **Screencast / documentation:** se pedirem, eu preparo um vídeo curto de tela mostrando o fluxo
  (aprovação no Telegram → envio → vídeo agendado no Studio). Para isso, o envio pela API precisa estar no robô
  (próximo passo, abaixo).

> **30/12/2026:** o texto acima mudou (as descrições não trazem mais a frase "Vídeo feito com IA"; vale a marcação oficial do YouTube).
> Se o formulário já foi enviado com o texto antigo, avise o Google respondendo ao e-mail de confirmação.

Depois de enviar, guarde o e-mail de confirmação. O Google responde por e-mail, às vezes com perguntas.

## Parte 4 — Depois (comigo no chat)

1. Gerar a autorização de longo prazo (refresh token) pelo OAuth Playground, com o ID e a chave da Parte 1.
   Te guio no chat; vira os segredos `YT_CLIENT_ID`, `YT_CLIENT_SECRET` e `YT_REFRESH_TOKEN`.
2. Eu escrevo o envio pela API no robô. Enquanto a auditoria não sai, os vídeos de teste ficam privados
   (é esperado), e isso serve de demonstração para o Google.
3. Auditoria aprovada: o YouTube sai do pacote do Buffer e passa a publicar sozinho no horário escolhido no Telegram.
