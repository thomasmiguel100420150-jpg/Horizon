# Nate Hand Gesture: mod de fã para Minecraft Bedrock

Addon **não oficial**, feito por fã. O jogo *Nate Hand Gesture* e a personagem Nate são de **Gilang Cumi Art**.
Textos, ícones e código daqui foram feitos do zero. A skin da Nate (`ferramentas/skin_nate.png`) foi enviada pelo dono do projeto; o crédito é de quem a desenhou. Não use para vender.

Precisa do Minecraft Bedrock **1.26.30 ou mais novo**. Não precisa ligar experimentos.

## Como jogar
1. Abra `Nate-Hand-Gesture-v0.3.0.mcaddon` e ative o pacote no mundo (o de recursos vem junto).
2. Você ganha um **Botão de Elevador** ao entrar. Use para ir até a sala da Nate.
   Receita de 2 botões: 7 ferros em volta, redstone em cima no meio e botão de pedra no centro.
3. Pedra, papel e tesoura: 3 vitórias valem um pedido, 2 derrotas custam um dedo (dois se ela estiver furiosa).
4. Repare na dica da mão dela e cuide do humor: feliz ela entrega o jogo, furiosa ela mente e rouba.
5. Dá pra tentar um beijo pelo botão da janela do jogo: ela só aceita se estiver gostando de você.
6. Peça em namoro: botão "Falar com ela" e escreva *Nate, você quer ser minha namorada?* Só funciona com ela interessada.
7. Fechou a janela? Toque na Nate para continuar. Use o botão agachado para ver os finais.

São 7 finais, 3 deles mortes. As mortes são de mentira: você volta para onde estava com pouca vida e com todos os itens.

## Falar pelo chat (opcional)
`Nate-Chat-v0.3.0-opcional.mcaddon` deixa ela ouvir o chat de verdade. Precisa do experimento **APIs Beta** ligado no mundo
(isso desativa as conquistas). Feche a janela do jogo para poder abrir o chat. Sem esse pacote, o botão faz a mesma coisa.

## Mexer no mod
Os scripts ficam em `BP/scripts`. JSONs, modelo e texturas saem de `ferramentas/gerar.py`, que também monta o `.mcaddon`:

    python3 ferramentas/gerar.py
