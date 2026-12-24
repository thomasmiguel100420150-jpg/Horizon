# Click Simulator (Roblox)

Abra `ClickSimulator.rbxlx` no Roblox Studio. O resto da pasta é o código-fonte que gera esse arquivo.

- `src/shared/Config.luau`: todos os números (preços, limites, rebirth).
- `src/shared/Core/`: regras puras. `src/server/`: servidor e DataStore. `src/client/`: UI.
- `tools/gen_assets.py`: gera o mapa e a UI.
- `./check.sh`: monta o `.rbxlx` e roda os testes.
- `lune run tools/balance report`: mostra quanto tempo leva cada rebirth.
- `node tools/preview.mjs <pasta>`: confere a UI em seis tamanhos de tela (precisa de Playwright).
