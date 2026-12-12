# 🌌 Universo — jogo para Roblox Studio

Um jogo de espaço feito só com 2 scripts. Ao dar Play, ele gera sozinho:

- céu estrelado, sol brilhante e gravidade baixa
- uma **estação espacial** (onde você nasce) com **portais** coloridos pra cada planeta
- 5 planetas (Terra Nova, Vulcânia, Gelo Azul, Anelar e Roxo X), alguns com anéis, cada um com uma lua orbitando
- um cinturão de asteroides pra pular de pedra em pedra
- **estrelas douradas** pra coletar (contam no placar e renascem depois de 15 s)
- placar com **Estrelas** e **Planetas** visitados
- **jetpack** com barra de combustível (recarrega no chão)
- se cair no vazio, volta pra estação

## Como montar (5 minutos)

1. Abra o Roblox Studio e crie um jogo novo com o modelo **Baseplate** (o script apaga o chão sozinho).
2. No **Explorer**, clique com o botão direito em **ServerScriptService** → *Insert Object* → **Script**.
   Renomeie pra `UniversoServer`, apague o que tiver dentro e cole todo o conteúdo de `UniversoServer.server.lua`.
3. Abra **StarterPlayer** → clique direito em **StarterPlayerScripts** → *Insert Object* → **LocalScript**.
   Renomeie pra `Jetpack` e cole o conteúdo de `Jetpack.client.lua`.
4. Aperte **Play** (F5). Pronto!

## Controles

| Ação | PC | Celular |
|---|---|---|
| Andar | WASD | analógico |
| Pular | Espaço | botão de pulo |
| Jetpack | segurar Espaço no ar (ou E) | segurar o botão 🚀 |
| Ir pra um planeta | encostar no portal da estação | igual |

## Personalizar

No topo do `UniversoServer` tem a seção **CONFIGURAÇÃO**:

- `GRAVIDADE` — menor = pulos mais altos
- `ESTRELAS_POR_PLANETA`, `TEMPO_RENASCER_ESTRELA`
- `PLANETAS` — adicione uma linha nova pra criar outro planeta (nome, tamanho, cor, material, posição, `aneis = true`)

No `Jetpack`: `FORCA`, `VEL_MAX`, `COMBUSTIVEL_MAX`, `GASTO`, `RECARGA`.
