#!/bin/bash
# Builds the app with the Android SDK tools only. Usage: build.sh out-folder
# Makes app-debug.apk (for testing) and app-unsigned.apk (signed privately, never on GitHub).
set -euo pipefail
OUT=$1; mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)
cd "$(dirname "$0")"
TOOLS=$(ls -d "$ANDROID_HOME"/build-tools/3[4-9]* | sort -V | tail -1); JAR="$ANDROID_HOME/platforms/android-36/android.jar"
W=$(mktemp -d); mkdir -p "$W"/res/{values,xml,mipmap-anydpi-v26,drawable-nodpi} "$W/assets" "$W/classes" "$W/dex"
cp ../index.html ../app.css ../icon-192.png ../apple-touch-icon.png ../manifest.webmanifest "$W/assets/"
for f in ../*.js; do [ "$f" = ../sw.js ] || cp "$f" "$W/assets/"; done
cp ic_fg.png "$W/res/drawable-nodpi/"
cat > "$W/res/values/v.xml" <<X
<resources><color name="brand">#0F766E</color><color name="dark">#0F1517</color><style name="App" parent="@android:style/Theme.Material.NoActionBar"><item name="android:windowBackground">@color/dark</item><item name="android:statusBarColor">@color/dark</item><item name="android:navigationBarColor">@color/dark</item></style></resources>
X
cat > "$W/res/mipmap-anydpi-v26/ic_launcher.xml" <<X
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/brand"/><foreground android:drawable="@drawable/ic_fg"/></adaptive-icon>
X
cat > "$W/res/xml/no_transfer.xml" <<X
<data-extraction-rules><cloud-backup><exclude domain="root"/><exclude domain="file"/><exclude domain="database"/><exclude domain="sharedpref"/></cloud-backup><device-transfer><exclude domain="root"/><exclude domain="file"/><exclude domain="database"/><exclude domain="sharedpref"/></device-transfer></data-extraction-rules>
X
"$TOOLS/aapt2" compile --dir "$W/res" -o "$W/res.zip"
javac -nowarn --release 8 -cp "$JAR" -d "$W/classes" MainActivity.java Alerts.java
"$TOOLS/d8" --release --min-api 29 --lib "$JAR" --output "$W/dex" $(find "$W/classes" -name '*.class')
make() { # name, extra aapt2 options
  "$TOOLS/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -A "$W/assets" ${2:-} -o "$W/$1.raw.apk" "$W/res.zip"
  (cd "$W/dex" && zip -q "$W/$1.raw.apk" classes.dex)
  "$TOOLS/zipalign" -f 4 "$W/$1.raw.apk" "$OUT/$1.apk"
}
make app-debug --debug-mode; make app-unsigned
keytool -genkeypair -keystore "$W/k" -storepass testtest -alias t -keyalg RSA -keysize 2048 -validity 9999 -dname CN=test 2>/dev/null
cp "$OUT/app-unsigned.apk" "$OUT/app-release-test.apk"
# The last released version is built again from its own commit, to test updating over it
if [ -z "${SKIP_PREVIOUS:-}" ]; then
  git -C .. cat-file -e "$(cat previous-release.txt)^{commit}" || { echo "previous-release.txt names a commit that is not here. Is the whole history checked out?" >&2; exit 1; }
  mkdir "$W/prev"; git -C .. archive "$(cat previous-release.txt)" | tar -x -C "$W/prev"
  SKIP_PREVIOUS=1 bash "$W/prev/android/build.sh" "$W/prev-out" >/dev/null; cp "$W/prev-out/app-debug.apk" "$OUT/previous-debug.apk"
fi
for f in app-debug app-release-test ${SKIP_PREVIOUS:-previous-debug}; do [ "$f" != 1 ] || continue; "$TOOLS/apksigner" sign --v4-signing-enabled false --ks "$W/k" --ks-pass pass:testtest "$OUT/$f.apk"; done
cp "$TOOLS/lib/apksigner.jar" "$OUT/"
# The Google Play file (app bundle), plus an apk made from it the way Google Play does, for testing
"$TOOLS/aapt2" link --proto-format -I "$JAR" --manifest AndroidManifest.xml -A "$W/assets" -o "$W/base.zip" "$W/res.zip"
mkdir -p "$W/base/manifest" "$W/base/dex"; (cd "$W/base" && unzip -q ../base.zip && mv AndroidManifest.xml manifest/ && cp ../dex/classes.dex dex/ && zip -qr ../module.zip .)
java -jar "$BUNDLETOOL" build-bundle --modules="$W/module.zip" --output="$OUT/app-unsigned.aab"
java -jar "$BUNDLETOOL" validate --bundle="$OUT/app-unsigned.aab" > "$OUT/bundle-check.txt"
java -jar "$BUNDLETOOL" build-apks --bundle="$OUT/app-unsigned.aab" --output="$W/u.apks" --mode=universal --ks="$W/k" --ks-pass=pass:testtest --ks-key-alias=t --aapt2="$TOOLS/aapt2"
unzip -qp "$W/u.apks" universal.apk > "$OUT/app-bundle-test.apk"
"$TOOLS/aapt2" dump badging "$OUT/app-unsigned.apk" | grep -E "package|sdk|permission|label=" | head
