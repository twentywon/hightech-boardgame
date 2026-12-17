#!/usr/bin/env bash
# Builds an edition's APK: `bash android/build-apk.sh student` (the default) packs the exported folder
# dist-student/world-table-games-student/ (index.html and assets/, made by `npm run build:html:student`;
# `npm run build:apk` does both) as kr.worldtable.student; `bash android/build-apk.sh full` packs
# dist/world-table-games/ (`npm run build:html`; `npm run build:apk:full` does both) as kr.worldtable.games.
# WTG_PAGE names another exported folder to pack (or a single html from EXPORT_ONE_FILE=1) and WTG_APK_OUT another
# place for the APK. Needs JDK 17+, Gradle 8.13+ and the Android SDK (platform 35, build-tools 35) under
# ANDROID_HOME. Both apps are signed with WTG_KEYSTORE (password in WTG_KEYSTORE_PASSWORD); without one, a key is made
# once under ~/.wtg/ and kept there. Keep that key: an update installs over an app only when it is signed with the
# same key.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(dirname "$here")"
edition="${1:-student}"
case "$edition" in
  student) page="${WTG_PAGE:-$root/dist-student/world-table-games-student}"; apk="${WTG_APK_OUT:-$root/dist-student/world-table-games-student.apk}"; flavor=Student; make="npm run build:html:student" ;;
  full) page="${WTG_PAGE:-$root/dist/world-table-games}"; apk="${WTG_APK_OUT:-$root/dist/world-table-games.apk}"; flavor=Full; make="npm run build:html" ;;
  *) echo "Unknown edition $edition (student or full)" >&2; exit 1 ;;
esac
[ -f "$page" ] || [ -f "$page/index.html" ] || { echo "Missing $page: run $make first" >&2; exit 1; }
: "${ANDROID_HOME:=${ANDROID_SDK_ROOT:-$HOME/android-sdk}}"
[ -d "$ANDROID_HOME/platforms" ] || { echo "No Android SDK at $ANDROID_HOME (set ANDROID_HOME)" >&2; exit 1; }
export ANDROID_HOME
echo "sdk.dir=$ANDROID_HOME" > "$here/local.properties"
# The app's assets are made afresh: index.html, and assets/ beside it (the games' models and pictures), so that no
# file of an earlier build is left in the app.
rm -rf "$here/pages/$edition"
mkdir -p "$here/pages/$edition"
if [ -d "$page" ]; then cp -R "$page/." "$here/pages/$edition/"; else cp "$page" "$here/pages/$edition/index.html"; fi
if [ -z "${WTG_KEYSTORE:-}" ]; then
  mkdir -p "$HOME/.wtg"
  export WTG_KEYSTORE="$HOME/.wtg/student-release.jks"
  if [ ! -f "$WTG_KEYSTORE" ]; then
    head -c 24 /dev/urandom | base64 | tr -d '/+=' > "$HOME/.wtg/student-release.pass"
    keytool -genkeypair -v -keystore "$WTG_KEYSTORE" -alias student -keyalg RSA -keysize 2048 -validity 10000 \
      -storepass "$(cat "$HOME/.wtg/student-release.pass")" -keypass "$(cat "$HOME/.wtg/student-release.pass")" \
      -dname "CN=World Table Games Student, O=World Table Games, C=KR" >/dev/null 2>&1
  fi
  export WTG_KEYSTORE_PASSWORD="$(cat "$HOME/.wtg/student-release.pass")"
fi
export WTG_VERSION_NAME="$(node -p "require('$root/package.json').version")"
export WTG_VERSION_CODE="${WTG_VERSION_CODE:-$(date +%s | awk '{print int(($1 - 1700000000) / 60)}')}"
# The wrapper fetches its own Gradle when none is given; GRADLE may name an installed one.
gradle_cmd="${GRADLE:-./gradlew}"
(cd "$here" && "$gradle_cmd" --no-daemon -q "assemble${flavor}Release")
mkdir -p "$(dirname "$apk")"
cp "$here/app/build/outputs/apk/$edition/release/app-$edition-release.apk" "$apk"
echo "APK: $apk"
