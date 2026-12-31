#!/usr/bin/env bash
# Builds the helper VM (kernel + initramfs) from Ubuntu arm64 packages.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(dirname "$HERE")"
WORK="${WORK:-$ROOT/build/helper}"; OUT="$ROOT/app/src/main/assets/helper"
mkdir -p "$WORK" "$OUT"
python3 "$HERE/helper-packages.py" "$WORK/debs" usbmuxd ideviceinstaller idevicerestore \
  libimobiledevice-utils busybox-static dnsmasq-base nftables @kernel > "$OUT/packages.txt"

R="$WORK/root"; K="$WORK/kernel"; rm -rf "$R" "$K"; mkdir -p "$R"/{bin,sbin,dev,proc,sys,etc,modules} "$K"
for d in "$WORK"/debs/*.deb; do
  case "$d" in */linux-*) dpkg-deb -x "$d" "$K";; *) dpkg-deb -x "$d" "$R";; esac
done
# usr-merge the few packages that still ship /lib
if [ -d "$R/lib" ] && [ ! -L "$R/lib" ]; then mkdir -p "$R/usr/lib"; cp -a "$R/lib/." "$R/usr/lib/"; rm -rf "$R/lib"; fi
ln -sfn usr/lib "$R/lib"
bb="$(find "$R" -name busybox -type f | head -1)"; cp "$bb" "$WORK/busybox"; rm "$bb"; cp "$WORK/busybox" "$R/bin/busybox"
rm -rf "$R"/usr/share/{doc,man,lintian,locale,bash-completion,info} "$R"/usr/lib/systemd "$R"/usr/lib/aarch64-linux-gnu/gconv
echo 'root:x:0:0:root:/root:/bin/sh' > "$R/etc/passwd"; echo 'root:x:0:' > "$R/etc/group"
echo 'hosts: files dns' > "$R/etc/nsswitch.conf"; echo '127.0.0.1 localhost' > "$R/etc/hosts"
cat > "$R/etc/nat.nft" <<'N'
table ip vessel {
  chain post {
    type nat hook postrouting priority 100;
    oifname "eth0" masquerade
  }
}
N
install -m755 "$HERE/helper/init" "$R/init"

# Kernel modules, in dependency order.
MD="$(echo "$K"/lib/modules/* "$K"/usr/lib/modules/* | tr ' ' '\n' | grep -v '\*' | head -1)"; V="$(basename "$MD")"
base="${MD%/lib/modules/*}"; depmod -b "$base" "$V"
for m in virtio_rng xhci-pci usbnet cdc_ether cdc_ncm ipheth nf_tables nft_chain_nat nft_masq; do
  modprobe -d "$base" -S "$V" --show-depends "$m" 2>/dev/null | awk '$1=="insmod"{print $2}'
done | awk '!s[$0]++' | while read -r f; do n="$(basename "$f" .zst)"; case "$f" in *.zst) zstd -qdf "$f" -o "$R/modules/$n";; *) cp "$f" "$R/modules/$n";; esac; echo "$n"; done > "$R/modules.order"

(cd "$R" && find . | LC_ALL=C sort | cpio -o -H newc --owner=0:0 --quiet | zstd -q -19 -T0 -f -o "$OUT/initrd.img")
z="$(find "$K" -name 'vmlinuz-*' | head -1)"; cp "$z" "$OUT/kernel"; chmod 644 "$OUT/kernel"
ls -l "$OUT"
