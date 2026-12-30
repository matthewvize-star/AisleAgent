# R8 / ProGuard keep rules for AisleAgent Android WebView + AdMob + UMP + Billing

# Preserve WebView JavaScript bridge methods
-keepattributes JavascriptInterface
-keepattributes *Annotation*
-keepclassmembers class app.aisleagent.shopping.MainActivity$NativeTts {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class app.aisleagent.shopping.MainActivity$NativeMonetization {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class app.aisleagent.shopping.MainActivity$NativeNotify {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class app.aisleagent.shopping.WeeklyNudgeReceiver { *; }
-keep class app.aisleagent.shopping.WeeklyNudgeScheduler { *; }
-keepclassmembers class app.aisleagent.shopping.MainActivity$NativeGoogleAuth {
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve AndroidX Credential Manager & Google Identity classes
-keep class androidx.credentials.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }

# Preserve Google Mobile Ads & UMP callbacks / mediation classes
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.ump.** { *; }

# Preserve Google Play Billing classes
-keep class com.android.billingclient.** { *; }

# Preserve WorkManager / Room constructors referenced by play-services-ads
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class * extends androidx.work.InputMerger { <init>(); }
