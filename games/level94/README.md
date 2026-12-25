# Level 94 – Motion (Roblox)

Jogo liminal em primeira pessoa inspirado no Level 94 das Backrooms.

## Abrir
Abra `Level94.rbxlx` no Roblox Studio e aperte **Play** (F5). As colinas são esculpidas ao iniciar;
no modo de edição aparecem só as construções. Para publicar: File > Publish to Roblox.

## Como se joga
1. Você acorda na colina. Ache **6 chaves de corda** (casas, caixa d'água, sala no gramado).
2. À noite as **Animações** caçam. Lanterna e corrida chamam atenção; dentro de casa você está a salvo.
   Ser pego custa uma corda.
3. Suba ao castelo e dê corda no Rei.

Shift corre, F liga a lanterna, E interage, B muda o balanço da câmera (normal, suave, desligado).

## Onde mexer
| Quero mudar | Arquivo |
|---|---|
| Força do balanço, velocidade, duração do dia, dificuldade | `src/shared/Config.luau` |
| Posição de casas, chaves, carros | `src/shared/Layout.luau`, depois refaça o mapa |
| Aparência das construções e dos bonecos | `tools/bake.luau`, depois refaça o mapa |
| Sons | lista `BANK` em `src/client/Sounds.luau` |

## Refazer e testar
```
lune run tools/bake.luau
rojo build default.project.json -o Level94.rbxlx
lune run tests/run.luau
lune run tests/place.luau
```

## Ainda não verificado
O jogo nunca foi executado no Studio. Falta conferir jogando: sensação da câmera, sons, grama e luz reais,
prompts, perseguição, final, celular, controle e desempenho.
