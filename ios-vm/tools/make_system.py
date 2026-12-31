#!/usr/bin/env python3
"""Packs an iOS 14 setup made with the Inferno emulator into one .vessel file for the phone.

  make_system.py DISKS_DIR -o iphone.vessel --manifest BuildManifest.plist [--url IPSW_URL]

DISKS_DIR holds the disks the emulator used: root, firmware, syscfg, ctrl_bits, nvram, effaceable,
panic_log, and, if you used the emulated security chip, sep-rom, sep-fw, sep_nvram and sep_ssc.
An optional file called "ticket" is the AP ticket used for the restore. BuildManifest.plist comes from
the IPSW you restored (unzip -j FILE.ipsw BuildManifest.plist).

The kernel, device tree and trust cache are not packed: the phone fetches them from Apple and checks
them. Give --url for beta builds, which the public firmware list doesn't have; it must be the
Apple download link of the same IPSW.
"""
import argparse, json, os, plistlib, sys, zipfile
from urllib.parse import urlparse

REQUIRED = ["firmware", "syscfg", "ctrl_bits", "nvram", "effaceable", "panic_log"]
SEP = ["sep-rom", "sep-fw", "sep_nvram", "sep_ssc"]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("disks"); ap.add_argument("-o", "--out", required=True)
    ap.add_argument("--manifest", required=True); ap.add_argument("--url"); ap.add_argument("--boot-args")
    a = ap.parse_args(argv)
    with open(a.manifest, "rb") as f:
        m = plistlib.load(f)
    version, build = m["ProductVersion"], m["ProductBuildVersion"]
    if version.split(".")[0] != "14":
        sys.exit(f"This is iOS {version}. Vessel only supports iOS 14.")
    if not any(i["Info"].get("DeviceClass") == "n104ap" for i in m["BuildIdentities"]):
        sys.exit("This firmware isn't for the iPhone 11 (n104ap).")
    if a.url and urlparse(a.url).hostname not in ("updates.cdn-apple.com", "secure-appldnld.apple.com"):
        sys.exit("--url must be a direct Apple download link.")

    path = lambda n: os.path.join(a.disks, n)
    root = next((path(n) for n in ("root", "root.raw", "root.qcow2") if os.path.exists(path(n))), None)
    missing = [n for n in REQUIRED if not os.path.exists(path(n))] + ([] if root else ["root"])
    if missing:
        sys.exit("Missing from the disks folder: " + ", ".join(missing))
    sep = [n for n in SEP if os.path.exists(path(n))]
    if sep and len(sep) != len(SEP):
        sys.exit("Found only some of the security chip files. Need all of: " + ", ".join(SEP))
    with open(root, "rb") as f:
        root_name = "root.qcow2" if f.read(4) == b"QFI\xfb" else "root.raw"

    files = [(root, root_name)] + [(path(n), n) for n in REQUIRED + sep]
    if os.path.exists(path("ticket")):
        files.append((path("ticket"), "ticket"))
    info = {"version": version, "build": build}
    if a.url: info["url"] = a.url
    if a.boot_args: info["bootArgs"] = a.boot_args
    with zipfile.ZipFile(a.out, "w", zipfile.ZIP_DEFLATED, compresslevel=1, allowZip64=True) as z:
        z.writestr("vessel.json", json.dumps(info))
        for src, name in files:
            print(f"packing {name} ({os.path.getsize(src) >> 20} MB)")
            z.write(src, name)
    print(f"Done: {a.out} ({os.path.getsize(a.out) >> 20} MB), iOS {version} ({build})")


if __name__ == "__main__":
    main()
