# Chave grátis do YouTube (só para ler o número de inscritos)

O Buffer não informa quantos inscritos o canal tem. Para a aba Métricas da Central mostrar esse número,
o robô pergunta 1 vez por dia à **YouTube Data API**, do Google. É grátis e **não pede cartão**:
o limite é de 10.000 consultas por dia, e cada robô usa 1.
Sem a chave, o robô só pula o YouTube (os outros números continuam saindo normalmente).

A mesma chave serve para os 5 robôs (Sabia Não?, Giro 60, VARzeiro, E Você? e Jararaca).

## Criar a chave (uma vez só, ~5 minutos)
1. Abra **console.cloud.google.com** e entre com uma conta Google sua.
2. No topo, clique na lista de projetos → **Novo projeto** → nome `robos-metricas` → **Criar**.
3. Com o projeto escolhido, vá em **APIs e serviços → Biblioteca**, procure **YouTube Data API v3** e clique em **Ativar**.
4. Vá em **APIs e serviços → Credenciais → Criar credenciais → Chave de API**. Copie a chave que aparece.
5. (Recomendado) Clique em **Editar chave** → em **Restrições de API** marque só **YouTube Data API v3** → **Salvar**.
   Se o Google pedir para ativar faturamento ou cartão: **pare** e me avise (não deveria pedir para esta API).

## Colar a chave em cada robô
Em cada repositório (sabia-nao, giro60, varzeiro, e-voce, Jararaca) no GitHub:
**Settings → Secrets and variables → Actions → New repository secret**
- Name: `YOUTUBE_API_KEY`
- Secret: a chave copiada → **Add secret**

Pronto: na próxima coleta (22h17; Jararaca 22h21) o número de inscritos entra em `dados/seguidores.jsonl`.

## Bom saber
- O robô acha o canal sozinho pelo Buffer (o nome em `config.yml → buffer_auto.youtube`). Se um dia não achar,
  dá para escrever o id do canal (começa com `UC…`) em `config.yml → youtube_canal_id`.
- Acima de 1.000 inscritos o YouTube arredonda o número (ex.: 12.345 aparece como 12.300).
- A chave nunca vai para arquivo nem para o log: fica só nos Secrets do GitHub.
