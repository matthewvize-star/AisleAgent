# Recipe catalogue review

This is the second pass. The first pass converted units and often tacked a safety sentence onto the end of a method. That was not a real rewrite. This pass rewrites the community methods properly and puts safety cues in the step where the food is cooked.

## Source of truth

- AisleAgent recipes (`am-r-*`, 894): `data/aislemate_recipes_one_row_each.csv` and `data/aislemate_instructions.csv`, rebuilt with `scripts/build-recipe-db.mjs`.
- Based Cooking recipes (`bc-*`, 383): rewritten in `data/bc-rewrites/` and applied to `recipe-catalog.json` before the same rebuild.
- Recipe ids are unchanged. No recipes were deleted.
- Service worker cache remains `aislemate-v123`.

## Honest totals

| Measure | Count |
| --- | ---: |
| Recipes reviewed | 1,277 |
| Community methods genuinely rewritten | 383 |
| AisleAgent methods unchanged | 573 |
| AisleAgent methods with mechanical cleanup only | 227 |
| AisleAgent methods with a further edit | 94 |
| Ingredient lists changed versus main | 596 |
| Diet tags changed | 0 |
| Catalogue lint errors | 0 |
| Catalogue lint warnings | 261 |

Mechanical cleanup means oven temperatures gained fan and gas marks, US spellings were corrected, or a trailing safety sentence was removed because the cooking step already had a cue. It does not mean the method was rewritten.

The 94 further AisleAgent edits are mostly inline doneness wording, a missing preheat, or a short method that needed clearer steps. They are not counted as community rewrites.

`recipe-catalog.js` is 3,334,812 bytes after the final community rewrite pass.

## What this pass fixed

- Safety cues now sit in the cooking step. Trailing lines such as “Cook the poultry until no pink remains…” were removed.
- Where a method already had a cue or an FSA paragraph, a second cue was not added.
- Conversion leftovers were cleared: duplicate centimetre notes, aluminum foil, saute, color, flavor, yogurt, and leftover cups, inches and °F.
- All 383 `bc-*` methods were rewritten into beginner steps with heat, time and doneness, keeping the original dish.
- Lint now fails a safety line after the final step, a `(~` unit artefact, and US spellings or terms.

## Ten random community rewrites

These 10 ids were drawn at random from the 383 `bc-*` recipes with a fixed seed. They were not chosen as the best examples.

### 1. French mustard sauce porkchops (`bc-french-mustard-sauce-porkchops`)
Before: sear, then “cook them through”, with no times, and “saute potatoes”.
After: sear for 2–3 minutes a side, finish for 4–6 minutes until cooked through (70°C), then make the mustard sauce and return the chops until piping hot.

### 2. Sunday Morning Milkshake (`bc-sunday-milkshake`)
Before: four short lines ending “Pour it and enjoy!”
After: chop, blend for 30–45 seconds, taste, and serve cold.

### 3. Greek Yogurt (`bc-greek-yogurt`)
Before: Fahrenheit, “wisk”, and a thermos left in the oven for 12 hours with little explanation.
After: warm milk to 45°C, culture, drain through muslin, and chill.

### 4. Za'atar Chicken Bulghur Bowls (`bc-zaatar-chicken-bulgur-bowls`)
Before: 450°F, cups and inches, chicken “cooked through” with no temperature.
After: 230°C (210°C fan / gas 8), metric water, and chicken baked until the juices run clear (75°C).

### 5. French Crêpes (`bc-french-crepes`)
Before: four brief lines and no pan heat or cooking time.
After: batter order, a 1 hour rest, and 1 minute then 30–45 seconds on the second side.

### 6. Cheddar-Crusted Chicken (`bc-cheddar-crusted-chicken`)
Before: 425°F and ½ inch, bake 18–20 minutes.
After: 220°C (200°C fan / gas 7), butterfly the chicken, and bake until 75°C with clear juices.

### 7. Lenten Chili (`bc-lenten-chili`)
Before: cups, “adjust flavoring”, and rice added with no leftover-rice note.
After: fry the onion, simmer 20–30 minutes until piping hot, and cool leftover rice quickly.

### 8. Fumé sauce (`bc-fume-sauce`)
Before: “low fire”, cream and tomato, 10 minutes.
After: cook onion and pancetta until the pancetta is cooked through, then simmer the sauce until it coats pasta.

### 9. Baked Trout (`bc-baked-trout`)
Before: 350°F / 175°C, foil parcels, skin test.
After: 180°C (160°C fan / gas 4), bacon cooked through, trout opaque and flaking.

### 10. Croutons (`bc-croutons`)
Before: 350°F, informal spice advice, bake and flip.
After: 180°C (160°C fan / gas 4), 2cm squares, bake, turn, and cool.

## Left as warnings

Unused-ingredient warnings remain where the method uses a shorter name than the shopping line. Some oven methods still lack a gas mark. Those are counted, not treated as failures.

## Checks

- `node scripts/lint-recipes.mjs` reports 0 errors.
- `tests/recipe-lint.test.js` runs that lint over all 1,277 recipes.
