import { confirmDetectionCandidate, type DetectionSession } from './session';
import type { DetectionItem } from './matching';

export type ConfirmableItem = DetectionItem & { quantity: number; unit: string };

export function resolveDetectionConfirmation<T extends ConfirmableItem>(
  session: DetectionSession, listId: string, itemId: string, items: readonly T[], expected?: ConfirmableItem,
): T | null {
  const id = confirmDetectionCandidate(session, listId, itemId, items);
  const item = items.find((entry) => entry.id === id && entry.listId === listId);
  if (!item || (expected && (expected.id !== item.id || expected.listId !== item.listId ||
      expected.name !== item.name || expected.quantity !== item.quantity || expected.unit !== item.unit))) return null;
  return item;
}
