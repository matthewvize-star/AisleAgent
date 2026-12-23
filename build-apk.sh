#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export SHOPGUIDE_KEYSTORE="${SHOPGUIDE_KEYSTORE:-$HOME/shopguide.jks}"
export SHOPGUIDE_ADMOB_APP_ID="${SHOPGUIDE_ADMOB_APP_ID:-ca-app-pub-7997044317239968~3048649676}"
export SHOPGUIDE_ADMOB_BANNER_ID="${SHOPGUIDE_ADMOB_BANNER_ID:-ca-app-pub-7997044317239968/1896862871}"
if [[ -z "${SHOPGUIDE_STORE_PASSWORD:-}" || -z "${SHOPGUIDE_KEY_ALIAS:-}" || -z "${SHOPGUIDE_KEY_PASSWORD:-}" ]]; then
  echo 'SHOPGUIDE_STORE_PASSWORD, SHOPGUIDE_KEY_ALIAS, and SHOPGUIDE_KEY_PASSWORD are required.' >&2
  exit 1
fi
if [[ ! -f "$SHOPGUIDE_KEYSTORE" ]]; then
  printf 'Signing keystore not found: %s\n' "$SHOPGUIDE_KEYSTORE" >&2
  exit 1
fi
if [[ -z "${ANDROID_HOME:-}" ]]; then
  printf 'ANDROID_HOME must point to an Android SDK installation.\n' >&2
  exit 1
fi
command -v gradle >/dev/null || { echo 'Gradle 8.10.2 is required.' >&2; exit 1; }
apksigner="$ANDROID_HOME/build-tools/35.0.0/apksigner"
if [[ ! -x "$apksigner" ]]; then
  printf 'Android build-tools 35.0.0 (apksigner) is required.\n' >&2
  exit 1
fi

gradle -p "$root/shopguide-android" --no-daemon -Dorg.gradle.dependency.verification=lenient assembleRelease
apk="$root/shopguide-android/app/build/outputs/apk/release/app-release.apk"
"$apksigner" verify --verbose "$apk"
mkdir -p "$root/dist"
cp "$apk" "$root/dist/ShopGuide.apk"
printf 'Signed APK: %s\n' "$root/dist/ShopGuide.apk"
