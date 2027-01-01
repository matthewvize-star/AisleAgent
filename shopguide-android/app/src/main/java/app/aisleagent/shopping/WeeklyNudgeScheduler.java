package app.aisleagent.shopping;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.Random;
import java.util.TimeZone;

final class WeeklyNudgeScheduler {
    static final String CHANNEL_ID = "weekly_nudges";
    static final String PREFS = "aislemate_weekly_nudges";
    static final String EXTRA_NUDGE_ACTION = "nudgeAction";
    static final String ACTION_PLAN = "plan";
    static final String ACTION_COOK = "cook";
    static final String ACTION_FIRE = "app.aisleagent.shopping.WEEKLY_NUDGE";

    private static final int REQ_PLAN = 7101;
    private static final int REQ_COOK = 7102;
    private static final int NOTIFY_PLAN = 7201;
    private static final int NOTIFY_COOK = 7202;

    static final String[] PLAN_COPY = {
        "What's for dinner this week? Worth a look before the big shop.",
        "Sunday morning. A quiet moment to plan the week's dinners.",
        "The weekly shop is easier with a few dinners in mind.",
        "If you've a minute, jot down the week's dinners.",
        "Plan dinner for the week before the trolley fills up.",
        "A short dinner list now saves a wander round the shop later.",
        "Sunday. Time to think about the week's dinners, if you fancy it.",
    };

    static final String[] COOK_COPY = {
        "There's still food in from the shop. Worth making dinner this weekend.",
        "Friday. Something from the last shop might do for dinner.",
        "If takeaway can wait, there's probably a dinner in the cupboard.",
        "Before the weekend shop, last shop's ingredients may still cover dinner.",
        "The fridge still has last shop's ingredients. A home-cooked dinner is an option.",
        "You've already got the makings of dinner from the last shop.",
        "Friday morning. See what last shop can still make for dinner.",
    };

    private WeeklyNudgeScheduler() {}

