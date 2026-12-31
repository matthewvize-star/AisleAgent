const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');

test('monetization-config.js matches spec pacing and ad unit IDs', async () => {
  const src = await readFile(path.join(root, 'monetization-config.js'), 'utf8');
  const ctx = { window: {} };
  new Function('window', src)(ctx.window);
  const cfg = ctx.window.AisleMateMonetizationConfig;

  assert.equal(cfg.interstitialsEnabled, false);
  assert.equal(cfg.recipesFreeMs, 10 * 60 * 1000);
  assert.equal(cfg.rewardFreeDurationMs, 10 * 60 * 1000);
  assert.equal(cfg.interstitialCooldownMs, undefined);
  assert.equal(cfg.rewardIntervalMs, undefined);
  assert.equal(cfg.rewardIntroSeconds, undefined);
  assert.equal(cfg.removeAdsProductId, undefined);
  assert.equal(cfg.adFreePriceLabel, undefined);
  assert.equal(cfg.adFreeSubscriptionProductId, 'ad_free_monthly');
  assert.equal(cfg.adFreeSubscriptionBasePlanId, 'monthly');
  assert.equal(cfg.adFreeSubscriptionPriceLabel, '£1.49');
  assert.equal(cfg.admobBannerUnitId, 'ca-app-pub-7997044317239968/1896862871');
  assert.equal(cfg.admobInterstitialUnitId, 'ca-app-pub-7997044317239968/4596187565');
  assert.equal(cfg.admobRewardedInterstitialUnitId, 'ca-app-pub-7997044317239968/8480727722');
});

