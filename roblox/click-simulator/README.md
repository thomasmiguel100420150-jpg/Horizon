# Click Simulator (Roblox)

Abra `ClickSimulator.rbxlx` no Roblox Studio. O resto da pasta é o código-fonte que gera esse arquivo.

- `src/shared/Config.luau`: todos os números (preços, limites, rebirth).
- `src/shared/Core/`: regras puras. `src/server/`: servidor e DataStore. `src/client/`: telas e efeitos.
- `tools/gen_map.py` (+ `partkit.py`): gera a ilha em peças nativas. `tools/walk_map.py` prova que dá para andar do spawn até cada área; `tools/render_map.py` desenha no Blender.
- `tools/ui/` + `lune run tools/build_ui`: geram as telas de `src/gui/`.
- `tools/ui/Icons.luau`: ids dos ícones. São do autor do kit Folk Toybox; suba os seus antes de lançar.
- `src/shared/Toybox/`: kit Folk Toybox (a skill está em `.claude/skills/folk-toybox-ui`), com pequenos ajustes em `ScreenMotion`.
- `src/server/Admin.luau`: painel do dono. Quem é admin: dono do jogo ou do grupo, mais `Config.Admin.ExtraUserIds`. A tela fica no ServerStorage.
- `src/client/Quality.luau`: modo leve (liga sozinho em tela de toque). `src/admin/AdminPhone.rbxmx`: painel do dono para celular.
- `./check.sh`: monta o `.rbxlx` e roda os testes.
- `lune run tools/balance report`: mostra quanto tempo leva cada rebirth.
- `lune run tools/dump_ui ui.json && node tools/preview.mjs ui.json Montserrat.ttf <pasta>`: desenha e confere as telas em quatro tamanhos (precisa de Playwright e da fonte).
