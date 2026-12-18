export interface GuideItem {
  name: string;
  quantity: number;
  unit: string;
  aisleId: number | null;
  checked: boolean;
}

export interface GuideAisle {
  id: number;
  label: string;
  walkOrder: number;
}

const tips: Record<string, string> = {
  'Fruit & veg': 'Near the entrance. Roots and brassicas first.',
  'Meat & fish': 'Butcher / meat aisle after produce.',
  'Dairy & chilled': 'Chilled cabinets — milk, butter, desserts.',
  'Food cupboard': 'Sauces, stuffing, tins, condiments.',
  'Treats & snacks': 'Biscuits, chocolate, seasonal displays.',
  'Drinks & spirits': 'Soft drinks / juice, then alcohol.',
  Household: 'Cleaning aisle — foil, washing-up liquid.',
  Frozen: 'Last stop so nothing thaws.',
};

// Only the saved aisle IDs determine grouping; names never classify products.
export function groupItems<T extends GuideItem>(items: T[], aisles: GuideAisle[]) {
  const ordered = [...aisles].sort((a, b) => a.walkOrder - b.walkOrder || a.id - b.id);
  const sections = ordered.map((aisle) => ({
    key: String(aisle.id), label: aisle.label, tip: tips[aisle.label] ?? '',
    items: items.filter((item) => item.aisleId === aisle.id),
  }));
  const ids = new Set(ordered.map((aisle) => aisle.id));
  const unassigned = items.filter((item) => item.aisleId === null || !ids.has(item.aisleId));
  if (unassigned.length) sections.push({ key: 'unassigned', label: 'Unassigned', tip: 'These items have no aisle in this store.', items: unassigned });
  return sections;
}

function pick<T>(lines: readonly T[], random: () => number): T {
  return lines[Math.min(lines.length - 1, Math.max(0, Math.floor(random() * lines.length)))];
}

export function itemDescription(item: Pick<GuideItem, 'name' | 'quantity' | 'unit'>) {
  return `${item.name} ×${item.quantity}${item.unit === 'each' ? '' : ` ${item.unit}`}`;
}

export function reminder(items: Pick<GuideItem, 'name' | 'quantity' | 'unit'>[], random = Math.random): string {
  if (!items.length) return 'This aisle is complete.';
  const names = items.map(itemDescription).join(', ');
  return pick([(s: string) => `Hold on — still need ${s}.`, (s: string) => `You left ${s} behind. Go back.`, (s: string) => `Not yet. Missing: ${s}.`], random)(names);
}

export function praise(random = Math.random): string {
  return pick(['Done here. Next aisle.', 'Good. Keep moving.', 'All clear — onward.'], random);
}

export function almostDone(items: Pick<GuideItem, 'name' | 'quantity' | 'unit'>[]): string {
  return `Almost finished this aisle. Still need: ${items.map(itemDescription).join(', ')}.`;
}
