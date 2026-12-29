// Single config file for AisleAgent ads and the £1.49/month ad-free subscription.
// All values here are public client identifiers — never put private API keys here.
// Leave adsenseClientId / adsenseSlotId empty until Google approves your live domain.
window.AisleMateMonetizationConfig = {
  // Show discreet banner ads on every view except "tour" (Shop aisle walk).
  quietTabs: ["list", "recipes", "lists"],

  // Full-screen pacing: on Recipes or More/Settings, show rewarded interstitial until the
  // 15-minute tab window is active (Recipes returns you to your previous tab if skipped;
  // More stays accessible). While active, normal interstitials run with a 2-minute cooldown.
  // "Plan 5 dinners for me" is always locked behind a watch-to-unlock ad (no timer).
  interstitialCooldownMs: 2 * 60 * 1000,   // Minimum 2 minutes between normal interstitials
  rewardIntervalMs: 15 * 60 * 1000,        // Legacy setting (kept for compatibility)
  rewardFreeDurationMs: 15 * 60 * 1000,    // 15-minute Recipes/More tab unlock window
  rewardIntroSeconds: 5,                   // Skippable 5-second intro before rewarded interstitial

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
