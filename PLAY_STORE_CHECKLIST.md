# AisleAgent — Google Play Store Launch Pack (Target: 1 Jan 2027)

Everything inside this repo is ready to build, sign, and submit for **Google Play** (`app.aisleagent.shopping`).

## Already done in this repo
- **Package ID / target SDK:** `app.aisleagent.shopping`, `minSdk 24`, `targetSdk 36`, `versionCode > 38` (auto-bumped by GitHub AAB workflow; never reuse ≤38) (`shopguide-android/app/build.gradle`)
- **Signed APK + AAB builds:** `build-apk.sh` (`.github/workflows/build-apk.yml`) for device QA APKs, and `build-aab.sh` (`.github/workflows/build-aab.yml`) for the Google Play Console `.aab` bundle.
- **Privacy Policy & Terms:** `privacy-policy.html` and `terms-of-service.html` (ready for GitHub Pages and also bundled offline inside the app)
- **AdMob authorized sellers:** `app-ads.txt` (`pub-7997044317239968`)
- **AdMob + UMP consent + Play Billing 9.2.1:** Configured in `monetization-config.js` and `shopguide-android/app/build.gradle` (`ad_free_monthly` / base plan `monthly`, £1.49/month auto-renewing)
- **Tests, lint, build:** Service worker cache bumped (`aislemate-v135`)

---

## Important warning about a 1 Jan launch
If your Google Play Console developer account is a **new personal account** (created after Nov 2023), Google enforces a mandatory **14-day closed testing period with at least 12 opted-in testers** before you can apply for production access. If you haven't started that clock yet, you can still upload the `.aab` to **Closed testing** today and promote to Production once the 14 days complete (or go straight to Production if you have an older personal account or an organisation account).

---

## 7-Day Launch Checklist (Dec 25 → Jan 1)

### 1. GitHub Pages live links (Ready to copy-paste)
- **Developer website** (Play Console — so AdMob verifies `app-ads.txt`):
  `https://matthewvize-star.github.io/AisleAgent/`
- **Privacy Policy URL** (Play Console + AdMob GDPR/UK consent message):
  `https://matthewvize-star.github.io/AisleAgent/privacy-policy.html`
- **AdMob authorized sellers (`app-ads.txt`):**
  `https://matthewvize-star.github.io/AisleAgent/app-ads.txt`
- Push this latest commit (which adds `privacyPolicyUrl` to `monetization-config.js`) to GitHub before building your `.aab`.

### 2. Build the signed APK (QA) & `.aab` bundle (Play Store) (Today / Tomorrow)
- In GitHub **Actions**:
  - Run **Build signed AisleAgent APK** with `use_test_ads = true` for real-phone QA.
  - Run **Build signed Google Play AAB** with `use_test_ads = false` for your Play Console upload (`AisleAgent-v1.1-aab`).
- Verify `versionCode` in `shopguide-android/app/build.gradle` is higher than any previous Play Console upload.

