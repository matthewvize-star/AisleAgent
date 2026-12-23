package com.matthewvize.shopguide;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;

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
import com.android.billingclient.api.QueryPurchasesParams;
import androidx.annotation.NonNull;
import com.google.android.gms.ads.AdError;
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
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Coordinates Google UMP UK/GDPR consent, a discreet bottom Google AdMob banner
 * (shown only on quieter tabs), AdMob rewarded interstitial ads, and the one-time Google Play Billing unlock.
 */
final class MonetizationManager implements PurchasesUpdatedListener {
    private static final String PREFS_NAME = "aislemate_monetization";
    private static final String KEY_AD_FREE_CACHE = "ad_free_cache";
    private static final String KEY_REWARD_UNTIL = "reward_until";
    private static final long REWARD_MS = 15L * 60 * 1000;

    interface Listener {
        void onStateChanged();
    }

    private final Activity activity;
    private final FrameLayout adContainer;
    private final Listener listener;
    private final SharedPreferences prefs;
    private final AtomicBoolean mobileAdsStarted = new AtomicBoolean(false);

    private ConsentInformation consentInfo;
    private AdView adView;
    private boolean adLoaded = false;
    private boolean bannerAllowed = false;

    private volatile RewardedInterstitialAd rewardedAd;
    private boolean rewardedLoading = false;
    private InterstitialAd interstitialAd;
    private boolean interstitialLoading = false;
    private static final long INTERSTITIAL_GAP_MS = 2L * 60 * 1000;
    private long interstitialShownAt = 0;
    private long rewardedLoadedAt = 0;
    private volatile String adError = "";

    private BillingClient billingClient;
    private ProductDetails removeAdsDetails;
    private volatile boolean adFree = false;
    private volatile boolean billingReady = false;
    private volatile boolean billingBusy = false;
    private volatile boolean privacyOptionsRequired = false;
    private volatile String priceLabel = "£5";
    private volatile String statusMessage = "";

    MonetizationManager(Activity activity, FrameLayout adContainer, Listener listener) {
        this.activity = activity;
        this.adContainer = adContainer;
        this.listener = listener;
        this.prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        this.adFree = prefs.getBoolean(KEY_AD_FREE_CACHE, false);
    }

    void start() {
        setupBilling();
        requestConsentAndInitAds();
        syncBannerVisibility();
    }

    void setBannerVisible(boolean allowed) {
        activity.runOnUiThread(() -> {
            bannerAllowed = allowed;
            if (bannerAllowed && !adFree && canShowAds()) {
                ensureAdViewLoaded();
            }
            syncBannerVisibility();
        });
    }

