# Horizon launcher

Horizon is a rebranded build of [Amethyst](https://github.com/AngelAuraMC/Amethyst-Android)
(Angel Aura MC), which is based on [PojavLauncher](https://github.com/PojavLauncherTeam/PojavLauncher)
and Boardwalk. It plays Minecraft: Java Edition on Android. The game itself is downloaded
from Mojang's servers at runtime and is not part of this app.

Licensed under the GNU LGPL-3.0, like the upstream project (see `LICENSE`).
Horizon is not affiliated with Mojang, Microsoft, Angel Aura MC or the PojavLauncher team.

## Changes from upstream (base commit 9423d605, 2026-11-23)

- App name, application id (`app.horizon.launcher`), storage folder (`games/Horizon` on Android 9
  and older) and provider authorities changed, so it installs next to Amethyst.
- New launcher icon (adaptive + legacy PNGs) and default profile icon; night-sky colour palette.
- Account screen buttons are translatable; added Brazilian Portuguese strings for the account
  dialogs, and a clearer message explaining that offline accounts need a Microsoft account that
  owns Minecraft: Java Edition first (upstream rule, unchanged).
- Java 8 is not bundled: versions that use the legacy runtime (1.16.5 and older) now download
  Java 8 from the AngelAuraMC openjdk-build GitHub releases on first launch, like newer Java versions.
- The debug variant (recommended upstream) is the shipped variant and uses the main application id.
- Bundles the **Horizon Universal** mod (`horizon_universal_mod/`, Fabric 1.21.1, physics core in Rust):
  launching a Fabric 1.21.1 profile copies it into that profile's `mods` folder. See
  `horizon_universal_mod/README.md`.

## Build

Requires JDK 21 (plus JDK 8 for `MioLibPatcher`), Android SDK platform 37, NDK 27.3.13750724 and Gradle 9.6.1:

    bash scripts/languagelist_updater.sh
    gradle :app_pojavlauncher:assembleDebug

The APK is written to `app_pojavlauncher/build/outputs/apk/debug/`.