### 3. Real-device QA on your Android phone (Dec 26–27)
- Fresh install starts completely blank with **Start your first list** and requires a name.
- Tapping a UK supermarket loyalty app button on **Before the tills** opens the installed app (or Play Store if missing).
- Keyboard hides bottom tabs and banner ad cleanly when typing.
- Share list options (WhatsApp, Share…, Copy list, Save as PDF, More file options) work.
- Test AdMob banner/interstitial/rewarded ads using the `use_test_ads = true` APK (including **What's for dinner?** 3 free genuinely-new suggestions -> `"Want 3 more suggestions?"` rewarded top-up / early-close toast / **Not now** keeping the last suggestion free to add, and **Plan 5 dinners for me** rewarded unlock).
- Test `ad_free_monthly` (£1.49/month: subscribe, accelerated renew, cancel keeps access until period end, expiry restores ads, resubscribe, offline grace window), and **Restore purchase** using a Play Console **Licence tester** account.
- Test Android home-screen long-press shortcuts (**Scan barcode**, **Add item**, **Open current list**), camera scanner auto-recovery / **Restart camera**, end-of-shop summary & till total comparison, **Finish shop** dialog, and **Batched up for you** inside **Plan 5 dinners for me**.

### 4. Google AdMob & Play Console setup (Dec 26–28)
- **AdMob → Privacy & messaging:** Create & publish a **GDPR / UK consent message** using your GitHub Pages Privacy Policy URL.
- **Play Console → Monetise → Products → Subscriptions:** Create subscription **`ad_free_monthly`** with auto-renewing base plan **`monthly`** at **£1.49/month** and set status to **Active**.
- **Play Console → Store listing assets required:**
  - App icon: `512×512` PNG (use `play-store-assets/app-icon-512x512.png`)
  - Feature graphic: `1024×500` PNG
  - Phone screenshots: at least 2 (recommend 4–6 showing Start/List, Shop aisle route, Recipes/"What's for dinner?", Before the tills + loyalty card, and Share list)

### 5. Submit for review (Dec 28–29)
- Upload `dist/AisleAgent.aab` to Play Console (Production or Closed testing).
- Give Google **2–4 days** for review (often slightly slower around New Year) so it is approved and ready to roll out on **1 Jan**.

---

## Copy-Paste Google Play Store Listing

**App name (≤30 chars):**
```
AisleAgent: UK Shopping List
```

**Short description (≤80 chars):**
```
Smart UK supermarket shopping lists sorted by aisle, with recipes & budgets.
```

**Full description:**
```
Plan, organise, and breeze through your UK supermarket shop with AisleAgent.

Built specifically for UK supermarkets — Tesco, Sainsbury's, Asda, Morrisons, Aldi, Lidl, and Waitrose — AisleAgent sorts your list into walking order so you spend less time backtracking down the aisles.

Key features:
• Blank, clutter-free shopping lists — name your list, pick your shop, and start adding items in seconds.
• Walking-order aisle guide — step through your shop aisle by aisle with smart skipping and progress tracking.
• Budget & price estimates — track estimated GBP basket totals against your budget as you shop.
• Recipe ideas & dinner planner — browse recipes, get 3 free "What's for dinner?" suggestions (with optional rewarded top-ups), or plan 5 dinners at once and merge ingredients straight into your list.
• Scan barcodes & photos — add items by barcode scan, voice entry, or reading handwritten/printed lists.
• Before the tills shortcut — jump straight to your supermarket loyalty app when you're ready to pay, then save your shop as a reusable blank template or finish cleanly.
• Easy sharing — send your list via WhatsApp, Share sheet, Copy, PDF, Email, or spreadsheet.
• Offline-first & private — use without an account on your device, or optionally sign in with Google for encrypted cloud backup and household list sharing.

Optional ad-free subscription: £1.49/month auto-renewing (ad_free_monthly, cancel anytime in Google Play → Subscriptions; access continues until the end of the paid period). Removes all ads and unlocks planner features.

Contact & support: matthewvize@gmail.com
```

**Category:** Shopping
**Contact email:** `matthewvize@gmail.com`

---

## Copy-Paste Data Safety Form Answers

**Community recipes — launch blocker:** Before enabling recipe sharing, review the Play Data Safety form for user-provided recipe content collected for moderation and potentially shared with other users. Update the form as applicable; do not treat this checklist as proof of a completed Play Console submission. Have the owner review the community recipe privacy and licence wording before launch.

### Community recipe launch and moderation

The app and functions need deployment and end-to-end verification before launch. The Firebase console is the owner-only moderation queue; there is no in-app moderator UI. The public feed returns only approved, non-withdrawn recipes, and the app labels them “AisleAgent community” with a placeholder image. Client access to submissions and owner mappings is denied. Account deletion withdraws community shares before deleting the private mappings.

1. In Firebase project `thinking-trees-x3zd3`, confirm Blaze billing, Google Sign-In, Cloud Functions/Cloud Run and Cloud Scheduler are available. Set a billing alert and limit console/IAM access to trusted moderators. App Check is not configured by this change; assess it separately before enabling enforcement.
2. From the repository root, confirm `firebase.json` lists **only** database `ai-studio-shoppinghelper-b4a1c2c6-da8f-4ec9-b578-a34a337eb758` for Firestore, then deploy rules using `firebase deploy --project thinking-trees-x3zd3 --only firestore`. Do not deploy rules to `(default)`. In the Firebase console, select the named database and compare its deployed Rules text with `firestore.rules`; retain deployment and comparison evidence.
3. Deploy the new functions before releasing the updated app: `firebase deploy --project thinking-trees-x3zd3 --only functions:shareCommunityRecipe,functions:withdrawCommunityRecipe,functions:withdrawAllCommunityRecipes,functions:getCommunityRecipeShareStatus,functions:listPublishedCommunityRecipes,functions:redactRejectedCommunityRecipe,functions:expirePendingCommunityRecipes`. The scheduled function expires pending submissions after approximately 90 days. Check deployment and scheduler status in `europe-west2`.
4. In **Firestore Database**, select the named database above and open `community_recipes`. Review `pending` documents only. Before approval, check originality, complete ingredients and method, sensible quantities, allergen notes and dietary claims, personal data, brand endorsement, and food safety including relevant cooking times and temperatures. Do not approve copied cookbook or website text, personal information, or photos. Edit recipe content only after reviewing it, keeping the allowed field names and types.
5. To publish, change only `status` from `pending` to `approved`. To reject, change it to `rejected`; the rejection function removes the recipe content, leaving a minimal status record. **Never change a `withdrawn` or rejected record back to approved.** Withdrawals retain an independent tombstone so a later status edit cannot republish that submission. After approval, search from a test device; after withdrawal, check it no longer appears in a fresh search or planner. Existing copies already added to lists can remain.
6. With synthetic test recipes, verify sign-in, explicit confirmation, duplicate prevention, rate limiting, guest/offline handling, moderation, search, withdrawal, and account deletion. Inspect the community document for identity and photo fields. Run the Firestore emulator integration test (`firebase emulators:exec --project demo-aisleagent --only firestore "node --test tests/community-recipe-share.test.js"`) after installing the existing Functions dependencies. Review Play Data Safety and the privacy and licence wording with the owner before launch.

1. **Does your app collect or share any of the required user data types?** → **Yes** (because of Google AdMob & Play Billing).
2. **Is all collected user data encrypted in transit?** → **Yes** (HTTPS only; `usesCleartextTraffic="false"`).
3. **Do you provide a way for users to request that their data is deleted?** → **Yes.** Signed-in users can permanently delete their account and cloud-synced data in-app via **More → Account & Household Sharing → Delete account & data**. Guests can delete lists in-app or clear storage/uninstall. Users unable to access the app can email `matthewvize@gmail.com`.
4. **Data types to declare:**
   - **Personal info → Name / Email address / User IDs (optional):** Collected when a user chooses Google Sign-In for cloud sync and household sharing (Firebase Auth & Firestore). Deletable in-app.
   - **Device or other IDs → Device or other IDs (Advertising ID):** Collected & Shared · Used for *Advertising or marketing* & *Analytics* (Google AdMob). Not ephemeral. Optional via UMP consent / Android settings.
   - **Device or other IDs (FCM token, optional):** Collected · *App functionality* (shared list alerts). Deleted on mute, sign-out or account deletion.
   - **Budget guard:** before deploying Cloud Functions (Blaze plan), set a budget alert in Google Cloud Console → Billing → Budgets & alerts.
   - **App activity → App interactions:** Collected & Shared · Used for *Advertising or marketing*, *Analytics*, *Fraud prevention* (Google AdMob).
   - **App info and performance → Crash logs / Diagnostics:** Collected & Shared · Used for *Analytics* & *App functionality* (Google AdMob / Play Billing).
   - **Financial info → Purchase history:** Collected · Used for *App functionality* (Google Play Billing auto-renewing `ad_free_monthly` subscription).
   - **Anonymous product/shop contributions (optional):** When signed in with scan sharing enabled in Settings (`More → Anonymous data sharing`, default ON), anonymous barcode scan logs (incl. aisle & store chain only), optional actual till totals, and anonymous feedback notes (no account ID, email, or list contents) are stored in Firestore. These anonymous records are undeletable by design.
   - **Location (optional, Overpass API):** Only sent to OpenStreetMap/Overpass when the user uses the nearby supermarket finder.
5. **Permissions note:** Camera and Microphone are processed on-device/ephemerally only for user-triggered features (barcode scan, OCR, voice entry) and are not stored on AisleAgent servers.
6. **Ads declaration:** **Yes, my app contains ads.** (Banner, voluntary rewarded, Recipes-exit interstitial with warning first, and occasional post-delete interstitial after deleting a list or saved recipe; never during Shop/end-of-shop.)
7. **Target audience:** **18+** (or 13+ — general grocery utility, not directed at children under 13).
