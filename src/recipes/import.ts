import {
  createTextImportPreview, editTextImportRow, normalizeQuantityUnit,
  type ExistingListItem, type TextAisle, type TextImportRow, type TextImportRowEdits, type TextProduct,
} from '../text';
import type { Recipe } from './providers';

export interface RecipePreviewRow {
  ingredient: { name: string; measure: string };
  row: TextImportRow;
  measurementReview: string | null;
  confirmedProductId: number | string | null;
}
export interface RecipeImportPreview {
  recipe: Recipe;
  servings: number;
  rows: RecipePreviewRow[];
  issues: string[];
}
export interface RecipeDraftItem {
  name: string;
  quantity: number;
  unit: string;
  productId: number | string | null;
  aisleId: number | null;
  source: 'recipe';
  /** Namespace prevents collisions between provider IDs. */
  recipeId: string;
}
export type RecipeDraftResult =
  | { ok: true; items: RecipeDraftItem[]; duplicates: RecipePreviewRow[] }
  | { ok: false; errors: string[] };

const fractionMap: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
function expandFractions(value: string): string {
  return value.replace(/[½⅓⅔¼¾⅛⅜⅝⅞]/g, (fraction, offset: number, original: string) =>
    `${offset > 0 && /\d/.test(original[offset - 1]) ? ' ' : ''}${fractionMap[fraction]}`);
}
function validServings(value: number): boolean { return Number.isFinite(value) && value > 0; }
function comparable(value: string): string { return value.trim().toLocaleLowerCase().replace(/\s+/g, ' '); }

export function isExactRecipeProduct(entry: RecipePreviewRow): boolean {
  return !!entry.row.match && comparable(entry.row.name) === comparable(entry.row.match.product.name);
}

export function isAcceptedRecipeProduct(entry: RecipePreviewRow): boolean {
  return !!entry.row.match && (isExactRecipeProduct(entry) || entry.confirmedProductId === entry.row.match.product.id);
}

/** targetItems and products must be from the selected list and its store only. */
export function createRecipeImportPreview(
  recipe: Recipe,
  servings: number,
  products: readonly TextProduct[],
  targetItems: readonly ExistingListItem[] = [],
  aisles: readonly TextAisle[] = [],
  baseServings: number | null = recipe.servings,
): RecipeImportPreview {
  if (!validServings(servings)) throw new Error('Desired servings must be a positive number.');
  if (baseServings === null || !validServings(baseServings)) throw new Error('Enter the recipe’s original servings before scaling.');
  const factor = servings / baseServings;
  if (!Number.isFinite(factor) || factor <= 0) throw new Error('Servings scaling is out of range.');
  const rows: RecipePreviewRow[] = [];
  const issues: string[] = [];
  recipe.ingredients.forEach((ingredient, index) => {
    const name = ingredient.name.trim();
    if (!name) { issues.push(`Ingredient ${index + 1} has no name.`); return; }
    const measure = expandFractions(ingredient.measure.trim());
    const parsed = createTextImportPreview(`${measure} ${name}`.trim(), products, targetItems, aisles);
    // Parsing the full line must preserve the supplied ingredient name exactly; otherwise
    // a vague quantity, unknown unit or comma clause needs user review.
    const reliable = measure !== '' && parsed.issues.length === 0 && parsed.rows.length === 1
      && parsed.rows[0].quantityExplicit && comparable(parsed.rows[0].name) === comparable(name);
    const seed = createTextImportPreview('ingredient', products, targetItems, aisles);
    const fallback = reliable ? parsed : editTextImportRow(seed, seed.rows[0].id, { name }, products, targetItems, aisles);
    const row = { ...fallback.rows[0], id: `ingredient-${index + 1}`, quantity: fallback.rows[0].quantity * factor };
    if (!Number.isFinite(row.quantity) || row.quantity <= 0) {
      issues.push(`Ingredient ${index + 1} quantity is out of range.`); return;
    }
    rows.push({ ingredient: { ...ingredient }, row, confirmedProductId: null,
      measurementReview: reliable ? null : 'Review the ingredient amount and unit.' });
  });
  if (!recipe.ingredients.length) issues.push('Recipe has no ingredients.');
  return { recipe, servings, rows, issues };
}

