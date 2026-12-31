# 01 — Cow & Gate / baby formula prices (paste into Google AI Studio)

Implement exactly this. Constraints: targeted change, preserve offline/guest/auth/data, no new keystore, bump `sw.js` cache if you touch JS. Prices are estimates, label `~£X est.`

## Problem
Searching "Cow and" showed Cow & Gate ~£3.00 / ~£1.65 est. — far too low (owner: ~£13.70 large, ~£11 medium). Cause: formula catalogue entries had no price, estimator fell back to generic milk (£1.65) and baby-aisle (£3).

## Approach (do it this way)
Files: `product-catalog.js`, `aislemate-features.js`, `tests/search-essentials.test.js`.

1. In `product-catalog.js` UK essentials, give formula entries explicit estimate prices via existing `_estPrice` mechanism. Exact rows (name, brand, aisle `baby`, category, size, price):
```js
["Cow & Gate First Infant Milk","Cow & Gate","baby","infant-formula","Medium",11],
["Cow & Gate baby formula","Cow & Gate","baby","infant-formula","Large",13.7],
["Aptamil First Infant Milk","Aptamil","baby","infant-formula","Medium",13.5],
["SMA First Infant Milk","SMA","baby","infant-formula","Medium",11],
["Baby formula","UK staple","baby","infant-formula","Medium",12],
["Follow-on milk","UK staple","baby","infant-formula","Medium",12],
```
Aptamil/SMA/generic are realistic-range estimates, not owner-checked shelf prices — keep `est.` labelling.
2. Scanned product row barcode `5900852035500` "Cow & Gate Milk" → size `Medium`, price `11`.
3. In `aislemate-features.js` price estimator: honour `_estPrice` first, and add a formula guard **before** generic milk/baby fallbacks (name/category matching infant formula / Cow & Gate / Aptamil / SMA must never fall through to milk price). Search result cards and barcode add-prompt must pass `_estPrice` and size through so displayed price = catalogue price.
4. Rank/dedupe merge must preserve `_estPrice` when duplicate entries merge (copy it if target lacks one).

## Tests
Add/extend `tests/search-essentials.test.js`: Cow & Gate medium £11, large £13.70, scanned barcode £11, estimator never returns £1.65/£3 for formula. Run full suite, report count.

## Verify / acceptance
- Search "Cow and" (any store): prices ~£11 / ~£13.70 est., size shown.
- Add to list: list estimate uses same price. Scan barcode `5900852035500`: prompt shows ~£11 est.
- Report files changed + test result. Not device-tested unless you actually ran it on device.
