# Vessel

An Android app that runs a virtual iPhone 11 in software: no root, no flashing. It wraps a modified
[Inferno](https://github.com/ChefKissInc/Inferno), a QEMU derivative, in a consumer-style app.

**Status: a fully installed iOS boots to the Setup assistant on a PC; the Home Screen itself is unproven.** On a PC,
the app installs iOS from Apple's download, boots it, reaches Setup's welcome screen in your language, and lets you
step through Setup by touch up to Apple's Terms and Conditions. The virtual USB host pairs with iOS and can talk to it.
Setup stops at the Terms screen on purpose: accepting them is a decision for the device's owner, and Apple's licence
only allows iOS on Apple hardware, so this project does not tap *Agree* for you. Nobody has run any of this on an
Android device yet. See [What is and isn't tested](#what-is-and-isnt-tested).

## What you should expect

| You asked for | What this does |
|---|---|
| Unmodified iOS | No, and no known emulator offers it. The engine patches the iOS kernel in memory at every boot, and the installer makes 26 small same-size edits to iOS's own shared library cache. |
| Setup entirely on the phone | Yes. The app downloads iOS from Apple, unpacks it, puts every file in its place and checks the result. No computer. |
| Firmware from Apple | 5.2 GB straight from Apple's servers. Every 64 MB of the finished disk is checked against a SHA-256 list inside the app. |
| iOS versions | 14.0 beta 5 (18A5351d) is the only one Inferno supports. |
| Hardware graphics | The picture is drawn on screen with OpenGL ES, falling back to software. iOS itself always renders in software; the engine has no iPhone GPU. |
| Speed | Slow. Every instruction is translated. Android doesn't let normal apps use hardware virtualization. |
| Touch | One finger: tap, hold, scroll, swipe. No pinch; the engine's touch panel only supports one contact. |
| Volume buttons, sound, background running | Built. Sound relies on the engine's own iPhone audio chip. |
| Internet | Shared over the virtual USB cable. Built; iOS pairs with the host, but internet reaching apps inside iOS is unconfirmed. |
| IPA installs | Share an unencrypted `.ipa` to Vessel. Encrypted, 32-bit and Simulator builds are refused with a reason. The install path reaches iOS's own verifier; a correctly signed app is needed, and this hasn't been confirmed end to end yet. |

Needs a 64-bit ARM phone with Android 12+, 6 GB of memory (8 GB or more is better) and 10 GB free.

## How it works

    Android app (Kotlin, Compose)
     ├─ iPhone engine   libvesselengine.so -M t8030     screen, touch, buttons, sound over a local VNC socket
     └─ helper VM       libvesselengine.so -M virt      tiny Linux: usbmuxd, ideviceinstaller, dnsmasq + NAT
            └── virtual USB cable (unix socket) ──► iPhone engine

An iPhone only accepts app installs from a USB host, so the helper plays that part. Both run as child
processes of a foreground service.

## How iOS gets installed

Normally iOS is installed by a restore: a computer sends the firmware to the phone over USB. The app takes a shorter way.
It carries a *recipe*, `assets/ios.recipe` (2 MB), that says which bytes of Apple's file belong where on an installed
disk. The app then:

1. downloads those parts of Apple's IPSW, unpacks them as they arrive and writes them to their final place;
2. rebuilds the file system around them, unpacks the preinstalled apps, and makes 26 small same-size edits to iOS's
   shared library cache so that iOS draws without a graphics chip and gives apps more time to open on a slow emulator;
3. reads the finished disk back and compares it with the recipe's checksums. A bad part is fetched again.

It can be stopped at any time and carries on from there. The recipe holds positions, sizes, checksums and file-system
tables, not iOS. Nobody can install iOS from it without Apple's download, and the result must stay on your own device:
Apple's licence doesn't allow sharing it. [tools/recipe](tools/recipe/README.md) explains how a recipe is made.

## Build

Needs Linux x86-64, JDK 17+, the Android SDK with platform 36 and NDK 28.2.13676358, plus: meson ninja
pkg-config autoconf automake libtool libltdl-dev flex bison zstd cpio kmod.

    export ANDROID_HOME=/path/to/sdk
    engine/build-engine.sh     # cross-compiles the engine
    engine/build-helper.sh     # assembles the helper VM
    gradle :app:assembleDebug

## Test

    gradle :app:testDebugUnitTest
    VESSEL_ENGINE=/path/to/linux/qemu-system-aarch64 gradle :app:testDebugUnitTest   # also drives the real engine

The second needs a Linux build of the same patched engine source. Adding `VESSEL_LIVE=/some/folder` also downloads
about 120 MB from Apple and boots iOS's restore environment.
The screen tests save pictures to
`app/build/screens`. If Maven Central rate-limits Robolectric's downloads, add `-PmavenMirror=<url>`.

## Trying iOS without installing it

"Test iOS" on the setup screen downloads about 120 MB from Apple and boots iOS 14.0's restore environment from memory.
It shows how far iOS gets on that device and how long each step takes. It never reaches the Home Screen. If it fails,
the result shows Android's or the engine's reason and the last lines of iOS's log.

## What is and isn't tested

Tested on a Linux PC, using the app's own code:

- The boot files download from Apple's servers, and every hash matches.
- The app installs a complete iOS from Apple's download — unpacking, placing every file, and checking every 64 MB
  region against the recipe — with no computer and no Mac.
- That installed iOS boots, and reaches Setup's welcome screen. Setup can be driven by touch, in Portuguese, through
  language, country, Quick Start, Wi-Fi, privacy, passcode and data-transfer screens, up to Apple's Terms and
  Conditions, where this project stops on purpose.
- The side button wakes the screen after it sleeps, and the Home button works.
- The virtual USB host pairs with the installed iOS (`idevicepair pair` and `validate` succeed) and reads its device
  information. This needed a working simulated key store (the engine's simulated SEP now answers keychain wrap and
  unwrap), without which iOS could not store the pairing.
- The real iOS 14.0 kernel starts, accepts all seven disks, and runs Apple's restore programs. The picture reaches the
  app's display client.
- IPA checks, compatibility rules, the setup screens, tamper detection, helper boot and file transfer.

The Android build of the engine was run on a PC against Android 12's system libraries under emulation. It starts and
boots the helper VM and the iOS kernel, and runs a fully installed iOS as above. That says nothing about speed or about
Android's own rules for apps.

On one Android tablet (6 GB, Mali-G615), the app installs, its checks pass, and the engine starts.

Not tested:

- Booting iOS on an Android device, its speed there, and Android's background limits.
- The Home Screen itself and opening real apps. Setup stops at Apple's Terms and Conditions, which this project does
  not accept for you, so nothing past that screen has been seen.
- Sound inside iOS, internet reaching apps inside iOS, and installing a third-party IPA end to end (the install path
  reaches iOS's verifier, which needs a correctly signed app).

## Licences

The engine is GPL-3.0/AGPL-3.0, so distributing the APK means offering its source: `engine/build-engine.sh`
pins the exact revision and `engine/patches/` holds the changes. Helper packages are listed in
`assets/helper/packages.txt`. No Apple software is included. Apple's licence only allows iOS on Apple hardware;
check what applies to you. Not affiliated with Apple or ChefKiss.