/** Edits rerun the same Fuse matching and duplicate checks used by text import. */
export function editRecipeImportRow(
  preview: RecipeImportPreview,
  rowId: string,
  edits: TextImportRowEdits,
  products: readonly TextProduct[],
  targetItems: readonly ExistingListItem[] = [],
  aisles: readonly TextAisle[] = [],
  confirmMeasurement = false,
): RecipeImportPreview {
  return { ...preview, rows: preview.rows.map((entry) => {
    if (entry.row.id !== rowId) return entry;
    const edited = editTextImportRow({ rows: [entry.row], issues: [] }, rowId, edits, products, targetItems, aisles).rows[0];
    const sameMatch = entry.row.match?.product.id === edited.match?.product.id;
    return { ...entry, row: edited,
      confirmedProductId: edited.name === entry.row.name && sameMatch ? entry.confirmedProductId : null,
      measurementReview: confirmMeasurement && !edited.validationError ? null : entry.measurementReview };
  }) };
}

export function confirmRecipeProduct(preview: RecipeImportPreview, rowId: string, confirmed: boolean): RecipeImportPreview {
  return { ...preview, rows: preview.rows.map((entry) => entry.row.id !== rowId ? entry : {
    ...entry, confirmedProductId: confirmed ? entry.row.match?.product.id ?? null : null,
  }) };
}

/** Creates additions only; duplicates in the target list are reported and never modified. */
export function buildRecipeImportDraft(preview: RecipeImportPreview, targetItems: readonly ExistingListItem[]): RecipeDraftResult {
  const errors = [...preview.issues];
  if (!preview.rows.length) errors.push('Add at least one ingredient.');
  if (preview.rows.some(({ row, measurementReview }) => measurementReview || row.validationError
    || !row.name.trim() || !row.unit.trim() || !Number.isFinite(row.quantity) || row.quantity <= 0
    || (row.status !== 'matched' && !(row.status === 'unmatched' && row.manualConfirmed)))) {
    errors.push('Review measurements and confirm or correct unmatched ingredients.');
  }
  if (!preview.recipe.id.trim()) errors.push('Recipe ID is required.');
  if (errors.length) return { ok: false, errors };
  const items: RecipeDraftItem[] = [];
  const duplicates: RecipePreviewRow[] = [];
  for (const entry of preview.rows) {
    const { row } = entry;
    const name = comparable(row.name);
    if (targetItems.some((item) => comparable(item.name) === name || (item.canonicalName && comparable(item.canonicalName) === name))) {
      duplicates.push(entry);
      continue;
    }
    const normalized = normalizeQuantityUnit(row.quantity, row.unit);
    if (!Number.isFinite(normalized.quantity) || normalized.quantity <= 0) return { ok: false, errors: ['Ingredient quantity is out of range.'] };
    const accepted = isAcceptedRecipeProduct(entry);
    const item: RecipeDraftItem = { name: row.name.trim(), ...normalized, productId: accepted ? row.match!.product.id : null,
      aisleId: row.selectedAisleId === undefined ? accepted ? row.suggestedAisleId : null : row.selectedAisleId,
      source: 'recipe', recipeId: `${preview.recipe.provider}:${encodeURIComponent(preview.recipe.id)}` };
    const duplicate = items.find((existing) => comparable(existing.name) === name && existing.unit === item.unit);
    if (duplicate) {
      const quantity = duplicate.quantity + item.quantity;
      if (!Number.isFinite(quantity)) return { ok: false, errors: ['Ingredient quantity is out of range.'] };
      duplicate.quantity = quantity;
      if (duplicate.productId !== item.productId) duplicate.productId = null;
      if (duplicate.aisleId !== item.aisleId) duplicate.aisleId = null;
    } else {
      items.push(item);
    }
  }
  return { ok: true, items, duplicates };
}

/** Revalidates product and aisle suggestions against the current store and list before applying. */
export function prepareReviewedRecipe(
  preview: RecipeImportPreview,
  products: readonly TextProduct[],
  targetItems: readonly ExistingListItem[],
  aisles: readonly TextAisle[],
): { preview: RecipeImportPreview; draft: RecipeDraftResult } {
  const refreshed = preview.rows.reduce((current, entry) =>
    editRecipeImportRow(current, entry.row.id, {}, products, targetItems, aisles), preview);
  return { preview: refreshed, draft: buildRecipeImportDraft(refreshed, targetItems) };
}
