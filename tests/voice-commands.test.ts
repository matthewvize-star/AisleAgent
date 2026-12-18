import assert from 'node:assert/strict';
import test from 'node:test';
import { interpretVoiceCommand, parseVoiceCommand, type VoiceCommandContext } from '../src/voice/commands';

const context = (): VoiceCommandContext => ({
  mode: 'shop',
  listId: 'shopping',
  items: [
    { id: 'a', listId: 'shopping', name: 'Oat Milk', checked: false },
    { id: 'b', listId: 'shopping', name: 'Eggs', checked: true },
    { id: 'c', listId: 'shopping', name: 'Bread', checked: false },
  ],
  currentAisle: { listId: 'shopping', itemIds: ['a', 'b'] },
});

test('parses only supported commands and normalizes whitespace', () => {
  assert.deepEqual(parseVoiceCommand('  ADD \n Oat   Milk  '), { type: 'add', item: 'Oat Milk' });
  assert.deepEqual(parseVoiceCommand('Skip   bread.'), { type: 'skip', item: 'bread' });
  assert.deepEqual(parseVoiceCommand("What's left in this aisle?"), { type: 'aisle-left' });
  assert.deepEqual(parseVoiceCommand('what is left in this aisle'), { type: 'aisle-left' });
  assert.deepEqual(parseVoiceCommand('REPEAT THAT!'), { type: 'repeat' });
  assert.deepEqual(parseVoiceCommand('add salt and pepper'), { type: 'add', item: 'salt and pepper' });
  assert.deepEqual(parseVoiceCommand('  '), { type: 'invalid', reason: 'empty' });
  assert.deepEqual(parseVoiceCommand('add'), { type: 'invalid', reason: 'missing-item' });
  assert.deepEqual(parseVoiceCommand('skip ...'), { type: 'invalid', reason: 'missing-item' });
  assert.deepEqual(parseVoiceCommand('tick milk'), { type: 'invalid', reason: 'unrecognized' });
  assert.deepEqual(parseVoiceCommand('add milk and skip eggs'), { type: 'invalid', reason: 'ambiguous' });
});

test('returns scoped intents without changing input and keeps skipped items outstanding', () => {
  const state = context();
  const original = structuredClone(state);
  assert.deepEqual(interpretVoiceCommand('add  Rice', state), { type: 'add-intent', listId: 'shopping', item: 'Rice' });
  assert.deepEqual(interpretVoiceCommand('skip oat   milk', state), {
    type: 'skip-confirmation-required', listId: 'shopping', itemId: 'a', item: 'Oat Milk',
    remainsUnticked: true, nextRemainsBlocked: true,
  });
  const remaining = interpretVoiceCommand("what's left in this aisle", state);
  assert.deepEqual(remaining, { type: 'aisle-left', listId: 'shopping', items: [{ id: 'a', name: 'Oat Milk' }] });
  assert.deepEqual(interpretVoiceCommand('repeat that', state), { type: 'repeat-intent', listId: 'shopping' });
  if (remaining.type === 'aisle-left') remaining.items[0].name = 'changed';
  assert.deepEqual(state, original);
});

test('rejects unknown, completed and ambiguous skip targets', () => {
  const state = context();
  assert.deepEqual(interpretVoiceCommand('skip bananas', state), { type: 'invalid', reason: 'item-not-found' });
  assert.deepEqual(interpretVoiceCommand('skip eggs', state), { type: 'invalid', reason: 'already-checked' });
  assert.deepEqual(interpretVoiceCommand('skip bread', state), { type: 'invalid', reason: 'item-not-in-current-aisle' });
  assert.deepEqual(interpretVoiceCommand('skip bread', { ...state, currentAisle: null }), { type: 'invalid', reason: 'no-current-aisle' });
  state.items = [...state.items, { id: 'd', listId: 'shopping', name: ' oat  milk ', checked: false }];
  assert.deepEqual(interpretVoiceCommand('skip oat milk', state), { type: 'invalid', reason: 'ambiguous' });
  assert.deepEqual(interpretVoiceCommand("what's left in this aisle", { ...state, currentAisle: null }), { type: 'invalid', reason: 'no-current-aisle' });
});

test('rejects mixed list data or aisle membership before producing any intent', () => {
  const state = context();
  const mixed = { ...state, items: [...state.items, { id: 'other', listId: 'other-list', name: 'Tea', checked: false }] };
  for (const transcript of ['add tea', 'skip tea', "what's left in this aisle", 'repeat that']) {
    assert.deepEqual(interpretVoiceCommand(transcript, mixed), { type: 'invalid', reason: 'invalid-context' });
  }
  assert.deepEqual(interpretVoiceCommand('add tea', { ...state, currentAisle: { listId: 'other-list', itemIds: [] } }), { type: 'invalid', reason: 'invalid-context' });
  assert.deepEqual(interpretVoiceCommand('add tea', { ...state, currentAisle: { listId: 'shopping', itemIds: ['other'] } }), { type: 'invalid', reason: 'invalid-context' });
  assert.deepEqual(interpretVoiceCommand('add tea', { ...state, items: [...state.items, state.items[0]] }), { type: 'invalid', reason: 'invalid-context' });
});

test('voice commands are unavailable in PLAN', () => {
  const state = { ...context(), mode: 'plan' as const };
  for (const transcript of ['add tea', 'skip eggs', "what's left in this aisle", 'repeat that']) {
    assert.deepEqual(interpretVoiceCommand(transcript, state), { type: 'invalid', reason: 'shop-only' });
  }
});
