// Single config file for AisleAgent ads and the £2.99 one-time ad-free upgrade.
// All values here are public client identifiers — never put private API keys here.
// Leave adsenseClientId / adsenseSlotId empty until Google approves your live domain.
window.AisleMateMonetizationConfig = {
  // Show discreet banner ads on every view except "tour" (Shop aisle walk).
  quietTabs: ["list", "recipes", "lists"],

  // Full-screen pacing: on Recipes or More/Settings, show rewarded interstitial until earned,
  // then show the normal interstitial on every Recipes or More/Settings tap.
  interstitialCooldownMs: 0,               // Show normal interstitial every time after reward is earned
  rewardIntervalMs: 15 * 60 * 1000,        // Legacy setting (kept for compatibility)
  rewardFreeDurationMs: 15 * 60 * 1000,    // Legacy setting (no longer blocks normal interstitials)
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

  // Displayed fallback price (on Android, Google Play returns the buyer's exact localized price).
  adFreePriceLabel: "£2.99",

  // Must match the one-time in-app product ID configured in Google Play Console.
  removeAdsProductId: "remove_ads",

  // Production AdMob unit IDs (Android native BuildConfig is authoritative; debug builds force Google test IDs).
  admobBannerUnitId: "ca-app-pub-7997044317239968/1896862871",
  admobInterstitialUnitId: "ca-app-pub-7997044317239968/4596187565",
  admobRewardedInterstitialUnitId: "ca-app-pub-7997044317239968/8480727722",
};
