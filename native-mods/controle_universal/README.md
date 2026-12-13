# Controle Universal (mod nativo do Horizon/Starling)

Um **Controle Universal** que controla a natureza, feito em Rust e compilado direto dentro do jogo.

| Poder | O que faz |
|---|---|
| Buraco Negro | Cresce por 30 s, puxa mobs, itens e jogadores em espiral (gravidade 1/r²), devora blocos (nunca bedrock), mata o que passa do horizonte de eventos e colapsa numa explosão |
| Tsunami | Muralha de água de até 14 blocos que anda 110 blocos na direção que você olha, segue o terreno, arrasta tudo e escoa atrás de si |
| Vulcão | Ergue um vulcão de basalto, pedra-negra, obsidiana e magma com cratera de lava, e entra em erupção lançando bombas de magma por 25 s |
| Tornado | Funil que anda sozinho pelo mapa, gira e lança mobs e arranca folhas e plantas |
| Chuva de Meteoros | 14 bolas de fogo gigantes que explodem onde caem |
| Tempestade | Trovoada com 30 raios em anéis em volta do alvo |
| Terremoto | Tudo treme e o chão se abre em 6 fendas, algumas com lava no fundo |
| Quarta Dimensão | Leva você para um bolsão no vazio do End com um tesserato (hipercubo 4D projetado em 3D) girando em vidro colorido; usar de novo lá dentro traz você de volta para onde estava |

## Como usar

- O controle é uma **bússola de recuperação** (`recovery_compass`). Em **Opções > Mods > Controle Universal**
  dá pra trocar por estrela do Nether, fragmento de eco ou vara de blaze, e **parar todos os desastres**.
- **Botão direito**: usa o poder onde você mira (até 160 blocos).
- **Agachado + botão direito**: troca de poder (aparece na barra de ação).
- Funciona no single player e no LAN que você hospeda. Os desastres usam os comandos do próprio jogo
  (`fill`, `summon`, `tp`...), então tudo vale para todo mundo no mundo.

## Como ele vem "nativo"

`horizon-apk` (Actions → horizon-apk → Run workflow) compila o jogo com os mods do campo **native_mods**,
que já vem com `controle_universal`: o `native_build.sh` aplica este pacote de mixins ao código do jogo e o
APK sai com o mod dentro, sem baixar nem compilar nada no celular. Deixe o campo vazio para um APK sem mods.

## Os arquivos

- `physics.rs` (`crate::game::controle_fisica`): a física, sem nada do jogo. É o mesmo núcleo Rust do mod
  Fabric do launcher Horizon.
- `runtime.rs` (`crate::game::controle`): os poderes e cada desastre como uma máquina de estados que roda
  comandos a cada tick. Tem testes (`cargo test` com os dois arquivos num crate de teste).
- `native.rs` (`crate::game::controle_native`): a ligação com o `Game`: o clique (`Game::use_item`), o tick
  de cada nível no servidor (`native_level_tick_post_old`), a mira, a altura do chão e a página de opções.