    static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Weekly reminders",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription("Optional Sunday dinner-planning and Friday cook-at-home reminders.");
        nm.createNotificationChannel(channel);
    }

    static boolean notificationsAllowed(Context context) {
        if (Build.VERSION.SDK_INT >= 33) {
            return context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        }
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && nm.areNotificationsEnabled();
    }

    static void applyFromJson(Context context, String raw) {
        SharedPreferences.Editor editor = prefs(context).edit();
        try {
            JSONObject obj = raw == null || raw.isEmpty() ? new JSONObject() : new JSONObject(raw);
            writeNudge(editor, "plan", obj.optJSONObject("plan"), 0, 10, 0);
            writeNudge(editor, "cook", obj.optJSONObject("cook"), 5, 10, 0);
            if (obj.has("lastPlanLine")) editor.putString("lastPlanLine", obj.optString("lastPlanLine", ""));
            if (obj.has("lastCookLine")) editor.putString("lastCookLine", obj.optString("lastCookLine", ""));
        } catch (Exception ignored) {
            writeNudge(editor, "plan", null, 0, 10, 0);
            writeNudge(editor, "cook", null, 5, 10, 0);
        }
        editor.apply();
        rescheduleAll(context);
    }

    private static void writeNudge(SharedPreferences.Editor editor, String kind, JSONObject obj, int weekday, int hour, int minute) {
        boolean enabled = true;
        int day = weekday;
        int hr = hour;
        int min = minute;
        if (obj != null) {
            enabled = obj.optBoolean("enabled", true);
            day = clamp(obj.optInt("weekday", weekday), 0, 6);
            hr = clamp(obj.optInt("hour", hour), 0, 23);
            min = clamp(obj.optInt("minute", minute), 0, 59);
        }
        editor.putBoolean(kind + "Enabled", enabled);
        editor.putInt(kind + "Weekday", day);
        editor.putInt(kind + "Hour", hr);
        editor.putInt(kind + "Minute", min);
    }

    static void rescheduleAll(Context context) {
        Context app = context.getApplicationContext();
        ensureChannel(app);
        scheduleOne(app, ACTION_PLAN);
        scheduleOne(app, ACTION_COOK);
    }

    static void cancelAll(Context context) {
        cancelOne(context, ACTION_PLAN);
        cancelOne(context, ACTION_COOK);
    }

    static void scheduleOne(Context context, String kind) {
        SharedPreferences p = prefs(context);
        boolean enabled = p.getBoolean(kind + "Enabled", true);
        if (!enabled || !notificationsAllowed(context)) {
            cancelOne(context, kind);
            return;
        }
        int weekday = p.getInt(kind + "Weekday", ACTION_COOK.equals(kind) ? 5 : 0);
        int hour = p.getInt(kind + "Hour", ACTION_COOK.equals(kind) ? 10 : 10);
        int minute = p.getInt(kind + "Minute", 0);
        long triggerAt = nextFireMillis(weekday, hour, minute, System.currentTimeMillis());
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = fireIntent(context, kind);
        if (Build.VERSION.SDK_INT >= 23) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        } else {
            am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        }
    }

    static void cancelOne(Context context, String kind) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(fireIntent(context, kind));
    }

    static void onAlarm(Context context, String kind) {
        if (!ACTION_PLAN.equals(kind) && !ACTION_COOK.equals(kind)) return;
        SharedPreferences p = prefs(context);
        if (!p.getBoolean(kind + "Enabled", true) || !notificationsAllowed(context)) {
            cancelOne(context, kind);
            return;
        }
        showNotification(context, kind);
        scheduleOne(context, kind);
    }

    static long nextFireMillis(int weekday, int hour, int minute, long nowMs) {
        Calendar cal = Calendar.getInstance(TimeZone.getDefault());
        cal.setTimeInMillis(nowMs);
        int currentDow = cal.get(Calendar.DAY_OF_WEEK); // Sunday = 1
        int targetDow = clamp(weekday, 0, 6) + 1;
        int daysAhead = (targetDow - currentDow + 7) % 7;
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (daysAhead == 0 && cal.getTimeInMillis() <= nowMs) daysAhead = 7;
        if (daysAhead > 0) cal.add(Calendar.DAY_OF_YEAR, daysAhead);
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= nowMs) {
            cal.add(Calendar.DAY_OF_YEAR, 7);
            cal.set(Calendar.HOUR_OF_DAY, hour);
            cal.set(Calendar.MINUTE, minute);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
        }
        return cal.getTimeInMillis();
    }

    private static PendingIntent fireIntent(Context context, String kind) {
        Intent intent = new Intent(context, WeeklyNudgeReceiver.class);
        intent.setAction(ACTION_FIRE);
        intent.putExtra(EXTRA_NUDGE_ACTION, kind);
        int req = ACTION_COOK.equals(kind) ? REQ_COOK : REQ_PLAN;
        return PendingIntent.getBroadcast(
            context,
            req,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static void showNotification(Context context, String kind) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        ensureChannel(context);
        String body = pickLine(context, kind);
        String title = ACTION_COOK.equals(kind) ? "Skip the takeaway this week" : "This week's dinners";
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra(EXTRA_NUDGE_ACTION, kind);
        int notifyId = ACTION_COOK.equals(kind) ? NOTIFY_COOK : NOTIFY_PLAN;
        PendingIntent pending = PendingIntent.getActivity(
            context,
            notifyId,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, CHANNEL_ID)
            : new Notification.Builder(context);
        builder.setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(pending);
        if (body.length() > 48) {
            builder.setStyle(new Notification.BigTextStyle().bigText(body));
        }
        nm.notify(ACTION_COOK.equals(kind) ? "weekly-cook" : "weekly-plan", notifyId, builder.build());
    }

    static String pickLine(Context context, String kind) {
        String[] pool = ACTION_COOK.equals(kind) ? COOK_COPY : PLAN_COPY;
        String key = ACTION_COOK.equals(kind) ? "lastCookLine" : "lastPlanLine";
        SharedPreferences p = prefs(context);
        String last = p.getString(key, "");
        int choices = 0;
        for (String line : pool) {
            if (!line.equals(last)) choices++;
        }
        String[] bag = choices > 0 ? new String[choices] : pool;
        if (choices > 0) {
            int i = 0;
            for (String line : pool) {
                if (!line.equals(last)) bag[i++] = line;
            }
        }
        String pick = bag[new Random().nextInt(bag.length)];
        p.edit().putString(key, pick).apply();
        return pick;
    }

    private static int clamp(int value, int min, int max) {
        return Math.min(max, Math.max(min, value));
    }
}
