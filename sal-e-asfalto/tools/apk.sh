#!/usr/bin/env bash
# Builds release/sal-e-asfalto.apk: the game as one offline HTML file inside a full-screen WebView.
# Needs a JDK and the Android build-tools + platform in $ANDROID_SDK (default ~/.android-sdk).
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_SDK:-${ANDROID_HOME:-$HOME/.android-sdk}}"
BT=$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)
JAR=$(ls "$SDK"/platforms/*/android.jar | sort -V | tail -1)
KS="${SAL_KEYSTORE:-android/sal.keystore}"
OUT=.tmp/apk
VC=$(git rev-list --count HEAD 2>/dev/null || echo 1)
rm -rf "$OUT"; mkdir -p "$OUT/assets" "$OUT/gen" "$OUT/classes" "$OUT/dex" release
unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS

npx vite build --mode single >/dev/null
cp dist-single/index.html "$OUT/assets/index.html"
"$BT/aapt2" compile --dir android/res -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/app.apk" -I "$JAR" --manifest android/AndroidManifest.xml --java "$OUT/gen" -A "$OUT/assets" "$OUT/res.zip" \
  --min-sdk-version 26 --target-sdk-version 35 --version-code "$VC" --version-name "0.$VC"
javac -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/classes" android/src/app/salasfalto/game/*.java
"$BT/d8" --min-api 26 --lib "$JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -j ../app.apk classes.dex)
"$BT/zipalign" -f -p 4 "$OUT/app.apk" "$OUT/aligned.apk"
# A personal signing key, kept out of git. A new key means uninstalling the old app before updating.
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass salasfalto -keypass salasfalto -alias sal \
  -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Sal e Asfalto"
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:salasfalto --out release/sal-e-asfalto.apk "$OUT/aligned.apk"
"$BT/apksigner" verify release/sal-e-asfalto.apk
rm -f release/sal-e-asfalto.apk.idsig
"$BT/aapt2" dump badging release/sal-e-asfalto.apk | grep -E "^(package|sdkVersion|targetSdkVersion|application-label:|uses-permission)"
ls -l release/sal-e-asfalto.apk
