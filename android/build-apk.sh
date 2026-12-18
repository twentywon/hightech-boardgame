#!/usr/bin/env bash
# npm run build:apk packages dist/world-table-games/ as kr.worldtable.games.
# WTG_PAGE can be the exported folder or a standalone HTML file. WTG_APK_OUT overrides the output path.
# To update a published app use the original WTG_KEYSTORE, WTG_KEYSTORE_PASSWORD and WTG_KEY_ALIAS.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(dirname "$here")"
if [[ $# -gt 1 || ( "${1-full}" != full && "${1-full}" != preview ) ]]; then
  echo "Usage: bash android/build-apk.sh [full|preview]" >&2
  exit 1
fi
export WTG_PREVIEW_APK=0
filename=world-table-games.apk
if [[ "${1-full}" == preview ]]; then
  export WTG_PREVIEW_APK=1
  filename=world-table-games-4digit.apk
fi
page="${WTG_PAGE:-$root/dist/world-table-games}"
apk="${WTG_APK_OUT:-$root/dist/$filename}"
[ -f "$page" ] || [ -f "$page/index.html" ] || { echo "Missing $page: run npm run build:html first" >&2; exit 1; }
: "${ANDROID_HOME:=${ANDROID_SDK_ROOT:-$HOME/android-sdk}}"
[ -d "$ANDROID_HOME/platforms" ] || { echo "No Android SDK at $ANDROID_HOME (set ANDROID_HOME)" >&2; exit 1; }
export ANDROID_HOME
echo "sdk.dir=$ANDROID_HOME" > "$here/local.properties"
# The app's assets are made afresh: index.html, and assets/ beside it (the games' models and pictures), so that no
# file of an earlier build is left in the app.
rm -rf "$here/pages/full"
mkdir -p "$here/pages/full"
if [ -d "$page" ]; then cp -R "$page/." "$here/pages/full/"; else cp "$page" "$here/pages/full/index.html"; fi
if [ -z "${WTG_KEYSTORE:-}" ]; then
  umask 077
  mkdir -p "$HOME/.wtg"
  key="$HOME/.wtg/games-release"
  export WTG_KEY_ALIAS=games
  # Earlier builds of kr.worldtable.games used this shared signing key. Never replace it.
  if [ ! -f "$key.jks" ] && [ -f "$HOME/.wtg/student-release.jks" ]; then
    key="$HOME/.wtg/student-release"
    export WTG_KEY_ALIAS=student
  fi
  export WTG_KEYSTORE="$key.jks"
  if [ ! -f "$WTG_KEYSTORE" ]; then
    head -c 24 /dev/urandom | base64 | tr -d '/+=' > "$key.pass"
    export WTG_KEYSTORE_PASSWORD="$(cat "$key.pass")"
    keytool -genkeypair -keystore "$WTG_KEYSTORE" -alias "$WTG_KEY_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
      -storepass:env WTG_KEYSTORE_PASSWORD -keypass:env WTG_KEYSTORE_PASSWORD \
      -dname "CN=World Table Games, O=World Table Games, C=KR"
  fi
  export WTG_KEYSTORE_PASSWORD="$(cat "$key.pass")"
else
  # Preserve the original default for externally managed signing keys.
  export WTG_KEY_ALIAS="${WTG_KEY_ALIAS:-student}"
fi
export WTG_VERSION_NAME="$(node -p "require('$root/package.json').version")"
export WTG_VERSION_CODE="${WTG_VERSION_CODE:-$(date +%s | awk '{print int(($1 - 1700000000) / 60)}')}"
# The wrapper fetches its own Gradle when none is given; GRADLE may name an installed one.
gradle_cmd="${GRADLE:-./gradlew}"
(cd "$here" && "$gradle_cmd" --no-daemon -q assembleRelease)
mkdir -p "$(dirname "$apk")"
cp "$here/app/build/outputs/apk/release/app-release.apk" "$apk"
echo "APK: $apk"
