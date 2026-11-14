# Diário de bordo

- 14/11/2026: desenho do sistema fechado no chat do projeto Indústria Digital (fluxo, roteiro, CLAUDE.md). Próximo: Etapa 0.
- 14/11/2026: Etapa 1 (esqueleto): config.yml, robo/comum.js (config, datas de Brasília, JSONL, Telegram, aviso de erro), 8 testes sem internet, workflow manual "Teste do Telegram". Decisão: mensagens sem formatação (texto puro) para não quebrar com caracteres especiais. Horário do dia vem do config.yml por dia da semana.
- 14/11/2026: primeiro teste no Actions falhou com 'chat not found' (bot ainda não recebeu /start ou ID errado). Erro do Telegram agora vem com dica do que conferir.
- 14/11/2026: Etapa 2 (pautas): robo/regras.js (regras puras: fontes, primárias, grupos de site, triagem, travas, descrição), servicos.js (Gemini + Tavily), prompts.js, pautas.js e workflow das 6h07. Decisões: 1 chamada de IA faz ideias+notas (a nota final é calculada pelo código); busca Tavily básica sem limite de data (curiosidade não é notícia); fontes em inglês valem; Wikipedia é só pista. 23 testes.
