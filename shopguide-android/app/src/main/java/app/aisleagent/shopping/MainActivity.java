package app.aisleagent.shopping;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import org.json.JSONArray;
import org.json.JSONObject;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import com.google.android.gms.tasks.Task;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final int PICK_PHOTO = 41;
    private static final int CAMERA_PERMISSION = 42;
    private static final int AUDIO_PERMISSION = 43;
    private static final int LOCATION_PERMISSION = 44;
    private static final int NOTIFICATION_PERMISSION = 45;
    private static final String NOTIFY_CHANNEL_ID = "household_updates";
    private static final String EXTRA_OPEN_LIST_ID = "openListId";
    private static final String EXTRA_SHORTCUT_ACTION = "shortcutAction";
    private static final String EXTRA_NUDGE_ACTION = WeeklyNudgeScheduler.EXTRA_NUDGE_ACTION;
    private static final String HOST = "appassets.androidplatform.net";
    private static final Set<String> ASSETS = new HashSet<>(Arrays.asList(
        "index.html", "household-sync.js", "c.js", "live-scan.js", "recipe-access.js", "recipe-photo-guard.js", "aislemate-features.js", "weekly-nudges.js", "shopping-core.js", "offline-data.js", "product-catalog.js", "photo-ocr.js", "recipe-catalog.js", "prices.js", "cloud-ocr.js", "monetization-config.js", "manifest.json", "sw.js", "logo.svg", "privacy-policy.html", "terms-of-service.html"
    ));
    private ValueCallback<Uri[]> fileCallback;
    private Uri pendingCameraUri;
    private File pendingCameraFile;
    private boolean pendingCameraCapture;
    private PermissionRequest cameraRequest;
    private PermissionRequest audioRequest;
    private GeolocationPermissions.Callback geoCallback;
    private String geoOrigin;
    private WebView webView;
    private TextToSpeech speech;
    private MonetizationManager monetization;
    private OnBackInvokedCallback backInvokedCallback;
    private volatile boolean speechReady;
    private ExecutorService authExecutor;
    private CancellationSignal authCancelSignal;
    private volatile String pendingOpenListId;

    private static boolean isBlockedAddress(java.net.InetAddress ip) {
        if (ip == null) return true;
        if (ip.isAnyLocalAddress() || ip.isLoopbackAddress() || ip.isSiteLocalAddress()
            || ip.isLinkLocalAddress() || ip.isMulticastAddress()) {
            return true;
        }
        byte[] b = ip.getAddress();
        if (b.length == 4) {
            int a0 = b[0] & 0xff;
            int a1 = b[1] & 0xff;
            int a2 = b[2] & 0xff;
            if (a0 == 0 || a0 == 10 || a0 == 127) return true;
            if (a0 == 100 && a1 >= 64 && a1 <= 127) return true;
            if (a0 == 169 && a1 == 254) return true;
            if (a0 == 172 && a1 >= 16 && a1 <= 31) return true;
            if (a0 == 192 && a1 == 0 && (a2 == 0 || a2 == 2)) return true;
            if (a0 == 192 && a1 == 168) return true;
            if (a0 == 198 && (a1 == 18 || a1 == 19)) return true;
            if (a0 == 198 && a1 == 51 && a2 == 100) return true;
            if (a0 == 203 && a1 == 0 && a2 == 113) return true;
            if (a0 >= 224) return true;
            return false;
        }
        if (b.length == 16) {
            int first = b[0] & 0xff;
            if ((first & 0xfe) == 0xfc) return true; // fc00::/7 unique local
            boolean v4Mapped = true;
            for (int i = 0; i < 10; i++) {
                if (b[i] != 0) { v4Mapped = false; break; }
            }
            if (v4Mapped && (b[10] & 0xff) == 0xff && (b[11] & 0xff) == 0xff) {
                try {
                    return isBlockedAddress(java.net.InetAddress.getByAddress(
                        new byte[]{b[12], b[13], b[14], b[15]}
                    ));
                } catch (Exception e) {
                    return true;
                }
            }
        }
        return false;
    }

    private static java.net.URL validateExternalHttpsUrl(String raw) throws java.io.IOException {
        java.net.URL url = new java.net.URL(raw.replaceFirst("(?i)^http://", "https://"));
        if (!"https".equals(url.getProtocol())) {
            throw new java.io.IOException("Only web links are supported");
        }
        if (url.getUserInfo() != null && !url.getUserInfo().isEmpty()) {
            throw new java.io.IOException("Credentials in URLs are not allowed");
        }
        int port = url.getPort();
        if (port != -1 && port != 443) {
            throw new java.io.IOException("Custom ports are not allowed");
        }
        String host = url.getHost();
        if (host == null || host.isEmpty()) {
            throw new java.io.IOException("Invalid host");
        }
        String lower = host.toLowerCase(Locale.ROOT);
        if ("localhost".equals(lower) || lower.endsWith(".localhost") || lower.endsWith(".local") || lower.endsWith(".internal")) {
            throw new java.io.IOException("Local addresses are not allowed");
        }
        java.net.InetAddress[] addrs = java.net.InetAddress.getAllByName(host);
        if (addrs.length == 0) {
            throw new java.io.IOException("Host could not be resolved");
        }
        for (java.net.InetAddress ip : addrs) {
            if (isBlockedAddress(ip)) {
                throw new java.io.IOException("Local addresses are not allowed");
            }
        }
        return url;
    }

    private class NativeHttp {
        @android.webkit.JavascriptInterface
        public void get(String id, String address) {
            new Thread(() -> {
                String error = null;
                String body = "";
                try {
                    String current = address;
                    int maxRedirects = 3;
                    for (int hop = 0; hop <= maxRedirects; hop++) {
                        java.net.URL url = validateExternalHttpsUrl(current);
                        java.net.HttpURLConnection connection = null;
                        try {
                            connection = (java.net.HttpURLConnection) url.openConnection();
                            connection.setInstanceFollowRedirects(false);
                            connection.setConnectTimeout(10000);
                            connection.setReadTimeout(10000);
                            connection.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) AisleAgent/1.4 RecipeImport");
                            connection.setRequestProperty("Accept", "text/html,application/xhtml+xml");
                            int status = connection.getResponseCode();
                            if (status >= 300 && status < 400) {
                                String location = connection.getHeaderField("Location");
                                if (location == null || location.isEmpty() || hop == maxRedirects) {
                                    throw new java.io.IOException("Too many redirects");
                                }
                                current = new java.net.URL(url, location).toString();
                                continue;
                            }
                            if (status != 200) throw new java.io.IOException("Website returned HTTP " + status);
                            String contentType = connection.getContentType();
                            if (contentType != null && !contentType.isEmpty()) {
                                String ct = contentType.toLowerCase(Locale.ROOT);
                                if (!ct.contains("text/html") && !ct.contains("application/xhtml+xml")) {
                                    throw new java.io.IOException("Not a web page");
                                }
                            }
                            try (java.io.InputStream in = connection.getInputStream()) {
                                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                                byte[] buffer = new byte[8192];
                                int read;
                                while ((read = in.read(buffer)) != -1) {
                                    out.write(buffer, 0, read);
                                    if (out.size() > 2_000_000) throw new java.io.IOException("Page is too large");
                                }
                                body = out.toString("UTF-8");
                            }
                            break;
                        } finally {
                            if (connection != null) connection.disconnect();
                        }
                    }
                } catch (Exception e) {
                    error = "Could not load that page.";
                }
                String script = "window.__amHttp[" + org.json.JSONObject.quote(id) + "]?.("
                    + (error == null ? "null" : org.json.JSONObject.quote(error)) + ","
                    + org.json.JSONObject.quote(body) + ")";
                runOnUiThread(() -> webView.evaluateJavascript(script, null));
            }).start();
        }
    }

    private class NativeTts {
        @JavascriptInterface public void buzz() {
            runOnUiThread(() -> webView.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY));
        }
        @JavascriptInterface public void keepAwake(boolean on) {
            runOnUiThread(() -> webView.setKeepScreenOn(on));
        }
        @JavascriptInterface public void setPinchZoom(boolean on) {
            runOnUiThread(() -> {
                WebSettings s = webView.getSettings();
                s.setSupportZoom(on);
                s.setBuiltInZoomControls(on);
                s.setDisplayZoomControls(false);
                if (!on) {
                    while (webView.zoomOut()) {
                        // Reset zoom back to 1x when pinch-to-zoom is turned off
                    }
                }
            });
        }
        @JavascriptInterface public void share(String text) {
            runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                .setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Share")));
        }
        @JavascriptInterface public String getVoicesJson() {
            JSONArray out = new JSONArray();
            if (!speechReady || speech == null) return out.toString();
            try {
                Set<Voice> voices = speech.getVoices();
                if (voices == null) return out.toString();
                for (Voice v : voices) {
                    if (v == null || v.getLocale() == null) continue;
                    String lang = v.getLocale().toLanguageTag();
                    if (!lang.toLowerCase(Locale.ROOT).startsWith("en")) continue;
                    JSONObject obj = new JSONObject();
                    obj.put("voiceURI", v.getName());
                    obj.put("name", v.getName());
                    obj.put("lang", lang);
                    obj.put("localService", !v.isNetworkConnectionRequired());
                    out.put(obj);
                }
            } catch (Exception ignored) {}
            return out.toString();
        }
        @JavascriptInterface public void speakVoice(String text, String voiceName) {
            runOnUiThread(() -> {
                if (!speechReady || speech == null) return;
                try {
                    if (voiceName != null && !voiceName.isEmpty()) {
                        Set<Voice> voices = speech.getVoices();
                        if (voices != null) {
                            for (Voice v : voices) {
                                if (v != null && voiceName.equals(v.getName())) {
                                    speech.setVoice(v);
                                    break;
                                }
                            }
                        }
                    } else {
                        speech.setLanguage(Locale.UK);
                    }
                    speech.speak(text, TextToSpeech.QUEUE_FLUSH, null, "shopguide");
                } catch (Exception ignored) {}
            });
        }
        @JavascriptInterface public void speak(String text) {
            speakVoice(text, "");
        }
        @JavascriptInterface public void stop() {
            runOnUiThread(() -> { if (speechReady) speech.stop(); });
        }
        @JavascriptInterface public void exitApp() {
            runOnUiThread(MainActivity.this::finish);
        }
        @JavascriptInterface public boolean openLoyaltyApp(String storeId) {
            final String id = storeId == null ? "" : storeId.trim().toLowerCase(java.util.Locale.ROOT);
            final String[] packages;
            final String fallbackUrl;
            switch (id) {
                case "tesco":
                    packages = new String[]{"com.tesco.grocery.view", "com.tesco.clubcardmobile"};
                    fallbackUrl = "https://www.tesco.com/clubcard";
                    break;
                case "sainsburys":
                    packages = new String[]{"com.ga.loyalty.android.nectar.activities", "com.newnectar.client.sainsburys"};
                    fallbackUrl = "https://www.nectar.com/";
                    break;
                case "morrisons":
                    packages = new String[]{"com.morrisons.matchandmore.app", "com.morrisons.atm.mobile.android"};
                    fallbackUrl = "https://my.morrisons.com/more/";
                    break;
                case "asda":
                    packages = new String[]{"com.asda.rewards"};
                    fallbackUrl = "https://www.asda.com/rewards";
                    break;
                case "lidl":
                    packages = new String[]{"com.lidl.eci.lidlplus"};
                    fallbackUrl = "https://www.lidl.co.uk/lidl-plus";
                    break;
                case "waitrose":
                    packages = new String[]{"com.waitrose.groceries"};
                    fallbackUrl = "https://www.waitrose.com/ecom/my-waitrose";
                    break;
                default:
                    return false;
            }
            runOnUiThread(() -> launchLoyaltyPackages(packages, fallbackUrl));
            return true;
        }
    }

    private static final Set<String> LOYALTY_PACKAGES = new HashSet<>(Arrays.asList(
        "com.tesco.grocery.view",
        "com.tesco.clubcardmobile",
        "com.ga.loyalty.android.nectar.activities",
        "com.newnectar.client.sainsburys",
        "com.morrisons.matchandmore.app",
        "com.morrisons.atm.mobile.android",
        "com.asda.rewards",
        "com.lidl.eci.lidlplus",
        "com.waitrose.groceries"
    ));

    private boolean launchLoyaltyPackages(String[] packages, String fallbackUrl) {
        PackageManager pm = getPackageManager();
        String primaryPkg = null;
        for (String pkg : packages) {
            if (!LOYALTY_PACKAGES.contains(pkg)) continue;
            if (primaryPkg == null) primaryPkg = pkg;
            Intent launch = pm.getLaunchIntentForPackage(pkg);
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    startActivity(launch);
                    return true;
                } catch (Exception ignored) {}
            }
        }
        if (primaryPkg != null) {
            try {
                Intent market = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + primaryPkg));
                market.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(market);
                return true;
            } catch (ActivityNotFoundException ignored) {}
            try {
                Intent playWeb = new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + primaryPkg));
                playWeb.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(playWeb);
                return true;
            } catch (ActivityNotFoundException ignored) {}
        }
        if (fallbackUrl != null && (fallbackUrl.startsWith("https://") || fallbackUrl.startsWith("http://"))) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)));
                return true;
            } catch (ActivityNotFoundException e) {
                Toast.makeText(MainActivity.this, "No browser available", Toast.LENGTH_SHORT).show();
            }
        }
        return false;
    }

    private class NativeMonetization {
        @JavascriptInterface public String getStateJson() {
            return monetization == null ? "{}" : monetization.getStateJson();
        }
        @JavascriptInterface public void setAdBannerVisible(boolean visible) {
            if (monetization != null) monetization.setBannerVisible(visible);
        }
        @JavascriptInterface public void setAdBannerBottomOffset(int bottomDp) {
            if (monetization != null) monetization.setBannerBottomOffsetDp(bottomDp);
        }
        @JavascriptInterface public boolean showInterstitialAd() {
            return monetization != null && monetization.showInterstitialAd();
        }
        @JavascriptInterface public void prepareInterstitialAd() {
            if (monetization != null) monetization.prepareInterstitialAd();
        }
        @JavascriptInterface public void prepareRewardedAd() {
            if (monetization != null) monetization.prepareRewardedAd();
        }
        @JavascriptInterface public boolean showRewardedAd() {
            return monetization != null && monetization.showRewardedAd();
        }
        @JavascriptInterface public boolean showRewardedAdForFeature() {
            return monetization != null && monetization.showRewardedAdForFeature();
        }
        @JavascriptInterface public void retryAdInit() {
            if (monetization != null) monetization.retryAdInit();
        }
        @JavascriptInterface public void purchaseAdFreeSubscription() {
            if (monetization != null) monetization.purchaseAdFreeSubscription();
        }
        @JavascriptInterface public void openManageSubscription() {
            if (monetization != null) monetization.openManageSubscription();
        }
        @JavascriptInterface public void restorePurchases() {
            if (monetization != null) monetization.restorePurchases();
        }
        @JavascriptInterface public void showPrivacyOptions() {
            if (monetization != null) monetization.showPrivacyOptions();
        }
    }

    private class NativeNotify {
        @JavascriptInterface public boolean isSupported() {
            return true;
        }
        @JavascriptInterface public void registerPush() {
            SharedListMessagingService.register(getApplicationContext());
        }
        @JavascriptInterface public void unregisterPush() {
            SharedListMessagingService.unregister(getApplicationContext());
        }
        @JavascriptInterface public String getPushDeviceId() {
            return SharedListMessagingService.deviceId(getApplicationContext());
        }
        @JavascriptInterface public String consumeOpenListId() {
            String id = pendingOpenListId;
            pendingOpenListId = null;
            return id == null ? "" : id;
        }
        @JavascriptInterface public String getPermission() {
            if (android.os.Build.VERSION.SDK_INT >= 33) {
                return checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
                    ? "granted" : "default";
            }
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            return (nm != null && nm.areNotificationsEnabled()) ? "granted" : "denied";
        }
        @JavascriptInterface public void requestPermission() {
            runOnUiThread(() -> {
                if (android.os.Build.VERSION.SDK_INT >= 33) {
                    if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
                        dispatchNotifyPermissionEvent();
                    } else {
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATION_PERMISSION);
                    }
                } else {
                    dispatchNotifyPermissionEvent();
                }
            });
        }
        @JavascriptInterface public boolean weeklyNudgesSupported() {
            return true;
        }
        @JavascriptInterface public void scheduleWeeklyNudges(String json) {
            WeeklyNudgeScheduler.applyFromJson(MainActivity.this, json);
        }
        @JavascriptInterface public void cancelWeeklyNudges() {
            WeeklyNudgeScheduler.cancelAll(MainActivity.this);
        }
        @JavascriptInterface public void show(String title, String body, String tag, String listId) {
            runOnUiThread(() -> {
                if (android.os.Build.VERSION.SDK_INT >= 33
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    return;
                }
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nm == null) return;
                ensureNotificationChannel(nm);
                WeeklyNudgeScheduler.ensureChannel(MainActivity.this);
                Intent openIntent = new Intent(MainActivity.this, MainActivity.class);
                openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                if (listId != null && !listId.isEmpty()) {
                    openIntent.putExtra(EXTRA_OPEN_LIST_ID, listId);
                }
                int requestCode = tag != null && !tag.isEmpty() ? tag.hashCode() : (int) (System.currentTimeMillis() & 0x7fffffff);
                // FCM posts tagged notifications with id 0; matching it makes list alerts replace, not stack.
                int notifyId = tag != null && tag.startsWith("aislemate-list-") ? 0 : requestCode;
                PendingIntent pending = PendingIntent.getActivity(
                    MainActivity.this,
                    requestCode,
                    openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                Notification.Builder builder = android.os.Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(MainActivity.this, NOTIFY_CHANNEL_ID)
                    : new Notification.Builder(MainActivity.this);
                builder.setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(title == null || title.isEmpty() ? "AisleAgent" : title)
                    .setContentText(body == null ? "" : body)
                    .setAutoCancel(true)
                    .setOnlyAlertOnce(true)
                    .setContentIntent(pending);
                if (body != null && body.length() > 48) {
                    builder.setStyle(new Notification.BigTextStyle().bigText(body));
                }
                nm.notify(tag == null || tag.isEmpty() ? "aislemate" : tag, notifyId, builder.build());
            });
        }
    }

    private void deliverGoogleAuthResult(String idToken, String errorCode, String errorMessage) {
        runOnUiThread(() -> {
            if (webView == null || isFinishing() || isDestroyed()) return;
            String jsToken = idToken == null ? "null" : JSONObject.quote(idToken);
            String jsCode = errorCode == null ? "null" : JSONObject.quote(errorCode);
            String jsMsg = errorMessage == null ? "null" : JSONObject.quote(errorMessage);
            webView.evaluateJavascript(
                "window.__amNativeGoogleAuthCallback && window.__amNativeGoogleAuthCallback("
                    + jsToken + "," + jsCode + "," + jsMsg + ")",
                null
            );
        });
    }

    private class NativeGoogleAuth {
        @JavascriptInterface public boolean isSupported() {
            return true;
        }
        @JavascriptInterface public void signIn() {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) {
                    deliverGoogleAuthResult(null, "CANCELLED", "Sign-in cancelled.");
                    return;
                }
                if (authExecutor == null || authExecutor.isShutdown()) {
                    authExecutor = Executors.newSingleThreadExecutor();
                }
                if (authCancelSignal != null) {
                    try { authCancelSignal.cancel(); } catch (Exception ignored) {}
                }
                CancellationSignal signal = new CancellationSignal();
                authCancelSignal = signal;
                try {
                    CredentialManager credentialManager = CredentialManager.create(MainActivity.this);
                    GetSignInWithGoogleOption googleIdOption =
                        new GetSignInWithGoogleOption.Builder(BuildConfig.GOOGLE_WEB_CLIENT_ID).build();
                    GetCredentialRequest request = new GetCredentialRequest.Builder()
                        .addCredentialOption(googleIdOption)
                        .build();
                    credentialManager.getCredentialAsync(
                        MainActivity.this,
                        request,
                        signal,
                        authExecutor,
                        new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                            @Override public void onResult(GetCredentialResponse result) {
                                if (authCancelSignal == signal) authCancelSignal = null;
                                Credential credential = result != null ? result.getCredential() : null;
                                if (credential instanceof CustomCredential
                                    && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                    try {
                                        GoogleIdTokenCredential tokenCred = GoogleIdTokenCredential.createFrom(credential.getData());
                                        String idToken = tokenCred.getIdToken();
                                        if (idToken != null && !idToken.isEmpty()) {
                                            deliverGoogleAuthResult(idToken, null, null);
                                        } else {
                                            deliverGoogleAuthResult(null, "PARSE_ERROR", "Google did not return a sign-in token. Please try again.");
                                        }
                                    } catch (Exception e) {
                                        deliverGoogleAuthResult(null, "PARSE_ERROR", "Received an invalid Google sign-in token. Please try again.");
                                    }
                                } else {
                                    deliverGoogleAuthResult(null, "UNEXPECTED_CREDENTIAL", "Unexpected sign-in response. Please try again.");
                                }
                            }

                            @Override public void onError(GetCredentialException e) {
                                if (authCancelSignal == signal) authCancelSignal = null;
                                if (e instanceof GetCredentialCancellationException) {
                                    deliverGoogleAuthResult(null, "CANCELLED", "Sign-in cancelled.");
                                } else if (e instanceof NoCredentialException) {
                                    deliverGoogleAuthResult(null, "NO_CREDENTIAL", "No Google account found on this device. Add one in Android Settings and try again.");
                                } else {
                                    String msg = e != null && e.getMessage() != null && !e.getMessage().isEmpty()
                                        ? e.getMessage() : "Google sign-in failed. Please try again.";
                                    deliverGoogleAuthResult(null, "AUTH_ERROR", msg);
                                }
                            }
                        }
                    );
                } catch (Exception e) {
                    if (authCancelSignal == signal) authCancelSignal = null;
                    deliverGoogleAuthResult(null, "AUTH_ERROR", "Could not open Google sign-in on this device.");
                }
            });
        }
        @JavascriptInterface public void signOut() {
            runOnUiThread(() -> {
                if (authExecutor == null || authExecutor.isShutdown()) {
                    authExecutor = Executors.newSingleThreadExecutor();
                }
                try {
                    CredentialManager credentialManager = CredentialManager.create(MainActivity.this);
                    credentialManager.clearCredentialStateAsync(
                        new ClearCredentialStateRequest(),
                        null,
                        authExecutor,
                        new CredentialManagerCallback<Void, ClearCredentialException>() {
                            @Override public void onResult(Void result) {}
                            @Override public void onError(ClearCredentialException e) {}
                        }
                    );
                } catch (Exception ignored) {}
            });
        }
    }

    private void ensureNotificationChannel(NotificationManager nm) {
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            NotificationChannel existing = nm.getNotificationChannel(NOTIFY_CHANNEL_ID);
            if (existing == null) {
                NotificationChannel channel = new NotificationChannel(
                    NOTIFY_CHANNEL_ID,
                    "Shared list updates",
                    NotificationManager.IMPORTANCE_DEFAULT
                );
                channel.setDescription("Alerts when someone in your household updates a shared shopping list.");
                nm.createNotificationChannel(channel);
            }
        }
    }

    private void dispatchNotifyPermissionEvent() {
        if (webView != null && !isDestroyed()) {
            webView.post(() -> {
                if (webView != null && !isDestroyed()) {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('aislemate-notify-permission'))",
                        null
                    );
                }
            });
        }
    }

    private void handleOpenListIntent(Intent intent) {
        if (intent == null || webView == null) return;
        // Household invite App Link:
        // https://www.aisleagent.co.uk/invite?code=XXXXXXXXXX
        try {
            android.net.Uri data = intent.getData();
            if (data != null && "www.aisleagent.co.uk".equals(data.getHost())
                    && data.getPath() != null && data.getPath().startsWith("/invite")) {
                String code = data.getQueryParameter("code");
                if (code == null) code = data.getQueryParameter("invite");
                if (code != null) {
                    String clean = code.trim().toUpperCase(Locale.ROOT)
                        .replaceAll("[^A-Z0-9]", "");
                    if (clean.matches("[A-Z0-9]{10}")) {
                        String quotedCode = JSONObject.quote(clean);
                        webView.postDelayed(() -> {
                            if (webView != null && !isDestroyed()) {
                                webView.evaluateJavascript(
                                    "window.AisleHouseholdSync && window.AisleHouseholdSync.acceptInviteCode && window.AisleHouseholdSync.acceptInviteCode(" + quotedCode + ")",
                                    null
                                );
                            }
                        }, 600);
                    }
                }
                intent.setData(null);
            }
        } catch (Exception ignored) {}
        String shortcutAction = intent.getStringExtra(EXTRA_SHORTCUT_ACTION);
        if (shortcutAction != null && !shortcutAction.isEmpty()) {
            intent.removeExtra(EXTRA_SHORTCUT_ACTION);
            String safeAction = shortcutAction.trim().toLowerCase(Locale.ROOT);
            if ("scan".equals(safeAction) || "add".equals(safeAction) || "list".equals(safeAction)) {
                String quotedAction = JSONObject.quote(safeAction);
                webView.postDelayed(() -> {
                    if (webView != null && !isDestroyed()) {
                        webView.evaluateJavascript(
                            "window.__amPendingShortcut=" + quotedAction + ";"
                                + "window.dispatchEvent(new CustomEvent('aislemate-shortcut',{detail:{action:" + quotedAction + "}}));",
                            null
                        );
                    }
                }, 400);
            }
        }
        String nudgeAction = intent.getStringExtra(EXTRA_NUDGE_ACTION);
        if (nudgeAction != null && !nudgeAction.isEmpty()) {
            intent.removeExtra(EXTRA_NUDGE_ACTION);
            String safeNudge = nudgeAction.trim().toLowerCase(Locale.ROOT);
            if ("plan".equals(safeNudge) || "cook".equals(safeNudge)) {
                String quotedNudge = JSONObject.quote(safeNudge);
                webView.postDelayed(() -> {
                    if (webView != null && !isDestroyed()) {
                        webView.evaluateJavascript(
                            "window.__amPendingNudge=" + quotedNudge + ";"
                                + "window.dispatchEvent(new CustomEvent('aislemate-nudge',{detail:{action:" + quotedNudge + "}}));",
                            null
                        );
                    }
                }, 420);
            }
        }
        // Set by both our local notifications and FCM notification taps (data payload extras).
        String listId = intent.getStringExtra(EXTRA_OPEN_LIST_ID);
        if (listId == null || listId.isEmpty()) return;
        intent.removeExtra(EXTRA_OPEN_LIST_ID);
        // Held until the web layer consumes it, so a cold start can't lose the tap.
        pendingOpenListId = listId;
        webView.postDelayed(() -> {
            if (webView != null && !isDestroyed()) {
                webView.evaluateJavascript("window.__amConsumeOpenList && window.__amConsumeOpenList()", null);
            }
        }, 350);
    }

    private void deliverPushToken(String token) {
        runOnUiThread(() -> {
            if (webView == null || isFinishing() || isDestroyed()) return;
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('aislemate-push-token',{detail:{token:"
                    + JSONObject.quote(token) + ",deviceId:"
                    + JSONObject.quote(SharedListMessagingService.deviceId(this)) + "}}))",
                null
            );
        });
    }

    private WebResourceResponse localAsset(Uri uri) {
        if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost())) return null;
        String path = uri.getPath();
        if ("/off-search".equals(path)) return productSearch(uri.getQueryParameter("q"), uri.getQueryParameter("store"));
        if (path != null && path.startsWith("/off-product/")) return productByBarcode(path.substring("/off-product/".length()));
        String name = path == null || path.equals("/") ? "index.html" : path.substring(1);
        if (name.contains("..") || (!ASSETS.contains(name) && !name.equals("paddle-ocr.js") && !name.equals("branding/favicon.svg") && !name.startsWith("ocr/") && !name.startsWith("assets/"))) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
        }
        String mime = name.endsWith(".js") || name.endsWith(".mjs") ? "application/javascript"
            : name.endsWith(".wasm") ? "application/wasm"
            : name.endsWith(".svg") ? "image/svg+xml"
            : name.endsWith(".png") ? "image/png"
            : name.endsWith(".jpg") || name.endsWith(".jpeg") ? "image/jpeg"
            : name.endsWith(".json") ? "application/json" : "text/html";
        try {
            return new WebResourceResponse(mime, "UTF-8", getAssets().open(name));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
        }
    }

    private static boolean isAllowedImageHost(String host) {
        if (host == null || host.isEmpty()) return false;
        String h = host.toLowerCase(Locale.ROOT);
        String[] allowed = {"pexels.com", "unsplash.com", "base.cooking", "imgur.com"};
        for (String domain : allowed) {
            if (h.equals(domain) || h.endsWith("." + domain)) return true;
        }
        return false;
    }

    private WebResourceResponse fetchExternalImage(String imageUrl) {
        HttpURLConnection connection = null;
        try {
            URL parsed = validateExternalHttpsUrl(imageUrl);
            connection = (HttpURLConnection) parsed.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(6000);
            connection.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 10) AisleAgent/1.4");
            connection.setRequestProperty("Accept", "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8");
            int responseCode = connection.getResponseCode();
            if (responseCode == 200) {
                String contentType = connection.getContentType();
                if (contentType == null || contentType.isEmpty()) {
                    contentType = "image/jpeg";
                }
                if (!contentType.toLowerCase(Locale.ROOT).startsWith("image/")) {
                    return null;
                }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = connection.getInputStream()) {
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        if (out.size() > 10_000_000) return null;
                    }
                }
                return new WebResourceResponse(contentType.split(";")[0].trim(), null, new ByteArrayInputStream(out.toByteArray()));
            }
        } catch (Exception ignored) {
        } finally {
            if (connection != null) {
                try { connection.disconnect(); } catch (Exception ignored) {}
            }
        }
        return null;
    }

    private WebResourceResponse handleIntercept(Uri uri) {
        if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost())) {
            return localAsset(uri);
        }
        if ("https".equals(uri.getScheme()) && isAllowedImageHost(uri.getHost())) {
            return fetchExternalImage(uri.toString());
        }
        return null;
    }

    private String offStoreTag(String storeId) {
        if (storeId == null) return "";
        switch (storeId.trim().toLowerCase(Locale.UK)) {
            case "tesco": return "tesco";
            case "sainsburys": return "sainsbury-s";
            case "asda": return "asda";
            case "morrisons": return "morrisons";
            case "aldi": return "aldi";
            case "lidl": return "lidl";
            case "waitrose": return "waitrose";
            case "marks-and-spencer": return "marks-and-spencer";
            case "coop": return "co-op";
            case "iceland": return "iceland";
            case "supervalu": return "supervalu";
            case "centra": return "centra";
            case "ocado": return "ocado";
            default: return "";
        }
    }

    private String fetchOffSearchRaw(String q, int pageSize) throws IOException {
        HttpURLConnection connection = null;
        try {
            String url = Uri.parse("https://search.openfoodfacts.org/search").buildUpon()
                .appendQueryParameter("q", q)
                .appendQueryParameter("page_size", String.valueOf(pageSize))
                .appendQueryParameter("fields",
                    "code,product_name,product_name_en,brands,quantity,image_front_small_url,stores,categories")
                .build().toString();
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(8000);
            connection.setRequestProperty("User-Agent", "AisleAgent/1.3 (Android)");
            if (connection.getResponseCode() != 200) {
                throw new IOException("HTTP " + connection.getResponseCode());
            }
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            try (InputStream in = connection.getInputStream()) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) != -1) body.write(buffer, 0, read);
            }
            return body.toString("UTF-8");
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    // Runs on a WebView background thread, so a blocking request is safe here
    private WebResourceResponse productSearch(String query, String storeId) {
        String terms = query == null ? "" : query.replaceAll("[^\\p{L}\\p{N}' &-]", " ").trim();
        try {
            if (terms.isEmpty()) throw new IOException("Empty search");
            String storeTag = offStoreTag(storeId);
            org.json.JSONArray merged = new org.json.JSONArray();
            java.util.HashSet<String> seenCodes = new java.util.HashSet<>();
            if (!storeTag.isEmpty()) {
                try {
                    org.json.JSONObject storeObj = new org.json.JSONObject(
                        fetchOffSearchRaw(terms + " countries:\"en:united-kingdom\" stores:\"" + storeTag + "\"", 20));
                    org.json.JSONArray hits = storeObj.optJSONArray("hits");
                    if (hits != null) {
                        for (int i = 0; i < hits.length(); i++) {
                            org.json.JSONObject hit = hits.optJSONObject(i);
                            if (hit == null) continue;
                            String code = hit.optString("code", "");
                            if (!code.isEmpty()) seenCodes.add(code);
                            merged.put(hit);
                        }
                    }
                } catch (Exception ignored) {}
            }
            try {
                org.json.JSONObject ukObj = new org.json.JSONObject(
                    fetchOffSearchRaw(terms + " countries:\"en:united-kingdom\"", 35));
                org.json.JSONArray hits = ukObj.optJSONArray("hits");
                if (hits != null) {
                    for (int i = 0; i < hits.length(); i++) {
                        org.json.JSONObject hit = hits.optJSONObject(i);
                        if (hit == null) continue;
                        String code = hit.optString("code", "");
                        if (!code.isEmpty() && !seenCodes.add(code)) continue;
                        merged.put(hit);
                    }
                }
            } catch (Exception e) {
                if (merged.length() == 0) throw new IOException(e);
            }
            org.json.JSONObject out = new org.json.JSONObject();
            out.put("hits", merged);
            return new WebResourceResponse("application/json", "UTF-8",
                new ByteArrayInputStream(out.toString().getBytes("UTF-8")));
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "UTF-8", 502, "Bad Gateway", null,
                new ByteArrayInputStream(new byte[0]));
        }
    }

    private WebResourceResponse productByBarcode(String rawCode) {
        String code = rawCode == null ? "" : rawCode.replaceAll("[^0-9]", "");
        HttpURLConnection connection = null;
        try {
            if (code.length() < 6 || code.length() > 14) throw new IOException("Invalid barcode");
            String url = "https://world.openfoodfacts.org/api/v2/product/" + code
                + ".json?fields=code,product_name,brands,quantity,categories_tags,image_front_small_url";
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(8000);
            connection.setRequestProperty("User-Agent", "AisleAgent/1.2 (Android)");
            if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            try (InputStream in = connection.getInputStream()) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) != -1) body.write(buffer, 0, read);
            }
            return new WebResourceResponse("application/json", "UTF-8",
                new ByteArrayInputStream(body.toByteArray()));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "UTF-8", 502, "Bad Gateway", null,
                new ByteArrayInputStream(new byte[0]));
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private AppUpdateManager appUpdateManager;
    private static final int UPDATE_REQ_CODE = 1234;

    private void checkForAppUpdate() {
        try {
            appUpdateManager = AppUpdateManagerFactory.create(this);
            Task<AppUpdateInfo> appUpdateInfoTask = appUpdateManager.getAppUpdateInfo();
            appUpdateInfoTask.addOnSuccessListener(appUpdateInfo -> {
                if (appUpdateInfo.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
                    && appUpdateInfo.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
                    try {
                        appUpdateManager.startUpdateFlowForResult(
                            appUpdateInfo,
                            AppUpdateType.IMMEDIATE,
                            this,
                            UPDATE_REQ_CODE
                        );
                    } catch (Exception ignored) {}
                }
            });
        } catch (Exception ignored) {}
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        checkForAppUpdate();
        webView = new WebView(this);
        android.widget.LinearLayout root = new android.widget.LinearLayout(this);
        root.setOrientation(android.widget.LinearLayout.VERTICAL);
        boolean darkMode = (getResources().getConfiguration().uiMode
            & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        root.setBackgroundColor(darkMode ? 0xFF0E1612 : 0xFFFBFDFA);
        android.widget.FrameLayout stage = new android.widget.FrameLayout(this);
        android.widget.LinearLayout.LayoutParams stageParams = new android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f);
        root.addView(stage, stageParams);
        stage.addView(webView, new android.widget.FrameLayout.LayoutParams(
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT));

        android.widget.FrameLayout adContainer = new android.widget.FrameLayout(this);
        int adBgColor = darkMode ? 0xFF16211C : 0xFFFFFFFF;
        int adBorderColor = darkMode ? 0xFF2A3932 : 0xFFDCE5DE;
        android.graphics.drawable.GradientDrawable topLine = new android.graphics.drawable.GradientDrawable();
        topLine.setColor(adBorderColor);
        android.graphics.drawable.GradientDrawable cardFill = new android.graphics.drawable.GradientDrawable();
        cardFill.setColor(adBgColor);
        android.graphics.drawable.LayerDrawable adBg = new android.graphics.drawable.LayerDrawable(
            new android.graphics.drawable.Drawable[]{topLine, cardFill});
        int dividerPx = Math.max(1, Math.round(getResources().getDisplayMetrics().density));
        adBg.setLayerInset(1, 0, dividerPx, 0, 0);
        adContainer.setBackground(adBg);
        adContainer.setVisibility(android.view.View.GONE);
        adContainer.setPadding(0, 0, 0, 0);
        android.widget.FrameLayout.LayoutParams adParams = new android.widget.FrameLayout.LayoutParams(
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
            android.widget.FrameLayout.LayoutParams.WRAP_CONTENT,
            android.view.Gravity.BOTTOM);
        stage.addView(adContainer, adParams);
        adContainer.addOnLayoutChangeListener((v, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
            int newH = bottom - top;
            int oldH = oldBottom - oldTop;
            if (newH != oldH && webView != null && !isDestroyed()) {
                webView.post(() -> webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('aislemate-monetization-updated'))",
                    null
                ));
            }
        });
        setContentView(root);
        // Keep the page and banner clear of the status bar, navigation bar and keyboard
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(
                    android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return android.view.WindowInsets.CONSUMED;
            });
            int light = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
            android.view.WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsAppearance(darkMode ? 0 : light, light);
            }
        }
        speech = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                speechReady = true;
                speech.setLanguage(Locale.UK);
                if (webView != null) {
                    webView.post(() -> webView.evaluateJavascript(
                        "window.speechSynthesis&&window.speechSynthesis._fireVoicesChanged&&window.speechSynthesis._fireVoicesChanged()",
                        null
                    ));
                }
            }
        });
        webView.addJavascriptInterface(new NativeHttp(), "NativeHttp");
        webView.addJavascriptInterface(new NativeTts(), "NativeTts");
        monetization = new MonetizationManager(this, adContainer, () -> {
            if (webView != null && !isDestroyed()) {
                webView.post(() -> {
                    if (webView != null && !isDestroyed()) {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('aislemate-monetization-updated'))",
                            null
                        );
                    }
                });
            }
        });
        webView.addJavascriptInterface(new NativeMonetization(), "NativeMonetization");
        webView.addJavascriptInterface(new NativeNotify(), "NativeNotify");
        webView.addJavascriptInterface(new NativeGoogleAuth(), "NativeGoogleAuth");
        monetization.start();
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setGeolocationEnabled(true);
        webView.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.getSettings().setSafeBrowsingEnabled(false);
        webView.getSettings().setLoadsImagesAutomatically(true);
        webView.getSettings().setBlockNetworkImage(false);
        webView.getSettings().setSupportZoom(false);
        webView.getSettings().setBuiltInZoomControls(false);
        webView.getSettings().setDisplayZoomControls(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return handleIntercept(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost())) return false;
                if ("intent".equals(uri.getScheme())) {
                    try {
                        Intent parsed = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                        String pkg = parsed.getPackage();
                        String fallback = parsed.getStringExtra("browser_fallback_url");
                        if (pkg != null && LOYALTY_PACKAGES.contains(pkg)) {
                            launchLoyaltyPackages(new String[]{pkg}, fallback);
                            return true;
                        }
                        if (fallback != null && (fallback.startsWith("https://") || fallback.startsWith("http://"))) {
                            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fallback)));
                            return true;
                        }
                    } catch (Exception ignored) {}
                    return true;
                }
                if ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (ActivityNotFoundException e) {
                        Toast.makeText(MainActivity.this, "No browser available", Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }
        });
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return handleIntercept(request.getUrl());
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (!"https".equals(request.getOrigin().getScheme()) || !HOST.equals(request.getOrigin().getHost())) {
                        request.deny();
                        return;
                    }
                    java.util.List<String> resources = Arrays.asList(request.getResources());
                    if (resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                        if (cameraRequest != null) cameraRequest.deny();
                        cameraRequest = request;
                        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                            grantCamera();
                        } else {
                            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION);
                        }
                        return;
                    }
                    if (resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
                        if (audioRequest != null) audioRequest.deny();
                        audioRequest = request;
                        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                            grantAudio();
                        } else {
                            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, AUDIO_PERMISSION);
                        }
                        return;
                    }
                    request.deny();
                });
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (cameraRequest == request) cameraRequest = null;
                if (audioRequest == request) audioRequest = null;
            }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                runOnUiThread(() -> {
                    Uri parsed = origin == null ? null : Uri.parse(origin);
                    if (parsed == null || !"https".equals(parsed.getScheme()) || !HOST.equals(parsed.getHost())) {
                        callback.invoke(origin, false, false);
                        return;
                    }
                    if (hasLocationPermission()) {
                        callback.invoke(origin, true, false);
                        return;
                    }
                    if (geoCallback != null && geoOrigin != null) {
                        geoCallback.invoke(geoOrigin, false, false);
                    }
                    geoCallback = callback;
                    geoOrigin = origin;
                    requestPermissions(new String[]{
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION
                    }, LOCATION_PERMISSION);
                });
            }
            @Override public void onGeolocationPermissionsHidePrompt() {
                if (geoCallback != null && geoOrigin != null) {
                    geoCallback.invoke(geoOrigin, false, false);
                }
                geoCallback = null;
                geoOrigin = null;
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                pendingCameraUri = null;
                pendingCameraFile = null;
                pendingCameraCapture = false;
                boolean captureRequested = params != null && params.isCaptureEnabled();
                if (captureRequested) {
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        launchCameraCapture();
                    } else {
                        pendingCameraCapture = true;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION);
                    }
                    return true;
                }
                launchPhotoChooser(params);
                return true;
            }
        });
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            backInvokedCallback = this::handleBack;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, backInvokedCallback);
        }
        SharedListMessagingService.setTokenListener(this::deliverPushToken);
        SharedListMessagingService.retryPendingDelete(getApplicationContext());
        NotificationManager notificationManager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        // Must exist before a closed-app FCM notification arrives.
        if (notificationManager != null) ensureNotificationChannel(notificationManager);
        webView.loadUrl("https://" + HOST + "/index.html");
        WeeklyNudgeScheduler.ensureChannel(this);
        WeeklyNudgeScheduler.rescheduleAll(this);
        handleOpenListIntent(getIntent());
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleOpenListIntent(intent);
    }

    private void handleBack() {
        if (webView == null) {
            finish();
            return;
        }
        String currentUrl = webView.getUrl();
        if (webView.canGoBack() && currentUrl != null
            && (currentUrl.endsWith("privacy-policy.html") || currentUrl.endsWith("terms-of-service.html"))) {
            webView.goBack();
            return;
        }
        webView.evaluateJavascript("window.appBack && window.appBack()", handled -> {
            if (!"true".equals(handled) && !isFinishing() && !isDestroyed()) {
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Exit AisleAgent?")
                    .setMessage("Are you sure you want to close AisleAgent?")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Exit", (d, w) -> finish())
                    .show();
            }
        });
    }

    @Override public void onBackPressed() {
        handleBack();
    }

    private void grantCamera() {
        if (cameraRequest != null) {
            cameraRequest.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            cameraRequest = null;
        }
    }

    private void grantAudio() {
        if (audioRequest != null) {
            audioRequest.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            audioRequest = null;
        }
    }

    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private Intent buildCameraIntent() {
        try {
            File dir = PhotoProvider.photoDir(this);
            File photo = File.createTempFile("capture_", ".jpg", dir);
            Uri uri = new Uri.Builder()
                .scheme("content")
                .authority(PhotoProvider.AUTHORITY)
                .appendPath(photo.getName())
                .build();
            Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            camera.putExtra(MediaStore.EXTRA_OUTPUT, uri);
            camera.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            camera.setClipData(android.content.ClipData.newRawUri("photo", uri));
            if (camera.resolveActivity(getPackageManager()) != null) {
                pendingCameraUri = uri;
                pendingCameraFile = photo;
                return camera;
            }
            photo.delete();
        } catch (IOException ignored) {}
        return null;
    }

    private void launchCameraCapture() {
        Intent camera = buildCameraIntent();
        if (camera == null) {
            Toast.makeText(MainActivity.this, "No camera app available — choose from files", Toast.LENGTH_SHORT).show();
            launchPhotoChooser(null);
            return;
        }
        try {
            startActivityForResult(camera, PICK_PHOTO);
        } catch (ActivityNotFoundException | SecurityException e) {
            pendingCameraUri = null;
            pendingCameraFile = null;
            Toast.makeText(MainActivity.this, "Could not open camera", Toast.LENGTH_SHORT).show();
            if (fileCallback != null) {
                fileCallback.onReceiveValue(null);
                fileCallback = null;
            }
        }
    }

    private void launchPhotoChooser(WebChromeClient.FileChooserParams params) {
        Intent picker = params != null ? params.createIntent()
            : new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
        Intent chooser = Intent.createChooser(picker, "Add from photo");
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            Intent camera = buildCameraIntent();
            if (camera != null) {
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
            }
        }
        try {
            startActivityForResult(chooser, PICK_PHOTO);
        } catch (ActivityNotFoundException e) {
            if (fileCallback != null) {
                fileCallback.onReceiveValue(null);
                fileCallback = null;
            }
            Toast.makeText(MainActivity.this, "No file picker available", Toast.LENGTH_SHORT).show();
        }
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == CAMERA_PERMISSION) {
            boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            if (pendingCameraCapture) {
                pendingCameraCapture = false;
                if (granted) launchCameraCapture();
                else if (fileCallback != null) {
                    Toast.makeText(MainActivity.this, "Camera permission denied — choose a photo from files", Toast.LENGTH_SHORT).show();
                    launchPhotoChooser(null);
                }
            }
            if (cameraRequest != null) {
                if (granted) grantCamera();
                else {
                    cameraRequest.deny();
                    cameraRequest = null;
                }
            }
        } else if (requestCode == AUDIO_PERMISSION && audioRequest != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) grantAudio();
            else {
                audioRequest.deny();
                audioRequest = null;
            }
        } else if (requestCode == LOCATION_PERMISSION && geoCallback != null) {
            boolean granted = false;
            for (int r : results) {
                if (r == PackageManager.PERMISSION_GRANTED) {
                    granted = true;
                    break;
                }
            }
            geoCallback.invoke(geoOrigin, granted, false);
            geoCallback = null;
            geoOrigin = null;
        } else if (requestCode == NOTIFICATION_PERMISSION) {
            dispatchNotifyPermissionEvent();
            if (WeeklyNudgeScheduler.notificationsAllowed(this)) {
                WeeklyNudgeScheduler.rescheduleAll(this);
            }
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == UPDATE_REQ_CODE) {
            if (resultCode != RESULT_OK) {
                // In-app update cancelled or failed by user
            }
        }
        if (requestCode == PICK_PHOTO && fileCallback != null) {
            Uri[] result = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            if ((result == null || result.length == 0)
                && resultCode == RESULT_OK
                && pendingCameraUri != null
                && pendingCameraFile != null
                && pendingCameraFile.exists()
                && pendingCameraFile.length() > 0) {
                result = new Uri[]{pendingCameraUri};
            } else if (pendingCameraFile != null && (result == null || result.length == 0)) {
                pendingCameraFile.delete();
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
            pendingCameraUri = null;
            pendingCameraFile = null;
        }
    }

    @Override public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (monetization != null) monetization.onConfigurationChanged();
    }

    @Override protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        if (monetization != null) monetization.onResume();
        try {
            if (appUpdateManager != null) {
                appUpdateManager.getAppUpdateInfo().addOnSuccessListener(appUpdateInfo -> {
                    if (appUpdateInfo.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) {
                        try {
                            appUpdateManager.startUpdateFlowForResult(
                                appUpdateInfo,
                                AppUpdateType.IMMEDIATE,
                                this,
                                UPDATE_REQ_CODE
                            );
                        } catch (Exception ignored) {}
                    }
                });
            }
        } catch (Exception ignored) {}
    }

    @Override protected void onPause() {
        if (monetization != null) monetization.onPause();
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        SharedListMessagingService.setTokenListener(null);
        if (android.os.Build.VERSION.SDK_INT >= 33 && backInvokedCallback != null) {
            try { getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backInvokedCallback); } catch (Exception ignored) {}
            backInvokedCallback = null;
        }
        if (monetization != null) {
            monetization.onDestroy();
            monetization = null;
        }
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        if (cameraRequest != null) cameraRequest.deny();
        if (audioRequest != null) audioRequest.deny();
        if (geoCallback != null && geoOrigin != null) {
            geoCallback.invoke(geoOrigin, false, false);
            geoCallback = null;
            geoOrigin = null;
        }
        if (authCancelSignal != null) {
            try { authCancelSignal.cancel(); } catch (Exception ignored) {}
            authCancelSignal = null;
        }
        if (authExecutor != null) {
            authExecutor.shutdownNow();
            authExecutor = null;
        }
        if (webView != null) webView.destroy();
        if (speech != null) speech.shutdown();
        super.onDestroy();
    }
}
