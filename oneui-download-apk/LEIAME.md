# One UI Download (APK)

App para Samsung com Android 11 ou mais novo que, com a permissão do Shizuku (sem root):

- confere, pelo nome, se um firmware serve no modelo e no binário do celular;
- reinicia o celular em Download Mode (`reboot download`).

Não grava o One UI: em Download Mode o firmware só entra por um PC, pelo cabo USB.

Compilar (Android SDK 36, JDK 21, Gradle 8.14): `gradle assembleDebug`
O APK sai em `app/build/outputs/apk/debug/app-debug.apk`.