    String getStateJson() {
        try {
            JSONObject obj = new JSONObject();
            obj.put("adFree", adFree);
            obj.put("rewardActive", rewardActive());
            obj.put("rewardedReady", rewardedAd != null);
            obj.put("adError", adError);
            obj.put("priceLabel", priceLabel);
            obj.put("billingReady", billingReady && removeAdsDetails != null);
            obj.put("billingBusy", billingBusy);
            obj.put("statusMessage", statusMessage);
            obj.put("privacyOptionsRequired", privacyOptionsRequired);
            obj.put("isTestAds", BuildConfig.IS_TEST_ADS);
            return obj.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    void purchaseRemoveAds() {
        activity.runOnUiThread(() -> {
            if (adFree) {
                statusMessage = "";
                notifyListener();
                return;
            }
            if (billingClient == null || !billingReady || removeAdsDetails == null) {
                statusMessage = "Google Play isn't ready yet — please try again in a moment.";
                notifyListener();
                queryProductAndPurchases(false);
                return;
            }
            billingBusy = true;
            statusMessage = "";
            notifyListener();
            BillingFlowParams.ProductDetailsParams pdParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                .setProductDetails(removeAdsDetails)
                .build();
            BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(pdParams))
                .build();
            BillingResult res = billingClient.launchBillingFlow(activity, flowParams);
            if (res.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                billingBusy = false;
                statusMessage = "Could not start Google Play checkout.";
                notifyListener();
            }
        });
    }

    void restorePurchases() {
        activity.runOnUiThread(() -> {
            if (billingClient == null || !billingClient.isReady()) {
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
        activity.runOnUiThread(() -> {
            if (consentInfo == null) return;
            UserMessagingPlatform.showPrivacyOptionsForm(activity, formError -> {
                updatePrivacyOptionsFlag();
                if (canShowAds()) {
                    initMobileAdsOnce();
                    if (bannerAllowed && !adFree) ensureAdViewLoaded();
                }
                syncBannerVisibility();
                notifyListener();
            });
        });
    }

    void onResume() {
        if (adView != null && !adFree) {
            try { adView.resume(); } catch (Exception ignored) {}
        }
        if (billingClient != null && billingClient.isReady()) {
            queryOwnedPurchases(false);
        }
    }

    void onPause() {
        if (adView != null) {
            try { adView.pause(); } catch (Exception ignored) {}
        }
    }

    void onDestroy() {
        destroyAdView();
        rewardedAd = null;
        interstitialAd = null;
        if (billingClient != null) {
            try { billingClient.endConnection(); } catch (Exception ignored) {}
            billingClient = null;
        }
    }

    private void requestConsentAndInitAds() {
        if (adFree) return;
        try {
            ConsentRequestParameters params = new ConsentRequestParameters.Builder().build();
            consentInfo = UserMessagingPlatform.getConsentInformation(activity);
            consentInfo.requestConsentInfoUpdate(
                activity,
                params,
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity, formError -> {
                    updatePrivacyOptionsFlag();
                    if (canShowAds()) {
                        initMobileAdsOnce();
                        if (bannerAllowed && !adFree) ensureAdViewLoaded();
                    }
                    syncBannerVisibility();
                    notifyListener();
                }),
                requestConsentError -> {
                    updatePrivacyOptionsFlag();
                    if (canShowAds()) {
                        initMobileAdsOnce();
                        if (bannerAllowed && !adFree) ensureAdViewLoaded();
                    }
                    syncBannerVisibility();
                }
            );
            if (canShowAds()) {
                initMobileAdsOnce();
            }
        } catch (Exception ignored) {}
    }

    private boolean canShowAds() {
        return consentInfo == null || consentInfo.canRequestAds();
    }

    private void updatePrivacyOptionsFlag() {
        privacyOptionsRequired = consentInfo != null
            && consentInfo.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    private void initMobileAdsOnce() {
        if (adFree) return;
        if (mobileAdsStarted.compareAndSet(false, true)) {
            new Thread(() -> {
                try {
                    MobileAds.initialize(activity, status ->
                        activity.runOnUiThread(() -> {
                            loadRewardedAd();
                            loadInterstitialAd();
                            if (bannerAllowed && !adFree && canShowAds()) {
                                ensureAdViewLoaded();
                                syncBannerVisibility();
                            }
                        })
                    );
                } catch (Exception ignored) {}
            }).start();
        }
    }

    private boolean rewardActive() {
        return System.currentTimeMillis() < prefs.getLong(KEY_REWARD_UNTIL, 0);
    }

    void loadRewardedAd() {
        activity.runOnUiThread(() -> {
            // Loaded ads expire after an hour.
            if (System.currentTimeMillis() - rewardedLoadedAt > 55L * 60 * 1000) rewardedAd = null;
            if (adFree || rewardActive() || rewardedLoading || rewardedAd != null
                    || !mobileAdsStarted.get() || !canShowAds()) return;
            if (BuildConfig.REWARDED_AD_UNIT_ID.isEmpty()) return;
            rewardedLoading = true;
            RewardedInterstitialAd.load(
                activity,
                BuildConfig.REWARDED_AD_UNIT_ID,
                new AdRequest.Builder().build(),
                new RewardedInterstitialAdLoadCallback() {
                    @Override
                    public void onAdLoaded(@NonNull RewardedInterstitialAd ad) {
                        rewardedAd = ad;
                        rewardedLoadedAt = System.currentTimeMillis();
                        rewardedLoading = false;
                        adError = "";
                        notifyListener();
                    }

                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError error) {
                        rewardedAd = null;
                        rewardedLoading = false;
                        adError = "Ad failed to load (" + error.getCode() + "): " + error.getMessage();
                        Log.w("AisleMateAds", adError);
                        notifyListener();
                    }
                }
            );
        });
    }

    void loadInterstitialAd() {
        activity.runOnUiThread(() -> {
            if (adFree || interstitialLoading || interstitialAd != null
                    || !mobileAdsStarted.get() || !canShowAds()) return;
            if (BuildConfig.INTERSTITIAL_AD_UNIT_ID.isEmpty()) return;
            interstitialLoading = true;
            InterstitialAd.load(activity, BuildConfig.INTERSTITIAL_AD_UNIT_ID, new AdRequest.Builder().build(),
                new InterstitialAdLoadCallback() {
                    @Override
                    public void onAdLoaded(@NonNull InterstitialAd ad) {
                        interstitialAd = ad;
                        interstitialLoading = false;
                    }

                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError error) {
                        interstitialLoading = false;
                        adError = "Pop-up ad failed to load (" + error.getCode() + "): " + error.getMessage();
                        Log.w("AisleMateAds", adError);
                        notifyListener();
                    }
                });
        });
    }

    void showInterstitialAd() {
        activity.runOnUiThread(() -> {
            if (adFree || rewardActive() || !canShowAds()) return;
            // At most one pop-up ad every two minutes.
            if (System.currentTimeMillis() - interstitialShownAt < INTERSTITIAL_GAP_MS) return;
            InterstitialAd ad = interstitialAd;
            if (ad == null) {
                loadInterstitialAd();
                return;
            }
            interstitialAd = null;
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    loadInterstitialAd();
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError error) {
                    loadInterstitialAd();
                }
            });
            interstitialShownAt = System.currentTimeMillis();
            ad.show(activity);
        });
    }

    void showRewardedAd() {
        activity.runOnUiThread(() -> {
            if (adFree || !canShowAds()) return;
            RewardedInterstitialAd ad = rewardedAd;
            if (ad == null) {
                loadRewardedAd();
                return;
            }
            rewardedAd = null;
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    loadRewardedAd();
                    notifyListener();
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError error) {
                    adError = "Ad failed to show (" + error.getCode() + "): " + error.getMessage();
                    Log.w("AisleMateAds", adError);
                    loadRewardedAd();
                    notifyListener();
                }
            });
            ad.show(activity, reward -> {
                prefs.edit().putLong(KEY_REWARD_UNTIL, System.currentTimeMillis() + REWARD_MS).apply();
                syncBannerVisibility();
                notifyListener();
            });
        });
    }

    private void ensureAdViewLoaded() {
        if (adFree || !mobileAdsStarted.get()) return;
        if (adView == null) {
            adView = new AdView(activity);
            adView.setAdSize(AdSize.BANNER);
            adView.setAdUnitId(BuildConfig.ADMOB_BANNER_UNIT_ID);
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER_HORIZONTAL
            );
            adContainer.removeAllViews();
            adContainer.addView(adView, lp);
        }
        if (!adLoaded) {
            adLoaded = true;
            try {
                adView.loadAd(new AdRequest.Builder().build());
            } catch (Exception ignored) {
                adLoaded = false;
            }
        }
    }

    private void destroyAdView() {
        if (adView != null) {
            try { adView.destroy(); } catch (Exception ignored) {}
            adView = null;
        }
        adLoaded = false;
        adContainer.removeAllViews();
        adContainer.setVisibility(View.GONE);
    }

    private void syncBannerVisibility() {
        if (adFree || !bannerAllowed || adView == null || !canShowAds()) {
            adContainer.setVisibility(View.GONE);
            return;
        }
        adContainer.setVisibility(View.VISIBLE);
    }

    private void setupBilling() {
        try {
            if (billingClient != null) {
                try { billingClient.endConnection(); } catch (Exception ignored) {}
            }
            billingClient = BillingClient.newBuilder(activity)
                .setListener(this)
                .enablePendingPurchases(
                    PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
                )
                .build();
            billingClient.startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(BillingResult result) {
                    activity.runOnUiThread(() -> {
                        billingReady = result.getResponseCode() == BillingClient.BillingResponseCode.OK;
                        if (billingReady) {
                            queryProductAndPurchases(false);
                        } else {
                            notifyListener();
                        }
                    });
                }
                @Override public void onBillingServiceDisconnected() {
                    activity.runOnUiThread(() -> {
                        billingReady = false;
                        notifyListener();
                    });
                }
            });
        } catch (Exception ignored) {}
    }

    private void queryProductAndPurchases(boolean userRequestedRestore) {
        if (billingClient == null || !billingClient.isReady()) return;
        QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(BuildConfig.REMOVE_ADS_PRODUCT_ID)
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(product))
            .build();
        billingClient.queryProductDetailsAsync(params, (result, list) ->
            activity.runOnUiThread(() -> {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK && list != null && !list.isEmpty()) {
                    removeAdsDetails = list.get(0);
                    ProductDetails.OneTimePurchaseOfferDetails offer = removeAdsDetails.getOneTimePurchaseOfferDetails();
                    if (offer != null && offer.getFormattedPrice() != null && !offer.getFormattedPrice().isEmpty()) {
                        priceLabel = offer.getFormattedPrice();
                    }
                }
                notifyListener();
            })
        );
        queryOwnedPurchases(userRequestedRestore);
    }

    private void queryOwnedPurchases(boolean userRequestedRestore) {
        if (billingClient == null || !billingClient.isReady()) return;
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        billingClient.queryPurchasesAsync(params, (result, purchases) ->
            activity.runOnUiThread(() -> {
                billingBusy = false;
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    if (userRequestedRestore) {
                        statusMessage = "Could not reach Google Play right now.";
                    }
                    notifyListener();
                    return;
                }
                boolean ownsRemoveAds = false;
                boolean hasPending = false;
                if (purchases != null) {
                    for (Purchase p : purchases) {
                        if (p.getProducts().contains(BuildConfig.REMOVE_ADS_PRODUCT_ID)) {
                            if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                                ownsRemoveAds = true;
                                acknowledgeIfNeeded(p);
                            } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                                hasPending = true;
                            }
                        }
                    }
                }
                setAdFreeAuthoritative(ownsRemoveAds);
                if (ownsRemoveAds) {
                    statusMessage = "";
                } else if (hasPending) {
                    statusMessage = "Purchase is pending with Google Play.";
                } else if (userRequestedRestore) {
                    statusMessage = "No ad-free purchase found on this Google Play account.";
                }
                notifyListener();
            })
        );
    }

    private void acknowledgeIfNeeded(Purchase purchase) {
        if (purchase.isAcknowledged() || billingClient == null || !billingClient.isReady()) return;
        AcknowledgePurchaseParams params = AcknowledgePurchaseParams.newBuilder()
            .setPurchaseToken(purchase.getPurchaseToken())
            .build();
        billingClient.acknowledgePurchase(params, result -> {});
    }

    private void setAdFreeAuthoritative(boolean unlocked) {
        adFree = unlocked;
        prefs.edit().putBoolean(KEY_AD_FREE_CACHE, unlocked).apply();
        if (unlocked) {
            destroyAdView();
            rewardedAd = null;
            interstitialAd = null;
        } else {
            if (bannerAllowed && canShowAds()) {
                initMobileAdsOnce();
                ensureAdViewLoaded();
            }
            syncBannerVisibility();
        }
    }

    @Override public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        activity.runOnUiThread(() -> {
            billingBusy = false;
            int code = result.getResponseCode();
            if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
                for (Purchase p : purchases) {
                    if (p.getProducts().contains(BuildConfig.REMOVE_ADS_PRODUCT_ID)) {
                        if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                            acknowledgeIfNeeded(p);
                            setAdFreeAuthoritative(true);
                            statusMessage = "";
                        } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                            statusMessage = "Purchase is pending with Google Play.";
                        }
                    }
                }
            } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
                queryOwnedPurchases(false);
                return;
            } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
                statusMessage = "";
            } else {
                statusMessage = "Purchase could not be completed. Please try again.";
            }
            notifyListener();
        });
    }

    private void notifyListener() {
        if (listener != null) listener.onStateChanged();
    }
}
