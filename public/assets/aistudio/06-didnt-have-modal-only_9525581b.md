# 06 — "Didn't have" modal-only (paste into Google AI Studio)

Implement exactly this — owner decision, do not compromise. Constraints: targeted change, preserve data/sync, bump `sw.js` cache.

## Decision
"Didn't have" exists **only inside the Shop item modal** (tap/long-press item in Shop). NOT on Shop aisle row (it took a quarter of the row), NOT on List row/modal, NOT as end-of-shop leftover marking buttons.

## Approach (do it this way)
Files: `c.js`, `aislemate-features.js` (wherever rows/modals render), `tests/didnt-have-and-back.test.js`.

1. Remove "Didn't have" pill/button from Shop aisle rows. Keep small `· didn't have` status badge on row once item is marked.
2. Shop item modal keeps: **Didn't have it / Edit / Delete / Cancel**. List item modal: Edit / Delete / Cancel only; remove Didn't-have entry and missing badge/styling from List.
3. End-of-shop: remove leftover marking buttons; keep existing handling — "Didn't have (n)" section, Put back, Add to new list, finish-and-move banner unchanged.
4. Marking behaviour unchanged: `toggleItemMissing` persists `list.missing` via `saveStore()`, rides sync, unticks if ticked, excluded from remaining aisle counts and basket estimate, auto-advances when aisle clears, toast "Didn't have — {name} (saved for later)" with Undo, ticking a missing item clears missing.
5. Fix teal blobs over modal (Android WebView text-selection handles from long-press): rows/dialog `user-select:none`, `-webkit-touch-callout:none`, prevent `selectstart` on item rows (text inputs exempt), clear selection before opening dialog, focus first action, Cancel ≥48px.

## Tests
`tests/didnt-have-and-back.test.js`: no row pill Shop/List, modal-only entry, badge after marking, counts/estimate exclusion, Undo, end-of-shop section. Run full suite.

## Acceptance
Shop row full width for item, no Didn't-have button. Long-press → modal → Didn't have it works, badge shows, aisle count drops. List has no Didn't-have anywhere. No selection blobs. Fiancée test: findable unaided in modal.
