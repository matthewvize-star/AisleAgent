# AisleAgent — implementation pack for Google AI Studio (paste this first)

You are implementing prepared, already-designed changes to the existing AisleAgent app in this repo. Do NOT redesign, do NOT freestyle a different approach. Follow each numbered file I paste you, in order, exactly as specified. If the current code already does part of it, verify and keep it — do not duplicate. If something in a file contradicts the actual code, stop and tell me the exact file/line instead of guessing.

## Order (paste one at a time, wait for me between files)
1. `01-cow-gate-formula-prices.md` — formula price estimates
2. `02-list-change-log.md` — ⓘ change log on shared lists
3. `03-support-top-feedback.md` — Support section top of More + feedback buttons
4. `04-rewarded-ad-wedge-fix.md` — rewarded ad never-ready bug (native)
5. `05-tes-bags-typo-search.md` — 3-letter typo search
6. `06-didnt-have-modal-only.md` — "Didn't have" only in Shop item modal
7. `07-recipes-ad-state-machine.md` — Recipes 5-min ad window logic
8. `08-recipes-ad-ui-native.md` — Recipes ad UI + native interstitial
9. `09-privacy-policy-and-docs.md` — privacy/terms/docs honesty
10. `10-admob-ban-list-console.md` — OWNER console steps, NOT code (do not implement)
11. `11-verify-build-release.md` — full test, build, release checklist

## Hard constraints (apply to every file)
- Targeted changes to the existing app only. Preserve: offline-first use **without signing in**, existing user accounts and shopping data, existing SQLite/local storage, schema and migrations.
- Do NOT remove Google authentication. Do NOT make sign-in mandatory. No paid auth services. No hardcoded credentials/tokens/secrets. AdMob/Firebase public client IDs already in repo are identifiers, keep as-is.
- **Never generate a new keystore / signing key.** Same signing key forever. Signing stays env/GitHub-secrets only.
- Firestore is a **named database** `ai-studio-shoppinghelper-b4a1c2c6-da8f-4ec9-b578-a34a337eb758`, NOT `(default)`. Do not change that. Committing `firestore.rules` does not deploy them — flag rules changes for owner publish, never claim deployed.
- Package `app.aisleagent.shopping`. Next AAB **versionCode must be > 38** (38/1.6 already uploaded). Check real `shopguide-android/app/build.gradle` / workflow inputs — ignore any checklist saying versionCode 11.
- Bump service-worker cache in `sw.js` on every JS/CSS change (prepared set ends at `aislemate-v135`; if current differs, bump from current, never go backwards). Update any test asserting cache version.
- Shop/List flow is sacred: no ad ever interrupts Shop, List, adding items/ingredients, scanner, or end-of-shop.
- Prices are estimates: always label `~£X est.`, never claim official retailer prices. Retailer names in plain text only, no logos/endorsement.
- Do not claim success unless tested. Report per file: files changed, tests run + result, what is NOT device-tested.

## Acceptance for whole pack
- Full JS test suite passes (prepared baseline 287/287; your count may differ if repo drifted — report exact count, zero failures).
- Guest offline: create list, add/search items, shop, tick — no sign-in prompt, no ad gate.
- Signed-in shared list still syncs both directions; quantity increase on ticked item unticks.
- No ad in Shop/List/add/scanner/end-of-shop/open/exit/Back. Ad-free subscriber sees no banner/interstitial/rewarded gate/timer.
- AAB builds via existing GitHub workflow only, versionCode > 38, test-ads unchecked for Play.

Reply now with: current branch/baseline you see, test command you will use, and confirm constraints. Do not start file 01 until I paste it.
