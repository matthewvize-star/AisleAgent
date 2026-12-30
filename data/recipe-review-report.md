# Recipe catalogue review

Reviewed every recipe in the AisleAgent catalogue and regenerated the derived files from the CSV sources plus the Based Cooking entries in `recipe-catalog.json`.

## Source of truth

- AisleAgent recipes (`am-r-*`, 894): `data/aislemate_recipes_one_row_each.csv` and `data/aislemate_instructions.csv`, built by `scripts/build-recipe-db.mjs`.
- Based Cooking recipes (`bc-*`, 383): kept from `recipe-catalog.json` by the same generator.
- Runtime catalogue: `recipe-catalog.js`.
- Recipe ids were left unchanged. No recipes were deleted.

## Totals

| Measure | Count |
| --- | ---: |
| Recipes reviewed | 1,277 |
| Methods rewritten | 611 |
| Ingredient lists fixed | 555 |
| Diet tags changed | 0 |
| Safety cues added | 106 |
| Catalogue lint errors after review | 0 |
| Catalogue lint warnings after review | 720 |

Warnings are mostly unused-ingredient matching, missing gas marks on some oven methods, and a few long community methods. They are counted, not treated as failures.

`recipe-catalog.js` grew from 3,275,574 bytes to 3,301,883 bytes.

## What changed

- Methods were checked for order, missing steps, duplicates, placeholders and beginner clarity.
- Ingredient parsing junk such as `bone -in` was fixed in `ShoppingCore.parseIngredient` and in the catalogue builder.
- US units and names were converted to UK supermarket language: °C with fan and gas where ovens are used, grams/ml, courgette, coriander, plain flour, double cream.
- Chicken, pork and mince methods now carry a safe cooking cue where one was missing.
- Built-in house meals that point at catalogue recipes were synced to the reviewed methods. The six unmatched house meals (fish and chips, macaroni cheese, pizza night, burgers, tuna pasta bake, beef tacos) were given clearer steps.

Diet tags were left alone unless ingredients clearly contradicted them. No allergen claims were invented.

## Ten worst before/after examples

### 1. Ragu Napoletano (`bc-ragu-napoletano`)
Before: jumped to “step 5”, referred to a missing meatball section, and used pounds and cups.
After: a 7-step UK method with meatballs, browned meats, a long simmer, and a piping-hot check.

### 2. Sardine Cakes (`bc-sardine-cakes`)
Before: US spoon measures, no grill heat, and vague “use something to scoop” shaping.
After: drain, mix, chill, grill on each side until piping hot, and serve with a yoghurt sauce.

### 3. Easy Chicken and Rice Casserole (`bc-easy-chicken-and-rice-casserole`)
Before: 350°F, cup measures, and no leftover-rice safety.
After: 180°C (160°C fan / gas 4), metric quantities, and a cool-and-reheat-once rice note.

### 4. Collard Greens with Smoked Duck and Parsnips (`bc-collard-greens-with-smoked-duck-and-parnips`)
Before: two long steps and no note that the duck is already smoked.
After: prep, render the duck, soften onion and parsnip, then wilt the greens until piping hot.

### 5. Tiroler Gröstl (`bc-tiroler-groestl`)
Before: mixed boil/fry/bake instructions and no pork doneness cue.
After: boil potatoes, fry them, cook pork and bacon until no pink remains, then serve with fried eggs.

### 6. Yibin Burning Noodles (`bc-yibin-burning-noodles`)
Before: duplicated “stir thoroughly”, cup measures, and a missing hot-oil warning.
After: a safer chilli-oil method with °C oil temperatures and a clear noodle finish.

### 7. Croque-monsieur bites (`bc-croque-monsieur`)
Before: “th. 6/180°”, 1 litre of milk for a small batch, and no oven preheat in UK terms.
After: béchamel, assembly, 200°C (180°C fan / gas 6) bake, and a short rest.

### 8. Meatloaf (`bc-meatloaf`)
Before: no oven temperature, US brand names, and a vague “confirm the beef is cooked”.
After: 180°C (160°C fan / gas 4), a 75°C centre check, glaze, and a 10-minute rest.

### 9. Mexican Meat Loaf (`bc-mexican-meat-loaf`)
Before: cups, inches, and no doneness cue.
After: metric salsa and beans, 190°C (170°C fan / gas 5), and a 75°C centre check.

### 10. Red Sauce (`bc-red-sauce`)
Before: salt pork and chuck simmered with little timing, and US can sizes.
After: brown the meats, soften the vegetables, simmer until tender, and check the beef is piping hot.

## Left unchanged on purpose

- Some community methods still sound informal. They were converted to UK units and given safety cues, but not rewritten from scratch unless the method was unsafe or incomplete.
- Unused-ingredient warnings remain where the method uses a shorter name than the shopping line, for example “oil” versus “1 tbsp olive oil”.
- A few oven methods still lack a gas mark. Those are warnings only.
- Diet tags were not flipped on borderline cases such as coconut milk or peanut butter.
- `ShoppingCore.rankRecipes` weights were not changed.

## Checks

- `node scripts/lint-recipes.mjs` reports 0 errors.
- `tests/recipe-lint.test.js` runs that lint over all 1,277 recipes.
- Service worker cache is `aislemate-v123`.
