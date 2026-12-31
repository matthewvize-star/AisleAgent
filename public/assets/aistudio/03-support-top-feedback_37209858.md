# 03 — Support section top of More + feedback buttons (paste into Google AI Studio)

Implement exactly this. Constraints: targeted change, preserve offline/guest/auth/data, bump `sw.js` cache. Ad copy must be neutral (see wording below) — no "support us / helping keep free" incentivising language anywhere in rewarded copy (AdMob compliance).

## Feature
Support card is **first section in More**, containing rewarded button + ⭐ Rate on Play Store + Send feedback in same section.

## Approach (do it this way)
Files: `aislemate-features.js`, `c.js`, tests (`monetization.test.js` / `features-audit.test.js` as appropriate).

1. `ensureSupportCardVisible()`: creates card if missing, **prepends** to More container, re-tops on every More open, `hidden=false`, CSS override so `[hidden]`/display rules cannot bury it, preloads rewarded ad on More open and app start. It must render immediately on assembly — previous bug: card inserted ~570 lines later, buried/detached, never showed.
2. Rewarded button copy exactly: **"Watch a short ad for 5 more ad-free minutes in Recipes"** (button, note and aria-label). Status line honest: loading / ready / failed / ad-free thank-you. Remove all "Support AisleAgent — watch…", "helping keep AisleAgent free" phrasing from rewarded copy. Section heading may stay "Support AisleAgent"; the ad exchange wording must be neutral.
3. **Rate on Play Store** moved into Support section (remove from Share panel in `c.js` — single entry point, no duplicates). Tap sets `aislemate-reviewed-v1` (same as end-of-shop tap-through) and opens Play listing.
4. **Send feedback** in same section: toggles inline form, uses existing `logAnonymousFeedback` with context `more_support`, mailto fallback when offline/guest. Thank-you state after send.
5. Ad-free subscribers: thank-you state instead of rewarded button; Rate + Send feedback still available. No timer/gate anywhere.

## Tests
Assert: Support is first in More, single Rate entry, neutral copy present and incentivising phrases absent, feedback context `more_support`. Run full suite, report count.

## Acceptance
More opens with Support first. Rewarded status honest. Rate opens Play Store. Send feedback expands/sends/thanks. Share panel no longer shows Rate. Ad-free sees thank-you + feedback, no ad button.
