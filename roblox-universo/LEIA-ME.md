# 🌌 Universo: jogo de espaço para Rustudio / Roblox Studio

Um jogo de espaço pronto pra abrir. O mapa já vem montado dentro do arquivo:

- céu estrelado, sol brilhante e gravidade baixa
- uma **estação espacial** (onde você nasce) com **5 portais** coloridos, um pra cada planeta
- 5 planetas: **Terra Nova**, **Vulcânia**, **Gelo Azul**, **Anelar** e **Roxo X**. Dois têm anéis (dá pra andar em cima!) e cada um tem uma lua girando em volta
- um cinturão de 70 asteroides pra pular de pedra em pedra
- **30 estrelas douradas** pra coletar. Elas renascem em outro lugar depois de 15 s
- placar com **Estrelas** pegas e **Planetas** visitados
- **jetpack** com barra de combustível, que recarrega no chão
- botão 🏠 pra voltar pra estação; quem cai no vazio também volta sozinho

## Abrir no celular/tablet (Rustudio)

1. Baixe o **`Universo.rbxl`** pro aparelho.
2. No Rustudio, use a opção de **abrir arquivo/lugar** e escolha o `Universo.rbxl` (normalmente fica em *Downloads*).
3. O mapa já aparece no editor. Aperte **Play** pra jogar.

Se o Rustudio não abrir o `.rbxl`, tente o **`Universo.rbxlx`**: é o mesmo jogo, salvo em texto (XML).

## Abrir no Roblox Studio (PC)

Dê dois cliques no `Universo.rbxl` ou use *File → Open from File*. Depois é só apertar **Play** (F5).

## Montar na mão (se o app não abrir nenhum dos arquivos)

1. Crie um jogo novo com o modelo **Baseplate**. O script apaga o chão sozinho.
2. Em **ServerScriptService**, crie um **Script** chamado `UniversoServer` e cole o `UniversoServer.server.lua`.
3. **Dentro** desse script, crie um **ModuleScript** chamado `ConstrutorUniverso` e cole o `ConstrutorUniverso.module.lua`.
4. Em **StarterPlayer → StarterPlayerScripts**, crie um **LocalScript** chamado `Jetpack` e cole o `Jetpack.client.lua`.
5. Aperte **Play**: o mapa é montado na hora.

## Controles

| Ação | Celular/tablet | PC |
|---|---|---|
| Andar | analógico | WASD |
| Pular | botão de pulo | Espaço |
| Jetpack | segurar o botão 🚀 | segurar Espaço no ar (ou E) |
| Voltar pra estação | botão 🏠 | H ou botão 🏠 |
| Ir pra um planeta | pisar no portal da estação | igual |

## Arquivos

| Arquivo | O que é |
|---|---|
| `Universo.rbxl` / `Universo.rbxlx` | o jogo pronto (mapa + scripts) |
| `UniversoServer.server.lua` | regras: portais, estrelas, placar, luas girando, volta do vazio |
| `ConstrutorUniverso.module.lua` | monta o mapa (planetas, anéis, estação, asteroides, estrelas) |
| `Jetpack.client.lua` | jetpack, botões 🚀 e 🏠, dica na tela |
| `gerar-lugar.luau` | gera os arquivos `.rbxl`/`.rbxlx` de novo depois de mudar algo |

## Personalizar

No topo do `ConstrutorUniverso` fica a seção **CONFIGURAÇÃO**:

- `GRAVIDADE`: quanto menor, mais tempo você fica no ar
- `ESTRELAS_POR_PLANETA`, `ASTEROIDES`
- `SEMENTE`: troque o número pra sortear outro cinturão de asteroides e outras estrelas
- `PLANETAS`: cada linha é um planeta (nome, tamanho, cor, material, posição, `aneis = true`, `brilho = true`)

No `UniversoServer`: `TEMPO_RENASCER_ESTRELA`. No `Jetpack`: `FORCA`, `VEL_MAX`, `COMBUSTIVEL_MAX`, `GASTO`, `RECARGA`.

Mudou o construtor? Gere os arquivos de novo com o [Lune](https://lune-org.github.io/docs) (`lune run gerar-lugar.luau` dentro desta pasta).
Se preferir, apague a pasta `Universo` do Workspace no editor: quando você der Play, o script monta o mapa novo sozinho.
