package app.aisleagent.shopping;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryProductDetailsResult;
import com.android.billingclient.api.QueryPurchasesParams;
import com.android.billingclient.api.UnfetchedProduct;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAd;
import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import org.json.JSONObject;

import java.util.Collections;
import java.util.List;

/**
 * Coordinates Google UMP UK/GDPR consent, compact 50dp AdMob banner positioned above the
 * bottom navigation bar (on List, Recipes, More — never on Shop/tour), AdMob rewarded
 * interstitial ads (for 5 more ad-free minutes in Recipes and Plan 5 dinners),
 * respectful 5-min native backstop cooldown interstitials on Recipes exit, and Google Play Billing monthly subscription.
 */
final class MonetizationManager implements PurchasesUpdatedListener {
    static final String TAG = "AisleAgentAds";
    private static final String PREFS_NAME = "aislemate_monetization";
    private static final String KEY_SUB_ACTIVE_CACHE = "sub_active_cache";
    private static final String KEY_SUB_AUTO_RENEWING_CACHE = "sub_auto_renewing_cache";
    private static final String KEY_SUB_VERIFIED_AT_MS = "sub_verified_at_ms";
    private static final String KEY_LAST_INTERSTITIAL_SHOWN_AT = "last_interstitial_shown_at";
    private static final String KEY_REWARD_FREE_UNTIL = "reward_free_until";
    private static final String KEY_REWARDED_AD_EARNED = "rewarded_ad_earned";

    static final boolean INTERSTITIALS_ENABLED = true;
    static final long INTERSTITIAL_EXPIRY_MS = 60L * 60L * 1000L;
    static final long REWARDED_EXPIRY_MS = 60L * 60L * 1000L;
    static final long INTERSTITIAL_COOLDOWN_MS = 5L * 60L * 1000L;
    static final long REWARD_FREE_DURATION_MS = 5L * 60L * 1000L;
    static final long SUB_OFFLINE_GRACE_MS = 7L * 24L * 60L * 60L * 1000L;
    static final String SUB_BASE_PLAN_ID = "monthly";
    private static final long BANNER_RETRY_BACKOFF_MS = 30L * 1000L;
    private static final long AD_LOAD_WATCHDOG_MS = 30L * 1000L;
    private static final long[] AD_RETRY_BACKOFF_MS = {5_000L, 15_000L, 30_000L, 60_000L};
    private static final String DEFAULT_SUB_PRICE_LABEL = "£1.49";

    interface Listener {
        void onStateChanged();
    }

    private final Activity activity;
    private final Context appContext;
    private final FrameLayout adContainer;
    private final Listener listener;
    private final SharedPreferences prefs;
    private final int bannerPadV;

    // Lifecycle guards
    private volatile boolean destroyed = false;
    private volatile boolean activityResumed = false;

    // UMP consent & MobileAds init state
    private ConsentInformation consentInfo;
    private volatile boolean consentUpdateInFlight = false;
    private volatile boolean consentUpdateFailed = false;
    private volatile String consentStatus = "unknown";
    private volatile boolean privacyOptionsRequired = false;
    private volatile boolean mobileAdsInitializing = false;
    private volatile boolean mobileAdsInitialized = false;

    // Banner state (main-thread confined except volatile snapshots read by getStateJson)
    private AdView adView;
    private int currentBannerWidthDp = 0;
    private volatile int bannerBottomOffsetDp = 0;
    private volatile boolean bannerAllowed = false;
    private volatile boolean bannerLoading = false;
    private volatile boolean bannerLoaded = false;
    private volatile long lastBannerFailAtMs = 0L;
    private volatile String bannerError = "";

    // Main-thread handler for load watchdogs and retry backoff
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    // Interstitial state
    private InterstitialAd interstitialAd;
    private volatile boolean interstitialLoading = false;
    private volatile boolean interstitialReady = false;
    private volatile long interstitialLoadedAtMs = 0L;
    private volatile long lastInterstitialShownAtMs = 0L;
    private volatile String interstitialError = "";
    private int interstitialLoadGen = 0;
    private int interstitialRetryAttempt = 0;
    private Runnable interstitialWatchdog;
    private Runnable interstitialRetryRunnable;

    // Rewarded interstitial state
    private RewardedInterstitialAd rewardedAd;
    private volatile boolean rewardedLoading = false;
    private volatile boolean rewardedReady = false;
    private volatile long rewardedLoadedAtMs = 0L;
    private volatile long rewardFreeUntilMs = 0L;
    private volatile boolean rewardedAdEarned = false;
    private volatile int rewardEarnCount = 0;
    private volatile String rewardedError = "";
    private int rewardedLoadGen = 0;
    private int rewardedRetryAttempt = 0;
    private Runnable rewardedWatchdog;
    private Runnable rewardedRetryRunnable;

    // Shared guard so two full-screen formats can never overlap
    private volatile boolean fullScreenShowing = false;

    // Billing state (monthly subscription only)
    private BillingClient billingClient;
    private ProductDetails subscriptionDetails;
    private ProductDetails.SubscriptionOfferDetails selectedSubOffer;
    private volatile boolean pendingUserRestore = false;
    private volatile boolean subscriptionActive = false;
    private volatile boolean subscriptionAutoRenewing = false;
    private volatile long subscriptionVerifiedAtMs = 0L;
    private volatile boolean adFree = false;
    private volatile boolean billingReady = false;
    private volatile boolean billingBusy = false;
    private volatile String subscriptionPriceLabel = DEFAULT_SUB_PRICE_LABEL;
    private volatile String statusMessage = "";
    private volatile String billingIssue = "";

    MonetizationManager(Activity activity, FrameLayout adContainer, Listener listener) {
        this.activity = activity;
        this.appContext = activity.getApplicationContext();
        this.adContainer = adContainer;
        this.listener = listener;
        this.prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        this.bannerPadV = Math.round(activity.getResources().getDisplayMetrics().density * 2f);
        boolean cachedSubActive = prefs.getBoolean(KEY_SUB_ACTIVE_CACHE, false);
        long cachedSubVerifiedAt = prefs.getLong(KEY_SUB_VERIFIED_AT_MS, 0L);
        long now = System.currentTimeMillis();
        boolean subCacheValid = cachedSubActive
            && cachedSubVerifiedAt > 0L
            && now >= cachedSubVerifiedAt
            && (now - cachedSubVerifiedAt) <= SUB_OFFLINE_GRACE_MS;
        this.subscriptionActive = subCacheValid;
        this.subscriptionAutoRenewing = subCacheValid && prefs.getBoolean(KEY_SUB_AUTO_RENEWING_CACHE, false);
        this.subscriptionVerifiedAtMs = cachedSubVerifiedAt;
        this.adFree = this.subscriptionActive;
        this.lastInterstitialShownAtMs = prefs.getLong(KEY_LAST_INTERSTITIAL_SHOWN_AT, 0L);
        this.rewardFreeUntilMs = prefs.getLong(KEY_REWARD_FREE_UNTIL, 0L);
        this.rewardedAdEarned = prefs.getBoolean(KEY_REWARDED_AD_EARNED, false);
        Log.i(TAG, "init testAds=" + BuildConfig.IS_TEST_ADS
            + " subCacheValid=" + subCacheValid
            + " adFree=" + adFree
            + " rewardedAdEarned=" + rewardedAdEarned
            + " lastInterstitialShownAt=" + lastInterstitialShownAtMs
            + " rewardFreeUntil=" + rewardFreeUntilMs);
    }

