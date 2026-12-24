#!/usr/bin/env bash
# Gera os assets, monta o .rbxlx e roda todas as conferências que não precisam do Studio.
# Precisa de rojo, lune, stylua e python3. luau-lsp é opcional (RBX_DEFS = globalTypes.d.luau).
set -euo pipefail
cd "$(dirname "$0")"
parts=$(mktemp)
python3 tools/gen_map.py "$parts"
python3 tools/walk_map.py "$parts"
lune run tools/build_ui
rojo build -o ClickSimulator.rbxlx
stylua --check src/client src/server src/shared/Core src/shared/Config.luau tests tools
lune run tests/run
if command -v luau-lsp >/dev/null && [ -n "${RBX_DEFS:-}" ]; then
	map=$(mktemp) rc=$(mktemp)
	echo '{"languageMode":"strict"}' >"$rc"
	rojo sourcemap default.project.json -o "$map"
	luau-lsp analyze --platform=roblox --sourcemap="$map" --definitions:@roblox="$RBX_DEFS" --base-luaurc="$rc" --ignore="**/Toybox/**" src && echo "tipos ok"
else
	echo "tipos: pulado (sem luau-lsp ou RBX_DEFS)"
fi
