# 13 — 5-Day Dinner Planner trust fix: counts, non-dinners, layout

Owner does not trust this section at all. Screenshots 1 Jan 2027 show real defects. Fix all, prove with tests and a worked example. Do not claim device-tested.

## What's wrong (evidence)

1. **Non-dinners presented as dinners.** "Assam Tea" (16 min, 4 ingredients: tea leaves, drawn water, sugar, milk) is a drink, not a dinner. "Bagged Caesar Kit & Crispy Bacon" is a supermarket kit, borderline at best. Dinner planner must only pick real dinners.
2. **Ingredient counts don't match.** Cards say e.g. 3 / 4 / 5 ingredients (truncated "ingredient:"), cupboard check lists 18 items for 5 dinners, another run 12 items, Batched-up says 3 shared ingredients in one screenshot and 2 in another, estimated total £38.05 appears in one run only. Owner cannot tell which number is true. Counts must reconcile exactly: card count = that recipe's ingredient rows; cupboard total = unique buy items after combining; shared count = ingredients used by 2+ dinners; commit button count = items actually added.
3. **Cupboard rows broken in one run.** Buy / Have it / Have some buttons overlap ingredient names, names clipped/hidden, rows unreadable (10:05 screenshot). Other run renders fine — layout must be robust at phone width, large text, long names.
4. **Card text squeezed/clipped.** Titles wrap one word per line ("Lemon & Pepper Chicken Skewers", "BBQ Chicken Loaded Sweet Potatoes"), "Supermark…" clipped, "ingredient:" truncated, date pill + Customise/Swap steal width. Customise/Swap must not crush title/meta.
5. **Ingredient quality nonsense.** "150 ml drawn water", "1 sugar", "2 cracked black pepper", "2 Salt", "400 g cooked" (cooked what?), "1 lemon" rendered "11 lemon", quantities without units, duplicate pepper/salt/olive oil rows instead of combined. Water/tap items should not be shopping items. Every row needs clean name + sensible quantity/unit.
6. **Batched-up logic weak.** Shared ingredients are salt/pepper/olive oil — cupboard staples everyone has, not money-saving batching. Batching must prefer meaningful shared fresh ingredients, explain saving honestly, never claim saving from salt.
7. **Dates/servings unclear.** SAT 2 JAN etc. with no year context check, Cooking for 2/3/4/5+ none visibly selected in screenshots, One leftovers night radio looks broken/unselected. Selected state must be obvious, servings must scale quantities, leftovers night must change plan visibly.
8. **Two commit paths confusing.** "Add all to my list" on dinners tab vs "Review cupboard (18 items)" then "Commit to shopping list (18 items)". One clear flow, counts identical everywhere, no adding before cupboard check without explicit choice.

## Fix exactly

- Dinner eligibility filter: exclude drinks, teas/coffees, snacks, desserts-only, sauces/condiments, single-ingredient kits unless owner-approved list. Tag catalogue `mealType`; planner only `dinner`. Add test: Assam Tea can never appear.
- Single source of truth for counts: derive card, cupboard, batched, commit counts from same computed plan object; unit tests assert reconciliation on fixture plans including shared ingredients, have-it/have-some, servings scaling.
- Clean ingredient pipeline: normalise names/units, combine duplicates with summed quantities, drop water, fix "400 g cooked" style truncated names at source, quantity formatting tests (1 lemon not 11).
- Batched-up: only count meaningful shared ingredients (exclude salt/pepper/oil/water staples from headline), plain explanation, estimate labelled estimate.
- **Prioritise batch cooking / bulk buying (owner direction):** planner should actively choose dinners that share main ingredients across 2-3 meals so user buys one big box of chicken, one big bag of carrots, etc., instead of five unrelated shops. Scoring: variety first (no same dinner twice, different cuisines/proteins where possible), then shared main-ingredient overlap weighted heavily (protein/veg/carbs, not staples), pack-size rounding (combined quantity maps to one larger pack, show "1 big pack covers Tue+Wed+Thu"), waste reduction. Batched-up card must name the bulk buys: ingredient, total quantity, which dinners, estimated saving vs separate packs. Test fixture: 3 chicken dinners share one combined chicken quantity, carrots combined across meals, counts still reconcile.
- Layout: card grid title/meta full width, Customise/Swap row below or compact, no clipped text at 360px and 200% text; cupboard rows name left, Buy/Have it/Have some segmented control below/right without overlap; test long names.
- Servings selected state obvious + remembered; quantities scale; leftovers night toggle works with visible effect.
- One flow: Dinners → Ingredients & Cupboard Check → Commit (n items), n identical on tab, button, result toast; Cancel/Back always work, no partial adds.

