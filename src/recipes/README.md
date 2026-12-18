# Recipe import API

`createTheMealDBProvider()` and `createSpoonacularProvider(proxyUrl)` implement `RecipeProvider`: call `search(query)` then `getRecipe(id)`. TheMealDB uses its public development API; verify its production licensing and key requirements before release. It does not provide serving counts, so the caller must ask for the original count. Spoonacular is disabled unless a secure proxy URL is configured; no API key is accepted by the client.

The Spoonacular proxy is a deployment prerequisite, not supplied by the existing Places proxy. It must keep its API key server-side and implement:

- `GET /search?query=...`: return Spoonacular complex-search JSON with `results` (`id`, `title`, optional `image`).
- `GET /recipes/:id`: return Spoonacular recipe-information JSON with `id`, `title`, `servings`, `extendedIngredients` (`name`, `amount`, `unit`), and optional `image` and `sourceUrl`.

Pass the selected store's products and aisles and **only the target list's items** to `createRecipeImportPreview(recipe, servings, products, targetItems, aisles, baseServings?)`. A missing original servings count requires `baseServings`. Preview rows expose Fuse suggestions, target-list duplicates, and measurement review requirements. Use `editRecipeImportRow` to correct and confirm uncertain amounts and unmatched names. Amount edits are in the desired-serving scale. Then call `buildRecipeImportDraft(preview, currentTargetItems)` with a fresh target-list snapshot; it returns additions and skipped duplicates without modifying any list. Never interpret a product match as a stock assertion.

Draft records include `source: 'recipe'` and `recipeId: '<provider>:<id>'`. The integration must persist these fields, select and validate the target list/store, and save additions atomically. The current list repository input type does not expose recipe provenance, so repository support is required before wiring persistence; do not silently drop it.

## React Native editor

Import `RecipeSearchEditor` and `RecipeSearchEditorProps` from `./RecipeSearchEditor` (kept separate from the pure provider exports). Props are `targetListId: string`, `targetStoreId: number | string | null`, `storeName: string`, `products: readonly TextProduct[]`, `aisles: readonly TextAisle[]`, `targetItems: readonly ExistingListItem[]`, optional `spoonacularProxyUrl: string`, and `onApply(targetListId, targetStoreId, additions: RecipeDraftItem[]): void | Promise<void>`. Supply only the selected store's products and aisles and the selected list's current items. Spoonacular is offered only for a configured, valid proxy URL; the URL must not contain credentials or API keys. Search requires connectivity.

The component resets its session when the list or store ID changes and rechecks products, aisles and target-list duplicates before invoking `onApply`. The callback receives additions only, with recipe provenance, not a whole list or a mutation. It must atomically recheck the list/store and duplicates and persist the additions; reject or throw to surface a save failure. A callback already in progress cannot be cancelled by switching lists. Persistence support for provenance remains a separate integration prerequisite.

Repeated recipe ingredients with the same normalized name and compatible normalized unit are combined; incompatible units remain separate. Existing target-list duplicates are reported and skipped. Approximate product matches remain manual, with no product-derived aisle, unless the user confirms the suggestion. Confirmation is cleared when the name or matching product changes. Exact normalized names may be linked automatically.
