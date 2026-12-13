# Horizon Universal (mod Fabric 1.21.1 com núcleo em Rust)

Um **Controle Universal** que controla a natureza. Toda a física e a geração de formas é feita
em **Rust** (`native/`). O Java (`fabric/`) só aplica o resultado no mundo do Minecraft.

| Poder | O que faz |
|---|---|
| Buraco Negro | Cresce por 30 s, puxa tudo em espiral (gravidade 1/r²), devora blocos, mata o que passa do horizonte de eventos e colapsa numa explosão |
| Tsunami | Muralha de água de até 14 blocos que anda na direção que você olha, segue o terreno, arrasta mobs e escoa sozinha (não deixa enchente infinita) |
| Vulcão | Ergue um vulcão de ~13 mil blocos (basalto, pedra-negra, obsidiana, magma) com cratera de lava e entra em erupção lançando bombas de lava |
| Tornado | Funil que anda pelo mapa, gira e lança mobs e arranca blocos do chão |
| Chuva de Meteoros | 14 meteoros em chamas que explodem onde caem |
| Tempestade | Trovoada com anéis de raios |
| Terremoto | Tudo treme e o chão se abre em fendas, algumas com lava no fundo |
| Quarta Dimensão | Leva você pra (e tira você da) dimensão `horizon_universal:quarta_dimensao`: ilhas flutuantes, céu do End, escala 4:1 e tesseratos (hipercubos 4D projetados em 3D pelo Rust) girando em volta |

## Como usar

- Todo jogador ganha o controle na primeira vez que entra no mundo (ou na aba Ferramentas do criativo).
- **Botão direito**: usa o poder onde você está mirando (até 160 blocos).
- **Agachado + botão direito**: troca de poder.
- `/horizon controle`: dá outro controle · `/horizon parar`: para todos os desastres do mundo ·
  `/horizon status`: mostra se o núcleo Rust carregou (os comandos exigem permissão de operador/cheats).

## No Horizon (Android)

Já vem embutido: ao abrir um perfil **Fabric 1.21.1**, o launcher copia `horizon-universal.jar`
para a pasta `mods` do perfil. O Fabric API vai dentro do jar, então não precisa instalar mais
nada. Para desligar, crie um arquivo vazio `mods/horizon-universal.disabled`.

## Compilar

    # Rust: PC + Android (precisa do Android NDK)
    ANDROID_NDK_HOME=/caminho/do/ndk native/build_natives.sh
    cd native && cargo test --release

    # Mod Fabric (o jar sai em fabric/build/libs/)
    cd fabric && ./gradlew build

O GitHub Actions faz tudo isso sozinho: `horizon-universal-mod.yml` gera o jar para PC
(Windows, macOS, Linux) + Android, e `android.yml` coloca o mod dentro do APK do Horizon.

A biblioteca Rust é carregada pelo `java.library.path` (o APK do Horizon a inclui) ou extraída do
jar (`natives/<plataforma>/`) para a pasta temporária do jogo.