    void start() {
        setupBilling();
        if (!adFree) {
            requestConsentAndInitAds();
        } else {
            Log.d(TAG, "start: cached adFree=true; skipping consent/ads until Play confirms");
        }
        syncBannerVisibility();
    }

    void setBannerVisible(boolean allowed) {
        runOnUi(() -> {
            bannerAllowed = allowed;
            if (bannerAllowed && !adFree && canShowAds()) {
                initMobileAdsOnce();
                ensureAdViewLoaded(false);
            }
            syncBannerVisibility();
        });
    }

    void setBannerBottomOffsetDp(int offsetDp) {
        final int clamped = Math.max(0, offsetDp);
        runOnUi(() -> {
            if (bannerBottomOffsetDp == clamped) return;
            bannerBottomOffsetDp = clamped;
            applyBannerBottomMargin();
        });
    }

    void retryAdInit() {
        runOnUi(() -> {
            if (adFree) return;
            if (consentInfo == null || consentUpdateFailed) {
                requestConsentAndInitAds();
            } else if (!mobileAdsInitialized) {
                initMobileAdsOnce();
            } else {
                if (bannerAllowed && !bannerLoaded && !bannerLoading) {
                    ensureAdViewLoaded(true);
                }
                if (!hasFreshRewarded()) {
                    prepareRewardedAd();
                }
            }
            syncBannerVisibility();
            notifyListener();
        });
    }

    void prepareRewardedAd() {
        runOnUi(() -> {
            if (adFree || destroyed) return;
            cancelRewardedRetry();
            rewardedRetryAttempt = 0;
            if (consentInfo == null || consentUpdateFailed) {
                requestConsentAndInitAds();
                scheduleRewardedRetry("consent_not_ready");
                return;
            }
            if (!canShowAds()) {
                scheduleRewardedRetry("consent_pending");
                return;
            }
            if (!mobileAdsInitialized) {
                initMobileAdsOnce();
                scheduleRewardedRetry("sdk_initializing");
                return;
            }
            loadRewardedInterstitialAd();
        });
    }

    void prepareInterstitialAd() {
        runOnUi(() -> {
            if (adFree || destroyed || !INTERSTITIALS_ENABLED) return;
            cancelInterstitialRetry();
            interstitialRetryAttempt = 0;
            if (consentInfo == null || consentUpdateFailed) {
                requestConsentAndInitAds();
                scheduleInterstitialRetry("consent_not_ready");
                return;
            }
            if (!canShowAds()) {
                scheduleInterstitialRetry("consent_pending");
                return;
            }
            if (!mobileAdsInitialized) {
                initMobileAdsOnce();
                scheduleInterstitialRetry("sdk_initializing");
                return;
            }
            loadInterstitialAd();
        });
    }

