#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export SHOPGUIDE_USE_TEST_ADS="${SHOPGUIDE_USE_TEST_ADS:-false}"
if [[ "$SHOPGUIDE_USE_TEST_ADS" == "true" ]]; then
  export SHOPGUIDE_ADMOB_APP_ID="ca-app-pub-3940256099942544~3347511713"
  export SHOPGUIDE_ADMOB_BANNER_ID="ca-app-pub-3940256099942544/9214589741"
  export SHOPGUIDE_ADMOB_INTERSTITIAL_ID="ca-app-pub-3940256099942544/1033173712"
  export SHOPGUIDE_ADMOB_REWARDED_INTERSTITIAL_ID="ca-app-pub-3940256099942544/5354046379"
  echo "Building AisleAgent release AAB & APK with Google TEST AdMob IDs (SHOPGUIDE_USE_TEST_ADS=true)."
else
  export SHOPGUIDE_ADMOB_APP_ID="${SHOPGUIDE_ADMOB_APP_ID:-ca-app-pub-7997044317239968~3048649676}"
  export SHOPGUIDE_ADMOB_BANNER_ID="${SHOPGUIDE_ADMOB_BANNER_ID:-ca-app-pub-7997044317239968/1896862871}"
  export SHOPGUIDE_ADMOB_INTERSTITIAL_ID="${SHOPGUIDE_ADMOB_INTERSTITIAL_ID:-ca-app-pub-7997044317239968/4596187565}"
  export SHOPGUIDE_ADMOB_REWARDED_INTERSTITIAL_ID="${SHOPGUIDE_ADMOB_REWARDED_INTERSTITIAL_ID:-ca-app-pub-7997044317239968/8480727722}"
  echo "Building AisleAgent release AAB & APK with configured AdMob IDs (app=${SHOPGUIDE_ADMOB_APP_ID})."
fi
if [[ -z "${SHOPGUIDE_STORE_PASSWORD:-}" || -z "${SHOPGUIDE_KEY_ALIAS:-}" || -z "${SHOPGUIDE_KEY_PASSWORD:-}" ]]; then
  echo 'SHOPGUIDE_STORE_PASSWORD, SHOPGUIDE_KEY_ALIAS, and SHOPGUIDE_KEY_PASSWORD are required.' >&2
  exit 1
fi
if [[ ! -f "${SHOPGUIDE_KEYSTORE:-$HOME/shopguide.jks}" ]]; then
  printf 'Signing keystore not found: %s\n' "${SHOPGUIDE_KEYSTORE:-$HOME/shopguide.jks}" >&2
  exit 1
fi
export SHOPGUIDE_KEYSTORE="${SHOPGUIDE_KEYSTORE:-$HOME/shopguide.jks}"
if [[ -z "${ANDROID_HOME:-}" ]]; then
  printf 'ANDROID_HOME must point to an Android SDK installation.\n' >&2
  exit 1
fi
command -v gradle >/dev/null || { echo 'Gradle 8.13 is required.' >&2; exit 1; }
command -v jarsigner >/dev/null || { echo 'JDK 17 (jarsigner) is required.' >&2; exit 1; }
apksigner="$ANDROID_HOME/build-tools/36.0.0/apksigner"
if [[ ! -x "$apksigner" ]]; then
  apksigner="$ANDROID_HOME/build-tools/35.0.0/apksigner"
fi
if [[ ! -x "$apksigner" ]]; then
  printf 'Android build-tools 36.0.0 or 35.0.0 (apksigner) is required.\n' >&2
  exit 1
fi

gradle -p "$root/shopguide-android" --no-daemon -Dorg.gradle.dependency.verification=lenient bundleRelease assembleRelease
aab="$root/shopguide-android/app/build/outputs/bundle/release/app-release.aab"
apk="$root/shopguide-android/app/build/outputs/apk/release/app-release.apk"
jarsigner -verify -verbose:summary "$aab" >/dev/null
"$apksigner" verify --verbose "$apk"
mkdir -p "$root/dist"
cp "$aab" "$root/dist/AisleAgent.aab"
cp "$apk" "$root/dist/AisleAgent.apk"
printf 'Signed AAB: %s\nSigned APK: %s\n' "$root/dist/AisleAgent.aab" "$root/dist/AisleAgent.apk"
