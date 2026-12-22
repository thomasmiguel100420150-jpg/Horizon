# Gato Ninja dos Telhados

Jogo de plataforma 2D em pixel art para o navegador do celular (e teclado). Abra `index.html`; não precisa de servidor nem de build.

- 3 fases (Pôr do sol, Noite do varal, A matilha) e o chefão Seu Rex.
- Toque: setas, Pula (de novo no ar: pulo duplo) e Peixe. Teclado: setas ou A/D, espaço e X; Esc pausa.
- As fases são dados na lista `LV`, em blocos de 16 px.

Testes (precisam do Playwright): `node testes/robo.js` termina todas as fases só com botões; `node testes/dourados.js` confere se cada peixe dourado é alcançável.
