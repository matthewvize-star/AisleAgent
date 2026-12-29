AISLEMATE / AISLEAGENT — FULL ROLLOUT PLAN, REPORT AND IMPLEMENTATION GUIDE
For Google AI. Prepared 28 December 2026 from a completed investigation of the repository.
Repository: https://github.com/matthewvize-star/AisleAgent.git
Package: app.aisleagent.shopping · Firebase project: thinking-trees-x3zd3
Current version defaults in shopguide-android/app/build.gradle: versionCode 10, versionName 1.3 (overridable via SHOPGUIDE_VERSION_CODE / SHOPGUIDE_VERSION_NAME env or Gradle properties). PLAY_STORE_CHECKLIST.md is partly stale (it says versionCode 2 / 1.1 and cache aislemate-v70) — update it as part of this work.

STATUS UPDATE — 29 December 2026 (read this first)
Google sign-in is RESOLVED and confirmed working on the owner's phone. Do NOT re-investigate the login failure. What fixed it: the installed build's signing certificate fingerprints were missing from Firebase. The owner added SHA-1 4A:B6:A2:84:BB:EA:A6:C5:C2:8F:9F:32:A6:43:E2:25:B7:58:BE:6C and SHA-256 0A:38:A3:44:76:27:21:9A:83:02:1E:86:9F:45:1F:40:E7:47:A0:60:DC:E6:89:63:B1:0A:E4:BF:1E:71:E3:D6 in Firebase (project thinking-trees-x3zd3, Android app app.aisleagent.shopping), and sign-in then worked on the existing install with no reinstall or update. The sign-in material in Part 2 and Appendix A is kept as a record of what was done and what worked, plus two small tidy-ups (refresh google-services.json so the registered fingerprints are recorded in the repo; apply the error-handling patch so a future failure is not mislabelled as a cancellation). Treat those as housekeeping, not a bug hunt, and do not change the working auth flow.

YOUR JOB
You have access to the GitHub repository and the databases/Firebase. Use all of it. Freestyle it: change whatever code, config, database, rules, Play/Firebase console settings you need to change, commit and push, run the builds and tests, and keep going until the open workstreams below are done and verified. Don't stop to ask questions; make sensible product decisions where this plan leaves a choice, and report what you decided.

WORKSTREAM 1 — Google sign-in failure "[16] Account reauth failed": RESOLVED (see status update above; record kept in Part 2 / Appendix A).
WORKSTREAM 2 — Add an ad-free subscription at 99p/month, alongside the existing £2.99 one-time ad-free unlock.
WORKSTREAM 3 — Barcode scan logs: only save a scan log to Firestore when the user is signed in, and lock the "scans" collection down in the security rules (Part 3A).
WORKSTREAM 4 — Owner-agreed additions (Part 3B): minimal analytics funnel; scan-sharing consent toggle + unknown-barcode contribution; end-of-shop refinement KEEPING the existing workflow/order (approved mockup; compressed redesign rejected; Scan barcode button removed from that screen; review card stays in the flow as the primary route to leaving a review); camera scanner auto-recovery; home-screen shortcuts; optional actual till total recorded anonymously; and a "Batched up for you" card on the 5-Day Dinner Planner only. Note the owner's correction on review prompts: the end-of-shop summary happens BEFORE the tills, so do not treat that moment as a post-shop rating moment (see Part 3B).

Ship Workstreams 2, 3 and 4 in one release if practical (one version bump, one staged rollout), because both need a Play Console upload and review anyway. The complete sign-in investigation report is appended at the end of this document (Appendix A) for reference — it records what was found, what was already changed in a local patch (branch fix/google-signin-reauth-16, commit d8bff95, not pushed), and what actually fixed it. Read it before touching auth code, and then leave the working auth flow alone.

================================================================
PART 1 — WHERE THE APP STANDS TODAY (verified from the repo)
================================================================
- Native Android WebView wrapper (shopguide-android, minSdk 24, compile/target SDK 36, AGP 8.13.2, Gradle 8.13, JDK 17). Web UI in bundled assets (index.html, aislemate-features.js ~10,900 lines, c.js, household-sync.js, monetization-config.js).
- Auth: Credential Manager button flow in MainActivity.java -> Google ID token -> Firebase JS signInWithCredential in household-sync.js. Guest mode + offline-first use exist and must keep working.
- Ads: AdMob banner (above bottom nav, never on Shop/tour), interstitial (natural pauses, cooldowns), rewarded interstitial (unlocks "Plan 5 dinners for me", grants 15-min pop-up pause). UMP GDPR/UK consent via user-messaging-platform 4.0.0. Production AdMob IDs are defaults in build.gradle/build scripts/monetization-config.js; debug/test builds force Google test IDs.
- Billing today: Google Play Billing Library 9.2.1 (com.android.billingclient:billing:9.2.1), ONE product only:
  * remove_ads — one-time in-app product, £2.99, permanently disables all ad formats and unlocks the planner.
  * MonetizationManager.java (1,345 lines) owns billing: BillingClient with enableAutoServiceReconnection(), PendingPurchasesParams.enableOneTimeProducts(), queryProductDetailsAsync (ProductType.INAPP only), queryPurchasesAsync (INAPP only), acknowledgeIfNeeded(), cached offline entitlement in SharedPreferences (KEY_AD_FREE_CACHE), restore on demand and re-check on resume.
  * Product ID is injected as BuildConfig.REMOVE_ADS_PRODUCT_ID from env SHOPGUIDE_REMOVE_ADS_ID / property removeAdsProductId / default 'remove_ads' (build.gradle line ~38, buildConfigField line ~103).
  * JS bridge: MainActivity.NativeMonetization exposes getStateJson(), purchaseRemoveAds(), restorePurchases(), ad controls. State JSON includes adFree, priceLabel, billingReady, billingBusy, statusMessage, consent/ad fields.
  * Paywall UI: aislemate-features.js section 7a (~line 8475 onwards). readMonState() parses native state; renderAdFreeCard() (~line 9085) renders the "Ad-free version" settings card on the More tab: subtitle "£2.99 one-time · removes all ads & unlocks planner", note text says "One-time purchase via Google Play (no subscription)", buy button "Remove all ads · £2.99", restore button, privacy options/policy links. Fallback price from monetization-config.js adFreePriceLabel "£2.99"; on Android the localized Play price replaces it.
  * monetization-config.js holds adFreePriceLabel, removeAdsProductId, privacy/terms URLs, AdMob unit IDs, optional web checkout URL (empty).
  * privacy-policy.html and terms-of-service.html describe remove_ads as a one-time upgrade. MONETIZATION.md documents the £2.99 setup. tests/monetization.test.js asserts config values, bridge methods, state keys, and docs content.
- Builds: .github/workflows/build-apk.yml (signed APK, dist/AisleAgent.apk, device QA) and build-aab.yml (signed Play AAB). Signing via GitHub secrets SHOPGUIDE_KEYSTORE / SHOPGUIDE_STORE_PASSWORD / SHOPGUIDE_KEY_ALIAS / SHOPGUIDE_KEY_PASSWORD.
- Launch context: PLAY_STORE_CHECKLIST.md targets a 1 Jan 2027 Play launch, notes the possible 14-day closed-testing requirement (12 testers) for new personal developer accounts, licence-tester billing tests, Data safety form, store listing assets. Reconcile this plan with that checklist and update the checklist.

