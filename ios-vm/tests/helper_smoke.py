#!/usr/bin/env python3
"""Boots the helper VM and exercises its control channel the way the app does.

usage: helper_smoke.py QEMU_BINARY
"""
import hashlib, json, os, socket, subprocess, sys, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
A = os.path.join(HERE, "../app/src/main/assets/helper")
qemu = sys.argv[1]
t = tempfile.mkdtemp()
scratch, blob = f"{t}/scratch.img", f"{t}/blob"
open(scratch, "wb").truncate(256 << 20)
data = os.urandom(3_000_001)
open(blob, "wb").write(data)

p = subprocess.Popen([qemu, "-M", "virt", "-cpu", "cortex-a53", "-m", "384", "-nodefaults", "-display", "none",
    "-kernel", f"{A}/kernel", "-initrd", f"{A}/initrd.img", "-append", "console=ttyAMA0 quiet panic=-1", "-no-reboot",
    "-serial", f"file:{t}/console.log",
    "-qmp", f"unix:{t}/qmp,server=on,wait=off",
    "-netdev", "user,id=n0", "-device", "virtio-net-pci,netdev=n0",
    "-drive", f"file={scratch},format=raw,if=none,id=scratch", "-device", "virtio-blk-pci,drive=scratch,serial=scratch",
    "-device", "pcie-root-port,id=hp0,chassis=1", "-device", "qemu-xhci,id=xhci",
    "-device", "virtio-serial-pci", "-chardev", f"socket,id=ctl,path={t}/ctl,server=on,wait=off",
    "-device", "virtserialport,chardev=ctl,name=vessel.control"] + sys.argv[2:])


def connect(path):
    for _ in range(50):
        try:
            s = socket.socket(socket.AF_UNIX); s.connect(path); return s.makefile("rw")
        except OSError:
            time.sleep(0.1)
    raise SystemExit("no socket " + path)


def expect(f, prefix):
    for line in f:
        print("helper:", line.strip())
        if line.startswith(prefix): return line.strip()
        if line.startswith("error"): raise SystemExit("unexpected " + line)
    raise SystemExit("helper closed the channel")


try:
    start = time.time()
    ctl = connect(f"{t}/ctl")
    expect(ctl, "ready"); print(f"booted in {time.time()-start:.1f}s")
    qmp = connect(f"{t}/qmp"); json.loads(qmp.readline())

    def q(cmd, **a):
        qmp.write(json.dumps({"execute": cmd, "arguments": a}) + "\n"); qmp.flush()
        while True:
            r = json.loads(qmp.readline())
            if "return" in r: return r["return"]
            if "error" in r: raise SystemExit(r["error"])

    q("qmp_capabilities")
    q("blockdev-add", **{"driver": "raw", "node-name": "transfer", "read-only": True, "file": {"driver": "file", "filename": blob}})
    q("device_add", driver="virtio-blk-pci", drive="transfer", id="transfer", serial="transfer", bus="hp0")

    def ask(line, want):
        ctl.write(line + "\n"); ctl.flush(); return expect(ctl, want)

    ask("ping", "pong")
    got = ask(f"checksum {len(data)}", "done checksum").split()[-1]
    assert got == hashlib.sha256(data).hexdigest(), "file transfer corrupted"
    ctl.write("install 10\n"); ctl.flush()
    assert ctl.readline().strip() == "error not-paired"
    ctl.write("shutdown\n"); ctl.flush()
    p.wait(20); print("PASS")
finally:
    p.kill(); print(open(f"{t}/console.log", errors="replace").read()[-1500:])
