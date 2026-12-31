# Vessel

An Android app that runs a virtual iPhone 11 in software: no root, no flashing. It wraps a modified
[Inferno](https://github.com/ChefKissInc/Inferno), a QEMU derivative, in a consumer-style app.

**Status: iOS starts, but the Home Screen is unproven.** On a PC, the engine boots Apple's real iOS 14 kernel and
restore environment, shows the Apple logo, and talks to the helper over the virtual USB cable. On one
Android tablet the app installs and its checks pass, but nobody has booted iOS there yet, or run a fully installed iOS. See [What is and isn't tested](#what-is-and-isnt-tested).

## What you should expect

| You asked for | What this does |
|---|---|
| Unmodified iOS | No, and no known emulator offers it. The engine patches the iOS kernel in memory at every boot, and Inferno's setup also changes some system files. |
| Setup entirely on the phone | Partly. The first iOS install must be done once on a computer, and one step needs macOS. The phone does the rest. |
| Firmware from Apple | The app reads only the boot files out of Apple's IPSW, and checks each against the hash in Apple's manifest. |
| iOS versions | 14.0 beta 5 (18A5351d) is the only one Inferno supports. |
| Hardware graphics | The picture is drawn on screen with OpenGL ES, falling back to software. iOS itself always renders in software; the engine has no iPhone GPU. |
| Speed | Slow. Every instruction is translated. Android doesn't let normal apps use hardware virtualization. |
| Touch | One finger: tap, hold, scroll, swipe. No pinch; the engine's touch panel only supports one contact. |
| Volume buttons, sound, background running | Built. Sound relies on the engine's own iPhone audio chip. |
| Internet | Shared over the virtual USB cable. Built, but whether iOS 14 accepts the link is unconfirmed. |
| IPA installs | Share an unencrypted `.ipa` to Vessel. Encrypted, 32-bit and Simulator builds are refused with a reason. |

Needs a 64-bit ARM phone with Android 12+, 6 GB of memory (8 GB or more is better) and 12 GB free.

## How it works

    Android app (Kotlin, Compose)
     ├─ iPhone engine   libvesselengine.so -M t8030     screen, touch, buttons, sound over a local VNC socket
     └─ helper VM       libvesselengine.so -M virt      tiny Linux: usbmuxd, ideviceinstaller, dnsmasq + NAT
            └── virtual USB cable (unix socket) ──► iPhone engine

An iPhone only accepts app installs from a USB host, so the helper plays that part. Both run as child
processes of a foreground service.

## Make a system file (once, on a computer)

1. Install and first-boot iOS 14.0 beta 5 using [Inferno's guide](https://github.com/ChefKissInc/Inferno/wiki). Its
   filesystem patch step needs macOS. Keep the result to yourself: Apple's licence doesn't allow sharing it.
2. Pack the disks:

       python3 tools/make_system.py ~/inferno-disks -o iphone.vessel --manifest BuildManifest.plist

3. Copy `iphone.vessel` to the phone and choose it in the app. Beta builds need `--url` with Apple's link.

If you skipped the emulated security chip (`sep-rom` and `sep-fw`), Vessel uses a simulated one. A system
restored with the emulated chip needs those files too, because its data is encrypted with them.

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

## Trying iOS without a system file

"Test iOS" on the setup screen downloads about 120 MB from Apple and boots iOS 14.0's restore environment from memory.
It shows how far iOS gets on that device and how long each step takes. It never reaches the Home Screen. If it fails,
the result shows Android's or the engine's reason and the last lines of iOS's log.

## What is and isn't tested

Tested on a Linux PC, using the app's own code:

- The boot files download from Apple's servers, and every hash matches.
- The real iOS 14.0 kernel starts, accepts all seven disks, and runs Apple's restore programs. The picture reaches the
  app's display client.
- The helper VM sees the iPhone over the virtual cable, and iOS answers it.
- System import, IPA checks, compatibility rules, the setup screens, tamper detection, helper boot and file transfer.

The Android build of the engine was run on a PC against Android 12's system libraries under emulation. It starts and
boots the helper VM and the iOS kernel as far as iOS's first programs. That says nothing about speed or about Android's own rules for apps.

On one Android tablet (6 GB, Mali-G615), the app installs, its checks pass, and the engine starts.

Not tested:

- Booting iOS on an Android device, its speed there, and Android's background limits.
- An installed iOS reaching the Home Screen. (With empty disks a normal boot stops with `cannot find
  IOAESAccelerator`; Inferno's FAQ says that is expected.)
- Touch, buttons and sound inside iOS, pairing, installing an IPA, and internet inside iOS.

## Licences

The engine is GPL-3.0/AGPL-3.0, so distributing the APK means offering its source: `engine/build-engine.sh`
pins the exact revision and `engine/patches/` holds the changes. Helper packages are listed in
`assets/helper/packages.txt`. No Apple software is included. Apple's licence only allows iOS on Apple hardware;
check what applies to you. Not affiliated with Apple or ChefKiss.
