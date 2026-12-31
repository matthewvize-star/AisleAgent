# 08 — Recipes ad UI + native interstitial (paste into Google AI Studio)

Implement exactly this, on top of file 07 logic. Constraints: Shop/List/add/end-of-shop/scanner/open/exit/Back NEVER trigger ads. Bump `sw.js` cache. Needs new AAB (native).

## UI (aislemate-features.js, c.js)
1. **Chip in Recipes:** calm, minute-level, no red/pulse: "Ad-free for about X more minutes" → expired: **"Recipes still open · 1 ad when you leave"**. Never "Time's up / Expired / Unlock / Watch to continue". Ad-free: no chip.
2. **Warn on leave:** expired + deliberate tab tap out of Recipes → popup BEFORE navigation, only if interstitial preloaded and `decideLeave` allows:
   > "Leaving Recipes for {Shop/List/More}? A short ad will show first. Recipes stay open if you stay."
   Buttons **Leave Recipes / Stay browsing**, equal prominence, no countdown/pre-select. Back/Escape = Stay. Confirm + ready → interstitial immediately, then land on destination. Not ready/failed → skip, debt forgiven, go straight to destination. **Never show late over List/Shop.**
3. Distinguish deliberate tab taps from programmatic navigation (tab-nav flag in `c.js`); programmatic/Back/deep-link never warns or shows.
4. **First recipe add free:** popup "First one's on us — ingredients added to your list — no ad this time." Buttons Keep browsing / See my list. Hook all add paths incl. picker. Grants/extends window (file 07).
5. **Rewarded on return** to Recipes only when no window remains: "Want 5 more ad-free minutes? Watch a short ad for 5 more ad-free minutes in Recipes. Or just carry on — recipes stay open either way." [Watch ad] [No thanks, carry on]. Decline suppresses re-ask 12h, browsing unaffected. Neutral copy only, no "support us".
6. **Banner:** List/Recipes/More only, never Shop; reserved slot, never overlaps content/nav; ad-free destroys/hides. Existing banner logic: keep, verify.
7. Preload interstitial **only during Recipes** (JS-driven); remove auto-load on init/resume.

## Native (MonetizationManager.java, MainActivity.java)
8. `prepareInterstitialAd()` JS bridge in `MainActivity.java` mirroring `prepareRewardedAd()`. Native backstop `INTERSTITIALS_ENABLED=true`, 20-min native cooldown, ad-free never loads/shows.
9. Interstitial load: same anti-wedge pattern as file 04 — try/catch, 30s generation-checked watchdog, backoff 5/15/30/60s, explicit prepare cancels backoff, `interstitialLoading` in state JSON, cancel on destroy/subscribe.
10. Reward duration 10→5 min native; remove native wall-clock reward guard (JS state authoritative). Closeable within 15s, clear close button; test small phone + tablet.

## Tests
`tests/monetization.test.js`, `recipe-access.test.js`, `bugfix-regressions.test.js`: warn copy/buttons, Back=Stay, preload-or-skip, never-trigger list, neutral rewarded copy, kill switch. Java compiles via GitHub workflow — report honestly. Full JS suite.

## Acceptance (device after AAB)
Browse Recipes >5min: chip flips, no lock. Tap List → warning → Stay (still Recipes) → Leave → interstitial → lands List. Return: chip ad-free ~5, no offer. Hop out/back <20s: no ad, no ask. Decline rewarded, leave again: no second ad. Airplane expired leave: no warning/ad. Ad-free: nothing anywhere. Full shop: zero ads.
