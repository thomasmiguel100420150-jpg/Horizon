#!/usr/bin/env bash
# Cross-compiles the VM engine (a patched QEMU derivative) for arm64 Android and
# drops it into the app as libvesselengine.so.
#
#   ANDROID_NDK=/path/to/ndk engine/build-engine.sh
#
# The result is an executable, not a library. Android only lets apps execute
# files unpacked to their nativeLibraryDir, and only lib*.so is unpacked there.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"
WORK="${WORK:-$ROOT/build/engine}"
NDK="${ANDROID_NDK:-${ANDROID_HOME:-/opt/android-sdk}/ndk/28.2.13676358}"
[ -d "$NDK" ] || { echo "NDK not found at $NDK; set ANDROID_NDK" >&2; exit 1; }
API=31
JOBS="${JOBS:-$(nproc)}"
UBUNTU="${UBUNTU_MIRROR:-http://archive.ubuntu.com/ubuntu}"

ENGINE_URL="${ENGINE_URL:-https://github.com/ChefKissInc/inferno}"
ENGINE_REV="cc4302a99167abec69b714cfd00c38caece7e7de"

TC="$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin"
TRIPLE=aarch64-linux-android
PREFIX="$WORK/prefix"
SRC="$WORK/src"
DL="$WORK/dl"
mkdir -p "$PREFIX/lib/pkgconfig" "$PREFIX/include" "$SRC" "$DL"

export CC="$TC/${TRIPLE}${API}-clang" CXX="$TC/${TRIPLE}${API}-clang++"
export AR="$TC/llvm-ar" RANLIB="$TC/llvm-ranlib" STRIP="$TC/llvm-strip" NM="$TC/llvm-nm"
export CFLAGS="-O2 -fPIC -I$PREFIX/include" LDFLAGS="-L$PREFIX/lib"
export PKG_CONFIG_LIBDIR="$PREFIX/lib/pkgconfig"
unset PKG_CONFIG_PATH || true

# name  pool-path  sha256
fetch() {
  local out="$DL/$(basename "$1")"
  [ -f "$out" ] || curl -fsSL --retry 3 -o "$out" "$UBUNTU/pool/$1"
  if [ -n "${2:-}" ]; then echo "$2  $out" | sha256sum -c --quiet -; fi
  echo "$out"
}
unpack() { # tarball name
  local d="$SRC/$2"
  [ -d "$d" ] || { mkdir -p "$d.tmp"; tar -xf "$1" -C "$d.tmp" --strip-components=1; mv "$d.tmp" "$d"; }
  echo "$d"
}
done_mark() { [ -f "$PREFIX/.done-$1" ]; }
mark() { touch "$PREFIX/.done-$1"; }

cat > "$WORK/android.cross" <<EOF
[binaries]
c = '$CC'
cpp = '$CXX'
ar = '$AR'
strip = '$STRIP'
ranlib = '$RANLIB'
pkg-config = 'pkg-config'
[built-in options]
c_args = ['-I$PREFIX/include']
c_link_args = ['-L$PREFIX/lib']
[properties]
needs_exe_wrapper = true
[host_machine]
system = 'android'
cpu_family = 'aarch64'
cpu = 'aarch64'
endian = 'little'
EOF

autotools() { # name dir args...
  local n="$1" d="$2"; shift 2
  done_mark "$n" && return
  (cd "$d" && { [ -x configure ] || { env -u CC -u CXX autoreconf -fi || { rm -f configure; false; }; }; } && ./configure --host="$TRIPLE" --prefix="$PREFIX" --enable-static --disable-shared "$@" \
     && make -j"$JOBS" && make install) > "$WORK/$n.log" 2>&1 || { tail -40 "$WORK/$n.log"; exit 1; }
  mark "$n"; echo "built $n"
}
mesonlib() { # name dir args...
  local n="$1" d="$2"; shift 2
  done_mark "$n" && return
  # meson must not see the cross CC as the build-machine compiler
  (env -u CC -u CXX -u AR -u RANLIB -u STRIP -u NM -u CFLAGS -u LDFLAGS \
     meson setup "$WORK/b-$n" "$d" --wipe --cross-file "$WORK/android.cross" --prefix "$PREFIX" \
       --libdir lib --default-library static --buildtype release "$@" \
     && ninja -C "$WORK/b-$n" -j"$JOBS" install) > "$WORK/$n.log" 2>&1 || { tail -40 "$WORK/$n.log"; exit 1; }
  mark "$n"; echo "built $n"
}

# --- small shims -------------------------------------------------------------
# bionic ships zlib without a .pc file, and has no gettext.
cat > "$PREFIX/lib/pkgconfig/zlib.pc" <<EOF
Name: zlib
Description: NDK zlib
Version: 1.3
Libs: -lz
Cflags:
EOF
if ! done_mark intl; then
  cp "$HERE/shims/libintl.h" "$PREFIX/include/"
  "$CC" -O2 -fPIC -I"$PREFIX/include" -c "$HERE/shims/libintl.c" -o "$WORK/libintl.o"
  "$AR" rcs "$PREFIX/lib/libintl.a" "$WORK/libintl.o"; mark intl
fi

