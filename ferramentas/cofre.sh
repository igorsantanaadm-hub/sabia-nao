#!/usr/bin/env bash
# 🔒 A receita do canal (instruções da IA, config.yml, temas, documentos) fica no repositório PRIVADO "cofre".
# Este script copia a pasta deste canal para os lugares de sempre. Esses arquivos estão no .gitignore: nunca vão para cá.
# No GitHub: o passo "Baixar a receita" põe o cofre em .cofre/. No computador: usa o cofre baixado ao lado (../cofre).
# Para MUDAR algo, edite no cofre: a cópia daqui é trocada a cada execução.
set -euo pipefail
cd "$(dirname "$0")/.."
CANAL="sabia-nao"
for origem in ".cofre/$CANAL" "../cofre/$CANAL"; do
  if [ -f "$origem/config.yml" ]; then
    cp -r "$origem/." .
    echo "receita do canal copiada"
    exit 0
  fi
done
echo "::error::não achei a receita do canal. No GitHub, confira o segredo COFRE_CHAVE; no computador, baixe o repositório cofre ao lado deste." >&2
exit 1
