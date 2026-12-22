# Horizon Espaço (add-on pra Minecraft Bedrock)

Foguete, sistema solar, planetas pra pousar e um botão secreto que cria um buraco negro.
Precisa do **Minecraft Bedrock 1.26.20 ou mais novo**. Não precisa ligar nenhum experimento.

## Instalar

Abra `Horizon-Espaco.mcaddon` com o Minecraft. Depois ative o pacote de comportamento **Horizon Espaço** no mundo
(o de recursos vem junto; se não vier, ative ele também).

## Receitas (bancada)

| Item | Receita |
|---|---|
| Foguete | ` I ` / `IGI` / `RFR`: I bloco de ferro, G vidro, R bloco de redstone, F fornalha |
| Combustível (2x) | `CRC` / `CGC` / `CRC`: C carvão, R redstone, G pólvora |
| Mapa Estelar | papel em volta, bússola no meio, redstone embaixo (você ganha um ao entrar no foguete) |
| Capacete Espacial | `III` / `IGI`: I lingote de ferro, G vidro |

## Como jogar

1. Coloque o foguete, entre nele com 1 combustível no inventário e ande pra frente, pule ou use o Mapa Estelar. Só a saída da Terra gasta combustível.
2. No espaço, olhe pra onde quer ir e ande pra frente, ou use o Mapa Estelar pra ligar o piloto automático. Encoste no planeta pra entrar nele.
3. Fora do foguete precisa do capacete, senão falta oxigênio. Bater no foguete parado e vazio devolve o item.

| Astro | Dá pra pousar? |
|---|---|
| Lua, Mercúrio, Vênus, Marte, Plutão | Sim. Cada um tem solo, minério e relevo próprios |
| Júpiter, Saturno, Urano, Netuno | Não. Só gás e um núcleo; se descer demais, a pressão esmaga o foguete |
| Sol | Não. Queima |

## O objeto secreto (spoiler)

O botão não aparece no inventário criativo nem tem receita. Ele está numa sala embaixo do monólito de Plutão
(x 40, y 43, z 24). Dá pra quebrar e levar embora, ou usar `/give @s horizon:botao_secreto`.

Ao apertar e confirmar, a Terra do espaço é sugada e, no mundo normal, abre uma cratera de 24 blocos de raio onde você
está (ou no seu último lançamento). **Baús e construções da área somem.** O terreno é salvo antes: aperte de novo e
escolha **Restaurar a Terra**. Ficam guardados os 5 últimos.

## Mexer no add-on

- `BP/scripts/config.js`: posição, tamanho e gravidade dos astros. `BP/scripts/buraco.js`: raio e duração do buraco negro.
- Texturas, modelos e JSONs saem de `python3 ferramentas/gerar.py` (precisa de Pillow), que também remonta o `.mcaddon`.
