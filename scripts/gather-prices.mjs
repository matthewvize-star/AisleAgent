// Weekly typical UK prices from Open Prices (Open Food Facts, ODbL licence)
import { writeFile } from 'node:fs/promises';
// ingredient word -> Open Food Facts category
const WANTED = {
  'mince': 'ground-beef', 'chicken': 'chickens', 'sausage': 'sausages', 'bacon': 'bacon', 'fish': 'fish-fillets',
  'spaghetti': 'spaghetti', 'pasta': 'pastas', 'rice': 'rices', 'noodle': 'noodles', 'chopped tomato': 'chopped-tomatoes',
  'tomato puree': 'tomato-pastes', 'baked bean': 'baked-beans', 'kidney bean': 'kidney-beans', 'curry sauce': 'curry-sauces',
  'gravy': 'gravies', 'stock': 'broths', 'flour': 'flours', 'milk': 'milks', 'butter': 'butters', 'cheese': 'cheeses',
  'parmesan': 'parmigiano-reggiano', 'egg': 'eggs', 'bread': 'breads', 'naan': 'naans', 'pizza': 'pizzas',
  'peas': 'frozen-peas', 'chips': 'fries', 'coleslaw': 'coleslaws', 'stuffing': 'stuffings'
};
const since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
const items = {};
for (const [word, tag] of Object.entries(WANTED)) {
  try {
    const url = `https://prices.openfoodfacts.org/api/v1/prices?currency=GBP&product__categories_tags__contains=en:${tag}&date__gte=${since}&size=100`;
    const response = await fetch(url, { headers: { 'User-Agent': 'AisleMate/1.1 (github.com/matthewvize-star/ShoppingHelper)' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const prices = ((await response.json()).items || []).map((row) => Number(row.price)).filter((n) => n > 0 && n < 50).sort((a, b) => a - b);
    if (prices.length >= 3) items[word] = { price: prices[Math.floor(prices.length / 2)], count: prices.length };
    console.log(word, prices.length);
  } catch (error) {
    console.warn(word, error.message);
  }
  await new Promise((done) => setTimeout(done, 1000)); // be polite
}
if (!Object.keys(items).length) throw new Error('No prices found; keeping the old file.');
await writeFile('prices.js', `window.PRICES=${JSON.stringify({ generatedAt: new Date().toISOString(), items })};\n`);
console.log(`Saved ${Object.keys(items).length} prices.`);
