# Ads & £5 Ad-Free Setup

AisleMate is configured to show **discreet banner ads only on quieter tabs** (**List**, **Recipes**, and **More**). Ads stay completely **off** during the in-store **Shop** / aisle tour, when offline, when any camera/voice/scanner dialog is open, and once a buyer unlocks the **£5 one-time ad-free upgrade**.

Safe Google **test IDs** are enabled by default so you can preview and test the APK before publishing.

## 1. Android APK — Google AdMob (real ads)

1. Sign in to [Google AdMob](https://admob.google.com/) and create an Android app named **AisleMate**.
2. Create one **Banner** ad unit.
3. Pass your real IDs when building the release APK (or replace the defaults in `shopguide-android/app/build.gradle`):
   ```bash
   SHOPGUIDE_ADMOB_APP_ID="ca-app-pub-XXXX~YYYY" \
   SHOPGUIDE_ADMOB_BANNER_ID="ca-app-pub-XXXX/ZZZZ" \
   ./build-apk.sh
   ```
   Or set Gradle properties `admobAppId` and `admobBannerUnitId`.
4. Note: In the Android APK, the banner sits cleanly **below** the bottom navigation tabs (which Google recommends to avoid accidental clicks between tabs and ads).
5. In AdMob → **Privacy & messaging**, create a **GDPR / UK consent message** for your app so Google's built-in consent prompt (already wired in `MonetizationManager.java`) shows automatically for UK & EU users.
6. Host an `app-ads.txt` file on the developer website listed in your Google Play Console listing.

## 2. Android APK — £5 Ad-Free One-Time Purchase (Google Play Billing)

1. In [Google Play Console](https://play.google.com/console/) → **Monetise → Products → In-app products**, create a **one-time product**:
   - **Product ID:** `remove_ads`
   - **Price:** `£5.00` GBP (Google converts for other regions)
   - **Status:** Active
2. The APK already uses **Google Play Billing v7** with:
   - Automatic purchase acknowledgement
   - **Restore purchase** support (also re-checked automatically whenever the app resumes)
   - No client-side spoofing — only Google Play can grant the ad-free entitlement on Android
3. Test with a **Licence tester** account in Google Play Console before rolling out to production.

## 3. Published Website — Google AdSense (optional)

1. Once AisleMate is live on your own public domain, apply for [Google AdSense](https://www.google.com/adsense/).
2. Create one **Display** (responsive banner) ad unit and paste your public publisher ID and slot ID into `monetization-config.js`:
   ```js
   adsenseClientId: "ca-pub-XXXXXXXXXXXXXXXX",
   adsenseSlotId: "1234567890",
   ```
3. Add Google's required `ads.txt` file to the root of your public domain.
4. Note: Google does **not** allow AdSense inside a local WebView APK — the web script automatically skips itself inside the Android app, on `localhost`, and while offline.
5. If you later want to sell the £5 ad-free option on the website too, add a server-verified checkout (e.g. Stripe) and point `webCheckoutUrl` in `monetization-config.js` to your checkout page.

## 4. Before Publishing

- Add a short **Privacy Policy** URL to both your Google Play Console listing and your AdMob GDPR consent message mentioning AdMob, consent choices, and Google Play purchases.
- Rebuild and reinstall the signed APK (`./build-apk.sh`) after updating Android IDs or product settings.
