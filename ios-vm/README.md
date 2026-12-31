# Vessel

An Android app that runs a virtual iPhone 11 in software: no root, no flashing. It wraps a modified
[Inferno](https://github.com/ChefKissInc/Inferno), a QEMU derivative, in a consumer-style app.

**Status: not yet booted with iOS.** The parts around iOS are built, and some are tested on Linux. No one has run
this app with a real iOS system or on a real phone yet. See [What is and isn't tested](#what-is-and-isnt-tested).

## What you should expect

| You asked for | What this does |
|---|---|
| Unmodified iOS | No, and no known emulator offers it. The engine patches the iOS kernel in memory at every boot, and Inferno's setup also changes some system files. |
| Setup entirely on the phone | Partly. The first iOS install must be done once on a Mac or Linux computer. The phone does the rest. |
| Firmware from Apple | The app reads only the boot files out of Apple's IPSW, and checks each against the hash in Apple's manifest. |
| iOS versions | 14 only. |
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

1. Install and first-boot iOS 14 using Inferno's guide at <https://chefkiss.dev/applehax/inferno/>.
2. Pack the disks:

       python3 tools/make_system.py ~/inferno-disks -o iphone.vessel --manifest BuildManifest.plist

3. Copy `iphone.vessel` to the phone and choose it in the app. For a beta build, add `--url` with Apple's link.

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

The second needs a Linux build of the same patched engine source. The screen tests save pictures to
`app/build/screens`. If Maven Central rate-limits Robolectric's downloads, add `-PmavenMirror=<url>`.

## What is and isn't tested

Tested on Linux: firmware range downloads and tamper detection, system import, IPA checks, compatibility
rules, the setup screens, helper VM boot, file transfer into it, power-off, the display and input protocol, and that the engine
accepts the iPhone command line as far as loading the first Apple file.

The Android build of the engine was also run on a PC, against Android 12's real system libraries under
emulation: it starts, serves the display and input protocol, takes the iPhone command line, and boots the
helper VM. That says nothing about speed or about Android's own rules for apps.

Not tested: the app on any Android device, a download from Apple's real servers, booting iOS, the disk options after that point, sound from iOS, USB pairing, internet inside iOS,
installing an IPA, Android's background limits on real phones, and speed.

## Licences

The engine is GPL-3.0/AGPL-3.0, so distributing the APK means offering its source: `engine/build-engine.sh`
pins the exact revision and `engine/patches/` holds the changes. Helper packages are listed in
`assets/helper/packages.txt`. No Apple software is included. Apple's licence only allows iOS on Apple hardware;
check what applies to you. Not affiliated with Apple or ChefKiss.
