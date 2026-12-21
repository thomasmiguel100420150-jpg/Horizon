# Desconhecido

Mod (add-on) pra Minecraft **Bedrock** 1.21.90 ou mais novo. Não precisa ligar nada experimental.

![O Desconhecido de frente, de costas, do lado do monstro e o monstro correndo](previa.jpg)

Você entra no mundo, o ícone do Roblox aparece na sua frente, gira e explode, e dali sai o Desconhecido. Ele
acena, fala **"Olá, prazer! Sou Desconhecido. Qual seu nome?"** e abre uma janelinha pra você responder. Tudo que
ele fala tem voz.

## Instalar (Android)

1. Baixa o [`Desconhecido.mcaddon`](Desconhecido.mcaddon) e toca nele. Se perguntar com o que abrir, escolhe **Minecraft**.
2. O Minecraft abre sozinho e avisa que importou dois pacotes: *Desconhecido* e *Desconhecido (visual)*.
3. Cria um mundo (ou edita um que já existe) e vai em **Pacotes de comportamento → Meus Pacotes → Desconhecido → Ativar**.
4. Olha em **Pacotes de recursos** se o *Desconhecido (visual)* ligou junto. Se não ligou, ativa também: sem ele o
   boneco fica invisível e sem voz.
5. Entra no mundo e espera uns segundos.

Se o arquivo baixar com nome terminado em `.zip`, renomeia pra `Desconhecido.mcaddon`.

## Como funciona

Chega perto dele e toca em **Falar**. Dá pra escrever qualquer coisa pra ele, trolar ou chamar de feio.

| O que você faz | Raiva |
| --- | --- |
| Bater nele (flecha também conta) | +5% |
| Trolar: torta na cara, susto de creeper, balde de água e puxar o chifre no menu; jogar bola de neve ou ovo nele; TNT, lava, água ou bigorna em cima dele; xingar | +10% |
| Chamar de feio, pelo botão ou escrevendo | +25% |
| Pedir desculpa | −10% |

A raiva aparece em cima da cabeça dele, e ele avisa quando passa de 50% e de 75%.

**Com 100% ele vira monstro**: 4 blocos e meio de altura e sempre mais rápido que você, mesmo com poção de
velocidade. Subir numa torre, se trancar ou trocar de dimensão não resolve. Acaba de dois jeitos:

- ele te pega, volta ao normal e a raiva zera;
- você derrota ele (200 de vida), e ele volta se rendendo.

No criativo e no pacífico ele não machuca: te pega e dá um susto.

**Se o nome for Thomas**, ele fala "Thomas? Meu criador?", faz reverência e nunca vira monstro com você.

Cada jogador do mundo tem o seu Desconhecido. Ele lembra do nome que você disse: da próxima vez já vem escrito.

## Mexer no mod

Os números (quanto cada coisa irrita, velocidade do monstro, nome do criador) ficam em
[`BP/scripts/config.js`](BP/scripts/config.js). Depois de mudar, junta tudo de novo:

```sh
python3 ferramentas/empacotar.py
```

- `BP/`: comportamento (entidades e scripts).
- `RP/`: visual, animações, partículas e vozes.
- `ferramentas/`: o que gera o boneco (`gerar_modelos.py`) e as vozes (`gerar_vozes.py`, com as falas em `falas.json`).
- `testes/`: joga o mod num Minecraft de mentira. Roda com `node --test testes/*.test.mjs` (Node 20.6 ou mais novo).

## Créditos

A voz é do [Piper](https://github.com/OHF-Voice/piper1-gpl), com a voz brasileira "faber" (CC0). Este mod é feito
por fã: não é oficial e não tem ligação com a Roblox nem com a Mojang.