================================================================
PART 2 — WORKSTREAM 1: GOOGLE SIGN-IN — RESOLVED, KEPT AS A RECORD (full spec in Appendix A)
RESOLVED 28 December 2026: adding the missing signing SHA-1/SHA-256 fingerprints in Firebase (see the status update at the top) made Google sign-in work on the owner's phone. No further login investigation is needed. Remaining housekeeping only: refresh google-services.json into the repo, and apply the error-handling patch so future failures are reported truthfully instead of as cancellations. The summary below is the record of the diagnosis and the patch.
================================================================
Root cause in one paragraph: Play services reports "[16] Account reauth failed" as a cancellation exception during Google credential retrieval (before Firebase); the old code prefixed it with "Sign-in cancelled:", hiding that Google could not verify the installed build — most likely because the installed build's signing-certificate SHA-1 is not registered on an Android OAuth client for app.aisleagent.shopping. Package and web client ID (8462655381-54ut26vnu6gsqof3tsvvfpnm71t5pn52.apps.googleusercontent.com) are verified correct. Only two SHA-1 fingerprints were recorded in google-services.json (97:60:…:25:AE and D2:A7:…:F3:75); debug, upload, and Play App Signing keys all need registering.
Already implemented in the local patch (apply or re-implement per Appendix A section 5): reauth-vs-cancellation classification with coded errors, offline preflight, signing SHA-1 surfaced in the error/logs (tag AisleAuth), request-scoped native results, JS cancellation suppression and stage-aware Firebase errors, google-services.json moved to shopguide-android/app/, Gradle web-client-ID validation, scripts/check-google-signin-config.js wired into build-apk.sh (fail if APK signing SHA-1 unregistered) and build-aab.sh (warn-only + Play App Signing reminder), docs/GOOGLE_SIGN_IN.md, tests/google-signin.test.js, service-worker cache bump.
Your remaining sign-in work: push the code; establish which SHA-1s are missing (Play Console App integrity, upload key, debug key); register them in Firebase; confirm Google provider + OAuth consent/test users; check Firestore rules; refresh google-services.json; run Actions builds; verify sign-in/cancel/offline/sign-out/session-restore/guest on a real build.

================================================================
PART 3 — WORKSTREAM 2: AD-FREE SUBSCRIPTION, 99p/MONTH
================================================================
3.1 Product decision (already made by the owner)
- ADD a monthly auto-renewing subscription that gives the same ad-free entitlement as remove_ads (all banner/interstitial/rewarded ads off, planner unlocked) for £0.99/month.
- KEEP the existing £2.99 one-time remove_ads product. Existing buyers keep permanent ad-free; never take it away, never charge them again.
- Positioning note: £2.99 lifetime pays for itself in 3 months versus 99p/month, so present the one-time option as the better-value "pay once" choice and the subscription as the low-commitment option. Do not hide either price, do not pre-select the subscription, no dark patterns.
- No free trial and no introductory offer unless you decide otherwise and say so in your report (a trial complicates the paywall disclosures; 99p is already the low-friction offer). If you add one, the UI must state trial length, price after trial, and auto-renew terms before purchase.

3.2 Play Console product setup
- Play Console -> Monetise -> Products -> Subscriptions -> Create subscription:
  * Product ID: ad_free_monthly (must match code exactly; IDs are permanent and cannot be reused after deletion, so get it right first time).
  * Name: "Ad-free monthly" (user-visible). Description: "Removes all ads and unlocks the dinner planner. Renews monthly, cancel anytime in Google Play."
  * Base plan: ID monthly, auto-renewing, billing period 1 month, price £0.99 GBP, set prices for other regions (let Google convert, then sanity-check the converted prices). Activate the base plan.
  * Grace period: enable (e.g. 7 days) and account hold: enable, so a failed renewal payment doesn't instantly drop the user back into ads. Resubscribe: allow.
  * Tax/category settings per Play requirements; confirm the merchant/payments profile is complete or the product cannot be sold.
- Keep remove_ads active at £2.99.
- Add licence tester accounts (Play Console -> Setup -> Licence testing) for QA; subscription renewals are accelerated for licence testers (a month renews in minutes), which is how you test renewal/cancel/expiry quickly.
- Note: a subscription product only becomes purchasable once the app version containing the billing code is on a track the tester/user can install, and product changes can take a few hours to propagate. Create the product BEFORE the release build goes to testers.

3.3 Native billing changes — MonetizationManager.java
Current state: single INAPP product, single boolean adFree, cached boolean entitlement. Target state: entitlement = lifetimeOwned OR subscriptionActive; the rest of the ads logic keeps keying off the single adFree boolean so banner/interstitial/rewarded code does not change.
- Add constants/state: subscription ProductDetails, subscriptionPriceLabel (localized, from the base-plan offer pricing phases), subscriptionActive, subscriptionAutoRenewing, lifetimeOwned, per-product billingReady flags (one product failing to load must not block the other).
- BuildConfig: add AD_FREE_SUBSCRIPTION_PRODUCT_ID injected like REMOVE_ADS_PRODUCT_ID (env SHOPGUIDE_AD_FREE_SUBSCRIPTION_ID / property adFreeSubscriptionProductId / default 'ad_free_monthly') in build.gradle.
- BillingClient setup: keep enableAutoServiceReconnection(). PendingPurchasesParams: keep enableOneTimeProducts(); also enable prepaid plans only if you ever offer prepaid — not needed for auto-renewing. Subscription pending purchases (e.g. cash payment methods) must be handled via PurchaseState.PENDING like the one-time flow.
- queryProductDetailsAsync: query BOTH products — remove_ads as ProductType.INAPP and ad_free_monthly as ProductType.SUBS (separate calls per type, or one call with both Product entries each carrying its type). Parse subscriptionOfferDetails: choose the offer whose basePlanId is 'monthly' with no offerId (the base offer); read its offerToken for launchBillingFlow and its pricingPhases for the recurring formatted price + billing period to display. Handle unfetched products per product and surface a per-product issue string for diagnostics, not a single global failure.
- queryPurchasesAsync: query BOTH ProductType.INAPP and ProductType.SUBS on start, on resume, and on restore. Entitlement logic:
  * lifetimeOwned = a PURCHASED remove_ads purchase exists.
  * subscriptionActive = a PURCHASED ad_free_monthly purchase exists (queryPurchases returns active subscriptions including cancelled-but-not-yet-expired and grace-period ones; account-hold/paused ones are not returned, which correctly means no entitlement then).
  * adFree = lifetimeOwned || subscriptionActive. Acknowledge every PURCHASED purchase of either product if not acknowledged (unacknowledged purchases auto-refund after 3 days).
  * Record subscriptionAutoRenewing from Purchase.isAutoRenewing() so the UI can say "renews monthly" vs "ends at the end of the current period".
  * Pending purchases: show "Purchase is pending with Google Play", do not grant entitlement until PURCHASED.
- Entitlement cache: the current cached boolean is dangerous for subscriptions (a lapsed subscriber would keep ad-free forever offline). Replace/extend it: cache lifetimeOwned permanently; cache subscriptionActive with a timestamp and treat it as valid offline only for a bounded window (e.g. 7 days since last Play confirmation), after which ads return until Play can be reached. On any successful Play query, Play's answer is authoritative and overwrites the cache (existing setAdFreeAuthoritative pattern). Never let a failed/offline query revoke a lifetime entitlement.
- purchaseSubscription() alongside purchaseRemoveAds(): same guards (billing ready, details loaded, busy flag), launchBillingFlow with the subscription ProductDetails + selected offerToken. If lifetimeOwned, do not launch (UI hides it; native guard returns a status message). If subscription already active, do not relaunch; direct the user to manage it.
- onPurchasesUpdated: handle both product IDs; ITEM_ALREADY_OWNED -> re-query both types; USER_CANCELED -> silent; other errors -> status message. After any purchase, re-query owned purchases rather than trusting the callback alone.
- Manage subscription: expose openManageSubscription() that opens https://play.google.com/store/account/subscriptions?sku=ad_free_monthly&package=app.aisleagent.shopping (fallback to the generic subscriptions URL). Users cancel/pause/resume in Play; the app must not try to cancel for them.
- State JSON (getStateJson): keep existing keys for compatibility, add: lifetimeOwned, subscriptionActive, subscriptionAutoRenewing, subscriptionPriceLabel, subscriptionBillingReady, oneTimeBillingReady (billingReady can remain as "any product ready" or be redefined — update JS and tests consistently). Do not break readMonState() defaults.
- Logging: log product IDs, purchase states, acknowledgement results, entitlement transitions. Never log purchase tokens.

