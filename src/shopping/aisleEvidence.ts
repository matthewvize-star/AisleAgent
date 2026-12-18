import { matchDetectedText, type DetectionItem, type ItemAliases } from '../detection/matching';
import type { AisleContext, AisleEvidence } from './aisleStateMachine';
import type { GuideAisle, GuideItem } from './aisleGuide';

export type AisleEvidenceItem = GuideItem & DetectionItem;
export type EvidenceAisle = GuideAisle & { aliases?: readonly string[] };

export interface AisleEvidenceBatch<T extends AisleEvidenceItem> {
  context: AisleContext<T>;
  evidence: AisleEvidence[];
  expectedSources: Array<AisleEvidence['source']>;
}

function normalized(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

function containsPhrase(haystack: string, needle: string): boolean {
  const phrase = normalized(needle);
  return !!phrase && ` ${normalized(haystack)} `.includes(` ${phrase} `);
}

/**
 * Produces one-frame OCR evidence and the exact aliases needed by the aisle reducer.
 * Fuzzy item matches and conflicting aisle signals are deliberately not used to move.
 */
export function inferAisleEvidence<T extends AisleEvidenceItem>(
  text: string,
  listId: string,
  sessionId: string,
  items: readonly T[],
  aisles: readonly EvidenceAisle[],
  observedAt: number,
  itemAliases: readonly ItemAliases[] = [],
): AisleEvidenceBatch<T> {
  const signAliases = aisles.flatMap((aisle) =>
    [aisle.label, ...(aisle.aliases ?? [])].map((alias) => ({ text: alias, aisleId: aisle.id })));
  const candidates = matchDetectedText(text, listId, items, itemAliases).filter((candidate) => candidate.score === 1);
  const byId = new Map(aisles.map((aisle) => [aisle.id, aisle]));
  const categoryAliases = candidates.flatMap((candidate) => {
    const item = items.find((entry) => entry.id === candidate.itemId);
    return item?.aisleId != null && byId.has(item.aisleId)
      ? [{ text: candidate.matchedText, aisleId: item.aisleId }]
      : [];
  });
  const signMatches = signAliases.filter((alias) => containsPhrase(text, alias.text))
    .sort((a, b) => normalized(b.text).length - normalized(a.text).length);
  const signIds = new Set(signMatches.map((alias) => alias.aisleId));
  const categoryIds = new Set(categoryAliases.map((alias) => alias.aisleId));
  const conflict = signIds.size > 1 || categoryIds.size > 1 ||
    (signIds.size === 1 && categoryIds.size === 1 && [...signIds][0] !== [...categoryIds][0]);
  const evidence: AisleEvidence[] = [];

  if (!conflict && signIds.size === 1) {
    const match = signMatches.find((alias) => alias.aisleId === [...signIds][0]);
    if (match) evidence.push({ source: 'sign', text: match.text, observedAt });
  }
  if (!conflict && categoryIds.size === 1) {
    const aisleId = [...categoryIds][0];
    const match = categoryAliases.find((alias) => alias.aisleId === aisleId);
    if (match) evidence.push({ source: 'category', text: match.text, observedAt });
  }

  return {
    context: {
      listId, sessionId, aisles, items,
      signAliases, categoryAliases,
    },
    evidence,
    expectedSources: evidence.map((entry) => entry.source),
  };
}
