# Zalith Launcher 2

Jogue Minecraft: Java Edition em celulares e tablets Android. O launcher cuida das suas contas, versões do jogo e mods, e
abre o jogo com o motor do [Amethyst](https://github.com/AngelAuraMC/Amethyst-Android) e do
[PojavLauncher](https://github.com/PojavLauncherTeam/PojavLauncher).

*In English: [README.md](README.md)*

![Início, mods, a página de um mod e o tema escuro em um celular](docs/phone.webp)

![Os mods ao lado da página de um deles, em um tablet](docs/tablet.webp)

- **Contas:** offline, [Ely.by](https://ely.by) e Microsoft. As contas offline e Ely.by não precisam da Microsoft e jogam a
  demonstração gratuita da Mojang. Quem tem o jogo confirma isso uma única vez com a sua conta da Microsoft, e a partir
  daí todas as contas jogam o jogo completo, também sem internet.
- **Versões:** lançamentos, snapshots e as antigas betas e alfas, também com Fabric, Quilt, Forge, NeoForge ou OptiFine.
- **Mods:** busque no Modrinth e no CurseForge, e adicione um mod junto com tudo de que ele precisa.
- **Rust:** as versões têm uma segunda aba com o [Starling](https://github.com/starling-client/starling), que é o
  Minecraft: Java Edition refeito em Rust, em um app próprio. É para quem tem o jogo, em aparelhos com Android 8.0 e
  Vulkan.
- **Java:** as versões 8, 17, 21 e 25 já vêm no app para aparelhos ARM de 64 bits. Os outros baixam o que o jogo pedir.
- **Todos os tamanhos de tela:** celulares, dobráveis e tablets, em pé ou deitados, no claro, no escuro ou com as cores
  do seu papel de parede.
- **Idiomas:** inglês, alemão, espanhol, francês e português do Brasil.

Funciona a partir do Android 7.0. O jogo em si não faz parte do app: ele vem dos servidores da Mojang.

## Abrir no Android Studio

1. Instale o [Android Studio](https://developer.android.com/studio) Quail 4 (2026.1.4) ou mais novo.
2. Escolha **Clone Repository** e cole o endereço deste repositório. Use uma pasta sem espaços no caminho. Não baixe o
   arquivo ZIP: falta nele uma parte do projeto que só vem pelo Git.
3. Espere a primeira sincronização. Se o Android Studio oferecer para instalar um SDK ou NDK que falta, aceite.
4. Conecte um celular com a depuração USB ligada, ou abra um emulador, e aperte **Run**.

A primeira vez leva vários minutos, porque o código em C do motor também é compilado e o Java do seu aparelho é baixado.
Não é preciso instalar nem configurar mais nada.

## Compilar e testar sem o Android Studio

Você precisa do Git, do JDK 21 e do SDK do Android, com `ANDROID_HOME` apontando para a pasta dele.

    git clone <endereço deste repositório>
    ./gradlew :app_pojavlauncher:assembleDebug       # app_pojavlauncher/build/outputs/apk/debug
    ./gradlew :app_pojavlauncher:testDebugUnitTest   # testes e imagens de todas as telas

Os testes não precisam de aparelho. Eles desenham cada tela em cinco tipos de aparelho, na pasta
`app_pojavlauncher/build/outputs/screenshots`. O GitHub também compila o app a cada envio: entre na sua conta e abra a
execução na página **Actions** para baixar o APK.

## Onde fica cada coisa

| Pasta | Conteúdo |
|---|---|
| `app_pojavlauncher/src/main/kotlin/…/launcher/ui` | As telas, em Compose com Material 3. `SampleData.kt` preenche as prévias. |
| `app_pojavlauncher/src/main/kotlin/…/launcher/engine` | O que as telas precisam, como interfaces, e `amethyst/`, que liga tudo ao motor. `mods/` conversa com o Modrinth e o CurseForge, e `rust/` instala o Starling. |
| `app_pojavlauncher/src/main/java`, `src/main/jni` | O motor do Amethyst: contas, downloads, Java, gráficos, controles. |
| `app_pojavlauncher/src/test` | Os testes, com substitutos para o motor e para os sites. |
| `jre_lwjgl3glfw`, `forge_installer`, `arc_dns_injector`, `nsbypass`, `MioLibPatcher` | Partes do motor que rodam junto com o jogo. |

## Deixar do seu jeito

- **Nome, ícone e cores:** o nome e o id ficam no começo de `app_pojavlauncher/build.gradle`, o ícone em `res/mipmap-*` e
  as cores em `ui/theme/Palettes.kt`.
- **Outro idioma:** copie `res/values/launcher_strings.xml` para `res/values-<idioma>` e traduza. Depois acrescente o
  idioma em `LauncherLanguage`, no arquivo `ui/settings/LanguagePage.kt`, e em `res/xml/locales_config.xml`. Um teste
  avisa quando falta um texto.
- **Um app menor:** `launcher.includedJava`, em `gradle.properties`, diz quais versões do Java vêm no app, e
  `launcher.includedJavaFor`, para quais processadores. Sem elas, o app baixa o que o jogo pedir.
- **CurseForge:** ele só responde a apps que têm uma chave. Pegue uma de graça em
  [console.curseforge.com](https://console.curseforge.com) e coloque em `app_pojavlauncher/curseforge_key.txt`, ou no
  segredo `CURSEFORGE_API_KEY` do GitHub. Sem isso, cada jogador pode digitar a sua no app.
- **Publicar:** `assembleRelease` assina com uma chave de teste que todo mundo pode ver neste repositório. Coloque a sua
  em `signingConfigs`, no arquivo `app_pojavlauncher/build.gradle`, antes de passar o app para outras pessoas. Ele é feito
  para o Android 14 (API 34), porque o motor ainda não foi adaptado às regras das versões mais novas, e o Google Play já
  pede a API 36.

## Créditos e licença

Este projeto usa a licença GNU LGPL-3.0, como os projetos em que se baseia (veja [LICENSE](LICENSE)):
[Boardwalk](https://github.com/zhuowei/Boardwalk) → PojavLauncher → Amethyst, da Angel Aura MC → Horizon. As bibliotecas e
os autores deles estão em [README-AMETHYST.md](README-AMETHYST.md).
O [authlib-injector](https://github.com/yushijinhun/authlib-injector), que permite usar o Ely.by no jogo, não foi alterado
e usa a licença AGPL-3.0, com uma exceção para programas que o incluem. O Starling não faz parte deste app: o launcher o
baixa da página do projeto quando o jogador pede, e ele tem a sua própria licença.

O Zalith Launcher 2 não tem ligação com a Mojang, a Microsoft, o Ely.by, o Modrinth, o CurseForge, o Starling, a Angel
Aura MC, a equipe do PojavLauncher nem com o projeto ZalithLauncher, que publicou outro launcher com o mesmo nome. As
mudanças em relação ao Amethyst estão listadas no
[README em inglês](README.md#changes-from-amethyst-base-commit-9423d605-2026-11-23).
