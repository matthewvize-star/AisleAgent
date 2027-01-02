const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

test('each dinner planner launch requires a fresh unlock unless ad-free', async () => {
  const js = await readFile(path.join(root, 'aislemate-features.js'), 'utf8');
  const start = js.indexOf('  const planWeekBtn = document.getElementById("planWeek");');
  const end = js.indexOf('  function serveOneTeaSuggestion(', start);
  assert.ok(start >= 0 && end > start);
  let opens = 0;
  let gates = 0;
  let unlock;
  let adFree = false;
  const button = { onclick() { opens++; } };
  vm.runInNewContext(js.slice(start, end), {
    document: { getElementById: () => button },
    readMonState: () => ({ adFree }),
    showDinnerPlanAdGate: (callback) => { gates++; unlock = callback; },
  });

  button.onclick();
  assert.equal(gates, 1);
  assert.equal(opens, 0);
  unlock();
  assert.equal(opens, 1);
  button.onclick();
  assert.equal(gates, 2);
  assert.equal(opens, 1);
  unlock();
  assert.equal(opens, 2);
  adFree = true;
  button.onclick();
  assert.equal(opens, 3);
  assert.equal(gates, 2);
});

test('monetization-config.js matches spec pacing and ad unit IDs', async () => {
  const src = await readFile(path.join(root, 'monetization-config.js'), 'utf8');
  const ctx = { window: {} };
  new Function('window', src)(ctx.window);
  const cfg = ctx.window.AisleMateMonetizationConfig;

  assert.equal(cfg.interstitialsEnabled, true);
  assert.equal(cfg.recipesInterstitialEnabled, true);
  assert.equal(cfg.deleteInterstitialEnabled, true);
  assert.equal(cfg.recipesFreeMs, 5 * 60 * 1000);
  assert.equal(cfg.interstitialCooldownMs, 5 * 60 * 1000);
  assert.equal(cfg.rewardIntervalMs, 5 * 60 * 1000);
  assert.equal(cfg.rewardFreeDurationMs, 5 * 60 * 1000);
  assert.equal(cfg.rewardIntroSeconds, 5);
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
  assert.match(java, /INTERSTITIALS_ENABLED\s*=\s*true;/);
  assert.match(java, /INTERSTITIAL_EXPIRY_MS\s*=\s*60L \* 60L \* 1000L/);
  assert.match(java, /REWARDED_EXPIRY_MS\s*=\s*60L \* 60L \* 1000L/);
  assert.match(java, /INTERSTITIAL_COOLDOWN_MS\s*=\s*5L \* 60L \* 1000L/);
  assert.match(java, /REWARD_FREE_DURATION_MS\s*=\s*5L \* 60L \* 1000L/);
  assert.match(java, /private volatile boolean fullScreenShowing\s*=\s*false;/);
  assert.match(java, /RewardedInterstitialAd\.load/);
  assert.match(java, /KEY_LAST_INTERSTITIAL_SHOWN_AT/);
  assert.match(java, /KEY_REWARD_FREE_UNTIL/);
  assert.match(java, /KEY_REWARDED_AD_EARNED/);
  // JS RecipeAccess owns the foreground window — native showInterstitialAd must not block on wall-clock rewardFreeUntilMs.
  assert.ok(!java.includes('now < rewardFreeUntilMs'));
  assert.ok(java.includes('void prepareInterstitialAd()'));
  assert.ok(java.includes('void prepareRewardedAd()'));
  assert.ok(java.includes('clearFullScreenAds()'));
  assert.match(java, /Log\.e\(TAG, "Interstitial failed to show:/);
  assert.match(java, /Log\.e\(TAG, "Rewarded interstitial failed to show:/);
  assert.match(java, /pendingUserRestore/);

  for (const key of [
    'adFree', 'subscriptionActive', 'subscriptionAutoRenewing',
    'subscriptionPriceLabel', 'billingReady', 'subscriptionProductReady',
    'billingBusy', 'statusMessage',
    'privacyOptionsRequired', 'consentStatus', 'canRequestAds',
    'mobileAdsInitialized', 'isTestAds', 'bannerLoaded', 'bannerHeightDp', 'bannerError',
    'interstitialReady', 'interstitialLoading', 'interstitialError',
    'rewardedReady', 'rewardedLoading', 'rewardedError',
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

test('aislemate-features.js uses open Recipes 5-min window, warn-on-leave, Support card first, single Rate entry, and neutral copy', async () => {
  const js = await readFile(path.join(root, 'aislemate-features.js'), 'utf8');
  const cjs = await readFile(path.join(root, 'c.js'), 'utf8');
  assert.ok(js.includes('window.RecipeAccess'));
  assert.ok(js.includes('recipesInterstitialEnabled: RECIPES_INTERSTITIAL_ENABLED'));
  assert.ok(js.includes('window._amBeforeTabLeave ='));
  assert.ok(js.includes('function openRecipeLeaveWarning('));
  assert.ok(js.includes('Leave Recipes'));
  assert.ok(js.includes('Stay browsing'));
  assert.ok(js.includes('Your list is ready. A short ad follows before going to ${destLabel}.'));
  assert.ok(js.includes('Watch a short ad for 5 more ad-free minutes in Recipes.'));
  assert.ok(!js.includes('No thanks, carry on'));
  assert.ok(js.includes('pendingEnterRecipesAfterReward'));
  assert.ok(js.includes('skipRewardOffer()'));
  assert.ok(js.includes('goBackFromLockedRecipes()'));
  assert.ok(js.includes('function willShowExitAdNow('));
  assert.ok(js.includes('id: "amRecipesTabTimer"'));
  assert.ok(js.includes("recipesTabBtn.append(recipesTabTimerEl)"));
  assert.ok(!js.includes('className: "am-recipe-access-chip"'));
  assert.ok(js.includes('nextState && nextState.remainingMs === 0 && nextState.bankedMs === 0'));
  assert.ok(js.includes('showWebInterstitialPreview(() => completePendingLeave(target))'));
  assert.ok(js.includes('RECIPE_SAVE_INTERVAL_MS = 10000'));
  assert.ok(js.includes('amFirstRecipeAddDialog'));
  assert.ok(js.includes("First one's on us — ingredients added to your list — no ad this time."));
  assert.ok(js.includes('function preloadRewardedAd('));
  assert.ok(js.includes('function preloadInterstitialAd('));
  assert.ok(js.includes('function showDinnerPlanAdGate(onUnlock)'));
  assert.ok(js.includes('nativeMon.showRewardedAdForFeature()'));
  assert.ok(js.includes('awaitingDinnerPlanReward'));
  assert.ok(js.includes('rewardEarnCount: Number(parsed.rewardEarnCount) || 0'));
  assert.ok(js.includes('rewardedLoading: Boolean(parsed.rewardedLoading)'));
  assert.ok(js.includes('interstitialLoading: Boolean(parsed.interstitialLoading)'));
  assert.ok(js.includes('id: "amSupportCard"'));
  assert.ok(js.includes('context: "more_support"'));
  assert.ok(js.includes('Watch a short ad for 5 more ad-free minutes in Recipes'));
  assert.ok(!/support us|helping keep AisleAgent free/i.test(js));
  assert.equal((js.match(/Rate on Play Store/g) || []).length, 1);
  assert.ok(!cjs.includes('Rate on Play Store'));
  const syncJs = await readFile(path.join(root, 'household-sync.js'), 'utf8');
  assert.ok(syncJs.includes("supportEl.after(card)"));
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
  assert.ok(yml.includes('GOOGLE_SERVICES_JSON_BASE64'));
  assert.ok(yml.includes('shopguide-android/app/google-services.json'));
  assert.ok(!yml.includes('AisleAgent.aab'));
  assert.ok(yml.includes("app.aisleagent.shopping"));

  const aabYml = await readFile(path.join(root, '.github/workflows/build-aab.yml'), 'utf8');
  assert.ok(aabYml.includes("gradle-version: '8.13'"));
  assert.ok(aabYml.includes('dist/AisleAgent.aab'));
  assert.ok(aabYml.includes('GOOGLE_SERVICES_JSON_BASE64'));
  assert.ok(aabYml.includes('shopguide-android/app/google-services.json'));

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
  assert.equal((features.match(/=> startAdFreeSubscriptionFromOverlay\(\{/g) || []).length, 3);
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

test('delete interstitial triggers after list/recipe deletion with cooldown, ad-free bypass, and without altering Recipes debt', async () => {
  const js = await readFile(path.join(root, 'aislemate-features.js'), 'utf8');
  const cjs = await readFile(path.join(root, 'c.js'), 'utf8');

  assert.ok(js.includes('DELETE_INTERSTITIAL_ENABLED'));
  assert.ok(js.includes('!(RECIPES_INTERSTITIAL_ENABLED || DELETE_INTERSTITIAL_ENABLED)'));
  assert.ok(js.includes('window._amPreloadDeleteInterstitial?.()'));
  assert.ok(js.includes('window._amTriggerDeleteInterstitial?.("list")'));
  assert.ok(cjs.includes('window._amPreloadDeleteInterstitial?.()'));
  assert.ok(cjs.includes('window._amTriggerDeleteInterstitial?.("recipe")'));

  const start = js.indexOf('  function triggerDeleteInterstitial(');
  const end = js.indexOf('  function showWebInterstitialPreview(', start);
  assert.ok(start >= 0 && end > start);
  const fnSrc = js.slice(start, end);
  assert.ok(!fnSrc.includes('recordInterstitialShown'), 'Delete interstitial must not forgive Recipes debt or bank free minutes');
  assert.ok(fnSrc.includes('recordFullScreenAd'), 'Delete interstitial must share the full-screen ad gap');

  const runScenario = (overrides = {}) => {
    let now = 10_000_000;
    let shownNative = 0;
    let preloaded = 0;
    let webShown = null;
    let savedTimers = 0;
    let fullScreenRecorded = 0;
    const state = {
      adFree: false,
      fullScreenShowing: false,
      native: false,
      lastInterstitialShownAt: 0,
      ...overrides.st,
    };
    const recipeAccessState = {
      lastFullScreenAdAt: 0,
      lastInterstitialAt: 0,
      ...overrides.recipeAccessState,
    };
    const monTimers = { lastInterstitialAt: 0, ...overrides.monTimers };
    const ctx = {
      DELETE_INTERSTITIAL_ENABLED: overrides.enabled !== false,
      INTERSTITIAL_COOLDOWN_MS: 5 * 60 * 1000,
      readMonState: () => state,
      Date: { now: () => now },
      document: { hidden: Boolean(overrides.hidden) },
      navigator: { onLine: overrides.online !== false },
      hasOpenBlockingDialog: () => Boolean(overrides.blockingDialog),
      recipeAccessApi: {
        FULLSCREEN_GAP_MS: 5 * 60 * 1000,
        recordFullScreenAd: (s, t) => { fullScreenRecorded++; return { ...s, lastFullScreenAdAt: t }; },
      },
      recipeAccessState,
      effectiveLastInterstitialAt: (s) => Math.max(monTimers.lastInterstitialAt || 0, s.lastInterstitialShownAt || 0),
      nativeMon: overrides.nativeMon || { showInterstitialAd: () => { shownNative++; return overrides.nativeStart !== false; } },
      monTimers,
      saveMonTimers: () => { savedTimers++; },
      saveRecipeAccessState: (next) => Object.assign(recipeAccessState, next),
      preloadInterstitialAd: () => { preloaded++; },
      showWebInterstitialPreview: (_cb, opts) => { webShown = opts?.description || ''; },
    };
    const res = vm.runInNewContext(`${fnSrc}; triggerDeleteInterstitial(${JSON.stringify(overrides.kind || 'list')});`, ctx);
    return { res, shownNative, preloaded, webShown, savedTimers, fullScreenRecorded, monTimers, recipeAccessState };
  };

  assert.equal(runScenario({ enabled: false }).res, false);
  assert.equal(runScenario({ st: { adFree: true } }).res, false);
  assert.equal(runScenario({ st: { fullScreenShowing: true } }).res, false);
  assert.equal(runScenario({ hidden: true }).res, false);
  assert.equal(runScenario({ online: false }).res, false);
  assert.equal(runScenario({ blockingDialog: true }).res, false);

  // Blocked by recent full-screen ad within 5 minutes
  assert.equal(runScenario({ recipeAccessState: { lastFullScreenAdAt: 10_000_000 - 60_000 } }).res, false);
  // Blocked by recent interstitial within 5 minutes
  assert.equal(runScenario({ monTimers: { lastInterstitialAt: 10_000_000 - 60_000 } }).res, false);

  // Allowed on web after cooldown
  const webOk = runScenario({ kind: 'recipe', monTimers: { lastInterstitialAt: 10_000_000 - 6 * 60_000 } });
  assert.equal(webOk.res, true);
  assert.match(webOk.webShown, /saved recipe/);
  assert.equal(webOk.fullScreenRecorded, 1);
  assert.equal(webOk.savedTimers, 1);

  // Allowed on native when ready; updates timestamps
  const nativeOk = runScenario({ kind: 'list', st: { native: true }, nativeStart: true });
  assert.equal(nativeOk.res, true);
  assert.equal(nativeOk.shownNative, 1);
  assert.equal(nativeOk.fullScreenRecorded, 1);
  assert.equal(nativeOk.savedTimers, 1);

  // Native unavailable preloads and does not consume cooldown
  const nativeMiss = runScenario({ kind: 'list', st: { native: true }, nativeStart: false });
  assert.equal(nativeMiss.res, false);
  assert.equal(nativeMiss.preloaded, 1);
  assert.equal(nativeMiss.fullScreenRecorded, 0);
  assert.equal(nativeMiss.savedTimers, 0);
});

