# Zalith Launcher 2

Play Minecraft: Java Edition on Android phones and tablets. The launcher looks after your accounts, game versions and
mods, and starts the game on the engine of [Amethyst](https://github.com/AngelAuraMC/Amethyst-Android) and
[PojavLauncher](https://github.com/PojavLauncherTeam/PojavLauncher).

*Em português: [README.pt-BR.md](README.pt-BR.md)*

![Home, mods, the page of a mod, and the dark theme on a phone](docs/phone.webp)

![The mods next to the page of one of them, on a tablet](docs/tablet.webp)

- **Accounts:** offline, [Ely.by](https://ely.by) and Microsoft. Offline and Ely.by accounts need no Microsoft account and
  play Mojang's free demo. Whoever owns the game confirms that once with their Microsoft account, and then every
  account plays all of it, also without a connection.
- **Versions:** releases, snapshots and the old betas and alphas, also with Fabric, Quilt, Forge, NeoForge or OptiFine.
- **Mods:** search Modrinth and CurseForge, and add a mod together with everything it needs.
- **Rust:** the versions have a second tab with [Starling](https://github.com/starling-client/starling), which is
  Minecraft: Java Edition rebuilt in Rust, as an app of its own. It is for players who own the game, and for devices
  with Android 8.0 and Vulkan.
- **Java:** 8, 17, 21 and 25 come with the app on 64-bit ARM devices. Other devices download what a game needs.
- **Every screen size:** phones, foldables and tablets, upright or sideways, in light, dark or your wallpaper's colors.
- **Languages:** English, German, Spanish, French and Brazilian Portuguese.

It runs on Android 7.0 and newer. The game itself isn't part of the app: it comes from Mojang's servers.

## Open it in Android Studio

1. Install [Android Studio](https://developer.android.com/studio) Quail 4 (2026.1.4) or newer.
2. Choose **Clone Repository** and enter this repository's address. Pick a folder whose path has no spaces. Don't
   download the ZIP file: it lacks a part of the project that only Git brings along.
3. Wait for the first sync. If Android Studio offers to install a missing SDK or NDK, accept it.
4. Connect a phone with USB debugging, or start an emulator, and press **Run**.

The first build takes several minutes, because it also compiles the engine's C code and downloads Java for your device.
There is nothing else to install or to set up.

## Build and test without Android Studio

You need Git, JDK 21 and the Android SDK, with `ANDROID_HOME` set to its folder.

    git clone <address of this repository>
    ./gradlew :app_pojavlauncher:assembleDebug       # app_pojavlauncher/build/outputs/apk/debug
    ./gradlew :app_pojavlauncher:testDebugUnitTest   # tests and pictures of every screen

The tests need no device. They draw every screen for five kinds of devices into
`app_pojavlauncher/build/outputs/screenshots`. GitHub builds the app after every push, too: sign in there and open the
run on the **Actions** page to download the APK.

## Where things are

| Folder | Content |
|---|---|
| `app_pojavlauncher/src/main/kotlin/…/launcher/ui` | The screens, in Compose with Material 3. `SampleData.kt` fills the previews. |
| `app_pojavlauncher/src/main/kotlin/…/launcher/engine` | What the screens need, as interfaces, and `amethyst/`, which connects them to the engine. `mods/` talks to Modrinth and CurseForge, and `rust/` installs Starling. |
| `app_pojavlauncher/src/main/java`, `src/main/jni` | The engine from Amethyst: accounts, downloads, Java, graphics, input. |
| `app_pojavlauncher/src/test` | The tests, with stand-ins for the engine and the websites. |
| `jre_lwjgl3glfw`, `forge_installer`, `arc_dns_injector`, `nsbypass`, `MioLibPatcher` | Parts of the engine that run next to the game. |

## Make it yours

- **Name, icon and colors:** the name and the id are at the top of `app_pojavlauncher/build.gradle`, the icon is in
  `res/mipmap-*`, and the colors are in `ui/theme/Palettes.kt`.
- **Another language:** copy `res/values/launcher_strings.xml` to `res/values-<language>` and translate it. Then add the
  language to `LauncherLanguage` in `ui/settings/LanguagePage.kt` and to `res/xml/locales_config.xml`. A test finds
  texts that are missing.
- **A smaller app:** `launcher.includedJava` in `gradle.properties` says which versions of Java come with the app, and
  `launcher.includedJavaFor` for which processors. Without them, the app downloads what a game needs.
- **CurseForge:** it only answers apps that have a key. Get a free one at
  [console.curseforge.com](https://console.curseforge.com) and put it into `app_pojavlauncher/curseforge_key.txt`, or into
  the secret `CURSEFORGE_API_KEY` on GitHub. Otherwise players can enter their own in the app.
- **Publishing:** `assembleRelease` signs with a test key that everyone can see in this repository. Put your own key into
  `signingConfigs` in `app_pojavlauncher/build.gradle` before you give the app to others. It targets Android 14 (API 34),
  because the engine hasn't been adapted to the rules for newer versions yet, and Google Play already asks for API 36.

## Credits and license

This project is licensed under the GNU LGPL-3.0, like the ones it is based on (see [LICENSE](LICENSE)):
[Boardwalk](https://github.com/zhuowei/Boardwalk) → PojavLauncher → Amethyst by Angel Aura MC → Horizon. Their
libraries and authors are listed in [README-AMETHYST.md](README-AMETHYST.md).
[authlib-injector](https://github.com/yushijinhun/authlib-injector), which lets the game use Ely.by, is unmodified and
licensed under the AGPL-3.0 with an exception for programs that include it. Starling isn't part of this app. The launcher
downloads it from its project's page when the player asks for it, and it has a license of its own.

Zalith Launcher 2 isn't affiliated with Mojang, Microsoft, Ely.by, Modrinth, CurseForge, Starling, Angel Aura MC, the
PojavLauncher team, or the ZalithLauncher project, which has published another launcher with the same name.

### Changes from Amethyst (base commit 9423d605, 2026-11-23)

- A new interface for accounts, versions, mods and settings. The old screens for controls and other tools are still
  there, under **Settings › About › More tools**.
- Ely.by accounts, the free demo, mods from Modrinth and CurseForge, and Minecraft in Rust.
- Java comes with the app. Downloads can be cancelled, never leave half a file behind, get over short
  interruptions, and fetch eight files at a time. Minecraft 26.4 gets the natives of JNA that it needs.
- Fixes for Android 7 to 8.1, for devices without a WebView, and for the task notifications. Sign-in tokens no longer
  end up in the system log.
- An own name, id, icon and colors, so it installs next to the other launchers. Android 7.0 is the oldest version now.
- The build needs neither JDK 8 nor a second NDK.
