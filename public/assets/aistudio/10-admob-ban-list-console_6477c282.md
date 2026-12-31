# 10 — AdMob ban list (OWNER console steps — do NOT paste as code)

App code cannot ban advertisers. Do these in AdMob console **before first interstitial serves**. Family shopping app: clean inventory protects users + future supermarket partnership. Do NOT blanket-ban grocery/supermarket/food brands.

## 1. Sensitive categories — block
AdMob → Blocking controls → Sensitive categories. Block:
- [ ] Gambling & betting (incl. social casino)
- [ ] Dating
- [ ] Cryptocurrency / get-rich-quick / MLM
- [ ] Loans, payday, debt, credit repair
- [ ] Weight loss / cosmetic procedures
- [ ] Alcohol (family app; revisit only with evidence)
- [ ] Astrology/psychics, "miracle" health claims
- [ ] Deceptive/system-impersonating creative (fake warnings, fake close buttons)

## 2. General categories — review, block if served
- [ ] Competitor shopping-list/meal-planning apps (named, not whole retail)
- [ ] VPN / "cleaner" / antivirus scareware
- [ ] Games with fake gameplay / misleading installs

## 3. Advertiser URLs — block named spam
AdMob → Blocking controls → Advertiser URLs:
- [ ] `techblog.page` ("Continue to Account / Activate Account" creative seen 30 Dec 2026)
- [ ] Any URL behind a complained-about creative (log date + screenshot)

## 4. Rating, caps, banner refresh
- [ ] Max ad content rating G or PG, matching Play target audience
- [ ] Console frequency cap backstop: interstitial max 2/day per user
- [ ] **Banner auto-refresh checked** (Optimized or 30–60s) — banner is biggest ad line; if off/slow, revenue collapses
- [ ] UMP European regulations message published (Privacy & messaging); consent revocation entry in app

## 5. Weekly early rollout
- [ ] Ad Review Centre: block spammy/unsuitable/fake-close creatives; log date, advertiser, category, action
- [ ] Fill + eCPM by format; fill <80% after bans → loosen least harmful category first

## 6. Kill switches (rehearse before launch)
- [ ] App: `recipesInterstitialEnabled: false` in `monetization-config.js`
- [ ] Console: pause interstitial ad unit (real brake — config is bundled JS, not remote)
- [ ] Pause immediately on: policy warning, ad over List/Shop, subscriber sees ad, repeated "ambush" complaints