test('build.gradle uses API 36, minSdk 24, AGP 8.13.2, upgraded SDKs, app.aisleagent.shopping, R8 off, and all AdMob IDs', async () => {
  const rootGradle = await readFile(path.join(root, 'shopguide-android/build.gradle'), 'utf8');
  assert.ok(rootGradle.includes("version '8.13.2'"), 'Expected AGP 8.13.2');

  const gradle = await readFile(path.join(root, 'shopguide-android/app/build.gradle'), 'utf8');
  for (const needle of [
    "namespace 'app.aisleagent.shopping'",
    "applicationId 'app.aisleagent.shopping'",
    'compileSdk 36',
    'targetSdk 36',
    'minSdk 24',
    'minifyEnabled false',
    "com.google.android.gms:play-services-ads:25.6.0",
    "com.android.billingclient:billing:9.2.1",
    "com.google.android.ump:user-messaging-platform:4.0.0",
    "ca-app-pub-3940256099942544~3347511713",
    "ca-app-pub-3940256099942544/9214589741",
    "ca-app-pub-3940256099942544/1033173712",
    "ca-app-pub-3940256099942544/5354046379",
    "ca-app-pub-7997044317239968~3048649676",
    "ca-app-pub-7997044317239968/1896862871",
    "ca-app-pub-7997044317239968/4596187565",
    "ca-app-pub-7997044317239968/8480727722",
    "SHOPGUIDE_USE_TEST_ADS",
    "SHOPGUIDE_ADMOB_APP_ID",
    "SHOPGUIDE_ADMOB_BANNER_ID",
    "SHOPGUIDE_ADMOB_INTERSTITIAL_ID",
    "SHOPGUIDE_ADMOB_REWARDED_INTERSTITIAL_ID",
    "'ADMOB_BANNER_UNIT_ID'",
    "'INTERSTITIAL_AD_UNIT_ID'",
    "'REWARDED_INTERSTITIAL_AD_UNIT_ID'",
    "'AD_FREE_SUBSCRIPTION_PRODUCT_ID'",
    "'IS_TEST_ADS'",
    "versionCode",
    "proguard-rules.pro",
    "'recipe-access.js'",
  ]) {
    assert.ok(gradle.includes(needle), `Missing ${needle} in app/build.gradle`);
  }
  assert.ok(!gradle.includes('REMOVE_ADS_PRODUCT_ID'));
  assert.ok(!gradle.includes('remove_ads'));
  assert.match(gradle, /debug\s*\{[\s\S]*?IS_TEST_ADS[\s\S]*?'true'/);
});

test('MainActivity bridge matches every method called by aislemate-features.js and supports API 36 predictive back', async () => {
  const java = await readFile(
    path.join(root, 'shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java'),
    'utf8'
  );
  const js = await readFile(path.join(root, 'aislemate-features.js'), 'utf8');

  assert.ok(java.includes('package app.aisleagent.shopping;'));
  assert.ok(java.includes('OnBackInvokedCallback'));
  assert.ok(java.includes('adContainer.setPadding(0, 0, 0, 0);'));
  assert.ok(java.includes('Gravity.BOTTOM'));
  assert.ok(java.includes('Exit AisleAgent?'));

  const called = new Set([...js.matchAll(/nativeMon\.(\w+)\s*\(/g)].map((m) => m[1]));
  assert.ok(called.size >= 7, `Expected bridge calls in JS, found ${[...called].join(', ')}`);
  for (const method of called) {
    assert.match(
      java,
      new RegExp(`@JavascriptInterface\\s+public\\s+(?:String|boolean|void)\\s+${method}\\s*\\(`),
      `Missing @JavascriptInterface method ${method} in MainActivity.NativeMonetization`
    );
  }
});

test('MonetizationManager enforces Billing 9.2.1, Ads 25.6.0, collapsed banner, fail-closed consent, 1h expiry, and guards', async () => {
  const java = await readFile(
    path.join(root, 'shopguide-android/app/src/main/java/app/aisleagent/shopping/MonetizationManager.java'),
    'utf8'
  );

  assert.ok(java.includes('package app.aisleagent.shopping;'));
  assert.ok(java.includes('QueryProductDetailsResult'));
  assert.ok(java.includes('getProductDetailsList()'));
  assert.ok(java.includes('enableAutoServiceReconnection()'));
  assert.ok(java.includes('AdSize.BANNER'));
  assert.ok(!java.includes('getLargeAnchoredAdaptiveBannerAdSize'));
  assert.ok(!java.includes('getCurrentOrientationAnchoredAdaptiveBannerAdSize'));
  assert.ok(java.includes('setBannerBottomOffsetDp'));
  assert.ok(java.includes('!bannerLoaded'));
  assert.ok(java.includes('adContainer.setPadding(0, 0, 0, 0);'));
  assert.ok(java.includes('adContainer.setPadding(0, bannerPadV, 0, bannerPadV);'));
  assert.match(java, /return consentInfo != null && consentInfo\.canRequestAds\(\);/);
  assert.doesNotMatch(java, /consentInfo == null \|\| consentInfo\.canRequestAds/);
  assert.match(java, /INTERSTITIAL_EXPIRY_MS\s*=\s*60L \* 60L \* 1000L/);
  assert.match(java, /REWARDED_EXPIRY_MS\s*=\s*60L \* 60L \* 1000L/);
  assert.match(java, /INTERSTITIAL_COOLDOWN_MS\s*=\s*2L \* 60L \* 1000L/);
  assert.match(java, /REWARD_FREE_DURATION_MS\s*=\s*10L \* 60L \* 1000L/);
  assert.match(java, /INTERSTITIALS_ENABLED\s*=\s*false/);
  assert.match(java, /private volatile boolean fullScreenShowing\s*=\s*false;/);
  assert.match(java, /RewardedInterstitialAd\.load/);
  assert.match(java, /KEY_LAST_INTERSTITIAL_SHOWN_AT/);
  assert.match(java, /KEY_REWARD_FREE_UNTIL/);
  assert.match(java, /KEY_REWARDED_AD_EARNED/);
  assert.ok(java.includes('now < rewardFreeUntilMs'));
  assert.match(java, /Log\.e\(TAG, "Interstitial failed to show:/);
  assert.match(java, /Log\.e\(TAG, "Rewarded interstitial failed to show:/);
  assert.match(java, /pendingUserRestore/);

  for (const key of [
    'adFree', 'subscriptionActive', 'subscriptionAutoRenewing',
    'subscriptionPriceLabel', 'billingReady', 'subscriptionProductReady',
    'billingBusy', 'statusMessage',
    'privacyOptionsRequired', 'consentStatus', 'canRequestAds',
    'mobileAdsInitialized', 'isTestAds', 'bannerLoaded', 'bannerHeightDp', 'bannerError',
    'interstitialReady', 'interstitialError', 'rewardedReady', 'rewardedError',
    'fullScreenShowing', 'lastInterstitialShownAt', 'rewardFreeUntil', 'rewardedAdEarned', 'rewardEarnCount',
  ]) {
    assert.ok(java.includes(`obj.put("${key}"`), `Missing ${key} in getStateJson()`);
  }
  assert.ok(java.includes('boolean showRewardedAdForFeature()'));
  assert.ok(java.includes('purchaseAdFreeSubscription()'));
  assert.ok(java.includes('openManageSubscription()'));
  assert.ok(java.includes('resolveMonthlyBasePlanOffer'));
  assert.ok(java.includes('SUB_OFFLINE_GRACE_MS'));
  assert.ok(java.includes('7L * 24L * 60L * 60L * 1000L'));
  assert.ok(!java.includes('purchaseRemoveAds'));
  assert.ok(!java.includes('remove_ads'));
  assert.ok(!java.includes('£2.99'));
});

test('aislemate-features.js disables interstitials, gates Recipes on RecipeAccess (+10 min), keeps Support card, and locks Plan 5 dinners behind an ad', async () => {
  const js = await readFile(path.join(root, 'aislemate-features.js'), 'utf8');
  assert.ok(js.includes('const INTERSTITIALS_ENABLED = false;'));
  assert.ok(js.includes('window.RecipeAccess || null'));
  assert.ok(js.includes('RecipeAccessApi.ensureFirstOpen'));
  assert.ok(js.includes('RecipeAccessApi.status('));
  assert.ok(js.includes('if (nextTab === "recipes")'));
  assert.ok(js.includes('if (!monSt.adFree && !access.allowed)'));
  assert.ok(js.includes('showRewardOffer(false, "recipes");'));
  assert.ok(js.includes('function skipRewardOffer()'));
  assert.ok(js.includes('function goBackFromLockedRecipes()'));
  assert.ok(js.includes('awaitingRecipesRewardDismiss'));
  assert.ok(js.includes('function showDinnerPlanAdGate(onUnlock)'));
  assert.ok(js.includes('nativeMon.showRewardedAdForFeature()'));
  assert.ok(js.includes('awaitingDinnerPlanReward'));
  assert.ok(js.includes('id: "amSupportCard"'));
  assert.ok(js.includes('startSupportRewardAd'));
  assert.ok(js.includes('suppressNextTabAd = true;'));
  assert.ok(js.includes('rewardEarnCount: Number(parsed.rewardEarnCount) || 0'));
});

test('constant Support AisleAgent rewarded option in More/Settings', async () => {
  const js = await readFile(path.join(root, 'aislemate-features.js'), 'utf8');
  assert.ok(js.includes('id: "amSupportCard"'));
  assert.ok(js.includes('Support AisleAgent — watch a short ad'));
  assert.ok(js.includes('helping keep AisleAgent free'));
  assert.ok(js.includes('function ensureSupportCardVisible()'));
  assert.ok(js.includes('host.insertBefore(supportCard, adFreeDetails)'));
  assert.ok(js.includes('if (nextTab === "lists") ensureSupportCardVisible();'));
  assert.ok(js.includes('supportCard.hidden = false;'));
  // inserted immediately after creation, not only at end of More assembly
  assert.ok(js.indexOf('ensureSupportCardVisible();') < js.indexOf('// Assemble More tab'));
  assert.ok(js.includes('function startSupportRewardAd()'));
  assert.ok(js.includes('awaitingSupportReward'));
  assert.ok(js.includes("You're ad-free — thank you."));
  assert.ok(js.includes('supportBtn.hidden = true;'));
  assert.ok(js.includes("You're offline, so no ad can load"));
  assert.ok(js.includes("That ad didn't finish, so no time was added"));
  assert.ok(js.includes('ariaLabel: "Support AisleAgent by watching a short rewarded ad, adds 10 minutes of Recipes"'));
  assert.ok(js.includes('.am-support-card .am-support-btn{min-height:48px'));
  // Interstitials remain off; support is voluntary rewarded only.
  assert.ok(js.includes('const INTERSTITIALS_ENABLED = false;'));
  assert.ok(!js.includes('nativeMon.showInterstitialAd'));
});

test('Manifest, ProGuard, PhotoProvider, app.json, CI workflow, build script, and MONETIZATION.md are aligned to AisleAgent', async () => {
  const manifest = await readFile(path.join(root, 'shopguide-android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.ok(manifest.includes('android:label="AisleAgent"'));
  assert.ok(manifest.includes('android:authorities="app.aisleagent.shopping.photos"'));
  assert.ok(manifest.includes('android.permission.ACCESS_NETWORK_STATE'));
  assert.ok(manifest.includes('com.google.android.gms.permission.AD_ID'));
  assert.ok(manifest.includes('com.google.android.gms.ads.flag.OPTIMIZE_INITIALIZATION'));
  assert.ok(manifest.includes('com.google.android.gms.ads.flag.OPTIMIZE_AD_LOADING'));
  assert.ok(manifest.includes('orientation|screenSize|screenLayout|keyboardHidden'));
  for (const optionalFeature of [
    'android.hardware.camera',
    'android.hardware.camera.autofocus',
    'android.hardware.microphone',
    'android.hardware.location',
    'android.hardware.location.network',
    'android.hardware.location.gps',
    'android.hardware.touchscreen',
  ]) {
    assert.ok(
      manifest.includes(`<uses-feature android:name="${optionalFeature}" android:required="false" />`),
      `Missing optional uses-feature ${optionalFeature}`
    );
  }
  const { stat } = require('node:fs/promises');
  for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
    const iconStat = await stat(path.join(root, `shopguide-android/app/src/main/res/mipmap-${density}/ic_launcher.png`));
    assert.ok(iconStat.size > 0, `Expected non-empty mipmap-${density}/ic_launcher.png`);
  }

  const provider = await readFile(
    path.join(root, 'shopguide-android/app/src/main/java/app/aisleagent/shopping/PhotoProvider.java'),
    'utf8'
  );
  assert.ok(provider.includes('package app.aisleagent.shopping;'));
  assert.ok(provider.includes('AUTHORITY = "app.aisleagent.shopping.photos"'));

  const rules = await readFile(path.join(root, 'shopguide-android/app/proguard-rules.pro'), 'utf8');
  assert.ok(rules.includes('app.aisleagent.shopping.MainActivity$NativeMonetization'));
  assert.ok(rules.includes('app.aisleagent.shopping.MainActivity$NativeTts'));
  assert.ok(rules.includes('com.google.android.gms.ads.**'));
  assert.ok(rules.includes('com.google.android.ump.**'));
  assert.ok(rules.includes('com.android.billingclient.**'));
  assert.ok(rules.includes('androidx.room.RoomDatabase'));
  assert.ok(rules.includes('androidx.work.InputMerger'));

  const appJson = JSON.parse(await readFile(path.join(root, 'app.json'), 'utf8'));
  assert.equal(appJson.expo.name, 'AisleAgent');
  assert.equal(appJson.expo.android.package, 'app.aisleagent.shopping');
  assert.equal(appJson.expo.ios.bundleIdentifier, 'app.aisleagent.shopping');

  const sh = await readFile(path.join(root, 'build-apk.sh'), 'utf8');
  assert.ok(sh.includes('assembleRelease'));
  assert.ok(sh.includes('dist/AisleAgent.apk'));
  assert.ok(!sh.includes('bundleRelease'));
  assert.ok(!sh.includes('AisleAgent.aab'));

  const yml = await readFile(path.join(root, '.github/workflows/build-apk.yml'), 'utf8');
  assert.ok(yml.includes('Build signed AisleAgent APK'));
  assert.ok(yml.includes("gradle-version: '8.13'"));
  assert.ok(yml.includes('platforms;android-36'));
  assert.ok(yml.includes('dist/AisleAgent.apk'));
  assert.ok(!yml.includes('AisleAgent.aab'));
  assert.ok(yml.includes("app.aisleagent.shopping"));

  const aabYml = await readFile(path.join(root, '.github/workflows/build-aab.yml'), 'utf8');
  assert.ok(aabYml.includes("gradle-version: '8.13'"));
  assert.ok(aabYml.includes('dist/AisleAgent.aab'));

  const doc = await readFile(path.join(root, 'MONETIZATION.md'), 'utf8');
  assert.ok(doc.includes('£1.49'));
  assert.ok(doc.includes('ad_free_monthly'));
  assert.ok(!doc.includes('£0.99'));
  assert.ok(!doc.includes('£2.99'));
  assert.ok(!doc.includes('remove_ads'));
  assert.ok(!doc.includes('£5'));
  assert.ok(doc.includes('9.2.1'));
  assert.ok(doc.includes('25.6.0'));
  assert.ok(doc.includes('Rewarded Interstitial'));
  assert.ok(doc.includes('app.aisleagent.shopping'));
  assert.ok(doc.includes('dist/AisleAgent.apk'));
  assert.ok(!doc.includes('dist/AisleAgent.aab'));

  for (const rel of [
    'monetization-config.js',
    'aislemate-features.js',
    'MONETIZATION.md',
    'PLAY_STORE_CHECKLIST.md',
    'privacy-policy.html',
    'terms-of-service.html',
    'shopguide-android/app/build.gradle',
    'shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java',
    'shopguide-android/app/src/main/java/app/aisleagent/shopping/MonetizationManager.java',
  ]) {
    const content = await readFile(path.join(root, rel), 'utf8');
    assert.ok(!/\(no subscription\)/i.test(content), `Found stale "(no subscription)" copy in ${rel}`);
    assert.ok(!/2\.99/.test(content), `Found stale "2.99" reference in ${rel}`);
    assert.ok(!/£0\.99/.test(content), `Found stale "£0.99" reference in ${rel}`);
    assert.ok(!/remove_ads/i.test(content), `Found stale "remove_ads" reference in ${rel}`);
  }
  const features = await readFile(path.join(root, 'aislemate-features.js'), 'utf8');
  assert.match(features, /auto-renews each month.*until cancelled/i);
  assert.match(features, /Google Play.*Subscriptions/i);
  assert.match(features, /purchaseAdFreeSubscription/);
  assert.match(features, /openManageSubscription/);
  assert.ok(!features.includes('purchaseRemoveAds'));
  assert.ok(!features.includes('FALLBACK_PRICE_LABEL'));
  assert.match(features, /function startAdFreeSubscriptionFromOverlay\(/);
  assert.equal((features.match(/=> startAdFreeSubscriptionFromOverlay\(\{/g) || []).length, 2);
  assert.ok(features.includes('Auto-renews at ${subPriceText} until cancelled in Google Play.'));
  const terms = await readFile(path.join(root, 'terms-of-service.html'), 'utf8');
  assert.ok(terms.includes('ad_free_monthly'));
  const privacy = await readFile(path.join(root, 'privacy-policy.html'), 'utf8');
  assert.ok(privacy.includes('ad_free_monthly'));
});

test('sw.js never caches Google Ads, DoubleClick, or UMP consent hosts', async () => {
  const sw = await readFile(path.join(root, 'sw.js'), 'utf8');
  const fnMatch = sw.match(/const NEVER_CACHE_HOST_SUFFIXES = \[[\s\S]*?\n\];\s*\nfunction isNeverCacheHost[\s\S]*?\n\}/);
  assert.ok(fnMatch, 'Expected isNeverCacheHost helper in sw.js');
  const isNeverCacheHost = new Function(`${fnMatch[0]}; return isNeverCacheHost;`)();

  for (const host of [
    'googleads.g.doubleclick.net',
    'pagead2.googlesyndication.com',
    'tpc.googlesyndication.com',
    'www.googleadservices.com',
    'adservice.google.com',
    'fundingchoicesmessages.google.com',
    'firebaseinstallations.googleapis.com',
    'www.gstatic.com',
  ]) {
    assert.equal(isNeverCacheHost(host), true, `Expected ${host} to be excluded from SW cache`);
  }
  assert.equal(isNeverCacheHost('storage.googleapis.com'), false);
  assert.equal(isNeverCacheHost('world.openfoodfacts.org'), false);
});