- **View recipe + image:** tapping a dinner card (or a clear View recipe button) opens full recipe: photo, time, servings, ingredients with quantities, method steps, dietary/allergen label warning, Add ingredients / Swap / Back. Image must actually show — screenshots show generic plate/emoji placeholders, not meal photos. Audit catalogue image coverage: report % recipes with real photo, list missing-image dinners, add pictures for missing meals (licensed/owned/generated food photos only, no hotlinked expiring URLs, bundled or stable hosted, compressed, alt text). Placeholder only as last resort, styled, never broken-image icon. Lazy-load, offline fallback, no layout shift. Test: every planner-eligible dinner has image or approved placeholder, tap-through opens correct recipe.

- **Generate missing meal images:** start generating images for planner-eligible dinners missing photos, consistent appetising style, correct dish depiction, bundled/compressed, alt text, report count generated/remaining.
- **Swap keeps integrity:** swapping one dinner re-scores batching, counts, bulk packs, total; never duplicates another day, never non-dinner.
- **Lock dinner:** lock meals user likes, re-roll unlocked only, locked state obvious.
- **Budget:** optional budget cap for 5 dinners, estimated total + per-dinner estimate, swap-priciest suggestion if over, estimates labelled.
- **Cook time:** weeknight max-time filter, total cook time shown, no 63-min surprise on busy night unless chosen.
- **Leftovers night real:** uses previous dinner scaled up, next day marked leftovers, ingredients not double-bought.
- **Aisle-grouped commit:** shopping list additions grouped by aisle, bulk packs labelled with dinners covered.

- **Root cause — ingredient list at fault (checked 1 Jan 2027):** catalogue has ~10,010 ingredient rows, ~3,688 unique raw names. Same food fragmented: chicken breast 46 variants, chicken 155, carrot 63, onion 130, potato 95; staples dominate sharing (olive oil 264, salt variants 300+). Planner cannot batch what it cannot recognise as same ingredient. Fix with canonical ingredient IDs: every ingredient row maps to `canonicalId` (chicken-breast, carrots, onion) + display name + prep note separate; strip prep/size adjectives for matching; synonym/plural map; unit conversion to g/ml/each; pack-size table per canonical ingredient. Re-score planner on canonical IDs only, staples excluded. Audit report: unique raw → canonical count, top unmapped names, % rows mapped, batching fixture proving 3 chicken dinners + carrots across meals combine into bulk packs and lower estimated bill vs unbatched. Goal stated by owner: lower people's bills — show estimated saving honestly or don't claim it.

- **Normalise recipes + shopping list end-to-end (owner request):** one normalisation pipeline used everywhere — recipe catalogue, planner, cupboard check, shopping list, search/add, scan matching. Canonical ID, clean display name, prep separate, quantity in g/ml/each, pack rounding, aisle/category. Existing user lists migrate safely: match old names to canonical, preserve ticked/shared/quantity, never lose items, Undo/backup before migration. New adds (search, scan, recipe, manual) store canonical ID. Report mapping coverage and unmapped queue for owner review; do not silently guess allergen-relevant ingredients.

## Prove it

Report: files changed, test count, fixture worked example showing 5 dinners, per-card counts, cupboard rows, shared list, commit count all reconciling, screenshot-width layout check. Owner will re-test on phone; do not claim success beyond tests.
