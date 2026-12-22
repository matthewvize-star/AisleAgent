package com.matthewvize.shopguide;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.speech.tts.TextToSpeech;
import android.view.KeyEvent;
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

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class MainActivity extends Activity {
    private static final int PICK_PHOTO = 41;
    private static final int CAMERA_PERMISSION = 42;
    private static final String HOST = "appassets.androidplatform.net";
    private static final Set<String> ASSETS = new HashSet<>(Arrays.asList(
        "index.html", "c.js", "shopping-core.js", "offline-data.js",
        "product-catalog.js", "photo-ocr.js", "manifest.json", "sw.js"
    ));

    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest cameraRequest;
    private WebView webView;
    private TextToSpeech speech;
    private boolean speechReady;
    private Vibrator vibrator;

    /** Existing TTS bridge – names and signatures preserved. */
    private class NativeTts {
        @JavascriptInterface
        public void speak(String text) {
            runOnUiThread(() -> {
                if (speechReady && speech != null && text != null && !text.isEmpty()) {
                    speech.speak(text, TextToSpeech.QUEUE_FLUSH, null, "shopguide");
                }
            });
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> {
                if (speechReady && speech != null) speech.stop();
            });
        }
    }

    /**
     * Haptic feedback for ticks, aisle changes and errors.
     * Call from JS: NativeHaptics.tick(), .success(), .warning(), .error()
     * or NativeHaptics.vibrate(ms).
     */
    private class NativeHaptics {
        @JavascriptInterface
        public void tick() {
            vibrate(18);
        }

        @JavascriptInterface
        public void success() {
            vibrate(32);
        }

        @JavascriptInterface
        public void warning() {
            vibrate(50);
        }

        @JavascriptInterface
        public void error() {
            if (vibrator == null || !vibrator.hasVibrator()) return;
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        vibrator.vibrate(VibrationEffect.createWaveform(
                            new long[]{0, 40, 40, 40}, -1));
                    } else {
                        vibrator.vibrate(new long[]{0, 40, 40, 40}, -1);
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void vibrate(long ms) {
            vibrate(Math.max(1, Math.min(ms, 400)));
        }

        private void vibrate(long ms) {
            if (vibrator == null || !vibrator.hasVibrator()) return;
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        vibrator.vibrate(VibrationEffect.createOneShot(
                            ms, VibrationEffect.DEFAULT_AMPLITUDE));
                    } else {
                        vibrator.vibrate(ms);
                    }
                } catch (Exception ignored) {}
            });
        }
    }

    private WebResourceResponse localAsset(Uri uri) {
        if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost())) return null;
        String path = uri.getPath();
        if ("/off-search".equals(path)) {
            return productSearch(uri.getQueryParameter("q"));
        }
        String name = (path == null || path.equals("/")) ? "index.html" : path.substring(1);
        if (!ASSETS.contains(name)) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null,
                new ByteArrayInputStream(new byte[0]));
        }
        String mime = name.endsWith(".js") ? "application/javascript"
            : name.endsWith(".json") ? "application/json"
            : name.endsWith(".html") ? "text/html"
            : "application/octet-stream";
        try {
            InputStream stream = getAssets().open(name);
            return new WebResourceResponse(mime, "UTF-8", stream);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null,
                new ByteArrayInputStream(new byte[0]));
        }
    }

    /** Runs on a WebView background thread – blocking I/O is safe here. */
    private WebResourceResponse productSearch(String query) {
        String terms = query == null ? "" : query.replaceAll("[^\\p{L}\\p{N}' &-]", " ").trim();
        HttpURLConnection connection = null;
        try {
            if (terms.isEmpty()) throw new IOException("Empty search");
            String url = Uri.parse("https://search.openfoodfacts.org/search").buildUpon()
                .appendQueryParameter("q", terms + " countries_tags:\"en:united-kingdom\"")
                .appendQueryParameter("page_size", "50")
                .appendQueryParameter("fields",
                    "code,product_name,brands,quantity,image_front_small_url,stores_tags,categories_tags")
                .build().toString();
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(8000);
            connection.setRequestProperty("User-Agent", "AisleMate/1.1 (Android; UK)");
            connection.setRequestProperty("Accept", "application/json");
            int code = connection.getResponseCode();
            if (code != 200) throw new IOException("HTTP " + code);
            ByteArrayOutputStream body = new ByteArrayOutputStream(16384);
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

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            vibrator = vm != null ? vm.getDefaultVibrator() : null;
        } else {
            vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        }

        webView = new WebView(this);
        setContentView(webView);

        speech = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                speechReady = true;
                int result = speech.setLanguage(Locale.UK);
                if (result == TextToSpeech.LANG_MISSING_DATA
                    || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                    speech.setLanguage(Locale.ENGLISH);
                }
            }
        });

        webView.addJavascriptInterface(new NativeTts(), "NativeTts");
        webView.addJavascriptInterface(new NativeHaptics(), "NativeHaptics");

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return localAsset(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost())) {
                    return false;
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

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                                        android.webkit.WebResourceError error) {
                if (request.isForMainFrame()) {
                    runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Unable to load Shop Guide. Check storage or reinstall.", Toast.LENGTH_LONG).show());
                }
            }
        });

        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return localAsset(request.getUrl());
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (!"https".equals(request.getOrigin().getScheme())
                        || !HOST.equals(request.getOrigin().getHost())
                        || !Arrays.asList(request.getResources())
                            .contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                        request.deny();
                        return;
                    }
                    if (cameraRequest != null) cameraRequest.deny();
                    cameraRequest = request;
                    if (checkSelfPermission(Manifest.permission.CAMERA)
                        == PackageManager.PERMISSION_GRANTED) {
                        grantCamera();
                    } else {
                        requestPermissions(new String[]{Manifest.permission.CAMERA},
                            CAMERA_PERMISSION);
                    }
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (cameraRequest == request) cameraRequest = null;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), PICK_PHOTO);
                } catch (ActivityNotFoundException e) {
                    fileCallback.onReceiveValue(null);
                    fileCallback = null;
                    Toast.makeText(MainActivity.this, "No file picker available",
                        Toast.LENGTH_SHORT).show();
                }
                return true;
            }
        });

        webView.loadUrl("https://" + HOST + "/index.html");
    }

    private void grantCamera() {
        if (cameraRequest != null) {
            cameraRequest.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            cameraRequest = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == CAMERA_PERMISSION && cameraRequest != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
                grantCamera();
            } else {
                cameraRequest.deny();
                cameraRequest = null;
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == PICK_PHOTO && fileCallback != null) {
            fileCallback.onReceiveValue(
                WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileCallback = null;
        }
    }

    /** Hardware back: WebView history first, then finish the activity. */
    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (webView != null && webView.canGoBack()) {
                webView.goBack();
                return true;
            }
            finish();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        if (speechReady && speech != null) speech.stop();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (fileCallback != null) {
            fileCallback.onReceiveValue(null);
            fileCallback = null;
        }
        if (cameraRequest != null) {
            cameraRequest.deny();
            cameraRequest = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.setWebViewClient(null);
            webView.setWebChromeClient(null);
            webView.destroy();
            webView = null;
        }
        if (speech != null) {
            speech.shutdown();
            speech = null;
        }
        speechReady = false;
        super.onDestroy();
    }
}
