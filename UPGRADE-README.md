# ShoppingHelper / Tesco Shop Guide – Drop-in Upgrades

## Files to replace (exact GitHub paths)

| Local file in this folder | Reupload path in repo |
|---------------------------|-----------------------|
| `shopguide-android/app/src/main/java/com/matthewvize/shopguide/MainActivity.java` | `shopguide-android/app/src/main/java/com/matthewvize/shopguide/MainActivity.java` |
| `shopguide-android/app/src/main/AndroidManifest.xml` | `shopguide-android/app/src/main/AndroidManifest.xml` |
| `sw.js` | `sw.js` |
| `manifest.json` | `manifest.json` |

## What changed

### MainActivity.java
- Added `NativeHaptics` JavascriptInterface (`tick`, `success`, `warning`, `error`, `vibrate`)
- Proper hardware back: WebView history first, then finish
- Lifecycle: `onPause` / `onResume` for WebView + TTS stop
- Stronger WebSettings (no zoom, safe browsing, no mixed content, no file access)
- Cleaner destroy / error toasts
- UK Locale TTS fallback
- Still uses `appassets.androidplatform.net`, `/off-search` UK OpenFoodFacts proxy, and original `NativeTts`

### AndroidManifest.xml
- Added `VIBRATE` permission
- `hardwareAccelerated="true"`
- `configChanges` + `singleTop` + soft-input adjust
- Kept `usesCleartextTraffic="false"`

### sw.js
- Cache version → `v22`
- Local assets: **cache-first + stale-while-revalidate** (instant offline shell)
- External hosts still size-limited + network-with-fallback
- Safe offline navigate fallback to `index.html`

### manifest.json
- Richer PWA fields (orientation, lang, categories, icons)

## Quick verification

```bash
# From repo root
node --test tests/*.test.js
# or
npm test

# Android
cd shopguide-android
./gradlew assembleDebug   # or use the existing build-apk.sh / GitHub Action
```

## Optional JS wiring (not required for compile)

In `c.js` or after the NativeTts polyfill in `index.html` you can call:

```js
if (window.NativeHaptics) NativeHaptics.tick();
```

on successful item ticks / aisle changes for premium feel.
