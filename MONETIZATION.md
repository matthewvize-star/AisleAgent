# Ads & £2.99 Ad-Free Setup

AisleAgent uses **three AdMob formats** plus a **£2.99 one-time ad-free unlock** via Google Play Billing:

1. **Banner (Compact `50dp` standard banner)** — anchored **above** the bottom navigation bar on **List**, **Recipes**, and **More** (never below `#tabs`; hidden on the in-store **Shop / tour** view, when offline, when typing on a small keyboard-cramped screen, when any blocking dialog/camera overlay is open, while a full-screen ad is showing, and while loading or on no-fill so no empty strip appears).
2. **Rewarded Interstitial** — protects **Plan 5 dinners for me** as a voluntary high-value watch-to-unlock feature (no timer lock on Recipes or Settings/More). Watching any rewarded ad also grants a **15-minute** pause from full-screen pop-up interstitials.
3. **Interstitial** — shown only at relaxed, natural pauses (opening **Recipes** or leaving a finished shop) with a **2-minute** opening grace period, **5-minute** minimum cooldown, **15-minute** post-reward pause, and **1-hour** ad expiry. Never shown mid-shop or while opening Settings/More.

Purchasing **`remove_ads`** disables **all three ad formats** and removes all locks immediately on Android.

Debug builds and `SHOPGUIDE_USE_TEST_ADS=true` force official Google **test IDs** (`ca-app-pub-3940256099942544`) so you can safely test before publishing.

## 1. Android APK — Google AdMob

1. Sign in to [Google AdMob](https://admob.google.com/) and create/update your Android app:
   - **App name:** `AisleAgent`
   - **Package name:** `app.aisleagent.shopping`
2. Create these three ad units (production IDs currently set as defaults in `shopguide-android/app/build.gradle`, `build-apk.sh`, and `monetization-config.js`):
   - **Banner (Compact 50dp):** `ca-app-pub-7997044317239968/1896862871`
   - **Interstitial:** `ca-app-pub-7997044317239968/4596187565`
   - **Rewarded Interstitial:** `ca-app-pub-7997044317239968/8480727722`
   - **App ID:** `ca-app-pub-7997044317239968~3048649676`
3. You can override defaults using environment variables (or GitHub Actions repository variables):
   ```bash
   SHOPGUIDE_ADMOB_APP_ID="ca-app-pub-XXXX~YYYY" \
   SHOPGUIDE_ADMOB_BANNER_ID="ca-app-pub-XXXX/BBBB" \
   SHOPGUIDE_ADMOB_INTERSTITIAL_ID="ca-app-pub-XXXX/IIII" \
   SHOPGUIDE_ADMOB_REWARDED_INTERSTITIAL_ID="ca-app-pub-XXXX/RRRR" \
   ./build-apk.sh
   ```
   Check **GitHub → Settings → Secrets and variables → Actions → Variables** to ensure no stale IDs override the defaults.
4. In AdMob → **Privacy & messaging**, create and publish a **GDPR / UK consent message** for your app so Google's UMP consent prompt (wired in `MonetizationManager.java`, `user-messaging-platform:4.0.0`) shows automatically for UK & EU users.
5. Host an `app-ads.txt` file on the root of the developer website listed in your Google Play Console listing.
6. The banner container stays completely collapsed (`0px` height and zero padding) until an ad actually loads, and floats right **above** `#tabs` inside system bar / IME insets.

## 2. Android — £2.99 Ad-Free One-Time Purchase (Google Play Billing 9.2.1)

1. In [Google Play Console](https://play.google.com/console/) → **Monetise → Products → In-app products**, create a **one-time product** under app package **`app.aisleagent.shopping`**:
   - **Product ID:** `remove_ads`
   - **Price:** `£2.99` GBP (Google converts for other regions; the app displays Play's exact localized price when available)
   - **Status:** Active
2. The Android app uses **Google Play Billing Library `9.2.1`** (`com.android.billingclient:billing:9.2.1`) with:
   - Automatic service reconnection (`enableAutoServiceReconnection()`)
   - `QueryProductDetailsResult` parsing (`getProductDetailsList()` / `getUnfetchedProductList()`)
   - Pending purchases enabled for one-time products
   - Automatic purchase acknowledgement
   - **Restore purchase** support (also re-checked automatically on app resume)
   - Cached offline entitlement until Google Play confirms ownership
3. Test with a **Licence tester** account in Google Play Console before rolling out to production.

## 3. Build Outputs & SDK Targets

- **Android Gradle Plugin:** `8.13.2` · **Gradle:** `8.13` · **JDK:** `17`
- **SDK levels:** `minSdk 26`, `compileSdk 36`, `targetSdk 36` (Android 16)
- **SDK versions:** `play-services-ads:25.6.0` (minSdk 24), `billing:9.2.1` (minSdk 23), `user-messaging-platform:4.0.0` (minSdk 23)
- **R8 / minification:** `minifyEnabled false` in `release` until ProGuard rules are device-tested
- **Build output from `./build-apk.sh` and GitHub Actions:**
  - `dist/AisleAgent.apk` — signed **APK** for direct device installs (note: uploading to Google Play Console later requires an `.aab` bundle)

## 4. Published Website — Google AdSense (optional)

1. Once AisleAgent is live on your own public domain, apply for [Google AdSense](https://www.google.com/adsense/).
2. Create one **Display** (responsive banner) ad unit and paste your public publisher ID and slot ID into `monetization-config.js`:
   ```js
   adsenseClientId: "ca-pub-XXXXXXXXXXXXXXXX",
   adsenseSlotId: "1234567890",
   ```
3. Add Google's required `ads.txt` file to the root of your public domain.
4. Google does **not** allow AdSense inside a local WebView APK — the web script automatically skips itself inside the Android app, on `localhost`, and while offline.

## 5. Before Publishing

- Add a **Privacy Policy** URL to both your Google Play Console listing and your AdMob GDPR consent message mentioning AdMob, consent choices, and Google Play purchases.
- Complete the Google Play **Data safety** form (AdMob Advertising ID, app interactions, diagnostics, Play Billing purchase history).
- Note: Because `applicationId` changed to `app.aisleagent.shopping`, Play Console and AdMob treat this as a **new app** — back up your saved lists from the old app under **More → Share and back up** before installing the new one.
