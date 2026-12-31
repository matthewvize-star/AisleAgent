# 07 — Recipes ad state machine: 5-min unlimited (paste into Google AI Studio)

Implement exactly this logic. Constraints: Recipes is the draw and earns; Shop/List sacred; preserve offline/guest/auth/data; bump `sw.js` cache. UI/native wiring is file 08 — this file is pure logic + config + tests.

## Model (owner decision, final)
Recipes **never locks**, browse unlimited. **5-minute ad-free window** counts foreground Recipes time only. Expired + leave Recipes → warn (file 08) → confirm → one interstitial → timer resets with banked +5 quiet period. Rewarded offered on return to Recipes. First recipe add free. Ad-free subscribers: nothing.

## Approach (do it this way)
Files: `recipe-access.js` (pure state machine, UMD so Node tests import it), `monetization-config.js`, `tests/recipe-access.test.js`.

Config (`monetization-config.js`):
```js
interstitialsEnabled: true,
recipesInterstitialEnabled: true, // kill switch: false stops Recipes-exit interstitial
recipesFreeMs: 5 * 60 * 1000,
rewardFreeDurationMs: 5 * 60 * 1000,
adFreeSubscriptionProductId: "ad_free_monthly",
adFreeSubscriptionBasePlanId: "monthly",
adFreeSubscriptionPriceLabel: "£1.49", // keep £1.49 at launch
quietTabs: ["list", "recipes", "lists"], // banner tabs; never Shop
```

State machine constants: `WINDOW_MS=5min`, `REWARD_MS=5min`, `GRACE_MS=20s`, `DAILY_CAP=2`, `MIN_GAP_MS=25min`, `FULLSCREEN_GAP_MS=10min`, auto-grant cooldown 12h, offer-suppress 12h, storage key `aislemate-recipe-access-v1`. Persisted state, normalised/clamped on load, monotonic elapsed (clock rollback/DST safe; absurd elapsed forgiven).

Functions: `ensureFirstOpen`, `clearDebtOnLaunch` (relaunch forgives debt, no ad on open), `enterRecipes`, `advance(elapsedMs)` foreground only, `grant(ms)`, `forgive(reason)`, `decideLeave(opts)`, `recordInterstitialShown`, `recordFullScreenAd`, `shouldOfferRewarded`.

`decideLeave` guards — return forgive/skip if ANY: ad-free, kill switch off, window remaining, first-ever session, existing-user migration grace exit, accidental entry/hop <20s, already shown for this expiry (once per expiry), cap 2/day reached, <25min since last interstitial, <10min since any full-screen ad, offline/no-fill/not preloaded, destination via Back/programmatic nav (only deliberate tab tap counts). Banked +5 starts on **next Recipes entry**, does not burn while shopping. Interstitial +5 is internal quiet period — **never promised as reward in any copy** (compliance: promising it reclassifies as rewarded inventory).

First recipe add: free, grants/extends window, popup in file 08. Rewarded grant via native earn-count increase only; no double-grant from native wall clock; JS foreground state is authoritative.

## Tests
Rewrite `tests/recipe-access.test.js` (~7 tests): window expiry, once-per-expiry, cap/gaps, 20s grace forgiven, banked starts on entry, first-session/migration grace, clock rollback, decline-rewarded leaves again = no second ad. Run full suite.

## Acceptance
Logic unit-tested; no path shows ad without preceding granted window that ran and expired in Recipes; every skip forgives debt (never deferred/late).
