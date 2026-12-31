# 04 — Rewarded ad wedge fix, native (paste into Google AI Studio)

Implement exactly this. Constraints: targeted change, no new keystore, bump `sw.js` cache for JS. **Needs a new AAB** — JS-only upload cannot fix this.

## Bug
Rewarded ad worked in Recipes modal but Support card stuck on "The ad is still loading… Try again" forever; Try again did nothing. Root cause: one loaded rewarded ad, modal consumed it; after dismissal native reloads once with no retry/watchdog/try-catch around `RewardedInterstitialAd.load()`. If reload throws or AdMob never calls back, `rewardedLoading` stays `true` forever and prepare/load silently no-ops.

## Approach (do it this way)
Files: `shopguide-android/app/src/main/java/app/aisleagent/shopping/MonetizationManager.java`, `MainActivity.java` (bridge if missing), `aislemate-features.js`.

Native (`MonetizationManager.java`):
1. Wrap rewarded load in try/catch; synchronous throw clears `rewardedLoading` and schedules retry.
2. **30s watchdog**, generation-checked (each load increments generation; stale watchdog callbacks ignored): if still loading with no callback, clear flag and retry.
3. Auto-retry backoff **5s → 15s → 30s → 60s cap**, reset on success. Explicit `prepareRewardedAd()` cancels pending backoff and loads immediately.
4. Consent/init-not-ready schedules retry instead of dropping. Expose `rewardedLoading` (and `interstitialLoading`, file 08) in state JSON to JS.
5. Cancel retries/watchdog on destroy and on ad-free subscribe. Ad-free never loads ads.

JS (`aislemate-features.js`):
6. Single `preloadRewardedAd(force)`; force at app start, More open, Try again tap, back-online; throttled on visibility return.
7. Honest button states: "Loading ad…" disabled while loading; "Try again" only after real failure; ready state when loaded. Same labels in Recipes modal, with 1s poll while modal open.

Apply the **same watchdog/backoff pattern to interstitial load** in file 08 — do not leave one format wedged.

## Tests
JS tests for button states/preload triggers. Java: compile via existing GitHub workflow; report compile result honestly (no Android toolchain = say so). Run full JS suite.

## Acceptance (device, after AAB)
Watch rewarded in Recipes modal → dismiss → More Support shows Loading (disabled) then flips ready → tap plays, grants +5 min. Repeat Support twice. Airplane mode: honest offline message; back online recovers without app restart.
