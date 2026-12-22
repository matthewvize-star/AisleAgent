// Weekly UK prices for every recipe ingredient, from Open Prices (ODbL licence)
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const core = createRequire(import.meta.url)('../shopping-core.js');
const norm = (text) => core.normalizeName(String(text || '').replace(/^[a-z]{2}:/, '').replace(/-/g, ' '));

// 1. every ingredient: weekly catalogue plus the built-in meals
const catalog = JSON.parse(await readFile('recipe-catalog.json', 'utf8'));
const wanted = new Set(catalog.recipes.flatMap((r) => r.ingredients).map((i) => norm(core.shoppingIngredient(i).name)));
const app = await readFile('c.js', 'utf8');
const house = app.slice(app.indexOf('const HOUSE_MEALS'), app.indexOf('].map(([name,cuisine'));
for (const list of house.matchAll(/"([^"\n]*\|[^"\n]*)"/g)) {
  for (const text of list[1].split('|')) wanted.add(norm(core.shoppingIngredient({ display: text, name: text }).name));
}
wanted.delete('');

// 2. every UK price reported in the last two years
const since = new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
const rows = [];
for (let page = 1; page <= 500; page += 1) {
  const url = `https://prices.openfoodfacts.org/api/v1/prices?currency=GBP&date__gte=${since}&size=100&page=${page}`;
  const response = await fetch(url, { headers: { 'User-Agent': 'AisleMate/1.1 (github.com/matthewvize-star/ShoppingHelper)' } });
  if (!response.ok) throw new Error(`Page ${page}: HTTP ${response.status}`);
  const data = await response.json();
  rows.push(...(data.items || []));
  if (page >= (data.pages || 1)) break;
  await new Promise((done) => setTimeout(done, 500));
}

// 3. match on category, or on a product name ending with the ingredient
const found = new Map();
for (const row of rows) {
  const price = Number(row.price);
  if (!(price > 0 && price < 50)) continue;
  const tags = new Set([row.category_tag, ...(row.product?.categories_tags || [])].filter(Boolean).map(norm));
  const words = norm(row.product?.product_name || row.product_name).split(' ');
  for (let n = 1; n <= 4 && n <= words.length; n += 1) tags.add(words.slice(-n).join(' '));
  for (const tag of tags) if (wanted.has(tag)) found.set(tag, [...(found.get(tag) || []), price]);
}
const items = {};
for (const [name, prices] of [...found].sort()) {
  prices.sort((a, b) => a - b);
  items[name] = { price: prices[Math.floor(prices.length / 2)], count: prices.length };
}
console.log(`${rows.length} price reports read. Priced ${found.size} of ${wanted.size} ingredients.`);
console.log('Still missing:', [...wanted].filter((w) => !found.has(w)).slice(0, 80).join(', '));
if (!found.size) throw new Error('No prices matched; keeping the old file.');
await writeFile('prices.js', `window.PRICES=${JSON.stringify({ generatedAt: new Date().toISOString(), items })};\n`);
