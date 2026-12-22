# Horizon Espaço (add-on pra Minecraft Bedrock)

Foguete, sistema solar, planetas pra pousar, voo turbinado no criativo, um botão secreto que cria um buraco negro e um lugar
fora do jogo pra quem entrar nele rápido demais. Precisa do **Minecraft Bedrock 1.26.30 ou mais novo**. Não precisa ligar nenhum experimento.

## Instalar

Abra `Horizon-Espaco.mcaddon` com o Minecraft. Depois ative o pacote de comportamento **Horizon Espaço** no mundo
(o de recursos vem junto; se não vier, ative ele também).

**Atualizando:** abrir o arquivo novo não troca a versão nos mundos que já existem. Nas configurações do mundo, desative o
Horizon Espaço antigo e ative o que tem o número novo no nome, tudo na mesma visita, sem abrir o mundo no meio. Ao entrar,
o chat mostra a versão que está rodando.

## Receitas (bancada)

| Item | Receita |
|---|---|
| Foguete | ` I ` / `IGI` / `RFR`: I bloco de ferro, G vidro, R bloco de redstone, F fornalha |
| Combustível (2x) | `CRC` / `CGC` / `CRC`: C carvão, R redstone, G pólvora |
| Mapa Estelar | papel em volta, bússola no meio, redstone embaixo (você ganha um ao entrar no foguete) |
| Capacete Espacial | `III` / `IGI`: I lingote de ferro, G vidro |

## Como jogar

1. Coloque o foguete e entre nele com 1 combustível no inventário. Só a saída da Terra gasta combustível.
2. Use o **Mapa Estelar** e escolha o destino: o foguete decola, voa e pousa sozinho. Funciona na Terra, nos planetas e no espaço.
3. Pra pilotar, ande pra frente ou pule pra decolar. No espaço, olhe pra onde quer ir e segure pra frente: ele vai acelerando até 110 m/s. Encoste no planeta pra entrar nele.
4. Fora do foguete precisa do capacete, senão falta oxigênio. Bater no foguete parado e vazio devolve o item.

### Criativo: sem foguete

- Voando, segure subir ou descer: depois de um instante a velocidade vai de 7,5 até 63 m/s. Um toque curto continua na velocidade normal, pra construir.
- Passe da altura 345 e você sai no espaço. Lá, segure pra frente pra acelerar na direção em que está olhando.
- Pra entrar num planeta, voe até ele. Pra sair, suba.
- O Mapa Estelar também funciona a pé, em qualquer lugar, e te leva direto pro destino.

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

O buraco negro do mundo normal some sozinho em 1 minuto, e antes disso puxa pro alto quem estiver no sobrevivência a menos
de 42 blocos. O do espaço, em cima da Terra, **continua aberto** até você escolher **Fechar o buraco negro do espaço** no
mesmo botão. No criativo dá pra abrir só o do espaço, sem cratera, escolhendo **Buraco Negro** no Mapa Estelar.

### A quarta parede (spoiler)

Quem entra num buraco negro a **100 m/s** sai do outro lado da tela. Ele mesmo te acelera: a gravidade pega quem for na direção
dele a menos de 90 blocos (ou quem chegar perto demais) e não solta mais.

- No automático: Mapa Estelar > **Buraco Negro**.
- De foguete ou voando no criativo: olhe pra ele e segure pra frente. Vale pro do espaço e pro que abre no céu da Terra.
- Pra voltar pro jogo, encoste na tela do notebook ou use o Mapa Estelar.

## Mexer no add-on

- `BP/scripts/config.js`: versão, posição, tamanho e gravidade dos astros, velocidade máxima e alcance do buraco negro (`GRAVIDADE`).
- `BP/scripts/buraco.js`: raio e duração do buraco negro. `BP/scripts/voo.js`: velocidades do voo criativo (`NIVEIS`).
- `BP/scripts/quarto.js`: o cenário da quarta parede. Mudou? Troque o número de `PRONTO` em `quarta.js` pra ele ser montado de novo.
- Texturas, modelos e JSONs saem de `python3 ferramentas/gerar.py` (precisa de Pillow), que também remonta o `.mcaddon`.
