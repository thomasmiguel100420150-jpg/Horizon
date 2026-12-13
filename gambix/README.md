# Gambix 🟢

Chat em tempo real com servidor em **Rust** e app pra **Android** de ícone verde.
É um projeto próprio: não é o Discord e não conecta no Discord.

- **Vários servidores**, cada um com seus canais (botão `+` na barra lateral cria servidor,
  "+ canal" cria canal)
- **Mensagem direta** (💬): toque em 👥 e escolha alguém online. Só as duas pessoas veem.
- **Reações** com emoji e **responder mensagem**: toque numa mensagem pra abrir as opções.
  Tocar na citação leva até a mensagem original.
- **Conta com senha**: cada apelido tem dono. A senha fica guardada com Argon2 e o aparelho
  continua logado depois de fechar o app (até tocar em ⚙️ > Sair da conta).
- **Cargos**:
  - ⭐ **admin**: a primeira conta criada no servidor. Manda em todos os servidores.
  - 👑 **dono**: quem criou o servidor. Cria e apaga canais, escolhe moderadores, apaga o servidor.
  - 🛡️ **moderador**: cria canais e apaga mensagens de qualquer um.
  - Todo mundo apaga as próprias mensagens.
  - Dar ou tirar moderador: 👥 > botão 🛡️ do lado da pessoa (só o dono ou o admin).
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
4. Toque em **Criar conta**, escolha apelido, senha e cor. **A primeira conta criada vira admin**,
   então crie a sua antes de chamar os amigos.

O servidor também funciona no navegador: abra `http://IP:8787`.

Configurações por variável de ambiente: `GAMBIX_PORT` (padrão `8787`) e
`GAMBIX_DATA` (padrão `gambix-data.json`).

Pra amigos de fora da tua rede, rode o servidor numa VPS ou use um túnel (ex: Tailscale).
**Segurança:** o Gambix não tem HTTPS sozinho. Na mesma rede Wi-Fi, alguém espiando a rede pode
ver as mensagens e a senha na hora do login. Pra usar pela internet, coloque o servidor atrás de um
túnel ou proxy com HTTPS (ex: Tailscale, Caddy). Depois de 5 senhas erradas seguidas, a conexão é
fechada. O arquivo `gambix-data.json` guarda as mensagens em texto puro, então proteja ele.

## Compilar

- Servidor: `cd server && cargo build --release`
- APK: `cd android && ./gradlew assembleRelease` (precisa do Android SDK; o APK sai em
  `android/app/build/outputs/apk/release/`)

O workflow `.github/workflows/gambix.yml` compila tudo no GitHub Actions e deixa o APK e os
servidores (Linux, Windows e Android arm64) pra baixar na aba **Actions**.
