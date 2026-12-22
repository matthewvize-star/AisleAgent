#!/usr/bin/env node
import { writeFile, mkdir, mkdtemp, readdir, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OUT_JSON = 'recipe-catalog.json';
const OUT_JS = 'recipe-catalog.js';
const USER_AGENT = 'AisleMate-recipe-catalog/1.0 (+https://github.com/matthewvize-star/ShoppingHelper)';

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const keyFor = (name) => clean(name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const asNumber = (value, fallback = 1) => {
  const parsed = Number.parseFloat(String(value ?? '').replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};
const splitIngredient = (text) => {
  const raw = clean(text);
  const match = raw.match(/^([\d¼½¾⅓⅔.,/]+)\s*([a-zA-Z]+)?\s+(.+)$/);
  if (!match) return { name: raw, qty: 1, unit: 'each', display: raw };
  const qty = match[1].includes('/')
    ? match[1].split('/').reduce((a, b) => Number(a) / Number(b))
    : asNumber(match[1]);
  return { name: clean(match[3]), qty, unit: clean(match[2] || 'each').toLowerCase(), display: raw };
};
const recipe = ({ id, name, thumbnail = '', ingredients = [], servings = 4, cuisine = '', method = '', instructions = '', video = '', sourceUrl = '', provider, license = '' }) => ({
  id: String(id), name: clean(name), thumbnail: clean(thumbnail), emoji: '🍽️',
  ingredients: ingredients.map((item) => typeof item === 'string' ? splitIngredient(item) : item).filter((item) => item.name),
  servings: asNumber(servings, 4), cuisine: clean(cuisine), method: clean(method),
  instructions: String(instructions ?? '').trim(), video: clean(video), sourceUrl: clean(sourceUrl),
  attribution: { provider, url: clean(sourceUrl), license }
});

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response.json();
}

async function theMealDb() {
  const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const found = new Map();
  for (const letter of letters) {
    try {
      const data = await getJson(`https://www.themealdb.com/api/json/v1/1/search.php?f=${letter}`);
      for (const raw of data.meals || []) {
        const ingredients = [];
        for (let index = 1; index <= 20; index += 1) {
          const name = clean(raw[`strIngredient${index}`]);
          if (!name) continue;
          const measure = clean(raw[`strMeasure${index}`]);
          ingredients.push(splitIngredient(`${measure} ${name}`.trim()));
        }
        found.set(String(raw.idMeal), recipe({
          id: raw.idMeal, name: raw.strMeal, thumbnail: raw.strMealThumb,
          ingredients, servings: 4, cuisine: raw.strArea, method: raw.strCategory,
          instructions: raw.strInstructions, video: raw.strYoutube,
          sourceUrl: raw.strSource || `https://www.themealdb.com/meal/${raw.idMeal}`,
          provider: 'TheMealDB', license: 'Public API'
        }));
      }
    } catch (error) {
      console.warn(`TheMealDB letter ${letter}: ${error.message}`);
    }
  }
  return [...found.values()];
}

async function edamam() {
  const appId = process.env.EDAMAM_APP_ID;
  const appKey = process.env.EDAMAM_APP_KEY;
  if (!appId || !appKey) return [];
  const searches = ['dinner', 'lunch', 'breakfast', 'chicken', 'vegetarian', 'pasta', 'curry', 'soup', 'salad', 'baking'];
  const found = new Map();
  for (const query of searches) {
    const url = new URL('https://api.edamam.com/api/recipes/v2');
    url.searchParams.set('type', 'public');
    url.searchParams.set('q', query);
    url.searchParams.set('app_id', appId);
    url.searchParams.set('app_key', appKey);
    try {
      const data = await getJson(url);
      for (const hit of data.hits || []) {
        const raw = hit.recipe || {};
        const id = String(raw.uri || raw.url || raw.label);
        found.set(id, recipe({
          id, name: raw.label, thumbnail: raw.image, servings: raw.yield || 4,
          cuisine: (raw.cuisineType || [])[0], method: (raw.dishType || [])[0],
          ingredients: (raw.ingredients || []).map((item) => item.text || item.food),
          sourceUrl: raw.url, provider: 'Edamam', license: 'Edamam API'
        }));
      }
    } catch (error) {
      console.warn(`Edamam ${query}: ${error.message}`);
    }
  }
  return [...found.values()];
}

async function spoonacular() {
  const apiKey = process.env.SPOONACULAR_API_KEY;
  if (!apiKey) return [];
  const searches = ['dinner', 'lunch', 'breakfast', 'vegetarian', 'chicken', 'pasta', 'curry', 'soup', 'salad', 'slow cooker'];
  const found = new Map();
  for (const query of searches) {
    const url = new URL('https://api.spoonacular.com/recipes/complexSearch');
    url.searchParams.set('query', query);
    url.searchParams.set('number', '50');
    url.searchParams.set('addRecipeInformation', 'true');
    url.searchParams.set('fillIngredients', 'true');
    url.searchParams.set('apiKey', apiKey);
    try {
      const data = await getJson(url);
      for (const raw of data.results || []) {
        found.set(String(raw.id), recipe({
          id: raw.id, name: raw.title, thumbnail: raw.image, servings: raw.servings || 4,
          cuisine: (raw.cuisines || [])[0], method: (raw.dishTypes || [])[0],
          instructions: (raw.analyzedInstructions?.[0]?.steps || []).map((step) => step.step).join('\n'),
          ingredients: (raw.extendedIngredients || []).map((item) => ({ name: item.name, qty: asNumber(item.amount), unit: item.unit || 'each' })),
          sourceUrl: raw.sourceUrl, provider: 'Spoonacular', license: 'Spoonacular API'
        }));
      }
    } catch (error) {
      console.warn(`Spoonacular ${query}: ${error.message}`);
    }
  }
  return [...found.values()];
}

// Public-domain recipes from the open based.cooking collection
async function basedCooking() {
  try {
    const dir = await mkdtemp(join(tmpdir(), 'based-'));
    const response = await fetch('https://codeload.github.com/LukeSmithxyz/based.cooking/tar.gz/refs/heads/master');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await writeFile(join(dir, 'b.tgz'), Buffer.from(await response.arrayBuffer()));
    execFileSync('tar', ['xzf', join(dir, 'b.tgz'), '-C', dir, '--strip-components=1']);
    const found = [];
    for (const file of await readdir(join(dir, 'content'))) {
      if (!file.endsWith('.md') || file.startsWith('_')) continue;
      const text = await readFile(join(dir, 'content', file), 'utf8');
      const section = (names) => text.split(/^##\s+/m).find((part) => names.test(part.split('\n')[0]))?.split('\n').slice(1) || [];
      const items = (lines) => lines.map((line) => line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.+)/)?.[1])
        .filter(Boolean).map((line) => line.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').replace(/\.$/, ''));
      const ingredients = items(section(/ingredient/i));
      const steps = items(section(/direction|instruction|method|preparation/i));
      const name = text.match(/^title:\s*["']?(.+?)["']?\s*$/m)?.[1];
      if (!name || ingredients.length < 3 || !steps.length) continue;
      found.push(recipe({ id: `bc-${file.slice(0, -3)}`, name, ingredients, instructions: steps.join('\n'),
        sourceUrl: `https://based.cooking/${file.slice(0, -3)}/`, provider: 'Based Cooking', license: 'Public domain' }));
    }
    return found;
  } catch (error) {
    console.warn(`Based Cooking: ${error.message}`);
    return [];
  }
}

const collected = [...await theMealDb(), ...await edamam(), ...await spoonacular(), ...await basedCooking()];
const deduped = new Map();
for (const item of collected) {
  if (!item.name || !item.ingredients.length) continue;
  const key = keyFor(item.name);
  const existing = deduped.get(key);
  if (!existing || item.ingredients.length > existing.ingredients.length) deduped.set(key, item);
}
const recipes = [...deduped.values()].sort((a, b) => a.name.localeCompare(b.name));
const catalog = { generatedAt: new Date().toISOString(), recipeCount: recipes.length, recipes };

if (!collected.some((item) => item.attribution.provider === 'TheMealDB')) {
  if (!process.env.ALLOW_PARTIAL) throw new Error('TheMealDB returned nothing; keeping the existing catalogue.');
}
await mkdir('output', { recursive: true });
await writeFile(OUT_JSON, JSON.stringify(catalog, null, 2) + '\n');
await writeFile(OUT_JS, `window.RECIPE_CATALOG=${JSON.stringify(catalog)};\n`);
console.log(`Saved ${recipes.length} recipes from ${new Set(recipes.map((item) => item.attribution.provider)).size} providers.`);
