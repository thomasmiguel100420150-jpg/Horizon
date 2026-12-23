#!/bin/sh
# Roda tudo ao mesmo tempo. Uso: LUNE=caminho/do/lune sh testes/todos.sh
cd "$(dirname "$0")/.." || exit 1
LUNE=${LUNE:-lune}; T=$(mktemp -d); F=0
PASTA_TELAS=${PASTA_TELAS:+$PASTA_TELAS/pc} timeout 80 "$LUNE" run testes/jogar parte 1 5 > "$T/1" 2>&1 & A=$!
PASTA_TELAS=${PASTA_TELAS:+$PASTA_TELAS/celular} timeout 80 "$LUNE" run testes/jogar celular parte 2 5 > "$T/2" 2>&1 & B=$!
(unset PASTA_TELAS; timeout 80 "$LUNE" run testes/jogar parte 3 5 > "$T/3" 2>&1) & C=$!
(unset PASTA_TELAS; timeout 80 "$LUNE" run testes/jogar parte 4 5 > "$T/4" 2>&1) & D=$!
(unset PASTA_TELAS; timeout 80 "$LUNE" run testes/jogar parte 5 5 > "$T/5" 2>&1) & E=$!
for P in $A $B $C $D $E; do wait $P || F=1; done
cat "$T/1"; for N in 2 3 4 5; do echo "--- parte $N"; grep -E "FALHOU|ERRO|PAROU|passaram" "$T/$N"; done
exit $F
