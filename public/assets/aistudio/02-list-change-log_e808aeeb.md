# 02 — List change log ⓘ modal (paste into Google AI Studio)

Implement exactly this. Constraints: targeted change, preserve offline/guest/auth/data and existing sync, no new keystore, bump `sw.js` cache. Whole-list last-writer-wins sync stays; do not redesign sync.

## Feature
Little ⓘ next to list name at top, **shared lists only**. Tap opens modal in existing app style (`am-dialog`) listing changes newest-first: plain wording + who + when. Own entries read "You".

## Approach (do it this way)
Files: `shopping-core.js`, `c.js`, `aislemate-features.js`, `household-sync.js`, `tests/list-changelog.test.js` (new).

1. **Storage:** `list.changeLog` array on the list itself, so it rides existing whole-list sync. Cap 100 entries/list, dedupe by entry id, sanitise text/actor, backwards compatible (old lists without it load fine). Actor = display name only, never email/uid in UI.
2. **Core (`shopping-core.js`):** `normalizeChangeLog`, `mergeChangeLogs(a,b,limit)`, `snapshotListForChangeLog(list)`, diff function producing entries for: added, removed, ticked, unticked, quantity changed, item renamed, moved aisle, list renamed, list created. Bulk change >8 items collapses to one summary line. Quantity-increase-untick is explained by the quantity entry (no duplicate untick line).
3. **Recording (`c.js`):** diff-on-save inside `saveStore()` against per-list baseline snapshot map; resync baseline after remote applies so remote changes are not re-recorded as own. Record for all lists incl. guest/offline; only the ⓘ entry point is shared-only.
4. **Sync (`household-sync.js`):** on receive, merge remote + local histories by id (`mergeChangeLogs`). If sender is older build with no log, synthesise entry from `updatedBy`/member name and push back. Size guard: if sync payload nears ~900k, trim oldest changeLog entries first (halve repeatedly) before giving up.
5. **UI (`aislemate-features.js`):** ⓘ button 44px+ touch target, `aria-label`, visible only when list is shared. Modal: title, entries newest-first, empty state ("No changes yet"), Close button focused on open, scrollable, bottom padding clears ad dock/banner. Escape/Back closes.

## Known caveats (do not "fix" by redesign)
Guest-era "You" entries will read "You" to a partner if list later shared. Simultaneous edits can drop entries under last-writer-wins; merge-on-receipt mitigates.

## Tests
New `tests/list-changelog.test.js`: diff types, bulk collapse, cap/dedupe/sanitise, merge by id, old-list compat, payload trim. Run full suite, report count.

## Acceptance
Shared list shows ⓘ, unshared does not. Partner adds/ticks/changes qty → modal shows their name + time, newest first; own changes "You". Modal closes, ad dock does not cover Close. Guest offline list still works with no ⓘ.
