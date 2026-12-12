# Horizon (Zalith Launcher 2 edition)

**Horizon is an unofficial modified version of [Zalith Launcher 2](https://github.com/ZalithLauncher/ZalithLauncher2)**
by MovTery and its contributors, a Minecraft: Java Edition launcher for Android. It is not made by,
approved by or associated with the Zalith Launcher team, Mojang or Microsoft.

> You need a Microsoft account that owns Minecraft: Java Edition. The launcher downloads the official
> game files from Mojang's servers, as the official launcher does.

## What is different from Zalith Launcher 2

- **Name, app and icon:** Horizon, application ID `app.horizon.launcher2`, the sunset icon of the
  other Horizon apps, signed with a key of its own (`ZalithLauncher/horizon.jks`). It installs beside
  Zalith Launcher 2. The main and startup screens say it is an unofficial modified version, and the
  About screen keeps Zalith Launcher 2's credits and links to both projects.
- **Microsoft account first.** Offline accounts and accounts from other login servers
  (authlib-injector) can only be added while a Microsoft account that owns Minecraft: Java Edition is
  saved in the launcher, and the game only starts while one is saved.
- **Its own Azure app.** Microsoft sign-in uses this fork's own Azure app registration
  (`oauth_client_id`); without one, the launcher says Microsoft sign-in is not set up.
- **No Zalith Launcher update offers:** the update check would offer Zalith Launcher's own APK, another
  app, so it is off. The User Agreement and Privacy Policy of official Zalith builds are not included,
  as their licence terms require.

## Build

JDK 21, the Android SDK (it fetches the NDK and platform it needs), and Rust with `cargo-ndk` and the
Android targets `aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android`
(for PetLib). Then:

```sh
export OAUTH_CLIENT_ID=<the Azure app's Application (client) ID>
./gradlew -Darch=arm64 :ZalithLauncher:assembleRelease   # ZalithLauncher/build/outputs/apk/release/
```

## Microsoft sign-in: the Azure app

1. In the [Azure portal](https://portal.azure.com): Microsoft Entra ID → App registrations → New
   registration. Supported account types: *Personal Microsoft accounts only*.
2. Authentication → *Allow public client flows*: Yes (the device-code sign-in).
3. Put the *Application (client) ID* in `OAUTH_CLIENT_ID` (or `oauth_client_id` in
   `ZalithLauncher/gradle.properties`).
4. Ask Mojang to allow the app to use the Minecraft services: <https://aka.ms/mce-reviewappid>.

The same Azure app serves every Horizon app.

## Licence

[GPL-3.0](LICENSE), as Zalith Launcher 2, with its additional terms under section 7 (see
[README_EN_US.md](README_EN_US.md#additional-terms-pursuant-to-section-7-of-the-gplv3-license)):
a different name, "unofficial modified version" shown on the main or startup screen, copyright
notices kept, and no copy of the official User Agreement or Privacy Policy. Third-party libraries
keep their own licences (README_EN_US.md).

## Em português

O Horizon é uma versão modificada não oficial do Zalith Launcher 2, um launcher de Minecraft: Java
Edition para Android.

- Você precisa de uma **conta Microsoft que tenha o Minecraft: Java Edition**.
- **Contas offline e de outros servidores de login** só podem ser criadas e usadas enquanto essa conta
  Microsoft estiver salva no launcher.
- O login da Microsoft usa o app do Azure deste fork (`OAUTH_CLIENT_ID`), que precisa da aprovação da
  Mojang em <https://aka.ms/mce-reviewappid>.
