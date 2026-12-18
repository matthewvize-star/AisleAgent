export type RecipeProviderKey = 'themealdb' | 'spoonacular';

export interface RecipeSummary {
  provider: RecipeProviderKey;
  id: string;
  title: string;
  imageUrl: string | null;
}

export interface RecipeIngredient {
  name: string;
  measure: string;
}

export interface Recipe extends RecipeSummary {
  /** null means the provider does not supply a serving count. */
  servings: number | null;
  ingredients: RecipeIngredient[];
  sourceUrl: string | null;
}

export interface RecipeProvider {
  readonly key: RecipeProviderKey;
  search(query: string, signal?: AbortSignal): Promise<RecipeSummary[]>;
  getRecipe(id: string, signal?: AbortSignal): Promise<Recipe>;
}

type Fetch = typeof fetch;
type ObjectValue = Record<string, unknown>;
const object = (value: unknown): ObjectValue | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as ObjectValue : null;
const text = (value: unknown): string => typeof value === 'string' ? value.trim() : '';
const idString = (value: unknown): string => typeof value === 'string' && /^\d+$/.test(value.trim())
  ? value.trim() : typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? String(value) : '';
const optionalText = (value: unknown): string | null => text(value) || null;

async function getJson(fetcher: Fetch, url: string, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(url, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Recipe service could not be reached. Check your connection and try again.');
  }
  if (!response.ok) throw new Error(`Recipe service request failed (HTTP ${response.status}).`);
  try { return await response.json(); } catch { throw new Error('Recipe service returned invalid JSON.'); }
}

function requireQuery(query: string): string {
  if (!query.trim()) throw new Error('Enter a recipe search term.');
  return query.trim();
}
function requireId(id: string): string {
  if (!/^\d+$/.test(id.trim())) throw new Error('A valid numeric recipe ID is required.');
  return id.trim();
}
function mealSummary(value: unknown): RecipeSummary {
  const meal = object(value);
  const id = idString(meal?.idMeal);
  const title = text(meal?.strMeal);
  if (!meal || !id || !title) throw new Error('TheMealDB returned an invalid recipe.');
  return { provider: 'themealdb', id, title, imageUrl: optionalText(meal.strMealThumb) };
}
function spoonSummary(value: unknown): RecipeSummary {
  const recipe = object(value);
  const id = idString(recipe?.id);
  const title = text(recipe?.title);
  if (!recipe || !id || !title) throw new Error('Spoonacular proxy returned an invalid recipe.');
  return { provider: 'spoonacular', id, title, imageUrl: optionalText(recipe.image) };
}

/** TheMealDB's public development API key is not a user secret. */
export function createTheMealDBProvider(fetcher: Fetch = fetch): RecipeProvider {
  const base = 'https://www.themealdb.com/api/json/v1/1';
  async function meals(path: string, signal?: AbortSignal): Promise<unknown[]> {
    const data = object(await getJson(fetcher, `${base}/${path}`, signal));
    if (!data || !(data.meals === null || Array.isArray(data.meals))) throw new Error('TheMealDB returned an invalid response.');
    return data.meals ?? [];
  }
  return {
    key: 'themealdb',
    async search(query, signal) {
      return (await meals(`search.php?s=${encodeURIComponent(requireQuery(query))}`, signal)).map(mealSummary);
    },
    async getRecipe(id, signal) {
      const results = await meals(`lookup.php?i=${encodeURIComponent(requireId(id))}`, signal);
      if (!results.length) throw new Error('Recipe not found.');
      const summary = mealSummary(results[0]);
      if (summary.id !== id.trim()) throw new Error('TheMealDB returned a different recipe.');
      const meal = object(results[0])!;
      const ingredients: RecipeIngredient[] = [];
      for (let i = 1; i <= 20; i++) {
        const name = text(meal[`strIngredient${i}`]);
        if (name) ingredients.push({ name, measure: text(meal[`strMeasure${i}`]) });
      }
      if (!ingredients.length) throw new Error('Recipe has no ingredients.');
      return { ...summary, servings: null, ingredients, sourceUrl: optionalText(meal.strSource) };
    },
  };
}

/** Proxy contract: GET /search?query=... and GET /recipes/:id return Spoonacular JSON.
 * The server owns the API key; the client never receives or transmits it. */
export function createSpoonacularProvider(proxyBaseUrl: string | undefined, fetcher: Fetch = fetch): RecipeProvider {
  if (!proxyBaseUrl?.trim()) throw new Error('Spoonacular recipe search requires a configured server-side proxy.');
  let base: URL;
  try { base = new URL(proxyBaseUrl.trim()); } catch { throw new Error('Spoonacular proxy URL is invalid.'); }
  if ((base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(base.hostname))) || base.username || base.password || base.search || base.hash) {
    throw new Error('Spoonacular proxy must use a secure URL without credentials or query parameters.');
  }
  const root = base.toString().replace(/\/+$/, '');
  return {
    key: 'spoonacular',
    async search(query, signal) {
      const data = object(await getJson(fetcher, `${root}/search?query=${encodeURIComponent(requireQuery(query))}`, signal));
      if (!data || !Array.isArray(data.results)) throw new Error('Spoonacular proxy returned an invalid response.');
      return data.results.map(spoonSummary);
    },
    async getRecipe(id, signal) {
      const value = await getJson(fetcher, `${root}/recipes/${encodeURIComponent(requireId(id))}`, signal);
      const summary = spoonSummary(value);
      if (summary.id !== id.trim()) throw new Error('Spoonacular proxy returned a different recipe.');
      const recipe = object(value)!;
      if (!Array.isArray(recipe.extendedIngredients) || !recipe.extendedIngredients.length) throw new Error('Recipe has no ingredients.');
      const ingredients = recipe.extendedIngredients.map((value: unknown) => {
        const item = object(value);
        const name = text(item?.name);
        if (!item || !name) throw new Error('Spoonacular proxy returned an invalid ingredient.');
        const amount = typeof item.amount === 'number' && Number.isFinite(item.amount) ? String(item.amount) : '';
        return { name, measure: [amount, text(item.unit)].filter(Boolean).join(' ') };
      });
      const servings = typeof recipe.servings === 'number' && Number.isFinite(recipe.servings) && recipe.servings > 0 ? recipe.servings : null;
      return { ...summary, servings, ingredients, sourceUrl: optionalText(recipe.sourceUrl) };
    },
  };
}
