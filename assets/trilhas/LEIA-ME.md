# Trilhas de fundo

**Desde 22/11/2026:** 5 trilhas **próprias**, compostas por código (`ferramentas/compor.py`), no mesmo esquema do
Robô Jararaca, mas no clima do Sabia (tom maior, leve e curioso):

| Arquivo | Clima |
|---|---|
| `propria-curioso.mp3` | pizzicato "na ponta dos pés" + marimba (104 bpm) |
| `propria-alegre.mp3` | ukulele com palmas (116 bpm) |
| `propria-descoberta.mp3` | sininhos em arpejo sobre cordas macias (92 bpm) |
| `propria-espaco.mp3` | flutuante e brilhante, para espaço e natureza (78 bpm) |
| `propria-saltitante.mp3` | baixo pulando + marimba, mais energia (122 bpm) |

- **Sem direito autoral de terceiros:** nada é baixado; os instrumentos são sintetizados pelo próprio robô.
- **Uso:** a produção sorteia uma por vídeo, sem repetir as 3 últimas, e a música abaixa sozinha quando a voz fala.
  A mensagem do vídeo no Telegram mostra qual entrou (🎵).
- **Registro:** `catalogo.json` (licença `propria`).
- **Refazer ou criar outra:** `python3 ferramentas/compor.py <pasta> <estilo>` (precisa de numpy e soundfile) e
  converter para MP3 com o FFmpeg. Estilos novos se escrevem no próprio `compor.py`.
- **Não gostou de uma?** Apague o `.mp3` dela pelo site do GitHub (lixeira 🗑) e a linha dela no `catalogo.json`.

## Busca no Openverse (pausada)
`robo/trilhas.js` busca música CC0/domínio público no Openverse, mas em 22/11 não havia música CC0 lá (só efeitos
sonoros, que chegaram a entrar e foram apagados). O workflow "Trilhas sonoras" só roda pelo botão.