    /**
     * Attempts to show a loaded, non-expired interstitial ad.
     * Safe to invoke from the WebView JavaBridge thread; returns synchronously
     * whether a show attempt was dispatched on the UI thread.
     */
    boolean showInterstitialAd() {
        final long now = System.currentTimeMillis();
        if (destroyed || adFree || !INTERSTITIALS_ENABLED) return false;
        if (!canShowAds() || !mobileAdsInitialized) {
            Log.d(TAG, "showInterstitialAd skipped: consent/init not ready");
            return false;
        }
        if (fullScreenShowing) {
            Log.d(TAG, "showInterstitialAd skipped: another full-screen ad is showing");
            return false;
        }
        if (INTERSTITIAL_COOLDOWN_MS > 0L
            && lastInterstitialShownAtMs > 0L
            && (now - lastInterstitialShownAtMs) < INTERSTITIAL_COOLDOWN_MS) {
            Log.d(TAG, "showInterstitialAd skipped: cooldown active (" + ((now - lastInterstitialShownAtMs) / 1000L) + "s)");
            return false;
        }
        if (!hasFreshInterstitial()) {
            Log.d(TAG, "showInterstitialAd skipped: no fresh ad loaded");
            runOnUi(() -> {
                if (interstitialAd != null && isInterstitialExpired(System.currentTimeMillis())) {
                    Log.i(TAG, "Clearing expired interstitial (>1h)");
                    interstitialAd = null;
                    interstitialReady = false;
                    interstitialLoadedAtMs = 0L;
                    notifyListener();
                }
            });
            return false;
        }
        runOnUi(() -> {
            if (!isActivityUsable() || !activityResumed || adFree || !INTERSTITIALS_ENABLED || !canShowAds() || fullScreenShowing) {
                Log.d(TAG, "showInterstitialAd aborted on UI thread (lifecycle/guard)");
                return;
            }
            long uiNow = System.currentTimeMillis();
            if (INTERSTITIAL_COOLDOWN_MS > 0L
                && lastInterstitialShownAtMs > 0L
                && (uiNow - lastInterstitialShownAtMs) < INTERSTITIAL_COOLDOWN_MS) {
                return;
            }
            if (interstitialAd == null || isInterstitialExpired(uiNow)) {
                if (interstitialAd != null) {
                    Log.i(TAG, "Clearing expired interstitial (>1h) before show");
                }
                interstitialAd = null;
                interstitialReady = false;
                interstitialLoadedAtMs = 0L;
                notifyListener();
                loadInterstitialAd();
                return;
            }
            final InterstitialAd ad = interstitialAd;
            interstitialAd = null;
            interstitialReady = false;
            interstitialLoadedAtMs = 0L;
            fullScreenShowing = true;
            syncBannerVisibility();
            notifyListener();

            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdShowedFullScreenContent() {
                    runOnUi(() -> {
                        lastInterstitialShownAtMs = System.currentTimeMillis();
                        prefs.edit().putLong(KEY_LAST_INTERSTITIAL_SHOWN_AT, lastInterstitialShownAtMs).apply();
                        interstitialError = "";
                        Log.i(TAG, "Interstitial showed (5 min cooldown started)");
                        notifyListener();
                    });
                }

                @Override
                public void onAdImpression() {
                    Log.i(TAG, "Interstitial impression recorded");
                }

                @Override
                public void onAdDismissedFullScreenContent() {
                    runOnUi(() -> {
                        Log.i(TAG, "Interstitial dismissed");
                        fullScreenShowing = false;
                        syncBannerVisibility();
                        notifyListener();
                    });
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                    final String msg = formatAdError(adError);
                    Log.e(TAG, "Interstitial failed to show: " + msg);
                    runOnUi(() -> {
                        interstitialError = msg;
                        fullScreenShowing = false;
                        syncBannerVisibility();
                        notifyListener();
                    });
                }
            });

            try {
                ad.show(activity);
            } catch (Exception e) {
                final String msg = "exception=" + e.getClass().getSimpleName() + " msg=" + e.getMessage();
                Log.e(TAG, "Interstitial show() threw: " + msg);
                interstitialError = msg;
                fullScreenShowing = false;
                syncBannerVisibility();
                notifyListener();
            }
        });
        return true;
    }

    /**
     * Attempts to show a loaded, non-expired rewarded interstitial ad that grants
     * a 5-minute ad-free Recipes window.
     */
    boolean showRewardedAd() {
        return showRewardedAdInternal(true);
    }

    /**
     * Attempts to show a loaded, non-expired rewarded interstitial ad for a single
     * feature unlock (e.g. Plan 5 dinners) without altering the 5-minute Recipes window.
     */
    boolean showRewardedAdForFeature() {
        return showRewardedAdInternal(false);
    }

    private boolean showRewardedAdInternal(final boolean grantTabWindow) {
        if (destroyed || adFree) return false;
        if (!canShowAds() || !mobileAdsInitialized) {
            Log.d(TAG, "showRewardedAd skipped: consent/init not ready");
            return false;
        }
        if (fullScreenShowing) {
            Log.d(TAG, "showRewardedAd skipped: another full-screen ad is showing");
            return false;
        }
        if (!hasFreshRewarded()) {
            Log.d(TAG, "showRewardedAd skipped: no fresh rewarded ad loaded; triggering preload");
            runOnUi(() -> {
                if (rewardedAd != null && isRewardedExpired(System.currentTimeMillis())) {
                    Log.i(TAG, "Clearing expired rewarded interstitial (>1h)");
                    rewardedAd = null;
                    rewardedReady = false;
                    rewardedLoadedAtMs = 0L;
                    notifyListener();
                }
                loadRewardedInterstitialAd();
            });
            return false;
        }
        runOnUi(() -> {
            if (!isActivityUsable() || !activityResumed || adFree || !canShowAds() || fullScreenShowing) {
                Log.d(TAG, "showRewardedAd aborted on UI thread (lifecycle/guard)");
                return;
            }
            long uiNow = System.currentTimeMillis();
            if (rewardedAd == null || isRewardedExpired(uiNow)) {
                if (rewardedAd != null) {
                    Log.i(TAG, "Clearing expired rewarded interstitial (>1h) before show");
                }
                rewardedAd = null;
                rewardedReady = false;
                rewardedLoadedAtMs = 0L;
                notifyListener();
                loadRewardedInterstitialAd();
                return;
            }
            final RewardedInterstitialAd ad = rewardedAd;
            rewardedAd = null;
            rewardedReady = false;
            rewardedLoadedAtMs = 0L;
            fullScreenShowing = true;
            syncBannerVisibility();
            notifyListener();

            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdShowedFullScreenContent() {
                    runOnUi(() -> {
                        rewardedError = "";
                        Log.i(TAG, "Rewarded interstitial showed (grantTabWindow=" + grantTabWindow + ")");
                        notifyListener();
                    });
                }

                @Override
                public void onAdImpression() {
                    Log.i(TAG, "Rewarded interstitial impression recorded");
                }

                @Override
                public void onAdDismissedFullScreenContent() {
                    runOnUi(() -> {
                        Log.i(TAG, "Rewarded interstitial dismissed");
                        fullScreenShowing = false;
                        syncBannerVisibility();
                        notifyListener();
                        loadRewardedInterstitialAd();
                    });
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                    final String msg = formatAdError(adError);
                    Log.e(TAG, "Rewarded interstitial failed to show: " + msg);
                    runOnUi(() -> {
                        rewardedError = msg;
                        fullScreenShowing = false;
                        syncBannerVisibility();
                        notifyListener();
                        loadRewardedInterstitialAd();
                    });
                }
            });

            try {
                ad.show(activity, rewardItem -> runOnUi(() -> {
                    rewardEarnCount += 1;
                    if (grantTabWindow) {
                        long graceUntil = Math.max(rewardFreeUntilMs, System.currentTimeMillis() + REWARD_FREE_DURATION_MS);
                        rewardFreeUntilMs = graceUntil;
                        rewardedAdEarned = true;
                        prefs.edit()
                            .putBoolean(KEY_REWARDED_AD_EARNED, true)
                            .putLong(KEY_REWARD_FREE_UNTIL, graceUntil)
                            .apply();
                    }
                    rewardedError = "";
                    Log.i(TAG, "Reward earned: type=" + rewardItem.getType()
                        + " amount=" + rewardItem.getAmount()
                        + " count=" + rewardEarnCount
                        + " grantTabWindow=" + grantTabWindow
                        + " rewardFreeUntil=" + rewardFreeUntilMs);
                    notifyListener();
                }));
            } catch (Exception e) {
                final String msg = "exception=" + e.getClass().getSimpleName() + " msg=" + e.getMessage();
                Log.e(TAG, "Rewarded interstitial show() threw: " + msg);
                rewardedError = msg;
                fullScreenShowing = false;
                syncBannerVisibility();
                notifyListener();
                loadRewardedInterstitialAd();
            }
        });
        return true;
    }

    String getStateJson() {
        try {
            JSONObject obj = new JSONObject();
            obj.put("adFree", adFree);
            obj.put("subscriptionActive", subscriptionActive);
            obj.put("subscriptionAutoRenewing", subscriptionAutoRenewing);
            obj.put("subscriptionVerifiedAt", subscriptionVerifiedAtMs);
            obj.put("subscriptionPriceLabel", subscriptionPriceLabel);
            obj.put("subscriptionProductReady", billingReady && subscriptionDetails != null && selectedSubOffer != null);
            obj.put("billingReady", billingReady && subscriptionDetails != null && selectedSubOffer != null);
            obj.put("billingBusy", billingBusy);
            obj.put("billingIssue", billingIssue);
            obj.put("statusMessage", statusMessage);
            obj.put("privacyOptionsRequired", privacyOptionsRequired);
            obj.put("consentStatus", consentStatus);
            obj.put("canRequestAds", canShowAds());
            obj.put("mobileAdsInitialized", mobileAdsInitialized);
            obj.put("isTestAds", BuildConfig.IS_TEST_ADS);
            obj.put("bannerLoaded", bannerLoaded);
            obj.put("bannerLoading", bannerLoading);
            obj.put("bannerHeightDp", computeVisibleBannerHeightDp());
            obj.put("bannerError", bannerError);
            obj.put("interstitialReady", hasFreshInterstitial());
            obj.put("interstitialLoading", interstitialLoading);
            obj.put("interstitialError", interstitialError);
            obj.put("rewardedReady", hasFreshRewarded());
            obj.put("rewardedLoading", rewardedLoading);
            obj.put("rewardedError", rewardedError);
            obj.put("fullScreenShowing", fullScreenShowing);
            obj.put("lastInterstitialShownAt", lastInterstitialShownAtMs);
            obj.put("rewardFreeUntil", rewardFreeUntilMs);
            obj.put("rewardedAdEarned", rewardedAdEarned);
            obj.put("rewardEarnCount", rewardEarnCount);
            return obj.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    void purchaseAdFreeSubscription() {
        runOnUi(() -> {
            if (!isActivityUsable()) return;
            if (subscriptionActive) {
                statusMessage = "";
                notifyListener();
                return;
            }
            if (billingClient == null || !billingReady) {
                statusMessage = billingIssue.isEmpty()
                    ? "Connecting to Google Play… please try again in a moment."
                    : "Google Play Billing unavailable (" + billingIssue + "). Please try again.";
                notifyListener();
                setupBilling();
                return;
            }
            if (subscriptionDetails == null || selectedSubOffer == null) {
                statusMessage = billingIssue.isEmpty()
                    ? "Loading subscription from Google Play… please tap again in a moment."
                    : "Google Play couldn't load '" + BuildConfig.AD_FREE_SUBSCRIPTION_PRODUCT_ID + "' (" + billingIssue + ").";
                notifyListener();
                queryProductAndPurchases(false);
                return;
            }
            String offerToken = selectedSubOffer.getOfferToken();
            if (offerToken == null || offerToken.isEmpty()) {
                statusMessage = "Monthly subscription offer is unavailable right now.";
                notifyListener();
                return;
            }
            billingBusy = true;
            statusMessage = "";
            notifyListener();
            BillingFlowParams.ProductDetailsParams pdParams =
                BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(subscriptionDetails)
                    .setOfferToken(offerToken)
                    .build();
            BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(pdParams))
                .build();
            BillingResult res = billingClient.launchBillingFlow(activity, flowParams);
            if (res.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                Log.w(TAG, "launchBillingFlow (subs) failed code=" + res.getResponseCode() + " msg=" + res.getDebugMessage());
                billingBusy = false;
                statusMessage = "Could not start Google Play checkout (code " + res.getResponseCode() + ").";
                notifyListener();
            }
        });
    }

    void openManageSubscription() {
        runOnUi(() -> {
            if (!isActivityUsable()) return;
            String url = "https://play.google.com/store/account/subscriptions?sku="
                + Uri.encode(BuildConfig.AD_FREE_SUBSCRIPTION_PRODUCT_ID)
                + "&package=" + Uri.encode(appContext.getPackageName());
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
            } catch (ActivityNotFoundException e) {
                try {
                    Intent fallback = new Intent(Intent.ACTION_VIEW,
                        Uri.parse("https://play.google.com/store/account/subscriptions"));
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(fallback);
                } catch (ActivityNotFoundException ignored) {
                    statusMessage = "Open Google Play > Subscriptions to manage your plan.";
                    notifyListener();
                }
            }
        });
    }

    private ProductDetails.SubscriptionOfferDetails resolveMonthlyBasePlanOffer(ProductDetails details) {
        if (details == null) return null;
        List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
        if (offers == null || offers.isEmpty()) return null;
        // Prefer the plain base plan offer (basePlanId == "monthly" and no promotional offerId).
        for (ProductDetails.SubscriptionOfferDetails o : offers) {
            if (o == null) continue;
            String bp = o.getBasePlanId();
            String oid = o.getOfferId();
            if (SUB_BASE_PLAN_ID.equals(bp) && (oid == null || oid.isEmpty())) {
                return o;
            }
        }
        // Fallback: any offer on the "monthly" base plan.
        for (ProductDetails.SubscriptionOfferDetails o : offers) {
            if (o != null && SUB_BASE_PLAN_ID.equals(o.getBasePlanId())) {
                return o;
            }
        }
        return offers.get(0);
    }

    void restorePurchases() {
        runOnUi(() -> {
            if (adFree) {
                billingBusy = false;
                statusMessage = "Ad-free is already active on this device.";
                notifyListener();
                return;
            }
            if (billingClient == null || !billingClient.isReady()) {
                pendingUserRestore = true;
                billingBusy = true;
                statusMessage = "Connecting to Google Play…";
                notifyListener();
                setupBilling();
                return;
            }
            billingBusy = true;
            statusMessage = "Checking Google Play purchases…";
            notifyListener();
            queryOwnedPurchases(true);
        });
    }

    void showPrivacyOptions() {
        runOnUi(() -> {
            if (!isActivityUsable() || consentInfo == null) return;
            UserMessagingPlatform.showPrivacyOptionsForm(activity, formError -> runOnUi(() -> {
                if (formError != null) {
                    Log.w(TAG, "Privacy options form error code=" + formError.getErrorCode()
                        + " msg=" + formError.getMessage());
                }
                updateConsentFlags();
                if (canShowAds() && !adFree) {
                    initMobileAdsOnce();
                    if (bannerAllowed) ensureAdViewLoaded(true);
                    loadInterstitialAd();
                    loadRewardedInterstitialAd();
                }
                syncBannerVisibility();
                notifyListener();
            }));
        });
    }

    void onConfigurationChanged() {
        runOnUi(() -> {
            applyBannerBottomMargin();
            if (adFree || adView == null || !bannerAllowed || !canShowAds()) return;
            int widthDp = computeBannerWidthDp();
            AdSize targetSize = computeCompactBannerSize(widthDp);
            if (!targetSize.equals(adView.getAdSize())) {
                Log.d(TAG, "Compact banner width changed " + currentBannerWidthDp + "dp -> " + widthDp + "dp; recreating AdView");
                destroyAdView();
                ensureAdViewLoaded(true);
                syncBannerVisibility();
            }
        });
    }

    void onResume() {
        activityResumed = true;
        runOnUi(() -> {
            if (adView != null && !adFree) {
                try { adView.resume(); } catch (Exception ignored) {}
            }
            if (!adFree) {
                if (consentInfo == null || consentUpdateFailed) {
                    requestConsentAndInitAds();
                } else if (canShowAds() && mobileAdsInitialized) {
                    if (bannerAllowed && !bannerLoaded && !bannerLoading) {
                        ensureAdViewLoaded(false);
                    }
                    if (!hasFreshRewarded()) loadRewardedInterstitialAd();
                }
            }
            if (billingClient != null && billingClient.isReady()) {
                queryOwnedPurchases(false);
            } else if (billingClient == null) {
                setupBilling();
            }
            syncBannerVisibility();
        });
    }

    void onPause() {
        activityResumed = false;
        if (adView != null) {
            try { adView.pause(); } catch (Exception ignored) {}
        }
    }

    void onDestroy() {
        destroyed = true;
        activityResumed = false;
        destroyAdView();
        clearFullScreenAds();
        fullScreenShowing = false;
        if (billingClient != null) {
            try { billingClient.endConnection(); } catch (Exception ignored) {}
            billingClient = null;
        }
    }

    private void requestConsentAndInitAds() {
        if (destroyed || adFree || consentUpdateInFlight) return;
        if (!isActivityUsable()) return;
        consentUpdateInFlight = true;
        consentUpdateFailed = false;
        try {
            ConsentRequestParameters params = new ConsentRequestParameters.Builder().build();
            consentInfo = UserMessagingPlatform.getConsentInformation(appContext);
            updateConsentFlags();
            consentInfo.requestConsentInfoUpdate(
                activity,
                params,
                () -> runOnUi(() -> {
                    consentUpdateInFlight = false;
                    consentUpdateFailed = false;
                    updateConsentFlags();
                    Log.i(TAG, "UMP consent update success status=" + consentStatus
                        + " canRequestAds=" + canShowAds()
                        + " privacyOptions=" + privacyOptionsRequired);
                    if (!isActivityUsable() || adFree) {
                        notifyListener();
                        return;
                    }
                    UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity, formError -> runOnUi(() -> {
                        if (formError != null) {
                            Log.w(TAG, "UMP consent form error code=" + formError.getErrorCode()
                                + " msg=" + formError.getMessage());
                        }
                        updateConsentFlags();
                        Log.i(TAG, "UMP form complete status=" + consentStatus
                            + " canRequestAds=" + canShowAds()
                            + " privacyOptions=" + privacyOptionsRequired);
                        if (canShowAds() && !adFree) {
                            initMobileAdsOnce();
                            if (bannerAllowed) ensureAdViewLoaded(false);
                        }
                        syncBannerVisibility();
                        notifyListener();
                    }));
                }),
                requestConsentError -> runOnUi(() -> {
                    consentUpdateInFlight = false;
                    consentUpdateFailed = true;
                    updateConsentFlags();
                    if (!canShowAds()) {
                        consentStatus = "error";
                    }
                    Log.w(TAG, "UMP consent update failed code=" + requestConsentError.getErrorCode()
                        + " msg=" + requestConsentError.getMessage()
                        + " cachedCanRequestAds=" + canShowAds());
                    if (canShowAds() && !adFree) {
                        initMobileAdsOnce();
                        if (bannerAllowed) ensureAdViewLoaded(false);
                    }
                    syncBannerVisibility();
                    notifyListener();
                })
            );
        } catch (Exception e) {
            consentUpdateInFlight = false;
            consentUpdateFailed = true;
            consentStatus = "error";
            Log.e(TAG, "UMP init exception: " + e.getMessage());
            syncBannerVisibility();
            notifyListener();
        }
    }

    private boolean canShowAds() {
        return consentInfo != null && consentInfo.canRequestAds();
    }

    private boolean isActivityUsable() {
        return !destroyed && !activity.isFinishing() && !activity.isDestroyed();
    }

    private boolean isInterstitialExpired(long now) {
        return interstitialAd == null || interstitialLoadedAtMs <= 0L
            || (now - interstitialLoadedAtMs) >= INTERSTITIAL_EXPIRY_MS;
    }

    private boolean isRewardedExpired(long now) {
        return rewardedAd == null || rewardedLoadedAtMs <= 0L
            || (now - rewardedLoadedAtMs) >= REWARDED_EXPIRY_MS;
    }

    private boolean hasFreshInterstitial() {
        return interstitialReady && !isInterstitialExpired(System.currentTimeMillis());
    }

    private boolean hasFreshRewarded() {
        return rewardedReady && !isRewardedExpired(System.currentTimeMillis());
    }

    private void updateConsentFlags() {
        if (consentInfo == null) {
            privacyOptionsRequired = false;
            consentStatus = "unknown";
            return;
        }
        privacyOptionsRequired = consentInfo.getPrivacyOptionsRequirementStatus()
            == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
        switch (consentInfo.getConsentStatus()) {
            case ConsentInformation.ConsentStatus.REQUIRED:
                consentStatus = "required";
                break;
            case ConsentInformation.ConsentStatus.NOT_REQUIRED:
                consentStatus = "not_required";
                break;
            case ConsentInformation.ConsentStatus.OBTAINED:
                consentStatus = "obtained";
                break;
            default:
                consentStatus = "unknown";
                break;
        }
    }

    private void initMobileAdsOnce() {
        if (destroyed || adFree || !canShowAds()) return;
        if (mobileAdsInitialized || mobileAdsInitializing) return;
        mobileAdsInitializing = true;
        Log.i(TAG, "Initializing MobileAds on background thread");
        new Thread(() -> {
            try {
                MobileAds.initialize(appContext, status -> runOnUi(() -> {
                    mobileAdsInitializing = false;
                    mobileAdsInitialized = true;
                    Log.i(TAG, "MobileAds initialized (testAds=" + BuildConfig.IS_TEST_ADS + ")");
                    if (adFree || !canShowAds()) {
                        syncBannerVisibility();
                        notifyListener();
                        return;
                    }
                    if (bannerAllowed) {
                        ensureAdViewLoaded(false);
                    }
                    loadRewardedInterstitialAd();
                    syncBannerVisibility();
                    notifyListener();
                }));
            } catch (Exception e) {
                mobileAdsInitializing = false;
                Log.e(TAG, "MobileAds.initialize failed: " + e.getMessage());
                runOnUi(this::notifyListener);
            }
        }).start();
    }

    private void cancelInterstitialWatchdog() {
        if (interstitialWatchdog != null) {
            mainHandler.removeCallbacks(interstitialWatchdog);
            interstitialWatchdog = null;
        }
    }

    private void cancelInterstitialRetry() {
        if (interstitialRetryRunnable != null) {
            mainHandler.removeCallbacks(interstitialRetryRunnable);
            interstitialRetryRunnable = null;
        }
    }

    private void scheduleInterstitialRetry(String reason) {
        if (destroyed || adFree || !INTERSTITIALS_ENABLED) return;
        if (interstitialRetryRunnable != null) return;
        int idx = Math.min(interstitialRetryAttempt, AD_RETRY_BACKOFF_MS.length - 1);
        long delayMs = AD_RETRY_BACKOFF_MS[idx];
        interstitialRetryAttempt = Math.min(interstitialRetryAttempt + 1, AD_RETRY_BACKOFF_MS.length - 1);
        Log.d(TAG, "Scheduling interstitial retry in " + (delayMs / 1000L) + "s (" + reason + ")");
        interstitialRetryRunnable = () -> {
            interstitialRetryRunnable = null;
            if (destroyed || adFree || !INTERSTITIALS_ENABLED) return;
            if (canShowAds() && mobileAdsInitialized) {
                loadInterstitialAd();
            } else {
                scheduleInterstitialRetry("still_not_ready");
            }
        };
        mainHandler.postDelayed(interstitialRetryRunnable, delayMs);
    }

    private void cancelRewardedWatchdog() {
        if (rewardedWatchdog != null) {
            mainHandler.removeCallbacks(rewardedWatchdog);
            rewardedWatchdog = null;
        }
    }

    private void cancelRewardedRetry() {
        if (rewardedRetryRunnable != null) {
            mainHandler.removeCallbacks(rewardedRetryRunnable);
            rewardedRetryRunnable = null;
        }
    }

    private void scheduleRewardedRetry(String reason) {
        if (destroyed || adFree) return;
        if (rewardedRetryRunnable != null) return;
        int idx = Math.min(rewardedRetryAttempt, AD_RETRY_BACKOFF_MS.length - 1);
        long delayMs = AD_RETRY_BACKOFF_MS[idx];
        rewardedRetryAttempt = Math.min(rewardedRetryAttempt + 1, AD_RETRY_BACKOFF_MS.length - 1);
        Log.d(TAG, "Scheduling rewarded retry in " + (delayMs / 1000L) + "s (" + reason + ")");
        rewardedRetryRunnable = () -> {
            rewardedRetryRunnable = null;
            if (destroyed || adFree) return;
            if (canShowAds() && mobileAdsInitialized) {
                loadRewardedInterstitialAd();
            } else {
                scheduleRewardedRetry("still_not_ready");
            }
        };
        mainHandler.postDelayed(rewardedRetryRunnable, delayMs);
    }

    void loadInterstitialAd() {
        runOnUi(() -> {
            if (destroyed || adFree || !INTERSTITIALS_ENABLED || interstitialLoading) return;
            if (!mobileAdsInitialized || !canShowAds()) {
                scheduleInterstitialRetry("init_or_consent_not_ready");
                return;
            }
            long now = System.currentTimeMillis();
            if (interstitialAd != null && !isInterstitialExpired(now)) return;
            if (interstitialAd != null) {
                Log.i(TAG, "Reloading expired interstitial (>1h)");
                interstitialAd = null;
                interstitialReady = false;
                interstitialLoadedAtMs = 0L;
            }
            if (BuildConfig.INTERSTITIAL_AD_UNIT_ID == null || BuildConfig.INTERSTITIAL_AD_UNIT_ID.isEmpty()) {
                interstitialError = "missing_unit_id";
                Log.w(TAG, "Interstitial unit ID is empty");
                notifyListener();
                return;
            }
            cancelInterstitialRetry();
            cancelInterstitialWatchdog();
            final int gen = ++interstitialLoadGen;
            interstitialLoading = true;
            interstitialWatchdog = () -> {
                interstitialWatchdog = null;
                if (destroyed || adFree || gen != interstitialLoadGen || !interstitialLoading) return;
                Log.w(TAG, "Interstitial load watchdog fired after 30s (gen=" + gen + ")");
                interstitialLoadGen += 1;
                interstitialLoading = false;
                interstitialError = "timeout";
                notifyListener();
                scheduleInterstitialRetry("watchdog_timeout");
            };
            mainHandler.postDelayed(interstitialWatchdog, AD_LOAD_WATCHDOG_MS);
            notifyListener();
            Log.d(TAG, "Loading interstitial " + BuildConfig.INTERSTITIAL_AD_UNIT_ID + " (gen=" + gen + ")");
            try {
                InterstitialAd.load(
                    appContext,
                    BuildConfig.INTERSTITIAL_AD_UNIT_ID,
                    new AdRequest.Builder().build(),
                    new InterstitialAdLoadCallback() {
                        @Override
                        public void onAdLoaded(@NonNull InterstitialAd ad) {
                            runOnUi(() -> {
                                if (gen != interstitialLoadGen) return;
                                cancelInterstitialWatchdog();
                                cancelInterstitialRetry();
                                interstitialLoading = false;
                                interstitialRetryAttempt = 0;
                                if (adFree || !INTERSTITIALS_ENABLED) {
                                    interstitialAd = null;
                                    interstitialReady = false;
                                    interstitialLoadedAtMs = 0L;
                                    notifyListener();
                                    return;
                                }
                                interstitialAd = ad;
                                interstitialReady = true;
                                interstitialLoadedAtMs = System.currentTimeMillis();
                                interstitialError = "";
                                Log.i(TAG, "Interstitial loaded");
                                notifyListener();
                            });
                        }

                        @Override
                        public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                            final String msg = formatAdError(loadAdError);
                            Log.w(TAG, "Interstitial failed to load: " + msg);
                            runOnUi(() -> {
                                if (gen != interstitialLoadGen) return;
                                cancelInterstitialWatchdog();
                                interstitialAd = null;
                                interstitialReady = false;
                                interstitialLoadedAtMs = 0L;
                                interstitialLoading = false;
                                interstitialError = msg;
                                notifyListener();
                                scheduleInterstitialRetry("load_failed");
                            });
                        }
                    }
                );
            } catch (Exception e) {
                cancelInterstitialWatchdog();
                interstitialLoading = false;
                interstitialAd = null;
                interstitialReady = false;
                interstitialLoadedAtMs = 0L;
                interstitialError = "exception=" + e.getClass().getSimpleName() + " msg=" + e.getMessage();
                Log.e(TAG, "InterstitialAd.load threw: " + interstitialError);
                notifyListener();
                scheduleInterstitialRetry("load_exception");
            }
        });
    }

    void loadRewardedInterstitialAd() {
        runOnUi(() -> {
            if (destroyed || adFree || rewardedLoading) return;
            if (!mobileAdsInitialized || !canShowAds()) {
                scheduleRewardedRetry("init_or_consent_not_ready");
                return;
            }
            long now = System.currentTimeMillis();
            if (rewardedAd != null && !isRewardedExpired(now)) return;
            if (rewardedAd != null) {
                Log.i(TAG, "Reloading expired rewarded interstitial (>1h)");
                rewardedAd = null;
                rewardedReady = false;
                rewardedLoadedAtMs = 0L;
            }
            if (BuildConfig.REWARDED_INTERSTITIAL_AD_UNIT_ID == null
                || BuildConfig.REWARDED_INTERSTITIAL_AD_UNIT_ID.isEmpty()) {
                rewardedError = "missing_unit_id";
                Log.w(TAG, "Rewarded interstitial unit ID is empty");
                notifyListener();
                return;
            }
            cancelRewardedRetry();
            cancelRewardedWatchdog();
            final int gen = ++rewardedLoadGen;
            rewardedLoading = true;
            rewardedWatchdog = () -> {
                rewardedWatchdog = null;
                if (destroyed || adFree || gen != rewardedLoadGen || !rewardedLoading) return;
                Log.w(TAG, "Rewarded load watchdog fired after 30s (gen=" + gen + ")");
                rewardedLoadGen += 1;
                rewardedLoading = false;
                rewardedError = "timeout";
                notifyListener();
                scheduleRewardedRetry("watchdog_timeout");
            };
            mainHandler.postDelayed(rewardedWatchdog, AD_LOAD_WATCHDOG_MS);
            notifyListener();
            Log.d(TAG, "Loading rewarded interstitial " + BuildConfig.REWARDED_INTERSTITIAL_AD_UNIT_ID + " (gen=" + gen + ")");
            try {
                RewardedInterstitialAd.load(
                    appContext,
                    BuildConfig.REWARDED_INTERSTITIAL_AD_UNIT_ID,
                    new AdRequest.Builder().build(),
                    new RewardedInterstitialAdLoadCallback() {
                        @Override
                        public void onAdLoaded(@NonNull RewardedInterstitialAd ad) {
                            runOnUi(() -> {
                                if (gen != rewardedLoadGen) return;
                                cancelRewardedWatchdog();
                                cancelRewardedRetry();
                                rewardedLoading = false;
                                rewardedRetryAttempt = 0;
                                if (adFree) {
                                    rewardedAd = null;
                                    rewardedReady = false;
                                    rewardedLoadedAtMs = 0L;
                                    notifyListener();
                                    return;
                                }
                                rewardedAd = ad;
                                rewardedReady = true;
                                rewardedLoadedAtMs = System.currentTimeMillis();
                                rewardedError = "";
                                Log.i(TAG, "Rewarded interstitial loaded");
                                notifyListener();
                            });
                        }

                        @Override
                        public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                            final String msg = formatAdError(loadAdError);
                            Log.w(TAG, "Rewarded interstitial failed to load: " + msg);
                            runOnUi(() -> {
                                if (gen != rewardedLoadGen) return;
                                cancelRewardedWatchdog();
                                rewardedAd = null;
                                rewardedReady = false;
                                rewardedLoadedAtMs = 0L;
                                rewardedLoading = false;
                                rewardedError = msg;
                                notifyListener();
                                scheduleRewardedRetry("load_failed");
                            });
                        }
                    }
                );
            } catch (Exception e) {
                cancelRewardedWatchdog();
                rewardedLoading = false;
                rewardedAd = null;
                rewardedReady = false;
                rewardedLoadedAtMs = 0L;
                rewardedError = "exception=" + e.getClass().getSimpleName() + " msg=" + e.getMessage();
                Log.e(TAG, "RewardedInterstitialAd.load threw: " + rewardedError);
                notifyListener();
                scheduleRewardedRetry("load_exception");
            }
        });
    }

    private int computeBannerWidthDp() {
        int px = adContainer.getWidth();
        DisplayMetrics dm = activity.getResources().getDisplayMetrics();
        if (px <= 0) px = dm.widthPixels;
        if (dm.density <= 0f) return 0;
        return Math.max(0, (int) (px / dm.density));
    }

    private AdSize computeCompactBannerSize(int widthDp) {
        if (widthDp > 0 && widthDp < 320) {
            return AdSize.getInlineAdaptiveBannerAdSize(widthDp, 50);
        }
        return AdSize.BANNER;
    }

    private int computeVisibleBannerHeightDp() {
        if (destroyed || adFree || !bannerAllowed || adView == null || !bannerLoaded || !canShowAds() || fullScreenShowing) {
            return 0;
        }
        DisplayMetrics dm = activity.getResources().getDisplayMetrics();
        float density = Math.max(1f, dm.density);
        AdSize size = adView.getAdSize();
        int adHeightPx = size != null ? size.getHeightInPixels(appContext) : Math.round(50f * density);
        if (adHeightPx <= 0) adHeightPx = Math.round(50f * density);
        int totalPx = adHeightPx + (bannerPadV * 2);
        if (adContainer != null && adContainer.getHeight() > 0) {
            totalPx = Math.max(totalPx, adContainer.getHeight());
        }
        return Math.max(50, (int) Math.ceil(totalPx / density));
    }

    private void applyBannerBottomMargin() {
        android.view.ViewGroup.LayoutParams rawLp = adContainer.getLayoutParams();
        if (!(rawLp instanceof FrameLayout.LayoutParams)) return;
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) rawLp;
        float density = Math.max(1f, activity.getResources().getDisplayMetrics().density);
        int marginPx = Math.round(bannerBottomOffsetDp * density);
        if (lp.bottomMargin != marginPx || lp.gravity != Gravity.BOTTOM) {
            lp.gravity = Gravity.BOTTOM;
            lp.bottomMargin = marginPx;
            adContainer.setLayoutParams(lp);
        }
    }

    private void ensureAdViewLoaded(boolean forceRetry) {
        if (destroyed || adFree || !mobileAdsInitialized || !canShowAds()) return;
        if (BuildConfig.ADMOB_BANNER_UNIT_ID == null || BuildConfig.ADMOB_BANNER_UNIT_ID.isEmpty()) {
            bannerError = "missing_unit_id";
            Log.w(TAG, "Banner unit ID is empty");
            return;
        }
        if (adView == null) {
            int widthDp = computeBannerWidthDp();
            AdSize size = computeCompactBannerSize(widthDp);
            currentBannerWidthDp = widthDp;
            adView = new AdView(activity);
            adView.setAdSize(size);
            adView.setAdUnitId(BuildConfig.ADMOB_BANNER_UNIT_ID);
            adView.setAdListener(new AdListener() {
                @Override
                public void onAdLoaded() {
                    runOnUi(() -> {
                        bannerLoading = false;
                        bannerLoaded = true;
                        bannerError = "";
                        Log.i(TAG, "Banner loaded");
                        syncBannerVisibility();
                        notifyListener();
                    });
                }

                @Override
                public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                    final String msg = formatAdError(loadAdError);
                    Log.w(TAG, "Banner failed to load: " + msg);
                    runOnUi(() -> {
                        bannerLoading = false;
                        bannerLoaded = false;
                        lastBannerFailAtMs = System.currentTimeMillis();
                        bannerError = msg;
                        syncBannerVisibility();
                        notifyListener();
                    });
                }

                @Override
                public void onAdImpression() {
                    Log.i(TAG, "Banner impression recorded");
                }

                @Override
                public void onAdOpened() {
                    Log.d(TAG, "Banner opened");
                }

                @Override
                public void onAdClosed() {
                    Log.d(TAG, "Banner closed");
                }
            });
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER_HORIZONTAL
            );
            adContainer.removeAllViews();
            adContainer.addView(adView, lp);
        }
        if (bannerLoaded || bannerLoading) return;
        long now = System.currentTimeMillis();
        if (!forceRetry && lastBannerFailAtMs > 0L && (now - lastBannerFailAtMs) < BANNER_RETRY_BACKOFF_MS) {
            return;
        }
        bannerLoading = true;
        Log.d(TAG, "Loading banner " + BuildConfig.ADMOB_BANNER_UNIT_ID);
        try {
            adView.loadAd(new AdRequest.Builder().build());
        } catch (Exception e) {
            bannerLoading = false;
            bannerLoaded = false;
            lastBannerFailAtMs = now;
            bannerError = "exception=" + e.getClass().getSimpleName() + " msg=" + e.getMessage();
            Log.e(TAG, "Banner loadAd threw: " + bannerError);
            notifyListener();
        }
    }

    private void destroyAdView() {
        if (adView != null) {
            try { adView.destroy(); } catch (Exception ignored) {}
            adView = null;
        }
        currentBannerWidthDp = 0;
        bannerLoaded = false;
        bannerLoading = false;
        adContainer.removeAllViews();
        adContainer.setPadding(0, 0, 0, 0);
        adContainer.setVisibility(View.GONE);
    }

    private void clearFullScreenAds() {
        cancelInterstitialWatchdog();
        cancelInterstitialRetry();
        cancelRewardedWatchdog();
        cancelRewardedRetry();
        interstitialLoadGen += 1;
        rewardedLoadGen += 1;
        interstitialRetryAttempt = 0;
        rewardedRetryAttempt = 0;
        interstitialAd = null;
        interstitialReady = false;
        interstitialLoading = false;
        interstitialLoadedAtMs = 0L;
        rewardedAd = null;
        rewardedReady = false;
        rewardedLoading = false;
        rewardedLoadedAtMs = 0L;
    }

    private void syncBannerVisibility() {
        applyBannerBottomMargin();
        if (destroyed || adFree || !bannerAllowed || adView == null || !bannerLoaded || !canShowAds() || fullScreenShowing) {
            adContainer.setPadding(0, 0, 0, 0);
            adContainer.setVisibility(View.GONE);
            return;
        }
        adContainer.setPadding(0, bannerPadV, 0, bannerPadV);
        adContainer.setVisibility(View.VISIBLE);
    }

    private void setupBilling() {
        if (destroyed) return;
        try {
            if (billingClient != null) {
                try { billingClient.endConnection(); } catch (Exception ignored) {}
            }
            billingClient = BillingClient.newBuilder(appContext)
                .setListener(this)
                .enablePendingPurchases(
                    PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
                )
                .enableAutoServiceReconnection()
                .build();
            billingClient.startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(@NonNull BillingResult result) {
                    runOnUi(() -> {
                        billingReady = result.getResponseCode() == BillingClient.BillingResponseCode.OK;
                        if (billingReady) {
                            billingIssue = "";
                            boolean restore = pendingUserRestore;
                            pendingUserRestore = false;
                            queryProductAndPurchases(restore);
                        } else {
                            billingIssue = "setup code " + result.getResponseCode();
                            Log.w(TAG, "Billing setup failed code=" + result.getResponseCode()
                                + " msg=" + result.getDebugMessage());
                            if (pendingUserRestore) {
                                pendingUserRestore = false;
                                billingBusy = false;
                                statusMessage = "Could not connect to Google Play (code " + result.getResponseCode() + ").";
                            }
                            notifyListener();
                        }
                    });
                }

                @Override public void onBillingServiceDisconnected() {
                    runOnUi(() -> {
                        billingReady = false;
                        Log.w(TAG, "Billing service disconnected");
                        notifyListener();
                    });
                }
            });
        } catch (Exception e) {
            Log.e(TAG, "Billing setup exception: " + e.getMessage());
        }
    }

    private void queryProductAndPurchases(boolean userRequestedRestore) {
        if (destroyed || billingClient == null || !billingClient.isReady()) return;

        // Monthly auto-renewing ad-free subscription (SUBS)
        QueryProductDetailsParams.Product subProduct = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(BuildConfig.AD_FREE_SUBSCRIPTION_PRODUCT_ID)
            .setProductType(BillingClient.ProductType.SUBS)
            .build();
        QueryProductDetailsParams subParams = QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(subProduct))
            .build();
        billingClient.queryProductDetailsAsync(subParams, (result, productDetailsResult) ->
            runOnUi(() -> {
                List<ProductDetails> list = productDetailsResult != null
                    ? productDetailsResult.getProductDetailsList()
                    : null;
                List<UnfetchedProduct> unfetched = productDetailsResult != null
                    ? productDetailsResult.getUnfetchedProductList()
                    : null;
                if (unfetched != null && !unfetched.isEmpty()) {
                    Log.w(TAG, "queryProductDetails(subs) unfetched count=" + unfetched.size()
                        + " firstStatus=" + unfetched.get(0).getStatusCode());
                }
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK
                    && list != null && !list.isEmpty()) {
                    subscriptionDetails = list.get(0);
                    selectedSubOffer = resolveMonthlyBasePlanOffer(subscriptionDetails);
                    billingIssue = selectedSubOffer == null ? "no monthly base plan offer" : "";
                    if (selectedSubOffer != null && selectedSubOffer.getPricingPhases() != null) {
                        List<ProductDetails.PricingPhase> phases =
                            selectedSubOffer.getPricingPhases().getPricingPhaseList();
                        if (phases != null && !phases.isEmpty()) {
                            ProductDetails.PricingPhase lastPhase = phases.get(phases.size() - 1);
                            String formatted = lastPhase != null ? lastPhase.getFormattedPrice() : null;
                            if (formatted != null && !formatted.isEmpty()) {
                                subscriptionPriceLabel = formatted;
                            }
                        }
                    }
                } else {
                    if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        billingIssue = "query code " + result.getResponseCode();
                    } else if (unfetched != null && !unfetched.isEmpty()) {
                        billingIssue = "product status " + unfetched.get(0).getStatusCode();
                    } else {
                        billingIssue = "subscription not returned by Google Play";
                    }
                    Log.w(TAG, "queryProductDetails(subs) failed code=" + result.getResponseCode()
                        + " issue=" + billingIssue + " msg=" + result.getDebugMessage());
                }
                notifyListener();
            })
        );

        queryOwnedPurchases(userRequestedRestore);
    }

    private void queryOwnedPurchases(boolean userRequestedRestore) {
        if (destroyed || billingClient == null || !billingClient.isReady()) return;

        QueryPurchasesParams subsParams = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.SUBS)
            .build();
        billingClient.queryPurchasesAsync(subsParams, (result, purchases) ->
            runOnUi(() -> {
                billingBusy = false;
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    Log.w(TAG, "queryPurchases(subs) failed code=" + result.getResponseCode()
                        + " msg=" + result.getDebugMessage());
                    if (userRequestedRestore) {
                        statusMessage = "Could not reach Google Play right now.";
                    }
                    notifyListener();
                    return;
                }

                boolean nextSubActive = false;
                boolean nextSubAutoRenew = false;
                boolean hasPending = false;
                if (purchases != null) {
                    for (Purchase p : purchases) {
                        if (p.getProducts().contains(BuildConfig.AD_FREE_SUBSCRIPTION_PRODUCT_ID)) {
                            if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                                nextSubActive = true;
                                if (p.isAutoRenewing()) nextSubAutoRenew = true;
                                acknowledgeIfNeeded(p, BuildConfig.AD_FREE_SUBSCRIPTION_PRODUCT_ID);
                            } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                                hasPending = true;
                            }
                        }
                    }
                }

                setSubscriptionEntitlementAuthoritative(nextSubActive, nextSubAutoRenew, System.currentTimeMillis());

                if (adFree) {
                    if (userRequestedRestore) {
                        statusMessage = "Ad-free restored — thanks for subscribing.";
                    } else {
                        statusMessage = "";
                    }
                } else if (hasPending) {
                    statusMessage = "Subscription purchase is pending with Google Play.";
                } else if (userRequestedRestore) {
                    statusMessage = "No active monthly subscription found on this Google Play account.";
                }
                notifyListener();
            })
        );
    }

    private void acknowledgeIfNeeded(Purchase purchase, String productLabel) {
        if (destroyed || purchase.isAcknowledged() || billingClient == null || !billingClient.isReady()) return;
        AcknowledgePurchaseParams params = AcknowledgePurchaseParams.newBuilder()
            .setPurchaseToken(purchase.getPurchaseToken())
            .build();
        billingClient.acknowledgePurchase(params, result -> {
            if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                Log.e(TAG, "acknowledgePurchase(" + productLabel + ") failed code=" + result.getResponseCode()
                    + " msg=" + result.getDebugMessage());
            } else {
                Log.i(TAG, productLabel + " purchase acknowledged");
            }
        });
    }

    private void setSubscriptionEntitlementAuthoritative(boolean nextSubActive, boolean nextSubAutoRenew, long subVerifiedAtMs) {
        subscriptionActive = nextSubActive;
        subscriptionAutoRenewing = nextSubActive && nextSubAutoRenew;
        subscriptionVerifiedAtMs = subVerifiedAtMs;
        boolean changed = (adFree != nextSubActive);
        adFree = nextSubActive;
        prefs.edit()
            .putBoolean(KEY_SUB_ACTIVE_CACHE, subscriptionActive)
            .putBoolean(KEY_SUB_AUTO_RENEWING_CACHE, subscriptionAutoRenewing)
            .putLong(KEY_SUB_VERIFIED_AT_MS, subscriptionVerifiedAtMs)
            .apply();
        if (nextSubActive) {
            Log.i(TAG, "Ad-free monthly subscription active: disabling ads");
            destroyAdView();
            clearFullScreenAds();
            bannerError = "";
            interstitialError = "";
            rewardedError = "";
            fullScreenShowing = false;
            rewardFreeUntilMs = 0L;
            prefs.edit().putLong(KEY_REWARD_FREE_UNTIL, 0L).apply();
        } else {
            if (changed) {
                Log.i(TAG, "Ad-free subscription inactive: ensuring consent & ad init");
            }
            if (consentInfo == null || consentUpdateFailed) {
                requestConsentAndInitAds();
            } else if (canShowAds()) {
                initMobileAdsOnce();
                if (mobileAdsInitialized) {
                    if (bannerAllowed) ensureAdViewLoaded(false);
                    loadRewardedInterstitialAd();
                }
            }
            syncBannerVisibility();
        }
    }

    @Override public void onPurchasesUpdated(@NonNull BillingResult result, List<Purchase> purchases) {
        runOnUi(() -> {
            billingBusy = false;
            int code = result.getResponseCode();
            if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
                boolean nextSubActive = subscriptionActive;
                boolean nextSubAutoRenew = subscriptionAutoRenewing;
                long nextSubVerifiedAt = subscriptionVerifiedAtMs;
                boolean hasPending = false;
                for (Purchase p : purchases) {
                    List<String> prods = p.getProducts();
                    if (prods.contains(BuildConfig.AD_FREE_SUBSCRIPTION_PRODUCT_ID)) {
                        if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                            acknowledgeIfNeeded(p, BuildConfig.AD_FREE_SUBSCRIPTION_PRODUCT_ID);
                            nextSubActive = true;
                            nextSubAutoRenew = p.isAutoRenewing();
                            nextSubVerifiedAt = System.currentTimeMillis();
                        } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                            hasPending = true;
                        }
                    }
                }
                if (nextSubActive != subscriptionActive || nextSubAutoRenew != subscriptionAutoRenewing) {
                    setSubscriptionEntitlementAuthoritative(nextSubActive, nextSubAutoRenew, nextSubVerifiedAt);
                    statusMessage = "";
                } else if (hasPending) {
                    statusMessage = "Subscription purchase is pending with Google Play.";
                }
            } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
                queryOwnedPurchases(false);
                return;
            } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
                statusMessage = "";
            } else {
                Log.w(TAG, "onPurchasesUpdated error code=" + code + " msg=" + result.getDebugMessage());
                statusMessage = "Purchase could not be completed. Please try again.";
            }
            notifyListener();
        });
    }

    private void runOnUi(Runnable task) {
        if (destroyed) return;
        activity.runOnUiThread(() -> {
            if (destroyed) return;
            task.run();
        });
    }

    private static String formatAdError(AdError err) {
        return "code=" + err.getCode() + " domain=" + err.getDomain() + " msg=" + err.getMessage();
    }

    private void notifyListener() {
        if (!destroyed && listener != null) listener.onStateChanged();
    }
}
