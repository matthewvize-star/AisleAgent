// Single config file for AisleAgent ads and the £1.49/month ad-free subscription.
// All values here are public client identifiers — never put private API keys here.
// Leave adsenseClientId / adsenseSlotId empty until Google approves your live domain.
window.AisleMateMonetizationConfig = {
  // Show discreet banner ads on every view except "tour" (Shop aisle walk).
  quietTabs: ["list", "recipes", "lists"],

  // Recipes never locks. Users get a 5-minute foreground ad-free window; when it expires,
  // leaving Recipes via a deliberate tab tap shows a warning before one interstitial ad
  // (5-min interstitial & full-screen gap, 20s hop grace, once-per-expiry).
  // Deleting a list or saved recipe can also show one interstitial (same 5-min gap & ad-free bypass).
  // Shop, List, Add, Scanner, end-of-shop, open, exit, and Back never trigger ads.
  interstitialsEnabled: true,
  recipesInterstitialEnabled: true,        // Kill switch: false stops Recipes-exit interstitial
  deleteInterstitialEnabled: true,         // Kill switch: false stops post-delete interstitial
  recipesFreeMs: 5 * 60 * 1000,            // 5-minute foreground ad-free Recipes window
  interstitialCooldownMs: 5 * 60 * 1000,   // Minimum 5 minutes between interstitials
  rewardIntervalMs: 5 * 60 * 1000,         // Legacy setting (kept for compatibility)
  rewardFreeDurationMs: 5 * 60 * 1000,     // 5-minute ad-free Recipes window per rewarded ad
  rewardIntroSeconds: 5,                   // Legacy setting (kept for compatibility)

  // Label shown on the subtle test preview bar when running outside Google Play / before live AdSense IDs are set.
  showWebPreviewBanner: true,

  // Web Google AdSense (only activates on a live public HTTPS domain when both IDs are set).
  // Example: adsenseClientId: "ca-pub-1234567890123456", adsenseSlotId: "1234567890"
  adsenseClientId: "",
  adsenseSlotId: "",

  // Optional future web checkout URL (e.g. Stripe Payment Link) for buying ad-free on the web.
  // Leave empty until you set up web checkout; on Android the app uses Google Play Billing automatically.
  webCheckoutUrl: "",

  // Monthly auto-renewing ad-free subscription (Play Console subscription ID & base plan ID).
  // On Android, Google Play returns the buyer's exact localized price.
  adFreeSubscriptionProductId: "ad_free_monthly",
  adFreeSubscriptionBasePlanId: "monthly",
  adFreeSubscriptionPriceLabel: "£1.49",

  // Public Privacy Policy & Terms of Service URLs (GitHub Pages).
  privacyPolicyUrl: "https://matthewvize-star.github.io/AisleAgent/privacy-policy.html",
  termsOfServiceUrl: "https://matthewvize-star.github.io/AisleAgent/terms-of-service.html",

  // Production AdMob unit IDs (Android native BuildConfig is authoritative; debug builds force Google test IDs).
  admobBannerUnitId: "ca-app-pub-7997044317239968/1896862871",
  admobInterstitialUnitId: "ca-app-pub-7997044317239968/4596187565",
  admobRewardedInterstitialUnitId: "ca-app-pub-7997044317239968/8480727722",
};
