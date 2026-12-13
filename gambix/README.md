# Gambix 🟢

Chat em tempo real com servidor em **Rust** e app pra **Android** de ícone verde.
É um projeto próprio: não é o Discord e não conecta no Discord.

- **Vários servidores**, cada um com seus canais (botão `+` na barra lateral cria servidor,
  "+ canal" cria canal)
- **Mensagem direta** (💬): toque em 👥 e escolha alguém online. Só as duas pessoas veem.
- **Reações** com emoji e **responder mensagem**: toque numa mensagem pra abrir as opções.
  Tocar na citação leva até a mensagem original.
- Mensagens em tempo real por WebSocket, histórico salvo (últimas 300 por sala)
- Quem tá online, "fulano está digitando…", contador de não lidas, cor do apelido
- O app reconecta sozinho se a conexão cair
- Arquivos `gambix-data.json` da versão 0.1 são convertidos sozinhos (os canais antigos viram o
  servidor "Gambix")

## Como usar

1. **Ligue o servidor** (no PC ou no próprio celular):
   - PC: `cd gambix/server && cargo run --release`
   - Celular com Termux: copie o `gambix-server-android-arm64` e rode
     `chmod +x gambix-server-android-arm64 && ./gambix-server-android-arm64`
2. **Instale o APK** (`app-release.apk`) no Android.
3. Abra o Gambix e digite o IP de quem tá rodando o servidor, ex: `192.168.0.10`
   (a porta 8787 é a padrão). Os celulares precisam estar na mesma rede Wi-Fi.
   Rodando no próprio celular, use `127.0.0.1`.
4. Escolha um apelido e uma cor e pronto.

O servidor também funciona no navegador: abra `http://IP:8787`.

Configurações por variável de ambiente: `GAMBIX_PORT` (padrão `8787`) e
`GAMBIX_DATA` (padrão `gambix-data.json`).

Pra amigos de fora da tua rede, rode o servidor numa VPS ou use um túnel (ex: Tailscale).
Não tem senha nem criptografia: qualquer um com o endereço consegue entrar, e quem entrar com
o mesmo apelido de outra pessoa vê as mensagens diretas dela. Use só com gente de confiança.

## Compilar

- Servidor: `cd server && cargo build --release`
- APK: `cd android && ./gradlew assembleRelease` (precisa do Android SDK; o APK sai em
  `android/app/build/outputs/apk/release/`)

O workflow `.github/workflows/gambix.yml` compila tudo no GitHub Actions e deixa o APK e os
servidores (Linux, Windows e Android arm64) pra baixar na aba **Actions**.
