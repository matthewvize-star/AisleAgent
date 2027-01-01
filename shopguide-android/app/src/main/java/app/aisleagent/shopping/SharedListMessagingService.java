package app.aisleagent.shopping;

import android.content.Context;
import android.content.SharedPreferences;

import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.UUID;
import java.util.function.Consumer;

/** FCM for shared lists. The web layer owns Firestore storage; this class owns the device token. */
public class SharedListMessagingService extends FirebaseMessagingService {
    private static final String PREFS = "aislemate_push";
    private static final String KEY_DEVICE_ID = "deviceId";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_PENDING_DELETE = "pendingDelete";
    private static volatile Consumer<String> tokenListener;

    @Override public void onNewToken(String token) {
        Consumer<String> listener = tokenListener;
        // If the app is closed, the next launch calls register() and picks up the new token.
        if (listener != null && prefs(this).getBoolean(KEY_ENABLED, false)) listener.accept(token);
    }

    @Override public void onMessageReceived(RemoteMessage message) {
        // Only reached while the app is in the foreground, where the in-app toast already
        // reports the change. In the background Android shows the notification itself.
    }

    static void setTokenListener(Consumer<String> listener) {
        tokenListener = listener;
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized String deviceId(Context context) {
        String id = prefs(context).getString(KEY_DEVICE_ID, null);
        if (id == null) {
            id = UUID.randomUUID().toString();
            prefs(context).edit().putString(KEY_DEVICE_ID, id).apply();
        }
        return id;
    }

    static void register(Context context) {
        SharedPreferences prefs = prefs(context);
        prefs.edit().putBoolean(KEY_ENABLED, true).apply();
        FirebaseMessaging messaging = FirebaseMessaging.getInstance();
        messaging.setAutoInitEnabled(true);
        if (prefs.getBoolean(KEY_PENDING_DELETE, false)) {
            messaging.deleteToken().addOnCompleteListener(task -> {
                if (task.isSuccessful()) prefs.edit().putBoolean(KEY_PENDING_DELETE, false).apply();
                fetchToken(messaging);
            });
        } else {
            fetchToken(messaging);
        }
    }

    private static void fetchToken(FirebaseMessaging messaging) {
        messaging.getToken().addOnSuccessListener(token -> {
            Consumer<String> listener = tokenListener;
            if (listener != null) listener.accept(token);
        });
    }

    /** Invalidates this device's token. Retried on later launches if it fails (e.g. offline). */
    static void unregister(Context context) {
        SharedPreferences prefs = prefs(context);
        if (!prefs.getBoolean(KEY_ENABLED, false) && !prefs.getBoolean(KEY_PENDING_DELETE, false)) return;
        prefs.edit().putBoolean(KEY_ENABLED, false).putBoolean(KEY_PENDING_DELETE, true).apply();
        FirebaseMessaging messaging = FirebaseMessaging.getInstance();
        messaging.setAutoInitEnabled(false);
        messaging.deleteToken().addOnSuccessListener(
            ignored -> prefs.edit().putBoolean(KEY_PENDING_DELETE, false).apply());
    }

    static void retryPendingDelete(Context context) {
        SharedPreferences prefs = prefs(context);
        if (prefs.getBoolean(KEY_PENDING_DELETE, false) && !prefs.getBoolean(KEY_ENABLED, false)) {
            unregister(context);
        }
    }
}
