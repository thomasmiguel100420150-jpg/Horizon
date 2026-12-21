# Desconhecido

Mod (add-on) pra Minecraft **Bedrock** 1.21.90 ou mais novo. Não precisa ligar nada experimental.

![O Desconhecido de frente, de costas, do lado do monstro e o monstro correndo](previa.jpg)

Você entra no mundo e o ícone do Roblox aparece na sua frente, com a ilha do Natural Disaster desenhada no meio.
Ele fica ali **10 segundos**, e aí você escolhe:

- **Tocou nele:** você vai pra [ilha do Natural Disaster](#natural-disaster), e o Desconhecido vai junto.
- **Não quis ir:** é só esperar. O ícone gira e explode, e dali sai o Desconhecido no seu mundo mesmo.

Ele acena, fala **"Olá, prazer! Sou Desconhecido. Qual seu nome?"** e abre uma janelinha pra você responder. Tudo
que ele fala tem voz.

## Instalar (Android)

1. Baixa o [`Desconhecido.mcaddon`](Desconhecido.mcaddon) e toca nele. Se perguntar com o que abrir, escolhe **Minecraft**.
2. O Minecraft abre sozinho e avisa que importou dois pacotes: *Desconhecido* e *Desconhecido (visual)*.
3. Cria um mundo (ou edita um que já existe) e vai em **Pacotes de comportamento → Meus Pacotes → Desconhecido → Ativar**.
4. Olha em **Pacotes de recursos** se o *Desconhecido (visual)* ligou junto. Se não ligou, ativa também: sem ele o
   boneco fica invisível e sem voz.
5. Entra no mundo e espera uns segundos.

Se o arquivo baixar com nome terminado em `.zip`, renomeia pra `Desconhecido.mcaddon`.

### Já tinha a versão antiga?

1. No menu do Minecraft, vai nas configurações e em **Armazenamento**. Apaga o *Desconhecido* dos pacotes de
   comportamento e o *Desconhecido (visual)* dos pacotes de recursos. Seus mundos continuam lá.
2. Abre o arquivo novo e ativa os dois pacotes no mundo de novo, igual no passo 3 aí de cima.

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

## Natural Disaster

![A ilha com meteoros, com a onda gigante e com o tornado](previa_ilha.jpg)

Dá pra ir pelo ícone, nos 10 segundos, ou depois em **Falar → Ir pro Natural Disaster**. Você chega na torre de
espera, começa a contagem e todo mundo cai na ilha. O desastre é sorteado, o Desconhecido grita qual é, e tem que
aguentar 40 segundos:

| Desastre | Como sobreviver |
| --- | --- |
| Chuva de meteoros | Foge dos círculos vermelhos: eles mostram onde vai cair |
| Enchente | Sobe pro segundo andar |
| Terremoto | Sai de perto da casa e olha onde pisa, que o chão abre |
| Tornado | Corre pra longe dele |
| Tempestade de raios | Entra na casa e foge das faíscas |
| Chuva ácida | Fica debaixo de um teto, e vai trocando de lugar porque ela come a casa |
| Nevasca | Entra na casa |
| Tsunami | Sobe até o telhado: as escadinhas saem do segundo andar |

- Perder não mata nem tira nada: você volta pra torre e tenta na próxima. As vitórias ficam contadas.
- Pra voltar pro seu mundo, toca no ícone que está na torre ou em **Falar → Voltar pro meu mundo**. Você volta pro
  mesmo lugar, com a mesma vida, os mesmos efeitos e o mesmo modo de jogo. Se sair do mundo no meio, acorda em casa.
- Dá pra jogar com os amigos: quem estiver na torre entra na mesma rodada.
- A ilha fica no céu, 20 mil blocos longe do começo do mapa, e não encosta em nada que você construiu.
- Antes de tirar o mod de um mundo, volta pra casa: sem ele não tem quem te traga da ilha.

## Mexer no mod

Os números (quanto cada coisa irrita, velocidade do monstro, nome do criador, duração do desastre) ficam em
[`BP/scripts/config.js`](BP/scripts/config.js), e o que cada desastre faz fica em
[`BP/scripts/natural_disaster/desastres.js`](BP/scripts/natural_disaster/desastres.js). Depois de mudar, junta tudo
de novo:

```sh
python3 ferramentas/empacotar.py
```

Pra escolher o próximo desastre, num mundo com trapaças ligadas:

```
/scriptevent desconhecido:desastre tsunami
```

Vale `meteoros`, `enchente`, `terremoto`, `tornado`, `raios`, `acida`, `nevasca` e `tsunami`.

- `BP/`: comportamento (entidades, blocos da ilha e scripts).
- `RP/`: visual, animações, partículas e vozes.
- `ferramentas/`: o que gera o boneco (`gerar_modelos.py`), a ilha (`gerar_ilha.py`), os desastres
  (`gerar_desastres.py`) e as vozes (`gerar_vozes.py`, com as falas em `falas.json`).
- `testes/`: joga o mod num Minecraft de mentira. Roda com `node --test testes/*.test.mjs` (Node 20.6 ou mais novo).

## Créditos

A voz é do [Piper](https://github.com/OHF-Voice/piper1-gpl), com a voz brasileira "faber" (CC0). Este mod é feito
por fã: não é oficial e não tem ligação com a Roblox nem com a Mojang.
