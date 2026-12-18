import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceAisleState, createAisleState, type AisleAction, type AisleContext } from '../src/shopping/aisleStateMachine';

const items = [
  { id: 'milk', name: 'milk', quantity: 2, unit: 'litres', aisleId: 1, checked: false },
  { id: 'eggs', name: 'eggs', quantity: 6, unit: 'each', aisleId: 1, checked: false },
  { id: 'done', name: 'butter', quantity: 1, unit: 'each', aisleId: 1, checked: true },
  { id: 'peas', name: 'peas', quantity: 3, unit: 'bags', aisleId: 2, checked: false },
];
const base: AisleContext<typeof items[number]> = {
  listId: 'list-1', sessionId: 'session-1', items,
  aisles: [{ id: 1, label: 'Dairy', walkOrder: 1 }, { id: 2, label: 'Frozen', walkOrder: 2 }],
  signAliases: [{ text: 'aisle 2', aisleId: 2 }],
  categoryAliases: [{ text: 'chilled', aisleId: 1 }, { text: 'ice cream', aisleId: 2 }],
};

function machine(context = base) {
  let state = createAisleState(context.listId, context.sessionId);
  return {
    send(action: AisleAction, nextContext = context) {
      const result = advanceAisleState(state, nextContext, action);
      state = result.state;
      return result.event;
    },
    get state() { return state; },
  };
}
const sample = (now: number, text: string, source: 'sign' | 'category' = 'sign', observedAt = now): AisleAction => ({ type: 'evidence', now, evidence: { source, text, observedAt } });
const manual = (now: number, aisleId: number, blockIfRemaining = false): AisleAction => ({ type: 'manual', now, aisleId, blockIfRemaining });

test('requires two seconds of frequent stable evidence and returns every remaining item on departure and return', () => {
  const m = machine();
  assert.deepEqual(m.send(sample(0, '  DAIRY ')), { type: 'none' });
  assert.deepEqual(m.send(sample(1000, 'chilled', 'category')), { type: 'none' });
  assert.deepEqual(m.send(sample(2000, 'Dairy')), { type: 'entered', aisleId: 1 });
  m.send(sample(3000, 'aisle 2'));
  m.send(sample(4000, 'ice cream', 'category'));
  const left = m.send(sample(5000, 'Frozen'));
  assert.deepEqual(left, { type: 'left', fromAisleId: 1, toAisleId: 2, remainingItems: items.slice(0, 2) });
  if (left.type === 'left') assert.notStrictEqual(left.remainingItems[0], items[0]);
  m.send(sample(6000, 'Dairy'));
  m.send(sample(7000, 'Dairy'));
  assert.deepEqual(m.send(sample(8000, 'Dairy')), { type: 'left', fromAisleId: 2, toAisleId: 1, remainingItems: [items[3]] });
});

test('contradictory, unknown and ambiguous observations interrupt stability', () => {
  const m = machine();
  m.send(manual(0, 1));
  m.send(sample(100, 'Frozen'));
  m.send(sample(1100, 'chilled', 'category'));
  m.send(sample(2100, 'Frozen'));
  assert.equal(m.state.currentAisleId, 1);
  m.send(sample(2200, 'unrecognized', 'category'));
  m.send(sample(3200, 'Frozen'));
  m.send(sample(4200, 'Frozen'));
  assert.equal(m.state.currentAisleId, 1);
  assert.deepEqual(m.send(sample(5200, 'Frozen')), { type: 'none' });
  assert.deepEqual(m.send(sample(6200, 'Frozen')), { type: 'left', fromAisleId: 1, toAisleId: 2, remainingItems: items.slice(0, 2) });
  const ambiguous = { ...base, signAliases: [{ text: 'Dairy', aisleId: 2 }] };
  const a = machine(ambiguous);
  for (const now of [0, 1000, 2000, 3000]) a.send(sample(now, 'Dairy'));
  assert.equal(a.state.currentAisleId, null);
});

