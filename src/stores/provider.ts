import categories from './categories.json';
import tescoSeed from './tesco-seed.json';
import type { AisleRecord, ProductRecord } from '../lists/types';

export type StockStatus = 'stocked' | 'unstocked' | 'unknown';
export type AisleResolution = {
  aisleId: number | null;
  source: 'correction' | 'product' | 'category' | 'unknown';
};
export interface StockResult {
  status: StockStatus;
  /** IDs of known, stocked alternatives in this store. */
  substituteProductIds: number[] | null;
}
export interface StoreProvider {
  searchProducts(query: string): ProductRecord[];
  getAisleMap(): AisleRecord[];
  resolveAisle(product: ProductRecord | null): AisleResolution;
  stocks(product: ProductRecord | null): StockResult;
}

export interface ProviderData {
  aisles: AisleRecord[];
  products: ProductRecord[];
  corrections?: ReadonlyMap<number, number>;
}

export const normalizeProductName = (name: string) => name.trim().toLocaleLowerCase().replace(/\s+/g, ' ');

export class GenericStoreProvider implements StoreProvider {
  constructor(protected readonly data: ProviderData) {}

  searchProducts(query: string): ProductRecord[] {
    const term = normalizeProductName(query);
    return term ? this.data.products.filter((p) => normalizeProductName(p.name).includes(term)) : [];
  }

  getAisleMap(): AisleRecord[] {
    return [...this.data.aisles];
  }

  resolveAisle(product: ProductRecord | null): AisleResolution {
    if (!product) return { aisleId: null, source: 'unknown' };
    const correction = this.data.corrections?.get(product.id);
    if (correction != null && this.data.aisles.some((a) => a.id === correction)) {
      return { aisleId: correction, source: 'correction' };
    }
    if (product.aisleId != null && this.data.aisles.some((a) => a.id === product.aisleId)) {
      return { aisleId: product.aisleId, source: 'product' };
    }
    const label = product.category == null ? undefined : (categories as Record<string, string>)[product.category];
    const matches = this.data.aisles.filter((a) => a.label === label);
    return matches.length === 1
      ? { aisleId: matches[0].id, source: 'category' }
      : { aisleId: null, source: 'unknown' };
  }

  stocks(_product: ProductRecord | null): StockResult {
    return { status: 'unknown', substituteProductIds: null };
  }

  searchOpenFoodFacts(query: string, fetcher?: typeof fetch): Promise<OffSearchResult> {
    return searchOpenFoodFacts(query, fetcher);
  }
}

export class TescoStoreProvider extends GenericStoreProvider {
  resolveAisle(product: ProductRecord | null): AisleResolution {
    if (!product || product.category) return super.resolveAisle(product);
    const matches = tescoSeed.filter((entry) => normalizeProductName(entry.name) === normalizeProductName(product.name));
    return super.resolveAisle(matches.length === 1 ? { ...product, category: matches[0].category } : product);
  }
}

export type OffSearchResult =
  | { ok: true; products: Array<{ name: string; barcode: string | null }>; stock: 'unknown' }
  | { ok: false; error: string; stock: 'unknown' };

/** OFF is a product database, not a retailer inventory. */
export async function searchOpenFoodFacts(query: string, fetcher: typeof fetch = fetch): Promise<OffSearchResult> {
  if (!query.trim()) return { ok: true, products: [], stock: 'unknown' };
  try {
    const params = new URLSearchParams({ search_terms: query.trim(), search_simple: '1', action: 'process', json: '1', page_size: '20', fields: 'product_name,code' });
    const response = await fetcher(`https://world.openfoodfacts.org/cgi/search.pl?${params}`);
    if (!response.ok) return { ok: false, error: `Open Food Facts HTTP ${response.status}`, stock: 'unknown' };
    const body: unknown = await response.json();
    if (!body || typeof body !== 'object' || !Array.isArray((body as { products?: unknown }).products)) {
      return { ok: false, error: 'Invalid Open Food Facts response', stock: 'unknown' };
    }
    const products = (body as { products: unknown[] }).products.flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return [];
      const p = entry as { product_name?: unknown; code?: unknown };
      return typeof p.product_name === 'string' && p.product_name.trim()
        ? [{ name: p.product_name, barcode: typeof p.code === 'string' ? p.code : null }] : [];
    });
    return { ok: true, products, stock: 'unknown' };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Open Food Facts request failed', stock: 'unknown' };
  }
}
