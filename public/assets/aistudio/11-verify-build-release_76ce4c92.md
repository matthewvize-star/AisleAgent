# 11 — Verify, build, release (paste into Google AI Studio last)

Do not claim done until every box is evidenced. Report exact numbers, not "all good".

## 1. Code verification
- [ ] Full JS test suite: exact pass count, zero failures (prepared baseline 287/287)
- [ ] Grep sweep: no "no interstitial" policy claim, no "support us/helping keep free" rewarded copy, no 10/15-min Recipes copy (5 everywhere), `sw.js` cache bumped, kill switch present
- [ ] Java compiles (GitHub workflow "Build signed Google Play AAB", branch main, test-ads **unchecked** for Play, versionCode auto or **>38**, never new keystore)
- [ ] Firestore named DB unchanged; rules changes flagged for owner publish to named DB, not claimed deployed

## 2. Device P0 pass (real phone, upgrade-install over current build)
1. Fiancée cold, no prompts: add item, mark Didn't have (modal), send feedback — each <10s unaided.
2. Full shop Shop/List/Scanner/end-of-shop: zero ads, zero unsolicited modals.
3. Guest offline shop works; signed-in shared add/tick/qty-untick two devices; changelog ⓘ both ends.
4. Search: "Cow and" £11/£13.70 est.; "Tes bags" → Tea bags; "nappies" → Nappies not Apples.
5. Rewarded: Support top of More, plays, grants +5 once; early close no grant; airplane graceful; repeat after modal rewarded (wedge fix).
6. Recipes: browse >5min chip flips no lock; leave warning Stay/Leave; 20s hop no ad; decline rewarded leave again no second ad; first recipe free popup; ad-free sees nothing; consent reject still usable.
7. Scan signed-in sharing on → new Firestore `scans` doc shows `aisle` + `store`.

## 3. Release gates (owner + you confirm)
- [ ] Ban list set + banner refresh checked + UMP live (file 10) BEFORE first interstitial serves
- [ ] Privacy policy published, Play Data Safety/Contains ads/Advertising ID aligned (file 09)
- [ ] Closed testers ≥12 opted in; do not break 14-day clock with unstable build
- [ ] Kill switch rehearsed: pause interstitial unit in AdMob console

## NO-GO
Java/sign-in/sync break, ad late over List, subscriber sees ad, Didn't-have needs explaining, ban list/UMP not set → fix or ship with `recipesInterstitialEnabled:false` rather than delay everything. Owner decision overrides split-launch advice: go live earning, guardrails on.

## Final report format
Files changed per area · test count · AAB versionCode/name · device-tested vs not · console steps still owed by owner.
