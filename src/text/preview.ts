import Fuse from 'fuse.js';
import type { ParsedTextItem, TextParseIssue } from './parser';
import { normalizeQuantityUnit, parseShoppingText } from './parser';

export interface TextProduct {
  id: number | string;
  name: string;
  aisleId?: number | null;
  category?: string | null;
}

export interface TextAisle {
  id: number;
  label: string;
  aliases?: readonly string[];
}

export interface ExistingListItem {
  id?: number | string;
  name: string;
  canonicalName?: string | null;
}

export interface ProductSuggestion {
  product: TextProduct;
  score: number;
}

export interface TextImportRow extends ParsedTextItem {
  id: string;
  status: 'matched' | 'unmatched' | 'invalid';
  match: ProductSuggestion | null;
  suggestions: ProductSuggestion[];
  duplicateOfExisting: ExistingListItem | null;
  validationError: string | null;
  manualConfirmed: boolean;
  selectedAisleId: number | null | undefined;
  suggestedAisleId: number | null;
}

export interface TextImportPreview {
  rows: TextImportRow[];
  issues: TextParseIssue[];
}

export interface TextImportRowEdits {
  name?: string;
  quantity?: number;
  unit?: string;
  aisleHint?: string | null;
  manualConfirmed?: boolean;
  selectedAisleId?: number | null;
  useSuggestedAisle?: boolean;
}

const MATCH_THRESHOLD = 0.35;

