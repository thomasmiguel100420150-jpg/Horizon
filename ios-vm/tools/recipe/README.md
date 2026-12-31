# The install recipe

`app/src/main/assets/ios.recipe` (about 2 MB) tells the app how to turn Apple's own download into an installed
iPhone. It holds positions, sizes, checksums, file-system tables and the installation ticket. It holds none of
iOS: every byte of Apple's software is fetched from Apple by the device that installs it. The format is described
at the top of `make_recipe.py`, and `core/Recipe.kt` reads it.

You only need this folder to make a recipe again, for example after changing the patches. The app's users never do.
It needs a Linux PC with 16 GB of memory, about 60 GB of disk, Python 3 with `cryptography`, `liblzfse-dev`,
and a host build of the patched engine (see `engine/`).

1. Download the IPSW named in `core/Firmware.kt`, and unpack Apple's system image from it. `dmg_runs.py` prints where the
   image starts in the IPSW and lists its compressed runs; `undmg` needs both.

       gcc -O2 -w -o undmg undmg.c -llzfse -lpthread
       gcc -O2 -w -o blockmap blockmap.c
       at=$(python3 dmg_runs.py restore.ipsw 038-44337-083.dmg runs.txt)
       ./undmg restore.ipsw $at runs.txt os.raw

2. Make a ticket. It is signed with a throw-away key, which the engine accepts and a real iPhone never would. The
   same ticket is needed for the restore and at every start.

       python3 make_ticket.py BuildManifest.plist ticket

3. Restore iOS once on that PC: start the engine with blank disks (`root` of 32 GB, the others as in `SystemImage.blank`) and Apple's
   restore ramdisk, and run [idevicerestore](https://github.com/libimobiledevice/idevicerestore) with the same IPSW
   and ticket. It needs a USB multiplexer on the engine's socket, such as the one in
   [makrsas/inferno-ios](https://github.com/makrsas/inferno-ios) (GPL-3.0). Then stop the engine with `quit`. Don't
   start the restored system before step 5: the recipe describes a disk that has never booted.

4. List the edits to iOS's shared library cache that make it draw in software and give apps more time to open on a slow
   emulator (iOS otherwise closes an app that takes more than about 20 seconds to launch).

       python3 make_patches.py os.raw patch.json

5. Write the recipe and try it. The test installs from the local IPSW and checks every region.

       python3 make_recipe.py restore.ipsw os.raw runs.txt disks/ ticket patch.json ../../app/src/main/assets/ios.recipe
       cd ../..
       VESSEL_LZFSE=/folder/with/libvessellzfse.so VESSEL_INSTALL=/folder/for/the/result VESSEL_IPSW=/path/to/restore.ipsw \
           VESSEL_RECIPE=app/src/main/assets/ios.recipe gradle :app:testDebugUnitTest --tests '*InstallTest*'

Never share the restored disks or `os.raw`: they are Apple's software.
