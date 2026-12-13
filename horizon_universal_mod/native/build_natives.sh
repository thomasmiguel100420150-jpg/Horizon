#!/usr/bin/env bash
# Builds the Rust core for every platform the mod ships and copies the libraries into the
# Fabric mod's resources (natives/<platform>/), where NativeCore.java loads them from.
#
#   ANDROID_NDK_HOME=/path/to/ndk ./build_natives.sh            # host + all Android ABIs
#   ./build_natives.sh host                                     # only this machine
#
# Android libraries also go to OUT_JNILIBS (if set) so the Horizon launcher can bundle them.
set -euo pipefail
cd "$(dirname "$0")"
RES=../fabric/src/main/resources/natives
API=${ANDROID_API:-26}
WHAT=${1:-all}

copy() { mkdir -p "$RES/$2"; cp "target/$1/release/$3" "$RES/$2/"; echo "-> natives/$2/$3"; }

host_build() {
  cargo build --release
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64)  mkdir -p "$RES/linux-x86_64";  cp target/release/libhorizon_universal.so "$RES/linux-x86_64/" ;;
    Linux-aarch64) mkdir -p "$RES/linux-aarch64"; cp target/release/libhorizon_universal.so "$RES/linux-aarch64/" ;;
    Darwin-*)
      # Both Mac architectures, whichever one this machine is.
      rustup target add aarch64-apple-darwin x86_64-apple-darwin
      cargo build --release --target aarch64-apple-darwin
      cargo build --release --target x86_64-apple-darwin
      copy aarch64-apple-darwin macos-aarch64 libhorizon_universal.dylib
      copy x86_64-apple-darwin macos-x86_64 libhorizon_universal.dylib ;;
    MINGW*|MSYS*)  mkdir -p "$RES/windows-x86_64"; cp target/release/horizon_universal.dll "$RES/windows-x86_64/" ;;
  esac
}

android_build() {
  : "${ANDROID_NDK_HOME:?set ANDROID_NDK_HOME to an Android NDK (r25 or newer)}"
  local bin="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin"
  # rust target | android ABI | clang prefix
  for spec in "aarch64-linux-android arm64-v8a aarch64-linux-android" \
              "armv7-linux-androideabi armeabi-v7a armv7a-linux-androideabi" \
              "x86_64-linux-android x86_64 x86_64-linux-android" \
              "i686-linux-android x86 i686-linux-android"; do
    set -- $spec
    local target=$1 abi=$2 cc="$bin/$3$API-clang"
    local var; var=CARGO_TARGET_$(echo "$target" | tr 'a-z-' 'A-Z_')_LINKER
    env "$var=$cc" "AR_${target//-/_}=$bin/llvm-ar" "CC_${target//-/_}=$cc" cargo build --release --target "$target"
    copy "$target" "android-$abi" libhorizon_universal.so
    if [ -n "${OUT_JNILIBS:-}" ]; then
      mkdir -p "$OUT_JNILIBS/$abi"; cp "target/$target/release/libhorizon_universal.so" "$OUT_JNILIBS/$abi/"
    fi
  done
}

case "$WHAT" in
  host) host_build ;;
  android) android_build ;;
  all) host_build; android_build ;;
  *) echo "usage: $0 [all|host|android]"; exit 2 ;;
esac
