export const aisleOrder = [
  'Fruit & veg', 'Meat & fish', 'Dairy & chilled', 'Food cupboard',
  'Treats & snacks', 'Drinks', 'Household', 'Frozen', 'Unassigned',
] as const;

export type AisleName = (typeof aisleOrder)[number];

const rules: ReadonlyArray<[AisleName, RegExp]> = [
  ['Frozen', /\b(frozen|ice cream|ice loll(?:y|ies))\b/i],
  ['Household', /\b(cleaner|cleaning|washing.up|laundry|foil|toilet roll|bin bags|dishwasher|detergent|bleach)\b/i],
  ['Drinks', /\b(juice|water|cola|lemonade|beer|wine|spirits|squash|tea|coffee|drinks?)\b/i],
  ['Treats & snacks', /\b(chocolate|crisps|sweets|biscuits|cookies|snacks|candy|confectionery|cakes?|quality street|celebrations)\b/i],
  ['Meat & fish', /\b(meat|mince|chicken|fish|salmon|cod|beef|pork|lamb|sausages?|bacon|ham|prawns?)\b/i],
  ['Fruit & veg', /\b(fruit|vegetables?|potato(?:es)?|carrots?|onions?|apples?|bananas?|tomato(?:es)?|salad|herbs?)\b/i],
  ['Dairy & chilled', /\b(milk|cheese|yoghurt|yogurt|butter|cream|eggs?)\b/i],
  ['Food cupboard', /\b(pasta|rice|tinned|canned|sauce|cereal|flour|sugar|oil|bread)\b/i],
];

export function inferAisle(name: string): AisleName {
  return rules.find(([, pattern]) => pattern.test(name))?.[0] ?? 'Unassigned';
}

export function groupItems<T extends { name: string; checked: boolean }>(items: T[]) {
  return aisleOrder.map((name) => ({
    name,
    items: items.filter((item) => inferAisle(item.name) === name)
      .sort((a, b) => Number(a.checked) - Number(b.checked)),
  })).filter((group) => group.items.length > 0);
}

export function reminder(names: string[]): string {
  if (names.length === 0) return 'This aisle is complete.';
  if (names.length > 3) return `Before you leave, you still need ${names.length} items here.`;
  return `Before you leave, you still need ${names.join(', ')} here.`;
}