test('stale, replayed, future and sparse observations cannot confirm a move', () => {
  const m = machine();
  m.send(sample(0, 'Dairy'));
  m.send(sample(1000, 'Dairy'));
  m.send(sample(2001, 'Dairy'));
  assert.equal(m.state.currentAisleId, null);
  m.send(sample(2100, 'Dairy', 'sign', 1000));
  m.send(sample(2200, 'Dairy', 'sign', 2300));
  m.send(sample(2300, 'Dairy'));
  m.send(sample(3300, 'Dairy'));
  m.send(sample(3300, 'Dairy'));
  assert.deepEqual(m.send(sample(4300, 'Dairy')), { type: 'none' });
  m.send({ type: 'tick', now: 5301 });
  assert.deepEqual(m.send(sample(6300, 'Dairy')), { type: 'none' });
  m.send(sample(7300, 'Dairy'));
  assert.deepEqual(m.send(sample(8300, 'Dairy')), { type: 'entered', aisleId: 1 });
});

test('changing list or session resets current aisle and pending observations without leaving', () => {
  const m = machine();
  m.send(manual(0, 1));
  m.send(sample(1000, 'Frozen'));
  m.send(sample(2000, 'Frozen'));
  const otherList = { ...base, listId: 'list-2' };
  assert.deepEqual(m.send(sample(3000, 'Frozen'), otherList), { type: 'none' });
  assert.equal(m.state.currentAisleId, null);
  m.send(sample(4000, 'Frozen'), otherList);
  assert.deepEqual(m.send(sample(5000, 'Frozen'), otherList), { type: 'entered', aisleId: 2 });
  const otherSession = { ...otherList, sessionId: 'session-2' };
  assert.deepEqual(m.send({ type: 'tick', now: 0 }, otherSession), { type: 'none' });
  assert.equal(m.state.currentAisleId, null);
});

test('manual navigation can be blocked by remaining items and never claims a physical departure', () => {
  const m = machine();
  assert.deepEqual(m.send(manual(0, 1)), { type: 'manual', aisleId: 1 });
  m.send(sample(100, 'Frozen'));
  m.send(sample(1100, 'Frozen'));
  assert.deepEqual(m.send(manual(1200, 2, true)), { type: 'blocked', aisleId: 1, remainingItems: items.slice(0, 2) });
  assert.deepEqual(m.send(sample(2100, 'Frozen')), { type: 'none' });
  assert.equal(m.state.currentAisleId, 1);
  assert.deepEqual(m.send(manual(2200, 99)), { type: 'none' });
  assert.deepEqual(m.send(manual(2300, 2)), { type: 'manual', aisleId: 2 });
  const done = { ...base, items: items.map((item) => ({ ...item, checked: true })) };
  assert.deepEqual(m.send(manual(2400, 1, true), done), { type: 'manual', aisleId: 1 });
  assert.deepEqual(m.send(manual(2500, 1, true), done), { type: 'none' });
});

test('unchanged aisle and backwards clocks do not generate departures; departure uses current items', () => {
  const m = machine();
  m.send(manual(0, 1));
  for (const now of [100, 1100, 2100]) assert.deepEqual(m.send(sample(now, 'Dairy')), { type: 'none' });
  m.send(sample(3000, 'Frozen'));
  m.send(sample(2500, 'Frozen'));
  m.send(sample(4000, 'Frozen'));
  m.send(sample(5000, 'Frozen'));
  const updated = { ...base, items: items.map((item) => item.id === 'milk' ? { ...item, checked: true } : item) };
  assert.deepEqual(m.send(sample(6000, 'Frozen'), updated), { type: 'left', fromAisleId: 1, toAisleId: 2, remainingItems: [items[1]] });
});

