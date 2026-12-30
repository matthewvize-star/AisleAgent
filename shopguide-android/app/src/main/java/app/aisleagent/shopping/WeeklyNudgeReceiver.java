package app.aisleagent.shopping;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class WeeklyNudgeReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action)
            || "android.intent.action.TIME_SET".equals(action)) {
            WeeklyNudgeScheduler.rescheduleAll(context);
            return;
        }
        if (WeeklyNudgeScheduler.ACTION_FIRE.equals(action)) {
            String kind = intent.getStringExtra(WeeklyNudgeScheduler.EXTRA_NUDGE_ACTION);
            WeeklyNudgeScheduler.onAlarm(context, kind);
        }
    }
}
