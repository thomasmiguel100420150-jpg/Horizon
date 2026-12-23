#!/bin/sh
# Roda tudo ao mesmo tempo. Uso: LUNE=caminho/do/lune sh testes/todos.sh
cd "$(dirname "$0")/.." || exit 1
LUNE=${LUNE:-lune}; T=$(mktemp -d); F=0
PASTA_TELAS=${PASTA_TELAS:+$PASTA_TELAS/pc} timeout 110 "$LUNE" run testes/jogar > "$T/1" 2>&1 & A=$!
PASTA_TELAS=${PASTA_TELAS:+$PASTA_TELAS/celular} timeout 110 "$LUNE" run testes/jogar celular > "$T/2" 2>&1 & B=$!
timeout 60 "$LUNE" run testes/economia > "$T/3" 2>&1 & C=$!
for P in $A $B $C; do wait $P || F=1; done
cat "$T/1"; echo "--- celular, jogo publicado"; grep -E "FALHOU|ERRO|PAROU|passaram" "$T/2"; echo "--- ritmo"; cat "$T/3"
exit $F
