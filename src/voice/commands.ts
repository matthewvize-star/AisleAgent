export type VoiceCommand =
  | { type: 'add'; item: string }
  | { type: 'skip'; item: string }
  | { type: 'aisle-left' }
  | { type: 'repeat' }
  | { type: 'invalid'; reason: 'empty' | 'missing-item' | 'ambiguous' | 'unrecognized' };

const compoundCommand = /\b(?:and|then)\s+(?:add|skip|repeat\s+that|what(?:'s| is)\s+left)\b/i;

/** Interpret a final transcript only; this does not perform speech recognition. */
export function parseVoiceCommand(transcript: string): VoiceCommand {
  const text = transcript.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '').trim();
  if (!text) return { type: 'invalid', reason: 'empty' };
  if (compoundCommand.test(text)) return { type: 'invalid', reason: 'ambiguous' };
  if (/^what(?:'s| is) left in this aisle$/i.test(text)) return { type: 'aisle-left' };
  if (/^repeat that$/i.test(text)) return { type: 'repeat' };

  const match = /^(add|skip)(?:\s+(.*))?$/i.exec(text);
  if (!match) return { type: 'invalid', reason: 'unrecognized' };
  const item = (match[2] ?? '').trim();
  if (!item || !/[\p{L}\p{N}]/u.test(item)) return { type: 'invalid', reason: 'missing-item' };
  return { type: match[1].toLowerCase() as 'add' | 'skip', item };
}

export interface VoiceListItem {
  id: string;
  listId: string;
  name: string;
  checked: boolean;
}

export interface VoiceCommandContext {
  mode: 'shop' | 'plan';
  listId: string;
  items: readonly VoiceListItem[];
  currentAisle: { listId: string; itemIds: readonly string[] } | null;
}

export type VoiceCommandResult =
  | { type: 'invalid'; reason: 'empty' | 'missing-item' | 'ambiguous' | 'unrecognized' | 'invalid-context' | 'item-not-found' | 'item-not-in-current-aisle' | 'already-checked' | 'no-current-aisle' | 'shop-only' }
  | { type: 'add-intent'; listId: string; item: string }
  | { type: 'skip-confirmation-required'; listId: string; itemId: string; item: string; remainsUnticked: true; nextRemainsBlocked: true }
  | { type: 'aisle-left'; listId: string; items: Array<{ id: string; name: string }> }
  | { type: 'repeat-intent'; listId: string };

const normalizedName = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/**
 * Produces list-scoped intents and snapshots, never repository mutations.
 * Skip keeps the item unticked and Next blocked; the caller must confirm the intent.
 */
export function interpretVoiceCommand(transcript: string, context: VoiceCommandContext): VoiceCommandResult {
  if (context.mode !== 'shop') return { type: 'invalid', reason: 'shop-only' };
  const command = parseVoiceCommand(transcript);
  if (command.type === 'invalid') return command;

  const ids = new Set(context.items.map((item) => item.id));
  if (!context.listId.trim() || ids.size !== context.items.length ||
      context.items.some((item) => !item.id || item.listId !== context.listId) ||
      (context.currentAisle !== null &&
        (context.currentAisle.listId !== context.listId ||
         new Set(context.currentAisle.itemIds).size !== context.currentAisle.itemIds.length ||
         context.currentAisle.itemIds.some((id) => !ids.has(id))))) {
    return { type: 'invalid', reason: 'invalid-context' };
  }

  if (command.type === 'add') return { type: 'add-intent', listId: context.listId, item: command.item };
  if (command.type === 'repeat') return { type: 'repeat-intent', listId: context.listId };
  if (command.type === 'aisle-left') {
    if (!context.currentAisle) return { type: 'invalid', reason: 'no-current-aisle' };
    const aisleIds = new Set(context.currentAisle.itemIds);
    return {
      type: 'aisle-left', listId: context.listId,
      items: context.items.filter((item) => aisleIds.has(item.id) && !item.checked)
        .map(({ id, name }) => ({ id, name })),
    };
  }

  if (!context.currentAisle) return { type: 'invalid', reason: 'no-current-aisle' };
  const matches = context.items.filter((item) => normalizedName(item.name) === normalizedName(command.item));
  if (!matches.length) return { type: 'invalid', reason: 'item-not-found' };
  if (matches.length > 1) return { type: 'invalid', reason: 'ambiguous' };
  if (!context.currentAisle.itemIds.includes(matches[0].id)) return { type: 'invalid', reason: 'item-not-in-current-aisle' };
  if (matches[0].checked) return { type: 'invalid', reason: 'already-checked' };
  return {
    type: 'skip-confirmation-required', listId: context.listId, itemId: matches[0].id, item: matches[0].name,
    remainsUnticked: true, nextRemainsBlocked: true,
  };
}
