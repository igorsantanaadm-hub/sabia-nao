# 🧪 Teste do HyperFrames (26/12/2026)

Pasta isolada: o robô não usa nada daqui. Compara o motor de vídeo atual com o HyperFrames 0.10.75 (grátis, licença Apache 2.0, render local).

- `videos/<id>/conteudo.json`: o **conteúdo** (falas, textos da tela, fotos, voz, trilha).
- `template/index.html`: o **visual** (cores, posições, movimentos). Serve para qualquer `conteudo.json`.
- `montar.js`: gera a voz (Kokoro), acha a hora de cada palavra, junta conteúdo + visual e chama o HyperFrames.
- Workflow: `.github/workflows/teste_hyperframes.yml` (só manual, 20 min no máximo, MP4 guardado por 3 dias).

Outro vídeo: copie a pasta `videos/S261215-1`, troque o texto e as fotos e rode com o nome da pasta nova.

Fotos do teste: Sawyer Baran / CC BY 4.0 (iNaturalist, fotos 189771536 e 189771550).
Pacotes: hyperframes (Apache 2.0), gsap (licença própria, sem custo), lottie-web (MIT, já usado pelo robô).
