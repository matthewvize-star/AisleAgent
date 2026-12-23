// Single config file for AisleMate ads and the £5 one-time ad-free upgrade.
// All values here are public client identifiers — never put private API keys here.
// Leave adsenseClientId / adsenseSlotId empty until Google approves your live domain.
window.AisleMateMonetizationConfig = {
  // Show discreet banner ads ONLY on quieter tabs (never on "tour" / Shop aisle walk).
  quietTabs: ["list", "recipes", "lists"],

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

  // AdMob Rewarded Interstitial Ad Unit ID (the Android build reads its own copy in app/build.gradle).
  admobRewardedUnitId: "ca-app-pub-7997044317239968/8480727722",
};
