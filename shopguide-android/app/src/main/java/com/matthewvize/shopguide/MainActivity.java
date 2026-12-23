package com.matthewvize.shopguide;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import org.json.JSONArray;
import org.json.JSONObject;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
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
    private static final int AUDIO_PERMISSION = 43;
    private static final String HOST = "appassets.androidplatform.net";
    private static final Set<String> ASSETS = new HashSet<>(Arrays.asList(
        "index.html", "c.js", "live-scan.js", "aislemate-features.js", "shopping-core.js", "offline-data.js", "product-catalog.js", "photo-ocr.js", "recipe-catalog.js", "prices.js", "cloud-ocr.js", "manifest.json", "sw.js", "logo.svg"
    ));
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest cameraRequest;
    private PermissionRequest audioRequest;
    private WebView webView;
    private TextToSpeech speech;
    private volatile boolean speechReady;

    private class NativeTts {
        @JavascriptInterface public void buzz() {
            runOnUiThread(() -> webView.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY));
        }
        @JavascriptInterface public void keepAwake(boolean on) {
            runOnUiThread(() -> webView.setKeepScreenOn(on));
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
    }

    private WebResourceResponse localAsset(Uri uri) {
        if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost())) return null;
        String path = uri.getPath();
        if ("/off-search".equals(path)) return productSearch(uri.getQueryParameter("q"), uri.getQueryParameter("store"));
        if (path != null && path.startsWith("/off-product/")) return productByBarcode(path.substring("/off-product/".length()));
        String name = path == null || path.equals("/") ? "index.html" : path.substring(1);
        if (!ASSETS.contains(name) && !name.equals("paddle-ocr.js") && !name.matches("ocr/[A-Za-z0-9._-]+") && !name.matches("assets/[A-Za-z0-9._-]+")) {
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
            connection.setRequestProperty("User-Agent", "AisleMate/1.3 (Android)");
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
            connection.setRequestProperty("User-Agent", "AisleMate/1.2 (Android)");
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

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        webView = new WebView(this);
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        boolean darkMode = (getResources().getConfiguration().uiMode
            & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        frame.setBackgroundColor(darkMode ? 0xFF0E1612 : 0xFFFBFDFA);
        frame.addView(webView);
        setContentView(frame);
        // Keep the page clear of the status bar, navigation bar and keyboard
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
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
        webView.addJavascriptInterface(new NativeTts(), "NativeTts");
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return localAsset(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost())) return false;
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
                return localAsset(request.getUrl());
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
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), PICK_PHOTO);
                } catch (ActivityNotFoundException e) {
                    fileCallback.onReceiveValue(null);
                    fileCallback = null;
                    Toast.makeText(MainActivity.this, "No file picker available", Toast.LENGTH_SHORT).show();
                }
                return true;
            }
        });
        webView.loadUrl("https://" + HOST + "/index.html");
    }

    @Override public void onBackPressed() {
        webView.evaluateJavascript("window.appBack && window.appBack()", handled -> {
            if (!"true".equals(handled)) {
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Exit AisleMate?")
                    .setMessage("Are you sure you want to close AisleMate?")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Exit", (d, w) -> finish())
                    .show();
            }
        });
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

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == CAMERA_PERMISSION && cameraRequest != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) grantCamera();
            else {
                cameraRequest.deny();
                cameraRequest = null;
            }
        } else if (requestCode == AUDIO_PERMISSION && audioRequest != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) grantAudio();
            else {
                audioRequest.deny();
                audioRequest = null;
            }
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == PICK_PHOTO && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileCallback = null;
        }
    }

    @Override protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        if (cameraRequest != null) cameraRequest.deny();
        if (audioRequest != null) audioRequest.deny();
        if (webView != null) webView.destroy();
        if (speech != null) speech.shutdown();
        super.onDestroy();
    }
}
