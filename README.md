# Horizon for Android

**Horizon is an unofficial fork of [Starling](https://github.com/starling-client/starling)**, the
Minecraft: Java Edition 26.3 port to Android written in Rust (itself a fork of
[Horizon](https://github.com/ludovic111/horizon) by Ludovic Marie and the Horizon contributors).
It is not made by, approved by or associated with Starling, Mojang or Microsoft.

> Not an official Minecraft product. This repository and its APK contain no Minecraft code, assets
> or data. You need a Microsoft account that owns Minecraft: Java Edition: the app downloads the
> official game files from Mojang's servers after you sign in with it, as the official launcher
> does.

## What is different from Starling

- **Name, app and icon:** Horizon, application ID `app.horizon.game`, a sunset icon of its own
  (`packaging/icons`). It installs beside Starling and keeps its files in its own `Horizon` folder.
- **Microsoft account first.** Offline and Ely.by profiles can only be added, chosen and played while
  a Microsoft account that owns Minecraft: Java Edition is signed in on the phone. The game files are
  downloaded only for such an account, and the game only starts with one saved.
- **Its own Azure app.** Microsoft sign-in uses this fork's own Azure app registration, whose ID is
  given when the APK is built (`HORIZON_MSA_CLIENT_ID`). Without one the app builds and says Microsoft
  sign-in has no app configured.
- **None of Starling's services:** no Starling sign-in app, updates, mod build server or store,
  performance reports or telemetry. The in-app update offer reads this repository's releases
  (`horizon-<version>-<abi>.apk`); telemetry goes nowhere unless `HORIZON_TELEMETRY_URL` is set.

## Build the APK

On GitHub: **Actions → horizon-apk → Run workflow**. Put the Azure app's Application (client) ID in
the repository variable `HORIZON_MSA_CLIENT_ID` (Settings → Secrets and variables → Actions →
Variables) first. The APK is attached to the run as the `horizon-apk` artifact.

On a computer (Linux): Python 3.10+, JDK 25, the Rust toolchain in `tools/ci/rust-version` with the
`aarch64-linux-android` target and `rust-src`, `cargo-ndk` 3.5.4, and the Android SDK with
build-tools 35.0.0, platform 36 and NDK 28.2.13676358. Then:

```sh
export HORIZON_MSA_CLIENT_ID=<the Azure app's client ID>
python3 packaging/android/build_apk.py      # target/android/horizon-0.9.0-arm64-v8a.apk
```

The client ID goes into an APK resource as well as the library, so a new ID needs no new game
build: `HORIZON_MSA_CLIENT_ID=<id> python3 packaging/android/build_apk.py --no-build` repackages the
last build with it in a few minutes.

The build downloads the pinned Minecraft jars from Mojang once, to compile the exporters against
them; they are never packaged. Without `HORIZON_ANDROID_KEYSTORE` the APK is signed with a debug key
kept in `target/android`.

## Microsoft sign-in: the Azure app

1. In the [Azure portal](https://portal.azure.com): Microsoft Entra ID → App registrations → New
   registration. Supported account types: *Personal Microsoft accounts only*.
2. Authentication → Advanced settings → *Allow public client flows*: Yes (the device-code sign-in).
3. Copy the *Application (client) ID* into `HORIZON_MSA_CLIENT_ID`.
4. Ask Mojang to allow the app to use the Minecraft services: <https://aka.ms/mce-reviewappid>.
   Until they approve it, sign-in stops at "Invalid app registration".

## The Controle Universal mod

`horizon-apk` builds the game with the native mods named in its `native_mods` input, by default
[`controle_universal`](native-mods/controle_universal/README.md): a remote (a recovery compass) that
summons black holes, tsunamis, volcanoes, tornadoes, meteor showers, lightning storms and earthquakes,
and travels to a 4th-dimension pocket with a spinning tesseract. It is compiled into the game, so the
APK plays it from the first start. Leave the input empty for an APK without it.

## Licence

Starling's licence carries over unchanged: the [PolyForm Shield License 1.0.0 with the Starling
Additional Terms 1.0](LICENSE). Code from before Starling's commit
97dd36553a67cbd7af3038603464f7725b9efaa0 stays under the [MIT licence](LICENSES/MIT-Horizon.txt), and
third-party parts under the licences in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). As those
terms ask of a fork, Horizon is free, has no ads or paid features, and the complete source of every
build it releases is public here. Starling's own README is kept as
[README-STARLING.md](README-STARLING.md).

---

## Português

**O Horizon é um fork não oficial do [Starling](https://github.com/starling-client/starling)**, o
Minecraft: Java Edition 26.3 para Android feito em Rust. Não é do Starling, da Mojang nem da
Microsoft.

- Você precisa de uma **conta Microsoft que tenha o Minecraft: Java Edition**. Depois de entrar com
  ela, o app baixa os arquivos oficiais do jogo dos servidores da Mojang, como o launcher oficial.
- Perfis **offline e Ely.by** só podem ser criados e usados enquanto essa conta Microsoft estiver
  salva no celular.
- O login da Microsoft usa o app do Azure deste fork (`HORIZON_MSA_CLIENT_ID`), que precisa da
  aprovação da Mojang em <https://aka.ms/mce-reviewappid>.
- Para gerar o APK: **Actions → horizon-apk → Run workflow**, depois de pôr o ID do app do Azure na
  variável `HORIZON_MSA_CLIENT_ID` do repositório.
