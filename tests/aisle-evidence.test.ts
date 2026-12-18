import assert from 'node:assert/strict';
import test from 'node:test';
import { inferAisleEvidence, type AisleEvidenceItem, type EvidenceAisle } from '../src/shopping/aisleEvidence';
import { advanceAisleState, createAisleState, type AisleEvent } from '../src/shopping/aisleStateMachine';

const aisles: EvidenceAisle[] = [
  { id: 1, label: 'Frozen', walkOrder: 8, aliases: ['Frozen aisle'] },
  { id: 2, label: 'Fruit & veg', walkOrder: 1, aliases: ['Produce'] },
];
const items: AisleEvidenceItem[] = [
  { id: 'peas', listId: 'shop', name: 'Frozen peas', quantity: 1, unit: 'each', aisleId: 1, checked: false },
  { id: 'apples', listId: 'shop', name: 'Apples', quantity: 3, unit: 'each', aisleId: 2, checked: false },
];

test('combines an aisle sign with an exact active-list product match', () => {
  const result = inferAisleEvidence('FROZEN AISLE · FROZEN PEAS', 'shop', 'session', items, aisles, 2500);
  assert.deepEqual(result.expectedSources, ['sign', 'category']);
  assert.deepEqual(result.evidence, [
    { source: 'sign', text: 'Frozen aisle', observedAt: 2500 },
    { source: 'category', text: 'frozen peas', observedAt: 2500 },
  ]);
  assert.equal(result.context.signAliases?.find((alias) => alias.text === 'Frozen aisle')?.aisleId, 1);
  assert.equal(result.context.categoryAliases?.find((alias) => alias.text === 'frozen peas')?.aisleId, 1);
});

test('conflicting evidence and fuzzy product matches cannot move the aisle state', () => {
  assert.deepEqual(inferAisleEvidence('Frozen aisle Apples', 'shop', 'session', items, aisles, 1).evidence, []);
  const fuzzy = [{ ...items[1], name: 'Applesauce' }];
  assert.deepEqual(inferAisleEvidence('Applosauce', 'shop', 'session', fuzzy, aisles, 1).evidence, []);
});

test('the aisle reducer waits for two seconds of matching sign and category evidence', () => {
  let state = createAisleState('shop', 'session');
  let event: AisleEvent<AisleEvidenceItem> = { type: 'none' };
  for (const now of [0, 500, 1000, 1500, 2000]) {
    const batch = inferAisleEvidence('Frozen aisle · frozen peas', 'shop', 'session', items, aisles, now);
    batch.evidence.forEach((evidence, index) => {
      const result = advanceAisleState(state, batch.context, {
        type: 'evidence', now, evidence,
        ...(index === 0 ? { expectedSources: batch.expectedSources } : {}),
      });
      state = result.state;
      if (result.event.type !== 'none') event = result.event;
    });
  }
  assert.equal(state.currentAisleId, 1);
  assert.deepEqual(event, { type: 'entered', aisleId: 1 });
});
