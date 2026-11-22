# Trilhas de fundo (automáticas)

Desde 22/11/2026 o robô busca as músicas sozinho (decisão do Igor: sem aprovação música a música).

- **Fonte:** Openverse (api.openverse.org), acervo aberto do WordPress, API oficial e sem chave.
- **Licença:** só **CC0** e **domínio público** (`pdm`): uso comercial liberado e **sem crédito**.
  Nada que exija atribuição, "não comercial" ou "sem derivações".
- **Quando:** workflow "Trilhas sonoras (busca semanal)", toda segunda às 4h13, 3 músicas novas por vez
  (biblioteca de até 25; as mais antigas saem).
- **Registro:** `catalogo.json` guarda, para cada arquivo, título, autor, licença, link da licença e a página de
  origem. É a "licença anotada" que o CLAUDE.md pede.
- **Uso:** a produção sorteia uma por vídeo, sem repetir as 3 últimas, e a música abaixa sozinha enquanto a voz
  fala. A mensagem do vídeo no Telegram mostra qual trilha entrou (🎵).

**Se uma música der problema** (reclamação de direitos no YouTube, som tirado no Instagram, ou você não gostou):
apague o `.mp3` dela nesta pasta pelo site do GitHub (lixeira 🗑) e a linha dela no `catalogo.json`.
Também dá para colocar à mão um `.mp3` de outra fonte livre: acrescente a linha dele no `catalogo.json`
(campos `arquivo`, `titulo`, `licenca`, `fonte`).
