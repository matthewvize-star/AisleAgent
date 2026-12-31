# 05 — "Tes bags" typo search (paste into Google AI Studio)

Implement exactly this. Constraints: targeted change, offline search must keep working, bump `sw.js` cache.

## Bug
Search "Tes bags" (Sainsbury's) → no matches, only Add own item. Cause: fuzzy matching required token length ≥4, so "tes" scored zero and all-tokens-must-match killed "Tea bags" despite "bags" exact.

## Approach (do it this way)
File: `product-catalog.js`, tests `tests/search-essentials.test.js`.

1. Allow **one typo from 3 letters** with safeguards for 3-letter tokens: same initial letter AND (shared first two letters OR dropped letter OR swapped/transposed letters). Transposition-aware edit distance. Exact matches always rank above typo matches.
2. Guard against old false positive: "nappies" must return Nappies, **Apples score 0** (same-initial rule). Do not loosen beyond this.
3. Add essential row (last in essentials so it survives remote merge):
```js
["Tea bags","UK staple","hotdrinks","teas","80 pack",2]
```
£2.00 is an estimate, labelled est. Must pass any store filter incl. Sainsbury's. Rank dedupe merge must preserve its `_estPrice` (see file 01).
4. "Add your own item" fallback stays below results when results exist; only-only option when truly no matches.

## Tests
`tests/search-essentials.test.js`: "Tes bags"/"tae bags"/"tee bags" at Sainsbury's → Tea bags top; "nappies" → Nappies, Apples absent; "cofee" → coffee. Run full suite, report count.

## Acceptance
"Tes bags" finds Tea bags first at any store, addable offline, ~£2.00 est. No regression on exact searches.