3.4 JS bridge — MainActivity.java NativeMonetization
- Add @JavascriptInterface purchaseAdFreeSubscription() and openManageSubscription(). Keep purchaseRemoveAds() and restorePurchases() (restore must check both product types and say what it found: lifetime, subscription, both, or none).

3.5 Paywall UI — aislemate-features.js (section 7a) + monetization-config.js
- monetization-config.js: add adFreeSubscriptionProductId: "ad_free_monthly", adFreeSubscriptionPriceLabel: "£0.99" (fallback only; Play's localized price wins), keep existing fields. Update the header comment.
- readMonState(): parse the new state fields with safe defaults; web (non-native) defaults stay adFree:false with fallback labels.
- renderAdFreeCard(): three states.
  * Lifetime owned: "Ad-free unlocked — thank you…" as today; no buy buttons; do not offer the subscription.
  * Subscription active: "Ad-free subscription active"; sub-line states auto-renewing ("£0.99/month, renews automatically") or cancelled-but-active ("ends at the end of the current billing period"); buttons: "Manage subscription" (opens Play) and optionally "Or pay once · £2.99" for lifetime. Restore still available.
  * Neither: two clear options side by side/stacked: "Ad-free · £0.99/month" (subscription) and "Ad-free forever · £2.99 one-time" (best value). Each button disabled while billingBusy or its product is not ready, with the existing status-message area explaining loading/unavailable states per product.
- Mandatory subscription disclosure next to the subscribe button, visible before purchase (Play policy + UK consumer law): price and period ("£0.99 per month"), auto-renewal ("renews automatically until cancelled"), how to cancel ("cancel anytime in Google Play > Subscriptions; access continues until the end of the paid period"), and links to Terms of Service and Privacy Policy. Remove/replace every "(no subscription)" string in the UI, docs, and store listing.
- The rewarded-ad planner lock, banner/interstitial logic, and reward scheduler already key off st.adFree — verify no change needed beyond entitlement now including subscribers.
- Web version: no Play Billing; keep the existing "in the Android app" messaging (and webCheckoutUrl behaviour) — do not fake a web subscription.

3.6 Docs, legal, store listing
- MONETIZATION.md: document both products, base plan setup, entitlement rules, cache window, testing with licence testers and accelerated renewals.
- privacy-policy.html / terms-of-service.html: describe the subscription (auto-renew, cancellation via Play, refunds per Play policy, price changes notified via Play), alongside the one-time product. Keep the GitHub Pages copies and bundled copies in sync.
- PLAY_STORE_CHECKLIST.md: update stale version/cache facts; add subscription product creation, licence-tester subscription tests, Data safety (purchase history already declared — confirm wording covers subscriptions), store listing copy: replace "Optional £2.99 one-time upgrade removes all ads permanently (no subscription)" with accurate two-option copy including the 99p/month auto-renewing price. Play requires subscription price/terms in the listing if promoted there.
- tests/monetization.test.js: update/extend assertions — config IDs and fallback labels, bridge methods exist, state keys, entitlement logic strings, disclosure text present, "(no subscription)" absent, docs mention both products. Keep the whole suite green; bump the service-worker cache version in sw.js (and tests asserting it) so web users get the new paywall code.

3.7 Server-side verification / RTDN (decide and document)
- The app has no backend entitlement server today; entitlement is client-side from Play queries, which is acceptable for a 99p ad-removal (low fraud value) and matches the existing remove_ads design. Real-time Developer Notifications + a server (e.g. Firebase Cloud Functions writing entitlement to Firestore) would harden renewals/refunds/chargebacks but adds cost/complexity and a sign-in dependency (billing identity is the Play account, not the Firebase user — do not couple ad-free to Google sign-in; guest users must be able to buy). Recommendation: ship client-side now, note RTDN as a future hardening step in MONETIZATION.md. If you implement RTDN anyway, it must not break guest/offline entitlement.

================================================================
PART 3A — WORKSTREAM 3: BARCODE SCAN LOGS ONLY WHEN SIGNED IN
================================================================
Owner's requirement (29 December 2026): update the barcode scanning feature so scan logs are only saved when a user is signed in.

Review notes from the current code (checked before writing this section):
- The scanner lives in aislemate-features.js (section 1, live camera barcode scanner; handleScannedBarcode() is the success path, lookupBarcodeProduct() resolves the product, and local barcode cache/links are kept in the local store). Manual barcode entry goes through the same handleScannedBarcode() path.
- In the copy of the repo reviewed for this plan there is NO existing write to a Firestore "scans" collection and no scannedAt field anywhere. So first check the current repo: if a scans write has since been added, gate it as below; if not, add the write exactly as specified here. Either way the end state must match this section.
- firestore.rules (and DRAFT_firestore.rules) currently have a global default-deny plus hardened per-collection rules using isSignedIn()/isVerified() helpers, and there is no match block for /scans. Under default-deny, client writes to "scans" would fail today, so the new match block below is required, not optional. Keep the existing style: helpers, hasAll/hasOnly field validation, size limits, server timestamp.
- Guest/offline use must keep working exactly as now: scanning, product lookup and adding to the list must never require sign-in. The only thing that changes is whether a scan log document is written.

Implementation:
1. Check Firebase Auth state in the scanning success callback: after a barcode is successfully scanned/resolved (in/after handleScannedBarcode(), covering both camera scans and manual entry if both are meant to log), check whether a user is authenticated — Firebase Auth currentUser is not null. Use the app's existing Firebase Auth instance/state from household-sync.js / firebase-sync.js rather than initialising a second app. Beware the startup race: currentUser can be null briefly while a persisted session is being restored, so base the decision on the app's settled auth state (e.g. the existing onAuthStateChanged state) rather than a raw currentUser read in the first moments after launch; a signed-in user's scan must not be dropped just because auth had not finished restoring, and a guest's scan must never be written.
2. Conditional write:
   - If authenticated: write one anonymous scan document to the "scans" collection in Cloud Firestore with exactly these fields: barcode, productName, brand, category, scannedAt. "Anonymous" means no uid, no email, no device ID, no household/space ID in the document. Use a server timestamp for scannedAt (serverTimestamp()) so the rules can require scannedAt == request.time. Fire-and-forget: the write must never block, delay or break the scan result UI, and a failed write must fail silently (no error toast for a logging failure).
   - If not authenticated: do not write any data to the database. Do nothing (a silent console/debug note is acceptable; no user-facing warning, no sign-in prompt triggered by scanning).
3. Firestore security rules: add a match block for /scans/{scanId} to firestore.rules (and keep DRAFT_firestore.rules in sync if it is still used) that:
   - Allows create only if the request is from an authenticated user (request.auth != null). Follow the existing rules style and also validate the document shape: keys hasAll/hasOnly ['barcode', 'productName', 'brand', 'category', 'scannedAt'], string types with sensible size limits (e.g. barcode <= 64 chars, productName/brand/category <= 200 chars), and scannedAt == request.time. Decide deliberately whether to require isVerified() like the household rules or plain isSignedIn() as the owner specified; the owner's stated requirement is authenticated (request.auth != null) — if you tighten it to verified, say so in the report and make sure Google-signed-in users (verified email) still pass.
   - Disallows read and list for everyone (allow get, list: if false), so no external user can scrape or view the collected dataset. Also disallow update and delete from clients. The owner reads the dataset via the Firebase console / Admin SDK only.
   - Note the residual abuse risk in the report: any signed-in account can create scan documents, so schema validation limits junk size/shape but not volume. Do not add paid services; if spam ever becomes real, Firebase App Check / rate limiting is the follow-up, not part of this change.
4. Privacy/legal: because signed-in scans now leave the device, check privacy-policy.html (and the Play Data safety form) actually disclose this collection (barcode/product data collected when signed in, purpose: building/improving the product dataset, not linked to identity in the document). Update the wording if it does not. Do not claim the data is anonymous in a way that overpromises: the document carries no uid, but it is still collected from a signed-in session.
5. Tests/verification: add or update tests covering (a) signed-in scan writes one document with exactly the five fields and no uid; (b) guest scan writes nothing and scanning still works; (c) rules: authenticated create with valid shape passes, unauthenticated create fails, get/list/update/delete fail for everyone, malformed/oversized/extra-field documents fail. Use the Firestore emulator/rules unit testing if available; otherwise state honestly what was only code-reviewed. Verify on a real build with a signed-in account and as a guest, and confirm the document appears in the Firebase console for the signed-in scan and nothing appears for the guest scan.

================================================================
PART 3B — WORKSTREAM 4: ANALYTICS, SCAN-SHARING CONSENT, END-OF-SHOP REFINEMENT
================================================================
Owner-agreed additions (29 December 2026). Keep these small and targeted; they must not delay the subscription/scan-log release, and guest/offline use, existing accounts/data and the SQLite schema must be preserved.

4.1 Minimal analytics funnel (owner: "add it")
- Add a small, consent-respecting analytics funnel so launch decisions are evidence-based: onboarding finished, first list created, first barcode scan, shop finished, paywall seen, subscription started, one-time unlock purchased. Use Firebase Analytics if it fits the existing Firebase setup and consent flow (UMP/GDPR); otherwise propose the lightest alternative and say why. No personal data, no shopping-list contents, no barcodes in analytics events. Respect consent choices and the existing privacy policy wording; update privacy-policy.html and the Play Data safety form if the data collected changes.
- The point is drop-off visibility (download -> first list -> first finished shop -> paywall -> paid), not vanity metrics. Keep the event list short and document each event in the report back.

4.2 Scan-sharing consent toggle + unknown-barcode contribution (owner: "add it")
- Add a Settings toggle, defaulting to the behaviour in Part 3A, labelled plainly, e.g. "Help improve AisleAgent by sharing anonymous product scans". When off, no scan document is written even if signed in. When on, Part 3A still applies in full: signed-in only, anonymous document (no uid/email/device/household IDs), guests never write. Persist the choice locally (and in profile settings sync only if that is already how settings behave — do not invent new synced data without saying so).
- Unknown barcode flow: when a scanned barcode is not recognised, offer a lightweight "Tell us what this is" contribution (product name, brand, category) that, for signed-in users with scan-sharing on, writes through the same gated "scans" path/rules as Part 3A. For guests or toggle-off users, keep the contribution local-only (existing local barcode cache/links) and do not prompt for sign-in in the middle of a shop. Validate/sanitise contributed text client-side and rely on the Part 3A rules validation server-side.

4.3 Refine the end-of-shop flow — KEEP THE EXISTING WORKFLOW (owner-approved direction, 29 December 2026)
IMPORTANT: the owner reviewed two redesign mockups. A compressed one-screen redesign was REJECTED ("mine was better"). A second redesign that keeps his workflow and order as much as possible was APPROVED ("yes that better"). Implement that direction only: tidy and polish the existing flow; do NOT compress it onto one screen, do NOT remove or shrink the trophy/Clubcard/review cards into compact rows, do NOT reorder the sections, and do NOT rename buttons the owner kept ("Start fresh", "Back to aisle", "Back to route" all stay).

Existing workflow to preserve, in this exact order (verified in aislemate-features.js and owner screenshots, 29 December 2026):
1. Header (AisleAgent + Synced pill), current list with "All done" state, progress bar.
2. Guide banner: "That's the lot. Anything else before the tills?" (voice speaks the equivalent line).
3. "All aisles" and "Audio on" pills.
4. "Before the tills" heading, "All N items ticked off."
5. Trophy card ("Trolley Master", items collected, points, % complete, "Share trolley trophy") — this celebration moment is deliberate; keep it full-size.
6. Loyalty card (e.g. "Tesco Clubcard", "Open Clubcard") when a store with a scheme is selected.
7. Review card ("Did AisleAgent save you time today?", "Not really" / "Yes, loved it!"). Owner's view: this is the right place for the rating ask because by the time the user works through the flow they will have paid. Keep it here, in this position.
8. "Anything else before the tills?" heading with stats ("In the trolley N / N", estimated spend), then "I'm done" / "Forgot something?", then "Back to route" / "Start fresh", then full-width "Back to aisle". Leftovers, when present, stay prominent with "Jump to remaining".

Approved refinements within that workflow (from the approved mockup):
- Remove the full-width "Scan barcode" button from this end-of-shop screen (owner, 29 December 2026: "I don't think we need scan barcode there"). Barcode scanning itself stays fully available where it belongs — during the shop/route and via "Forgot something?" quick-add if that sheet offers it — this only removes the redundant button from the before-the-tills summary. Do not remove or weaken the scanner feature or the Part 3A scan-log behaviour.
- Slim the header down: list name and "All done · N" in one compact row with the progress bar, instead of the large "Current shopping list" label + full-width list selector + 100% bar occupying roughly the top quarter of the screen while the summary scrolls underneath. The header must not stay sticky at full height over the scrolling summary.
- Give the cards consistent shape, spacing and padding (trophy, loyalty, review, stats) in the existing dark-green style; no layout compression.
- Relabel the spend stat: "Estimated total £3.04" as the headline, with budget state ("No budget set", or "£X under/over your £Y budget") as the smaller sub-line — not "No budget set" over "Est. £3.04".
- Review prompt mechanics (position unchanged): use the native Play in-app review flow rather than a manual store link where practical, do not sentiment-gate it, and cap frequency sensibly (the current reviewPromptAnswered flag means it only ever asks once — consider re-asking after several more finished shops if dismissed, never if answered). Owner direction: leaving a review is the PRIMARY destination of this card — the main call to action goes to the Play review flow; written feedback is secondary. The current "Not really" feedback form discards its text (toast only) — either wire it to a real destination (prefilled email with app version/device, or a locked-down Firestore feedback collection like /scans) or remove the form; never claim feedback was recorded when it was not.
- Test at small viewport heights and large system font scaling, light and dark themes. Scrolling through this flow is expected and acceptable; do not force it onto one screen.

Finish dialog ("I'm done — what next?") — refine as approved:
Current dialog has a template-name field (keyboard opens immediately) and five stacked buttons with "Save template & delete list" as the big primary. Change to:
- Title stays "I'm done — what next?" with the list name/item count and the "saved templates start blank" line; close via an X (and backdrop/back), not a full-width Cancel button.
- Primary big green button: "Just finish (keep list)" — the safe, non-destructive default (finishToNoList keep-list semantics: shop finished, no list selected afterwards).
- "Save as template…" as a secondary button; only then show the template-name field (prefilled with the list name, keyboard opens at that point, not on dialog open) with a "Delete the finished list too" checkbox and its own Save button. This replaces the two near-identical "Save template & delete/keep list" buttons. If saving a template requires sign-in, say so at that point (existing requireSignInForFeature pattern); guests must still be able to finish or delete without signing in.
- "Delete list" stays, danger-styled, but must not be one accidental tap: confirm step naming the list, or an Undo toast that actually restores it.
- Preserve existing behaviour underneath: finishToNoList semantics (template saved blank, list deleted only when chosen, no list selected after finishing, toasts), shared/household lists must not be deleted for other members by one person finishing a shop — check and state how shared lists behave, and tests must cover guest vs signed-in, save-template (with and without delete), delete, keep-list and cancel paths.


4.4 Camera scanner recovery (owner-reported bug: "sometimes the camera scanner bugs out so you need to turn it off and on again")
- The live scanner (live-scan.js picture-in-picture and the aislemate-features.js barcode scanner, getUserMedia + BarcodeDetector/ZXing) can get into a stuck state that currently requires the user to turn it off and on again manually. Make recovery automatic and one-tap:
  * Detect stuck states: video track ended/muted, no frames advancing (video.currentTime frozen / readyState dropping), decoder errors, black/frozen preview, or camera lost on visibilitychange/app resume.
  * Auto-restart once: stop all tracks, release the stream, re-acquire getUserMedia with the same constraints, reattach the decoder and torch state, without losing the current list/shop state or any already-scanned items.
  * Add a visible "Restart camera" control in the scanner UI for manual recovery, plus the existing manual barcode entry fallback always reachable.
  * Guard against restart loops (backoff, max attempts, then a plain-language error with manual entry), and log the failure reason to the analytics funnel (4.1) as a scanner_error event with a coarse reason code — no images, no barcodes.
  * Test: background/foreground the app mid-scan, lock/unlock the phone, revoke/grant camera permission, torch on/off, low-light, and repeated open/close of the scanner; state on a real device which stuck states were reproduced and fixed. Do not claim fixed without device testing.

4.5 Home-screen shortcuts (owner: "add")
- Android app shortcuts (long-press icon): "Scan barcode", "Add item", "Open current list" — static shortcuts XML plus deep links/intents into the existing screens. Guest/offline must work; shortcuts must not force sign-in. Keep labels short and icons consistent with the app icon.

4.6 Actual till total + anonymous recording (owner: "add this and record the data anonymously")
- After finishing a shop, offer one optional field: "What did it actually cost?" Compare with the estimate and show the difference ("£2.40 under your estimate") in the end-of-shop flow/trophy stats. Entirely optional, skippable in one tap, never blocks finishing.
- Record anonymously, following the same pattern as Part 3A/4.2: only when signed in AND the sharing consent toggle is on; document contains no uid, email, device ID, household/space ID or list contents — e.g. store/retailer (if selected), estimatedTotal, actualTotal, itemCount, currency, recordedAt (serverTimestamp). New Firestore collection (e.g. "shop_totals") with rules mirroring /scans: create only if request.auth != null, no read/list/update/delete for clients, exact-keys/type/range validation, recordedAt == request.time. Guests and toggle-off users keep the comparison locally only; nothing is written.
- Purpose: improve price-estimate accuracy in aggregate. Update privacy-policy.html and Play Data safety accordingly; state the exact schema and rules in the report back. Sanity-check inputs (non-negative, sensible upper bound) client- and server-side.

NOT adding: in-app loyalty-barcode wallet (owner prefers the current approach of opening the retailer's own app/card, e.g. "Open Clubcard"). Keep the loyalty card as it is; do not store users' loyalty numbers.


4.7 "Batched up for you" — 5-Day Dinner Planner ONLY (owner-approved mockup, 29 December 2026)
Scope limit: this applies ONLY to the 5-Day Dinner Planner ("Plan 5 dinners for me"). Do not add it to Browse, "What's for dinner?", My Recipes, or general list screens, and do NOT change how the five dinners are chosen (existing preference/dietary ranking + swap/customise stay as they are; the owner explicitly rejected a meal-selection optimisation algorithm — "just whatever's on the list, batch up and tell the user what and why").
- Under the five planned dinners, add a "Batched up for you" card that explains the batching in plain language:
  * Headline: "These five dinners share N ingredients, so we've combined them into one buy instead of five little ones."
  * For each shared ingredient (used by 2+ of the five dinners): WHAT — combined total quantity ("Beef mince · 750g total", "Double cream · 300ml"); WHY — which dinners use it, the split, and the practical benefit ("Bolognese 400g + tacos 350g -> one large pack instead of two small ones", "Creamy chicken 200ml + pie 100ml -> one pot, none wasted", "Used in four of the five dinners -> one bag of onions"). Group minor shared items (garlic, chopped tomatoes, cheddar) into one line if the list gets long.
  * Money: estimated basket total for the five dinners and estimated saving versus buying each dinner's ingredients separately, using the existing prices.js data and pack-size logic. Label clearly as an estimate ("Estimate vs buying each dinner's ingredients separately, from typical prices. Your till total may vary."). Never present an estimate as a guaranteed saving; if price data is missing for key ingredients, show the basket estimate without a saving claim rather than inventing one.
- Build on existing functionality: recipe catalogue parsed ingredients, ShoppingCore ingredient parsing/normalisation, getConsolidatedIngredients() consolidation with "used in" meal notes, the cupboard check, and prices/pack info. Fix quantity merging so mixed units combine correctly (g/kg, ml/l, each/pack) instead of naively summing quantities regardless of unit; keep the cupboard check and "Add all to my list" flow exactly as they are, with batched quantities flowing into the aisle-sorted list.
- The card updates live when a dinner is swapped or customised. If the five dinners share nothing meaningful, say so plainly (or hide the card) rather than padding it.
- Tests: shared-ingredient detection, unit conversion/merging, saving estimate calculation and its absence when prices are missing, swap/customise refresh, cupboard-checked items excluded from basket estimate.

================================================================
PART 4 — COMBINED ROLLOUT SEQUENCE
================================================================
Phase 0 — Prep (no user impact)
1. Create the Play subscription product ad_free_monthly + monthly base plan at £0.99 and activate it; confirm remove_ads active; add licence testers; confirm payments profile/tax.
2. Sign-in is already fixed (missing SHA-1/SHA-256 registered in Firebase, confirmed working — see status update). Housekeeping only: refresh google-services.json into the repo and apply the error-handling patch. Confirm Firestore rules, including the new /scans rules from Part 3A, and deploy them.
Phase 1 — Code
3. Land the subscription changes (Part 3), the barcode scan-log gating + /scans rules (Part 3A), and the Workstream 4 additions (Part 3B: analytics funnel, scan-sharing toggle, end-of-shop refinement keeping the existing workflow, scanner recovery, shortcuts, actual till total, 5-day planner batching card) — separate commits, one release. Deploy the Firestore rules before or with the release so signed-in scan writes are not rejected by default-deny. Update docs/legal/checklist/tests; bump service-worker cache; bump versionCode above any previous Play upload and versionName (e.g. 1.4).
4. Run JS tests + lint; compile Android; run scripts/check-google-signin-config.js against every signing SHA-1.
Phase 2 — Internal testing
5. GitHub Actions signed APK (test ads) for device QA; signed AAB to Play internal testing track.
6. QA matrix on a real device with licence tester + real accounts:
   - Sign-in: success, cancel (no error), offline attempt, sign-out, session restore after restart, guest mode, household sync after sign-in.
   - Billing: buy subscription (ads off immediately, planner unlocked), renew (accelerated), cancel (ads stay off until period end, UI shows ending state), expiry (ads return), resubscribe, buy lifetime while subscribed, lifetime owner sees no subscription offer, restore on fresh install for both products, pending purchase handling, offline launch with cached entitlement (lifetime forever; subscription within cache window), account switch on device.
   - Workstream 4: analytics events fire once each with consent respected; scan logs and shop totals write only when signed in with consent on (guest/toggle-off write nothing, rules deny read/list/update/delete and malformed docs); end-of-shop flow order/workflow unchanged with slim header, no Scan barcode button, review card primary action opens Play review, finish dialog safe default + template/delete paths; scanner recovers from background/lock/permission changes without losing the list; shortcuts open scan/add/current list as guest; actual till total optional and comparison correct; 5-day planner batching card totals/why/saving estimate correct after swap/customise and absent elsewhere.
   - Ads regression: banner/interstitial/rewarded behave as before for non-paying users; nothing shows for entitled users; consent flow still correct.
Phase 3 — Closed testing / production
7. Closed testing track if required for production access (14 days / 12 testers for new personal accounts) — start this clock as early as possible; it is the long pole for a 1 Jan launch.
8. Production staged rollout (e.g. 10% -> 50% -> 100%) with a day or two between steps, watching: crash/ANR rate, sign-in success, subscription purchase/renewal/cancel rates in Play Console, refund requests, reviews mentioning ads/billing/sign-in, and that scan documents are arriving in the scans collection only from signed-in use.
Phase 4 — Aftercare
9. Monitor Play Console financial reports and subscription metrics (starts, cancels, grace/hold, churn); AdMob revenue dip vs subscription income; support emails. Price changes, if ever needed, go through Play base-plan price change flow with user consent rules — never silently.
Rollback levers: halt the staged rollout; deactivate the subscription base plan for new sign-ups (existing subscribers keep renewing unless you cancel them via Play, which triggers refunds — avoid); ship a hotfix build. The sign-in fingerprint registration is additive and needs no rollback.

================================================================
PART 5 — RISKS AND GOTCHAS (learned from this codebase)
================================================================
- Do not couple ad-free entitlement to Firebase sign-in: billing belongs to the Play account; guests must be able to buy, and sign-in failure must never re-enable ads for a payer.
- Cached-boolean entitlement is the biggest subscription bug risk — implement the bounded cache window in 3.3 or lapsed subscribers stay ad-free forever.
- Acknowledgement within 3 days or Play auto-refunds — applies to subscription initial purchase too; the existing acknowledgeIfNeeded pattern must cover both products.
- Product ID / base plan ID typos are permanent — ad_free_monthly / monthly everywhere: Play Console, build.gradle default, monetization-config.js, docs, tests.
- Localized pricing: never hardcode £0.99 in the UI when Play returns a localized price; fallback labels are for web/pre-load only.
- Subscription offer selection: pick the base-plan offer (basePlanId 'monthly', no offerId) unless an intro/trial offer is deliberately configured; picking the wrong offer token breaks checkout or misprices.
- "(no subscription)" copy exists in UI, docs, and store listing — grep and remove all of it.
- Play review: subscription disclosure must be in-app before purchase and accurate in the listing; Data safety must cover purchase history.
- The £2.99 lifetime vs 99p/month maths will draw reviews if framed badly — frame lifetime as best value, subscription as flexible.
- Sign-in: the build-apk signing-SHA guard will fail builds until fingerprints are registered and google-services.json refreshed — register first, don't remove the guard.

================================================================
PART 6 — REPORT BACK
================================================================
When done, report: confirmation that the working Google sign-in was left alone (it was fixed by registering the missing SHA-1/SHA-256 in Firebase — do not re-investigate) and whether the two housekeeping items were done; subscription product/base plan as created; barcode scan-log gating as implemented (where the auth check sits, guest vs signed-in verification, the exact /scans rules deployed, and whether isSignedIn() or isVerified() was used); every file changed with exact paths; Play/Firebase console changes made; test results with honest labels (implemented / build-verified / unit-tested / emulator-tested / physically tested / external configuration); QA matrix results; rollout track/percentage reached; anything still left for the owner; and how to install the fixed build.

================================================================
APPENDIX A — GOOGLE SIGN-IN FULL INVESTIGATION REPORT
================================================================
(The complete report from the previous investigation follows verbatim.)
AISLEMATE GOOGLE SIGN-IN [16] — FULL INVESTIGATION AND REPAIR REPORT
Handover from a previous engineering investigation (28 December 2026) for Google AI.

YOUR JOB
You have access to the GitHub repository https://github.com/matthewvize-star/AisleAgent.git and to the databases/Firebase. Use all of it. Freestyle it: change whatever code, config, database, rules or settings you need to change, commit and push, run the builds, and keep going until Google sign-in actually works. Don't stop to ask questions and don't hand back a troubleshooting list. This report tells you what was already investigated, what was already changed in a local patch, what was verified, and what remains — so you can finish the job instead of starting over. Where this report says something was not verified or could not be accessed, that is your cue to verify/access it with the access you have.

================================================================
1. THE BUG
================================================================
App: AisleMate (previously ShoppingHelper / AisleAgent), Android.
Error displayed to the user: "Sign-in cancelled: [16] Account reauth failed."

================================================================
2. ACTUAL AUTHENTICATION ARCHITECTURE (traced end to end)
================================================================
- The shipped Android app is NOT primarily the Expo/React Native code in App.tsx / src/. It is a native Android WebView wrapper in shopguide-android/, package/application ID app.aisleagent.shopping.
- Main native activity: shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java
- Web UI + Firebase logic are bundled assets, principally index.html, household-sync.js, c.js, aislemate-features.js. index.html loads Firebase JS SDK 10.8.0 modules from gstatic.com via an import map and loads household-sync.js as a module.
- Sign-in flow:
  1. User taps "Sign in with Google" in the WebView UI.
  2. household-sync.js calls window.NativeGoogleAuth.signIn().
  3. Native MainActivity.NativeGoogleAuth uses AndroidX Credential Manager's button flow, GetSignInWithGoogleOption, with the WEB OAuth client ID as the server client ID. This is the documented pattern for the button flow — the server client ID must be the web client, not an Android client.
  4. Native code extracts a Google ID token from GoogleIdTokenCredential and passes it to JavaScript via window.__amNativeGoogleAuthCallback.
  5. JavaScript calls GoogleAuthProvider.credential(idToken) then Firebase JS signInWithCredential(auth, credential).
  6. Firebase project: thinking-trees-x3zd3 (project number 8462655381). Auth domain thinking-trees-x3zd3.firebaseapp.com. Web app ID 1:8462655381:web:84b6f251013fa7af34209c. Firestore uses a named AI Studio database.
- Sign-out originally cleared Credential Manager state and called Firebase JS signOut.
- Guest mode already existed: "Continue without signing in", offline shopping-list use, no mandatory registration. The sign-in screen's claims (save lists/recipes/customisations, backup/sync, live household sharing) were checked against household-sync.js — Firestore sync and household sharing are genuinely implemented, so the claims were left intact.
- Expo/SQLite code exists separately (App.tsx, src/db/, src/lists/). No auth change touched the SQLite schema, migrations, or shopping data.
- firebase-sync.js also exists, but the Android/WebView household flow uses household-sync.js.
- There is NO native Firebase SDK and NO google-services Gradle plugin in the Android build. Therefore google-services.json is not consumed by the build; moving/editing it changes nothing about what Google accepts. Console registration is what matters.

================================================================
3. OAUTH / SIGNING CONFIGURATION AUDIT (evidence)
================================================================
Verified from repository files:
- Gradle applicationId/namespace: app.aisleagent.shopping. Expo app.json Android package: also app.aisleagent.shopping. Correct.
- Default native web/server client ID in shopguide-android/app/build.gradle:
  8462655381-54ut26vnu6gsqof3tsvvfpnm71t5pn52.apps.googleusercontent.com
  The same ID appears as oAuthClientId in the Firebase web config in household-sync.js and firebase-applet-config.json. Correct.
- The only google-services.json originally in the repo was buried at public/assets/aistudio/google-services__1__d72d36ae.json. It belonged to project number 8462655381, project ID thinking-trees-x3zd3, Android app ID 1:8462655381:android:e15650b963ce840d34209c, package app.aisleagent.shopping.
- It recorded two Android OAuth clients (both client_type 1) for the correct package, with signing SHA-1 certificate hashes:
    97:60:F6:93:65:79:7F:10:CF:8A:B5:DF:01:B1:03:73:AA:E7:25:AE
    D2:A7:EA:A6:0B:1A:63:CA:6D:19:66:3E:B7:AD:C2:10:0A:46:F3:75
- It recorded one web OAuth client (client_type 3) matching the Gradle/Firebase web client ID above.
- No google-services.json existed in shopguide-android/app/ originally.
- No keystore is in the repository. Release signing is supplied via environment variables / GitHub Actions secrets: SHOPGUIDE_KEYSTORE, SHOPGUIDE_STORE_PASSWORD, SHOPGUIDE_KEY_ALIAS, SHOPGUIDE_KEY_PASSWORD.
- Existing workflows: .github/workflows/build-apk.yml builds a signed APK; .github/workflows/build-aab.yml builds a signed Play AAB. Both install Java 17, Gradle 8.13, Android SDK 36/build-tools, fetch OCR assets, and use the signing secrets.
- UNKNOWN (previous investigator had no console/device access): which build the user saw the error on (debug, sideloaded signed APK, Play internal/closed testing, or Play production), and which of the two recorded SHA-1s corresponds to debug, upload/release, or Play App Signing keys. Do not invent that mapping — establish it with your access.

================================================================
4. ROOT CAUSE
================================================================
- Exact origin of the displayed text: MainActivity.java caught GetCredentialCancellationException and delivered error code AUTH_ERROR with message "Sign-in cancelled: " + e.getMessage(). So Play services' underlying message "[16] Account reauth failed." was shown to the user as though the user had cancelled.
- The failure occurs during Google credential retrieval, BEFORE Firebase signInWithCredential. It is therefore not primarily a Firebase session, account-linking, or ID-token validation failure.
- Credential Manager / Play services reports both genuine user cancellation and "[16] Account reauth failed" through the cancellation exception type (TYPE_USER_CANCELED). The reauth failure generally means Google could not verify the app/account — most commonly because there is no Android OAuth client registered for the installed build's package name + signing-certificate SHA-1 — or Google was unreachable. OAuth consent screen / test-user restrictions can also block an account.
- Package name and web client ID were verified correct, which strengthens the conclusion that the likely missing piece is registration of the installed build's signing SHA-1 — especially the Google Play App Signing key if the failing build came from Play (Play re-signs the AAB, so Play installs do not carry the upload key), or the upload/debug key if it was sideloaded/debug.
- There are potentially three keys signing installable builds (debug, upload/release keystore, Play App Signing), and only two fingerprints were recorded. Every one of them needs registering.
- Honesty note: "most likely" is not "proven" for the user's specific installed build, because the previous investigator could not access the Firebase/Play consoles, the keystore, or the installed APK. The repaired app displays/logs the installed build's signing SHA-1 on this error so the exact missing fingerprint can be identified. With your access, prove it: compare Play Console App integrity fingerprints, the upload key, and the Firebase-registered fingerprints.

================================================================
5. CHANGES ALREADY IMPLEMENTED (local patch — apply or redo)
================================================================
A local commit exists: branch fix/google-signin-reauth-16, commit d8bff958f2ce8843d89e6b6205be0c9cb72aeb71, "fix(auth): distinguish Google [16] reauth failure from cancellation". 13 files changed, 766 insertions, 54 deletions. It was NOT pushed to GitHub (no credentials). If you cannot see that branch, re-implement from this section — it is a complete specification.

5.1 shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java
- Distinguishes [16]/reauth failure from genuine user cancellation. Reauth detection: message contains "reauth" (case-insensitive), or contains "[16]" without "cancelled"/"canceled" wording, regardless of exact exception subclass.
- Genuine cancellation returns code CANCELLED, message "Sign-in cancelled."
- Reauth failure returns code REAUTH_FAILED; message explains Google could not verify the app, says check connection/retry, states the signing certificate may need registering, includes the installed build's public signing SHA-1 when available, and reminds the user they can continue without signing in.
- Offline preflight via ConnectivityManager; returns NETWORK_UNAVAILABLE instead of ambiguous error 16 when no usable network. Unknown network capabilities proceed rather than hard-blocking.
- Validates web client ID format before starting (CONFIGURATION_ERROR if invalid).
- Classifies: NO_CREDENTIAL, INTERRUPTED, CONFIGURATION_ERROR (provider-configuration/unsupported exceptions), PARSE_ERROR, UNEXPECTED_CREDENTIAL, generic AUTH_ERROR. Raw exception messages are never shown to the user.
- Request-scoped delivery via AtomicLong authRequestGeneration: stale/superseded/timed-out native results cannot settle a later JS sign-in attempt.
- New bridge methods: cancelSignIn() and getSigningCertificateSha1().
- Signing SHA-1 helper uses GET_SIGNING_CERTIFICATES on API 28+ and legacy signatures below that (minSdk 24); uses the LAST certificate in signing history so rotated keys report the current signer, not the original.
- Sign-out invalidates in-flight sign-in and clears Credential Manager state only on explicit sign-out, never merely because sign-in failed.
- Diagnostic logging under logcat tag AisleAuth: stage, exception class, Credential Manager type (e.getType()), cause class, package, signing SHA-1, sanitised/truncated message. Email-shaped strings are redacted. ID/access tokens are never logged. Genuine cancellation is debug-logged to make misclassification diagnosable.

5.2 household-sync.js
- Native errors carry coded nativeCode and err.code = 'native/<lowercase code>', preserving distinctions (REAUTH_FAILED, NETWORK_UNAVAILABLE, NO_CREDENTIAL, etc.).
- isSignInCancelled(err) added; genuine cancellation is suppressed in all three UI call sites (auth gate, feature dialog, account card) — no error, no toast.
- Native callback identity/generation guard ignores late results from superseded requests.
- JS timeout (120s) calls native cancelSignIn() when available; superseding a pending request also cancels it natively; sign-out settles/rejects a pending native request instead of leaving it hanging.
- Offline check before native sign-in.
- Stage-aware Firebase error handling: native credential-stage errors preserved; Firebase session-stage failures say Google verified the account but AisleAgent could not create the session; web popup stage separately labelled. Specific messages for network failure, popup blocked, unsupported environment, disallowed user agent, invalid credential/ID token, unauthorized domain, operation not allowed, disabled user, too many requests, account-exists-with-different-credential.
- Removed email address, tenant ID, and provider emails from Firestore diagnostic logging; only UID/provider IDs and verification/anonymous flags remain.

5.3 index.html
- Auth error box preserves line breaks and wraps long SHA-1 fingerprints (white-space:pre-wrap; overflow-wrap:anywhere).

5.4 sw.js
- Service-worker cache bumped aislemate-v98 -> aislemate-v99 so web users receive the fixed auth code.

5.5 tests/bugfix-regressions.test.js and tests/features-audit.test.js
- Expected service-worker cache updated to aislemate-v99.

5.6 shopguide-android/app/google-services.json
- Moved (git mv, content unchanged) from public/assets/aistudio/google-services__1__d72d36ae.json to the canonical Android location. Nothing referenced the old public path. It is the canonical record/guard input, not a build-consumed config (no google-services plugin).

5.7 scripts/check-google-signin-config.js (new, Node, no dependencies)
- Validates package, Android client presence, web client ID agreement, and registered Android OAuth SHA-1s from google-services.json.
- With SHA-1 arguments, fails (exit 1) if a signing fingerprint is not registered. Supports --warn-only.
- Prints exact Firebase/Google Cloud registration instructions and explains debug vs upload/release vs Play App Signing keys.

5.8 shopguide-android/app/build.gradle
- Comments explaining web vs Android OAuth client IDs and error 16.
- Fails configuration if effective GOOGLE_WEB_CLIENT_ID does not end in .apps.googleusercontent.com.
- Parses google-services.json (groovy.json.JsonSlurper) and fails if the effective web client ID, including env/property overrides, is not a recorded client_type 3 web client for app.aisleagent.shopping. (Suffix alone is insufficient because Android client IDs share it.)

5.9 build-apk.sh
- After apksigner verify, extracts the signed APK's SHA-1 and runs the config guard. Build fails if that exact installable APK's signing key is unregistered, instead of shipping an APK whose sign-in fails with error 16. Requires Node for the guard.

5.10 build-aab.sh
- Extracts upload-key SHA-1 with keytool -printcert -jarfile; runs guard with --warn-only (Play installs are re-signed with the Play App Signing key); prints reminder that the Play App Signing SHA-1 must also be registered.

5.11 docs/GOOGLE_SIGN_IN.md (new)
- Architecture, error 16 meaning, registered fingerprints, debug/upload/Play signing keys, exact Firebase/Google Cloud/Play Console steps, where to obtain each SHA-1, OAuth consent External/Testing test-user checks, build guards, user-facing error table, logging/privacy notes.

5.12 tests/google-signin.test.js (new)
- Tests for config agreement, SHA-1 guard accept/reject, native reauth/cancellation distinction, JS coded errors/cancellation suppression, build-script guards, and guest mode.

Preserved throughout: guest mode, offline-first use, existing accounts/data, SQLite schema/migrations, existing screens/navigation. No paid auth, no new dependencies, no hardcoded credentials/tokens.

================================================================
6. INDEPENDENT REVIEW FINDINGS (already addressed in the patch)
================================================================
A senior Android review of the diff found no compile/API blockers, and these should-fix issues, all fixed before commit:
- Rotated-key SHA-1 originally used first history certificate; fixed to last/current.
- Reauth classification was fragile and could silently fall into suppressed cancellation; hardened, cancellation debug logging added.
- Superseded JS sign-in did not cancel the native request; fixed.
- cancelSignIn() generation increment was not atomic/thread-safe; changed to AtomicLong + volatile cancellation signal.
- Sign-out during pending sign-in left the JS promise hanging; fixed by rejecting the pending request.
- Web-client-ID guard only checked suffix; Gradle now checks the effective ID against recorded web clients.
- Raw exception message logging could theoretically contain account identifiers; sanitisation/truncation added.
- Web popup errors were mislabelled as Firebase session failures; stage fixed, invalid-credential/unauthorized-domain messages added.
- Offline preflight could false-negative on null network capabilities; now proceeds when unknown.
Residual known limitation (pre-existing, not fixed): if an ID token has already been delivered and Firebase signInWithCredential is in flight, signing out at that exact moment could still allow the Firebase stage to complete and recreate a session.

================================================================
7. VERIFICATION ALREADY DONE (with honest labels)
================================================================
- IMPLEMENTED: yes, per section 5.
- UNIT-TESTED: node --test tests/*.test.js -> 93 tests passed, 0 failed (including 6 new google-signin tests). Android build-rules TypeScript test: 10 passed, 0 failed (run with a temporary expo/config-plugins stub outside the repo because Expo dependencies were not installed; the stub is not part of the changes). npm run lint: passed. household-sync.js syntax-checked as an ES module: passed. bash -n build-apk.sh and build-aab.sh: passed. git diff --check: passed.
- CONFIG GUARD TESTED: node scripts/check-google-signin-config.js passed, reporting project thinking-trees-x3zd3, package app.aisleagent.shopping, correct web client, and the two registered SHA-1s. It correctly rejected a dummy unregistered SHA-1; --warn-only warned and returned success.
- BUILD-VERIFIED (compile only): all three Java files (MainActivity, MonetizationManager, PhotoProvider) compiled with javac 17 (-encoding UTF-8, source/target 17) against android-36/android.jar and the exact dependency versions from build.gradle (credentials 1.6.0, credentials-play-services-auth 1.6.0, googleid 1.2.1, play-services-tasks 18.2.0, app-update 2.1.0, billing 9.2.1, user-messaging-platform 4.0.0, play-services-ads 25.6.0 + ads-api, basement 18.9.0, annotation 1.9.1), using stub R.java/BuildConfig.java generated outside the repo. Resources compiled with aapt2. The Gradle Groovy validation logic was parsed and simulated: it accepts the correct web client ID and rejects an Android client ID. org.gradle.api.GradleException is thrown fully-qualified.
- NOT Gradle-built: Gradle could not run in the previous environment (its daemon uses loopback TCP, which was broken there; a trivial Gradle project failed identically; Java proxy access for sdkmanager/Maven also failed while curl worked). So assembleDebug, Gradle lint, and a full APK/AAB build were NOT verified. The GitHub Actions workflows are the build route — run them.
- NOT emulator-tested. NOT physically tested. No live Google sign-in, session restoration, or sign-out was verified on a device. Do not claim sign-in works until it is actually tested with a real Google account on a real build.
- Full TypeScript test suite was not run (Expo dependencies not installed).

================================================================
8. WHAT REMAINS — YOUR JOB TO FINISH
================================================================
1. Get the code into GitHub: apply/re-implement the section 5 changes, commit, push, merge as you see fit.
2. Establish the signing-key facts with your access:
   - Play Console -> app -> Release -> Setup -> App integrity -> App signing: App Signing SHA-1 and upload key SHA-1.
   - Debug key SHA-1 (gradle signingReport) and release keystore SHA-1 (keytool -list -v).
   - Compare against the two registered fingerprints in section 3. Identify exactly which key(s) are missing.
3. Register every missing SHA-1: Firebase console -> project thinking-trees-x3zd3 -> Project settings -> General -> Your apps -> Android app.aisleagent.shopping -> Add fingerprint. (Or via Google Cloud console Android OAuth clients.)
4. Confirm Firebase Authentication -> Sign-in method -> Google is enabled and the web client ID matches 8462655381-54ut26vnu6gsqof3tsvvfpnm71t5pn52.apps.googleusercontent.com.
5. Check the OAuth consent screen: user type External; if publishing status is Testing, the user's account must be under Audience -> Test users (publish before public release).
6. Check the Firestore database and security rules: signed-in users should be able to read/write their own household data; fix anything that would break sync after a successful sign-in.
7. Re-download google-services.json into shopguide-android/app/ after adding fingerprints; run node scripts/check-google-signin-config.js with each signing SHA-1 to confirm all are registered.
8. Run the tests and the GitHub Actions workflows ("Build signed AisleAgent APK" for sideload QA, "Build signed Google Play AAB" for Play). Note build-apk.sh will deliberately fail until the APK signing SHA-1 is registered and google-services.json is refreshed — its failure message prints the exact SHA-1 to add. That is the guard working.
9. Verify on a real build: install the APK (adb install -r dist/AisleAgent.apk or the workflow artifact) or via Play testing; test sign-in success, genuine cancellation (no error shown), offline sign-in attempt, sign-out, session restoration after app restart, and guest mode. A console-only fingerprint change should make existing installs start working after propagation (a few minutes) without reinstall.
10. Report back: what was actually wrong (which fingerprint was missing, proven), everything changed (code, config, database, console), build/test results with honest labels (implemented / build-verified / unit-tested / emulator-tested / physically tested / external configuration), anything still left for the user, and how to install the fixed build.
