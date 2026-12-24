# Click Simulator (Roblox)

Abra `ClickSimulator.rbxlx` no Roblox Studio. O resto da pasta é o código-fonte que gera esse arquivo.

- `src/shared/Config.luau`: todos os números (preços, limites, rebirth).
- `src/shared/Core/`: regras puras. `src/server/`: servidor e DataStore. `src/client/`: telas e efeitos.
- `tools/gen_assets.py`: gera o mapa. `tools/ui/` + `lune run tools/build_ui`: geram as telas de `src/gui/`.
- `tools/ui/Icons.luau`: ids dos ícones. São do autor do kit Folk Toybox; suba os seus antes de lançar.
- `src/shared/Toybox/`: kit Folk Toybox (a skill está em `.claude/skills/folk-toybox-ui`), com pequenos ajustes em `ScreenMotion`.
- `./check.sh`: monta o `.rbxlx` e roda os testes.
- `lune run tools/balance report`: mostra quanto tempo leva cada rebirth.
- `lune run tools/dump_ui ui.json && node tools/preview.mjs ui.json Montserrat.ttf <pasta>`: desenha e confere as telas em quatro tamanhos (precisa de Playwright e da fonte).