test('paired frame observations establish entry and departure in either source order', () => {
  const m = machine();
  const frame = (now: number, sign: string, category: string, categoryFirst = false) => {
    const observations = categoryFirst
      ? [sample(now, category, 'category'), sample(now, sign)]
      : [sample(now, sign), sample(now, category, 'category')];
    const first = observations[0];
    assert.equal(first.type, 'evidence');
    if (first.type !== 'evidence') throw new Error('expected evidence');
    assert.deepEqual(m.send({ ...first, expectedSources: ['sign', 'category'] }), { type: 'none' });
    return m.send(observations[1]);
  };
  assert.deepEqual(frame(0, 'Dairy', 'chilled'), { type: 'none' });
  assert.deepEqual(frame(1000, 'Dairy', 'chilled', true), { type: 'none' });
  assert.deepEqual(frame(2000, 'Dairy', 'chilled'), { type: 'entered', aisleId: 1 });
  assert.deepEqual(frame(3000, 'Frozen', 'ice cream', true), { type: 'none' });
  assert.deepEqual(frame(4000, 'Frozen', 'ice cream'), { type: 'none' });
  assert.deepEqual(frame(5000, 'Frozen', 'ice cream', true), {
    type: 'left', fromAisleId: 1, toAisleId: 2, remainingItems: items.slice(0, 2),
  });
});

test('a conflict in the deciding frame prevents a premature move and restarts stability', () => {
  for (const conflictFirst of [false, true]) {
    const m = machine();
    for (const now of [0, 1000]) {
      m.send({ type: 'evidence', now, evidence: { source: 'sign', text: 'Dairy', observedAt: now }, expectedSources: ['sign', 'category'] });
      m.send(sample(now, 'chilled', 'category'));
    }
    const first = conflictFirst ? sample(2000, 'ice cream', 'category') : sample(2000, 'Dairy');
    assert.equal(first.type, 'evidence');
    if (first.type !== 'evidence') throw new Error('expected evidence');
    assert.deepEqual(m.send({ ...first, expectedSources: ['sign', 'category'] }), { type: 'none' });
    assert.deepEqual(m.send(conflictFirst ? sample(2000, 'Dairy') : sample(2000, 'ice cream', 'category')), { type: 'none' });
    assert.equal(m.state.currentAisleId, null);
    for (const now of [3000, 4000, 5000]) {
      m.send({ type: 'evidence', now, evidence: { source: 'sign', text: 'Dairy', observedAt: now }, expectedSources: ['sign', 'category'] });
      const event = m.send(sample(now, 'chilled', 'category'));
      assert.deepEqual(event, now === 5000 ? { type: 'entered', aisleId: 1 } : { type: 'none' });
    }
  }
});

test('equal timestamps from distinct sources are accepted but replay and older frames break stability', () => {
  const m = machine();
  m.send(sample(0, 'Dairy'));
  m.send(sample(0, 'chilled', 'category'));
  m.send(sample(1000, 'Dairy'));
  m.send(sample(1000, 'chilled', 'category'));
  m.send(sample(1000, 'chilled', 'category'));
  m.send(sample(1500, 'Dairy', 'sign', 999));
  assert.deepEqual(m.send(sample(2000, 'Dairy')), { type: 'none' });
  m.send(sample(2000, 'chilled', 'category'));
  m.send(sample(3000, 'Dairy'));
  m.send(sample(3000, 'chilled', 'category'));
  assert.deepEqual(m.send(sample(4000, 'Dairy')), { type: 'entered', aisleId: 1 });
  assert.deepEqual(m.send(sample(4000, 'Dairy')), { type: 'none' });
});

test('an incomplete declared frame cannot contribute to a later decision', () => {
  const m = machine();
  m.send({ type: 'evidence', now: 0, evidence: { source: 'sign', text: 'Dairy', observedAt: 0 }, expectedSources: ['sign', 'category'] });
  m.send(sample(1000, 'Dairy'));
  assert.deepEqual(m.send(sample(2000, 'Dairy')), { type: 'none' });
  assert.deepEqual(m.send(sample(3000, 'Dairy')), { type: 'entered', aisleId: 1 });
});
