# Shizuku Root

App Android que executa comandos de shell com os privilégios concedidos ao
**Shizuku** (shell ADB `uid 2000`, ou **root** `uid 0` se o Shizuku foi
iniciado como root). Interface em abas:

- **Root Automático** — roda, com um toque, uma rotina fixa de diagnóstico
  (`id`, `whoami`, `uname -a`, `getenforce`, `getprop ...`).
- **Root Manual** — você digita qualquer comando e vê a saída (stdout/stderr) e
  o código de saída.

No topo há um cartão de status que mostra se o Shizuku está ativo, o nível de
privilégio (root ou shell) e um botão **Conceder permissão**.

## Como usar

1. Instale e inicie o app **Shizuku** (Play Store) e ligue o serviço via
   **ADB wireless** ou **root**.
2. Instale este APK e abra-o.
3. Toque em **Conceder permissão** e autorize no Shizuku.
4. Use a aba **Root Automático** ou **Root Manual**.

> O nível de acesso é o mesmo do Shizuku. Sem root no aparelho, o Shizuku roda
> como shell ADB — já é bem mais poderoso que um app comum, mas não é root
> completo.

## Compilar

Requisitos: Android SDK (API 36, build-tools 35) e JDK 17–21.

```bash
./gradlew :app:assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
```

## Detalhes técnicos

- Kotlin + Views (ViewBinding), `TabLayout` + `ViewPager2`, Material 3.
- `dev.rikka.shizuku:api` / `:provider` 13.1.5.
- `ShizukuProvider` declarado no `AndroidManifest.xml`.
- Comandos executados via `Shizuku.newProcess(["sh","-c", cmd], …)`
  (ver `ShizukuCmd.kt`).
- minSdk 26, targetSdk/compileSdk 36.