# --- dependencies ------------------------------------------------------------
autotools libffi "$(unpack "$(fetch main/libf/libffi/libffi_3.4.6.orig.tar.gz)" libffi)" --disable-docs
autotools pcre2  "$(unpack "$(fetch main/p/pcre2/pcre2_10.42.orig.tar.gz)" pcre2)" --disable-pcre2grep-libz
gmp="$(unpack "$(fetch main/g/gmp/gmp_6.3.0+dfsg.orig.tar.xz)" gmp)"
# Ubuntu strips GMP's non-free manual; stub the directory its Makefile recurses into.
[ -f "$gmp/doc/Makefile.in" ] || { mkdir -p "$gmp/doc"; printf 'all install install-am check clean:\n\t@:\n' > "$gmp/doc/Makefile.in"; }
autotools gmp "$gmp"
autotools tasn1  "$(unpack "$(fetch main/libt/libtasn1-6/libtasn1-6_4.19.0.orig.tar.gz)" tasn1)" --disable-doc
autotools nettle "$(unpack "$(fetch main/n/nettle/nettle_3.10.1.orig.tar.gz b0fcdd7fc0cdea6e80dcf1dd85ba794af0d5b4a57e26397eee3bc193272d9132)" nettle)" \
  --disable-documentation --disable-openssl --with-include-path="$PREFIX/include" --with-lib-path="$PREFIX/lib"
if ! done_mark lzfse; then
  d="$(unpack "$(fetch universe/l/lzfse/lzfse_1.0.orig.tar.gz cf85f373f09e9177c0b21dbfbb427efaedc02d035d2aade65eb58a3cbf9ad267)" lzfse)"
  (cd "$d/src" && for f in lzfse_*.c lzvn_*.c; do [ "$f" = lzfse_main.c ] || "$CC" -O2 -fPIC -c "$f" -o "${f%.c}.o"; done
   "$AR" rcs "$PREFIX/lib/liblzfse.a" ./*.o; cp lzfse.h "$PREFIX/include/")
  mark lzfse; echo "built lzfse"
fi
mesonlib glib "$(unpack "$(fetch main/g/glib2.0/glib2.0_2.80.0.orig.tar.xz)" glib)" \
  -Dtests=false -Dintrospection=disabled -Dnls=disabled -Dlibmount=disabled -Dselinux=disabled -Dxattr=false -Dglib_debug=disabled -Dman-pages=disabled
mesonlib pixman "$(unpack "$(fetch main/p/pixman/pixman_0.42.2.orig.tar.gz)" pixman)" \
  -Dtests=disabled -Dgtk=disabled -Dlibpng=disabled -Da64-neon=disabled
mesonlib slirp "$(unpack "$(fetch main/libs/libslirp/libslirp_4.8.0.orig.tar.bz2 1c2e3d30e41a055ed41f9d0b3234d0d143bc28f5ad84bb101413f830844df757)" slirp)"

# --- engine ------------------------------------------------------------------
E="$SRC/engine"
if [ ! -d "$E/.git" ]; then
  git init -q "$E"; git -C "$E" fetch -q --depth 1 "$ENGINE_URL" "$ENGINE_REV"; git -C "$E" checkout -q FETCH_HEAD
  git -C "$E" submodule update -q --init --depth 1 util/mlib
  for w in dtc keycodemapdb; do
    u="$(sed -n 's/^url = //p' "$E/subprojects/$w.wrap")"; r="$(sed -n 's/^revision = //p' "$E/subprojects/$w.wrap")"
    git init -q "$E/subprojects/$w"; git -C "$E/subprojects/$w" fetch -q --depth 1 "$u" "$r"; git -C "$E/subprojects/$w" checkout -q FETCH_HEAD
  done
  for p in "$HERE"/patches/*.patch; do git -C "$E" apply "$p"; done
fi

B="$WORK/b-engine"; mkdir -p "$B"
if [ ! -f "$B/build.ninja" ]; then
  (cd "$B" && env -u CFLAGS -u LDFLAGS PKG_CONFIG=pkg-config "$E/configure" \
    --cross-prefix="$TC/llvm-" --cc="$CC" --cxx="$CXX" --host-cc=cc --cpu=aarch64 \
    --target-list=aarch64-softmmu --without-default-features --enable-tcg --enable-tools --enable-pie \
    --enable-fdt=internal --enable-slirp --enable-vnc --enable-pixman --enable-lzfse --enable-nettle \
    --disable-werror --disable-install-blobs \
    --audio-drv-list= --prefix=/vessel \
    --extra-cflags="-I$PREFIX/include -DVESSEL_ANDROID" --extra-ldflags="-L$PREFIX/lib -lintl -llog") \
    || { tail -25 "$B/meson-logs/meson-log.txt"; exit 1; }
fi
ninja -C "$B" -j"$JOBS" qemu-system-aarch64

OUT="$ROOT/app/src/main/jniLibs/arm64-v8a"; mkdir -p "$OUT"
"$STRIP" -o "$OUT/libvesselengine.so" "$B/qemu-system-aarch64"
# The installer unpacks Apple's disk image inside the app itself, so this one is a real library.
"$CC" -O2 -fPIC -shared -s -Wl,-z,max-page-size=16384 -I"$PREFIX/include" -o "$OUT/libvessellzfse.so" "$HERE/unpack/lzfse_jni.c" "$PREFIX/lib/liblzfse.a"
ls -l "$OUT"
