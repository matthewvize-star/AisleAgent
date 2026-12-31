# 09 — Privacy policy, terms, docs honesty (paste into Google AI Studio)

Implement exactly this. This blocks release: policy must match actual ads/data. Do not invent data practices — verify each line against code, flag mismatches to owner.

## Fix 1 — interstitial line (privacy-policy.html)
Current text says AdMob shows "banner and voluntary rewarded ads (no full-screen pop-up interstitial ads)" — **now false**. Replace with truthful wording, e.g.:
> "Google AdMob displays banner ads, voluntary rewarded ads, and occasional full-screen interstitial ads when leaving the Recipes section after a free ad-free period (with an on-screen warning first; never during shopping or list use). Ad-free subscribers see no ads."

Keep: Advertising ID, IP, device info, app interactions, diagnostics; UK/EEA UMP consent + revocation entry in More/Settings; Google privacy/ads links.

## Fix 2 — disclose actual data flows (verify in code first)
- Scan-sharing (signed-in + consent on, default ON, visible opt-out): anonymous barcode, product name/brand/category, aisle picked from, store chain only. Never name/email/lists/location. Guests write nothing.
- Optional cloud OCR photo sent to Gemini using user's own pasted key (stored locally) — disclose; do not claim "photos never uploaded" if this path exists.
- Precise location to Overpass for nearby supermarkets (only when feature used); search terms/barcodes to Open Food Facts.
- Feedback: message + context + time. Anonymous scan/feedback/till totals undeletable by design — say so.
- State list/scan/aisle/household data is **not used for ad targeting** (only if true in code/config).

## Fix 3 — docs
- `MONETIZATION.md`: three formats (banner List/Recipes/More, Recipes 5-min window + rewarded, Recipes-exit interstitial warn/confirm/cap 2/day/kill switch), £1.49/month `ad_free_monthly`/`monthly`, ban-list pointer. No promised-reward language for interstitial +5.
- `terms-of-service.html`: subscription auto-renew/cancel/restore clear, £1.49, ad formats consistent with policy.
- `PLAY_STORE_CHECKLIST.md`: Contains ads = Yes, Data Safety + Advertising ID match AdMob SDK, target audience/content rating, app-ads.txt, versionCode >38 (fix any "11").

## Acceptance
Grep: no "no interstitial" claim remains; every ad format named; prices labelled estimates; subscription terms clear. Report each file changed. Owner must still update Play Data Safety form + publish policy URL — flag, don't claim done.
