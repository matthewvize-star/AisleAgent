# AisleAgent — Google Play Store Launch Pack (Target: 1 Jan 2027)

Everything inside this repo is ready to build, sign, and submit for **Google Play** (`app.aisleagent.shopping`).

## Already done in this repo
- **Package ID / target SDK:** `app.aisleagent.shopping`, `minSdk 26`, `targetSdk 36`, `versionCode 2`, `versionName 1.1` (`shopguide-android/app/build.gradle`)
- **Signed APK + AAB builds:** `build-apk.sh` (`.github/workflows/build-apk.yml`) for device QA APKs, and `build-aab.sh` (`.github/workflows/build-aab.yml`) for the Google Play Console `.aab` bundle.
- **Privacy Policy:** `privacy-policy.html` (ready for GitHub Pages and also bundled offline inside the app)
- **AdMob authorized sellers:** `app-ads.txt` (`pub-7997044317239968`)
- **AdMob + UMP consent + Play Billing 9.2.1:** Configured in `monetization-config.js` and `shopguide-android/app/build.gradle` (`remove_ads`, £2.99 one-time)
- **Tests, lint, build:** Automated suite passing (65/65) and service worker cache bumped (`aislemate-v70`)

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
- Test AdMob banner/interstitial/rewarded ads using the `use_test_ads = true` APK.
- Test `remove_ads` (£2.99) and **Restore purchase** using a Play Console **Licence tester** account.

### 4. Google AdMob & Play Console setup (Dec 26–28)
- **AdMob → Privacy & messaging:** Create & publish a **GDPR / UK consent message** using your GitHub Pages Privacy Policy URL.
- **Play Console → Monetise → Products → In-app products:** Confirm one-time product **`remove_ads`** is **Active** at **£2.99**.
- **Play Console → Store listing assets required:**
  - App icon: `512×512` PNG (use `assets/icon.png` — verify exact `512×512` size before uploading)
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
• Recipe ideas & dinner planner — browse recipes, try the free "What's for dinner?" picker, or plan 5 dinners at once and merge ingredients straight into your list.
• Scan barcodes & photos — add items by barcode scan, voice entry, or reading handwritten/printed lists.
• Before the tills shortcut — jump straight to your supermarket loyalty app when you're ready to pay, then save your shop as a reusable blank template or finish cleanly.
• Easy sharing — send your list via WhatsApp, Share sheet, Copy, PDF, Email, or spreadsheet.
• Offline-first & private — no account required; your shopping lists stay on your phone.

Optional £2.99 one-time upgrade removes all ads permanently (no subscription).

Contact & support: matthewvize@gmail.com
```

**Category:** Shopping
**Contact email:** `matthewvize@gmail.com`

---

## Copy-Paste Data Safety Form Answers

1. **Does your app collect or share any of the required user data types?** → **Yes** (because of Google AdMob & Play Billing).
2. **Is all collected user data encrypted in transit?** → **Yes** (HTTPS only; `usesCleartextTraffic="false"`).
3. **Do you provide a way for users to request that their data is deleted?** → Lists are local-only (no accounts); state that users can delete lists in-app or clear storage/uninstall, and email `matthewvize@gmail.com` for questions.
4. **Data types to declare:**
   - **Device or other IDs → Device or other IDs (Advertising ID):** Collected & Shared · Used for *Advertising or marketing* & *Analytics* (Google AdMob). Not ephemeral. Optional via UMP consent / Android settings.
   - **App activity → App interactions:** Collected & Shared · Used for *Advertising or marketing*, *Analytics*, *Fraud prevention* (Google AdMob).
   - **App info and performance → Crash logs / Diagnostics:** Collected & Shared · Used for *Analytics* & *App functionality* (Google AdMob / Play Billing).
   - **Financial info → Purchase history:** Collected · Used for *App functionality* (Google Play Billing one-time `remove_ads` purchase).
5. **Permissions note:** Camera, Microphone, and optional Location are processed on-device/ephemerally only for user-triggered features (barcode scan, OCR, voice entry) and are not stored on AisleAgent servers.
6. **Ads declaration:** **Yes, my app contains ads.**
7. **Target audience:** **18+** (or 13+ — general grocery utility, not directed at children under 13).