function normalizedName(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

function findDuplicate(name: string, existingItems: readonly ExistingListItem[]): ExistingListItem | null {
  const normalized = normalizedName(name);
  if (!normalized) return null;
  return existingItems.find((item) =>
    normalizedName(item.canonicalName || item.name) === normalized
    || normalizedName(item.name) === normalized) ?? null;
}

function createFuse(products: readonly TextProduct[]): Fuse<TextProduct> {
  return new Fuse([...products], {
    keys: ['name'],
    includeScore: true,
    threshold: MATCH_THRESHOLD,
    ignoreLocation: true,
    minMatchCharLength: 2,
  });
}

function buildRow(
  item: ParsedTextItem,
  id: string,
  fuse: Fuse<TextProduct>,
  existingItems: readonly ExistingListItem[],
  aisles: readonly TextAisle[],
  previous?: TextImportRow,
  edits: TextImportRowEdits = {},
): TextImportRow {
  const validationError = !item.name.trim()
    ? 'Item name is required.'
    : !Number.isFinite(item.quantity) || item.quantity <= 0
      ? 'Quantity must be a positive number.'
      : !item.unit.trim() ? 'Unit is required.' : null;
  const results = validationError ? [] : fuse.search(item.name).slice(0, 3);
  const suggestions = results
    .map(({ item: product, score }) => ({ product, score: score ?? 1 }))
    .filter(({ score }) => score < MATCH_THRESHOLD);
  const best = suggestions[0] ?? null;
  const status = validationError ? 'invalid' : best ? 'matched' : 'unmatched';
  const nameChanged = previous !== undefined && item.name !== previous.name;
  const requestedAisle = edits.useSuggestedAisle ? undefined
    : edits.selectedAisleId !== undefined ? edits.selectedAisleId : previous?.selectedAisleId;
  const selectedAisleId = requestedAisle === null || aisles.some((aisle) => aisle.id === requestedAisle)
    ? requestedAisle : undefined;
  const hint = item.aisleHint ? normalizedName(item.aisleHint) : '';
  const hintAisle = hint ? aisles.find((aisle) =>
    [aisle.label, ...(aisle.aliases ?? [])].some((name) => normalizedName(name) === hint)) : undefined;
  const productAisle = aisles.find((aisle) => aisle.id === best?.product.aisleId);

  return {
    ...item,
    id,
    status,
    match: best,
    suggestions,
    duplicateOfExisting: findDuplicate(item.name, existingItems),
    validationError,
    manualConfirmed: status !== 'matched' && !nameChanged
      && (status === 'unmatched' ? edits.manualConfirmed ?? previous?.manualConfirmed ?? false
        : previous?.manualConfirmed ?? false),
    selectedAisleId,
    suggestedAisleId: productAisle?.id ?? hintAisle?.id ?? null,
  };
}

export interface TargetListDraftItem extends ExistingListItem {
  quantity: number;
  unit: string;
  productId?: number | string | null;
  aisleId?: number | null;
  note?: string | null;
}

export type TextImportDraftResult =
  | { ok: true; items: TargetListDraftItem[] }
  | { ok: false; errors: string[] };

/**
 * Builds a new target-list snapshot. Existing IDs and metadata are retained; only
 * exact normalized names and compatible normalized units are merged. No list is mutated.
 */
export function buildTextImportDraft(
  preview: TextImportPreview,
  targetItems: readonly TargetListDraftItem[],
): TextImportDraftResult {
  const errors: string[] = [];
  if (preview.issues.length) errors.push('Resolve or remove all parse issues.');
  if (!preview.rows.length) errors.push('Add at least one item.');
  if (preview.rows.some((row) => (row.status !== 'matched' && !(row.status === 'unmatched' && row.manualConfirmed))
    || row.validationError
    || !row.name.trim() || !row.unit.trim() || !Number.isFinite(row.quantity) || row.quantity <= 0)) {
    errors.push('Fix, confirm or remove unmatched items and correct invalid items.');
  }
  if (targetItems.some((item) => !item.name.trim() || !item.unit.trim()
    || !Number.isFinite(item.quantity) || item.quantity <= 0)) {
    errors.push('The target list contains invalid items.');
  }
  if (errors.length) return { ok: false, errors };

  const result = targetItems.map((item) => ({ ...item }));
  for (const row of preview.rows) {
    const incoming = normalizeQuantityUnit(row.quantity, row.unit);
    if (!Number.isFinite(incoming.quantity)) return { ok: false, errors: ['Quantity is too large.'] };
    const name = normalizedName(row.name);
    const duplicate = result.find((item) => {
      const itemName = normalizedName(item.name);
      return itemName === name && normalizeQuantityUnit(item.quantity, item.unit).unit === incoming.unit;
    });
    if (duplicate) {
      const original = normalizeQuantityUnit(duplicate.quantity, duplicate.unit);
      const sum = original.quantity + incoming.quantity;
      if (!Number.isFinite(sum)) return { ok: false, errors: ['Quantity is too large.'] };
      duplicate.quantity = sum;
      duplicate.unit = original.unit;
    } else {
      result.push({
        name: row.name.trim(),
        quantity: incoming.quantity,
        unit: incoming.unit,
        productId: row.match?.product.id ?? null,
        aisleId: row.selectedAisleId === undefined ? row.suggestedAisleId : row.selectedAisleId,
      });
    }
  }
  return { ok: true, items: result };
}

export function createTextImportPreview(
  text: string,
  products: readonly TextProduct[],
  existingItems: readonly ExistingListItem[] = [],
  aisles: readonly TextAisle[] = [],
): TextImportPreview {
  const parsed = parseShoppingText(text);
  const fuse = createFuse(products);
  return {
    rows: parsed.items.map((item, index) =>
      buildRow(item, `line-${item.lineNumber}-item-${index + 1}`, fuse, existingItems, aisles)),
    issues: parsed.issues,
  };
}

/**
 * Returns a new preview with the edited row revalidated and rematched.
 * Duplicate flags are calculated only against the supplied current list.
 */
export function editTextImportRow(
  preview: TextImportPreview,
  rowId: string,
  edits: TextImportRowEdits,
  products: readonly TextProduct[],
  existingItems: readonly ExistingListItem[] = [],
  aisles: readonly TextAisle[] = [],
): TextImportPreview {
  const fuse = createFuse(products);
  return {
    ...preview,
    rows: preview.rows.map((row) => {
      if (row.id !== rowId) return row;
      return buildRow({ ...row, ...edits }, row.id, fuse, existingItems, aisles, row, edits);
    }),
  };
}
