import { matchDetectedText, type DetectionCandidate, type DetectionItem, type ItemAliases } from './matching';

export interface DetectionSession {
  listId: string;
  consecutiveMisses: number;
  status: 'idle' | 'suggestions' | 'miss';
  candidates: DetectionCandidate[];
}

export function startDetectionSession(listId: string): DetectionSession {
  return { listId, consecutiveMisses: 0, status: 'idle', candidates: [] };
}

/** Call only for a completed, successful OCR scan; failures are not misses. */
export function recordDetectionScan(
  session: DetectionSession, text: string, items: readonly DetectionItem[], aliases: readonly ItemAliases[] = [],
): DetectionSession {
  const candidates = matchDetectedText(text, session.listId, items, aliases);
  if (candidates.length) return { ...session, consecutiveMisses: 0, status: 'suggestions', candidates };
  const consecutiveMisses = Math.min(2, session.consecutiveMisses + 1);
  return { ...session, consecutiveMisses, status: consecutiveMisses >= 2 ? 'miss' : 'idle', candidates: [] };
}

/** Returns an eligible ID for explicit confirmation; the caller must perform any mutation. */
export function confirmDetectionCandidate(
  session: DetectionSession, activeListId: string, itemId: string, currentItems: readonly DetectionItem[],
): string | null {
  if (!activeListId || session.listId !== activeListId || session.status !== 'suggestions') return null;
  const candidate = session.candidates.find((entry) => entry.itemId === itemId);
  if (!candidate) return null;
  return currentItems.some((item) => item.id === itemId && item.listId === activeListId &&
    !item.checked && item.name === candidate.name) ? itemId : null;
}
