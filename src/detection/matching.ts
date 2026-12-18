export interface DetectionItem {
  id: string;
  listId: string;
  name: string;
  canonicalName?: string;
  checked: boolean;
}

export interface DetectionCandidate {
  itemId: string;
  name: string;
  matchedText: string;
  score: number;
  kind: 'exact' | 'alias' | 'fuzzy';
}

export interface ItemAliases {
  listId: string;
  itemId: string;
  aliases: readonly string[];
}

const seededAliases: readonly (readonly string[])[] = [
  ['potatoes', 'potato', 'spuds'],
  ['carrots', 'carrot'],
  ['swede', 'rutabaga'],
  ['tenderstem broccoli', 'tenderstem', 'broccolini'],
  ['sprouts', 'brussels sprouts'],
  ['chicken', 'whole chicken'],
  ['ham or beef', 'gammon', 'unsmoked gammon', 'roast beef', 'beef joint'],
  ['sausages', 'sausage'],
  ['pigs in blankets', 'pigs in a blanket'],
  ['butter', 'salted butter', 'unsalted butter'],
  ['cheesecake', 'cheese cake'],
  ['stuffing big', 'stuffing'],
  ['chicken gravy', 'chicken gravy granules'],
  ['beef gravy', 'beef gravy granules'],
  ['mint sauce', 'mint jelly'],
  ['honey', 'clear honey'],
  ['mustard', 'english mustard'],
  ['quality street', 'quality street chocolates'],
  ['celebrations', 'celebrations chocolates'],
  ['pineapple juice cartons', 'pineapple juice'],
  ['spiced rum', 'spiced rum spirit'],
  ['tin foil', 'aluminium foil', 'aluminum foil', 'kitchen foil', 'foil'],
  ['washing up liquid', 'dishwashing liquid', 'dish soap'],
  ['yorkshire puds', 'yorkshire pudding', 'yorkshire puddings'],
  ['roasters goose fat', 'goose fat roast potatoes', 'goose fat roasters', 'goose fat', 'roast potatoes'],
  ['strawberry gateau', 'strawberry gâteau', 'strawberry cake'],
  ['black forest gateau', 'black forest gâteau', 'black forest cake'],
];

export function normalizeDetectionText(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatches = Array<boolean>(a.length).fill(false);
  const bMatches = Array<boolean>(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(i + range + 1, b.length); j++) {
      if (!bMatches[j] && a[i] === b[j]) {
        aMatches[i] = true;
        bMatches[j] = true;
        matches++;
        break;
      }
    }
  }
  if (!matches) return 0;
  let transpositions = 0;
  let j = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aMatches[i]) continue;
    while (!bMatches[j]) j++;
    if (a[i] !== b[j]) transpositions++;
    j++;
  }
  const jaro = (matches / a.length + matches / b.length + (matches - transpositions / 2) / matches) / 3;
  if (jaro <= 0.7) return jaro;
  let prefix = 0;
  while (prefix < 4 && prefix < Math.min(a.length, b.length) && a[prefix] === b[prefix]) prefix++;
  return jaro + prefix * 0.1 * (1 - jaro);
}

function termsFor(item: DetectionItem, aliases: readonly ItemAliases[]): { text: string; alias: boolean }[] {
  const names = [item.name, item.canonicalName ?? ''].map(normalizeDetectionText).filter(Boolean);
  const terms = new Map<string, boolean>();
  for (const name of names) terms.set(name, false);
  for (const group of seededAliases) {
    const normalized = group.map(normalizeDetectionText);
    if (normalized.some((term) => names.includes(term))) {
      for (const term of normalized) if (!terms.has(term)) terms.set(term, true);
    }
    for (const entry of aliases) {
      if (entry.listId !== item.listId || entry.itemId !== item.id) continue;
      for (const alias of entry.aliases) {
        const term = normalizeDetectionText(alias);
        if (term && !terms.has(term)) terms.set(term, true);
      }
    }
  }
  return Array.from(terms, ([text, alias]) => ({ text, alias }));
}

/** Returns suggestions only; never changes list items. */
export function matchDetectedText(
  text: string, activeListId: string, items: readonly DetectionItem[], aliases: readonly ItemAliases[] = [],
): DetectionCandidate[] {
  const normalized = normalizeDetectionText(text);
  if (!normalized || !activeListId) return [];
  const words = normalized.split(' ');
  const candidates: DetectionCandidate[] = [];
  for (const item of items) {
    if (item.listId !== activeListId || item.checked) continue;
    let best: DetectionCandidate | undefined;
    for (const term of termsFor(item, aliases)) {
      const wordCount = term.text.split(' ').length;
      for (let start = 0; start + wordCount <= words.length; start++) {
        const matchedText = words.slice(start, start + wordCount).join(' ');
        const score = jaroWinkler(term.text, matchedText);
        if (score <= 0.9) continue;
        const kind = score === 1 ? (term.alias ? 'alias' : 'exact') : 'fuzzy';
        const candidate: DetectionCandidate = { itemId: item.id, name: item.name, matchedText, score, kind };
        if (!best || score > best.score || (score === best.score && kind === 'exact' && best.kind !== 'exact')) best = candidate;
      }
    }
    if (best) candidates.push(best);
  }
  return candidates.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name) || a.itemId.localeCompare(b.itemId));
}
