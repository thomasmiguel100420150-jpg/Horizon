#!/usr/bin/env python3
"""Resolve and download the helper VM's Ubuntu arm64 packages, checking SHA-256.

usage: helper-packages.py OUTDIR PACKAGE...
"""
import gzip, hashlib, os, re, subprocess, sys

MIRROR = os.environ.get("PORTS_MIRROR", "http://ports.ubuntu.com/ubuntu-ports")
# Maintainer-script-only dependencies: we unpack packages, we never run dpkg.
SKIP = {"dpkg", "perl", "perl-base", "systemd", "debconf", "adduser", "passwd", "login", "dash", "bash"}


def get(url):
    return subprocess.run(["curl", "-fsSL", "--retry", "3", url], check=True, stdout=subprocess.PIPE).stdout


def main():
    out, wanted = sys.argv[1], sys.argv[2:]
    os.makedirs(out, exist_ok=True)
    pkgs, provides = {}, {}
    for suite in ("noble", "noble-updates"):
        for comp in ("main", "universe"):
            text = gzip.decompress(get(f"{MIRROR}/dists/{suite}/{comp}/binary-arm64/Packages.gz")).decode()
            for stanza in text.split("\n\n"):
                d = dict(l.split(": ", 1) for l in stanza.split("\n") if ": " in l and l[0] != " ")
                if "Package" in d:
                    pkgs[d["Package"]] = d
    for name, d in pkgs.items():
        for p in d.get("Provides", "").split(","):
            provides.setdefault(p.strip().split(" ")[0], name)
    chosen = {}

    def add(name):
        name = name if name in pkgs else provides.get(name)
        if not name or name in chosen or name in SKIP:
            return
        chosen[name] = pkgs[name]
        for key in ("Depends", "Pre-Depends"):
            for dep in pkgs[name].get(key, "").split(","):
                dep = re.split(r"[ :(|]", dep.strip())[0]
                if dep:
                    add(dep)

    for w in wanted:
        if w.startswith("="):  # "=name": this package only, no dependencies
            chosen[w[1:]] = pkgs[w[1:]]
        elif w == "@kernel":
            v = pkgs["linux-image-virtual"]["Depends"].split(",")[0].split(" ")[0]
            for k in (v, v.replace("linux-image", "linux-modules"), v.replace("linux-image", "linux-modules-extra")):
                chosen[k] = pkgs[k]
        else:
            if w not in pkgs:
                sys.exit(f"no such package: {w}")
            add(w)
    for name, d in chosen.items():
        path = os.path.join(out, name + ".deb")
        if not (os.path.exists(path) and hashlib.sha256(open(path, "rb").read()).hexdigest() == d["SHA256"]):
            data = get(f"{MIRROR}/{d['Filename']}")
            if hashlib.sha256(data).hexdigest() != d["SHA256"]:
                sys.exit(f"checksum mismatch for {name}")
            open(path, "wb").write(data)
        print(name, d["Version"])


main()
