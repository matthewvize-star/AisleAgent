# Ads & £1.49/Month Ad-Free Subscription

AisleAgent uses **three AdMob formats** plus an optional **£1.49/month auto-renewing ad-free subscription** (`ad_free_monthly`, base plan `monthly`) via Google Play Billing:

1. **Banner (Compact `50dp` standard banner)** — anchored inside the reserved dock **above** the bottom navigation bar on **List**, **Recipes**, and **More** (never on **Shop / tour**, never overlapping content or nav; hidden when offline, keyboard-open, blocking dialog/camera open, full-screen ad showing, loading/no-fill, or ad-free).
2. **Rewarded Interstitial** — voluntary opt-in format used for:
   - **5 more ad-free minutes in Recipes** (active time counts down in real time, including while the app is closed; stacking up to 60m via Support card or popup; neutral copy).
   - **Plan 5 dinners for me** (`#planWeek` rewarded unlock, unchanged).
   - **What's for dinner?** — **3 free genuinely-new dinner suggestions** (no visible credit counter; reopens, Back, duplicates, errors, and adding to list never spend a credit; top-ups never repeat previous suggestions in that session). Only when remaining credits are zero and the user presses **What's for dinner?** or **Another idea** again does the **"Want 3 more suggestions?"** opt-in prompt appear (`Watch advert` for `+3` suggestions / `Remove all ads · £1.49/month` / `Not now`). Dismissing keeps the last suggestion visible and adding it to the list free; closing the advert early grants nothing (`"Advert not finished — no suggestions added."`); an online rewarded no-fill grants `+3` once per calendar day.
3. **Interstitial** — shown when deliberately tapping a tab away from **Recipes** after a granted 5-minute real-time window has expired (always after an equal-prominence **Leave Recipes / Stay browsing** warning; Back/Escape = Stay, body *"Your list is ready. A short ad follows before going to {tab}."*), or occasionally after deleting a shopping list or saved recipe (sharing the same **5-minute** minimum interstitial & full-screen ad gap; never shown if deletion fails or is cancelled). After a Recipes-exit interstitial, the banked +5 minutes are preserved until the next Recipes entry, then count down in real time (delete-triggered interstitials do not alter the Recipes timer or debt). Uses a **5-minute** minimum interstitial & full-screen ad gap, **5-minute** native backstop cooldown, **20s** accidental-hop grace, once-per-expiry, no repeat free auto-grant after the initial window (+ one-time first-recipe-add bonus), and kill switches `recipesInterstitialEnabled` / `deleteInterstitialEnabled` in `monetization-config.js` (`INTERSTITIALS_ENABLED` in `MonetizationManager.java`). An owed exit ad carries across app restarts (never shown on app open). Never shown during Shop, List, Add, Scanner, end-of-shop, open, exit, or Back. Before serving live interstitials, configure the **AdMob category ban list** and confirm UMP consent is live.

An active **`ad_free_monthly`** subscription disables **all three ad formats** on Android (including unlimited ad-free **What's for dinner?** and **Plan 5 dinners for me**) while subscribed, with a **7-day offline cache grace window** between Play verifications.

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

## 2. Android — £1.49/Month Ad-Free Subscription (Google Play Billing 9.2.1)

1. In [Google Play Console](https://play.google.com/console/) under app package **`app.aisleagent.shopping`**:
   - **Subscription** (**Monetise → Products → Subscriptions**):
     - **Product ID:** `ad_free_monthly`
     - **Base plan ID:** `monthly` (auto-renewing, 1-month billing period)
     - **Price:** `£1.49` GBP / month (Google converts for other regions; the app displays Play's exact localized price when available)
     - **Status:** Active
2. The Android app uses **Google Play Billing Library `9.2.1`** (`com.android.billingclient:billing:9.2.1`) with:
   - Automatic service reconnection (`enableAutoServiceReconnection()`)
   - `SUBS` `QueryProductDetailsResult` parsing (`getProductDetailsList()` / `getUnfetchedProductList()`)
   - Base-plan offer token selection preferring `basePlanId == "monthly"` with no offer ID
   - Pending purchases enabled for subscriptions
   - Automatic purchase acknowledgement
   - **Restore purchase** support (also re-checked automatically on app resume)
   - Cached offline entitlement: **7-day offline grace window** between Google Play verifications
   - **Manage subscription** deep link to Google Play Subscriptions for active subscribers
   - Mandatory UK/Play auto-renewal disclosure with links to Terms of Service and Privacy Policy shown before subscribing
3. Test `ad_free_monthly` (subscribe, renew, cancel, expire, resubscribe, restore, pending, offline launch) with a **Licence tester** account in Google Play Console before rolling out to production.

## 3. Build Outputs & SDK Targets

- **Android Gradle Plugin:** `8.13.2` · **Gradle:** `8.13` · **JDK:** `17`
- **SDK levels:** `minSdk 24`, `compileSdk 36`, `targetSdk 36` (Android 16)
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

- Add a **Privacy Policy** URL and **Terms of Service** URL to both your Google Play Console listing and your AdMob GDPR consent message mentioning AdMob, consent choices, Google Play monthly subscriptions, optional anonymous scan logs/till totals/feedback, and local analytics counters.
- Complete the Google Play **Data safety** form (AdMob Advertising ID, app interactions, diagnostics, Play Billing subscription purchase history, optional anonymous product scans/till totals/feedback when consented).
- Note: Because `applicationId` changed to `app.aisleagent.shopping`, Play Console and AdMob treat this as a **new app** — back up your saved lists from the old app under **More → Share and back up** before installing the new one.
