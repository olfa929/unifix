#!/usr/bin/env bash
# Builds and signs the UniFix Android APK with the Android SDK command-line tools only
# (no Gradle). Requires: ANDROID_SDK (with build-tools and platforms), JAVA_HOME (JDK 17),
# KEYSTORE and KEYSTORE_PASS for signing. Output: android/build/UniFix-<version>.apk
set -euo pipefail
cd "$(dirname "$0")"

VERSION_CODE="${VERSION_CODE:-1}"
VERSION_NAME="${VERSION_NAME:-1.0.0}"
PLATFORM="${ANDROID_PLATFORM:-android-34}"
BUILD_TOOLS="$(ls -d "$ANDROID_SDK"/build-tools/* | sort -V | tail -1)"
ANDROID_JAR="$ANDROID_SDK/platforms/$PLATFORM/android.jar"
export PATH="$JAVA_HOME/bin:$PATH"
EXE=""; [[ -f "$BUILD_TOOLS/aapt2.exe" ]] && EXE=".exe"

rm -rf build && mkdir -p build/gen build/classes build/dex
"$BUILD_TOOLS/aapt2$EXE" compile --dir res -o build/res.zip
"$BUILD_TOOLS/aapt2$EXE" link -o build/base.apk -I "$ANDROID_JAR" --manifest AndroidManifest.xml \
  --java build/gen build/res.zip --auto-add-overlay \
  --min-sdk-version 24 --target-sdk-version 34 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME"
javac -encoding UTF-8 -source 11 -target 11 -Xlint:-options -classpath "$ANDROID_JAR" -d build/classes \
  $(find src build/gen -name '*.java')
java -cp "$BUILD_TOOLS/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 24 --lib "$ANDROID_JAR" --output build/dex $(find build/classes -name '*.class')
(cd build/dex && jar uf ../base.apk classes.dex)
"$BUILD_TOOLS/zipalign$EXE" -p -f 4 build/base.apk build/aligned.apk
java -jar "$BUILD_TOOLS/lib/apksigner.jar" sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --key-pass env:KEYSTORE_PASS \
  --ks-key-alias unifix --out "build/UniFix-$VERSION_NAME.apk" build/aligned.apk
java -jar "$BUILD_TOOLS/lib/apksigner.jar" verify --print-certs "build/UniFix-$VERSION_NAME.apk" | head -3
echo "Built android/build/UniFix-$VERSION_NAME.apk"
