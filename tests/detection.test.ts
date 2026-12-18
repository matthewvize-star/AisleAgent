import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmDetectionCandidate, jaroWinkler, matchDetectedText, normalizeDetectionText, receivePreviewResult, recordDetectionScan, resolveDetectionConfirmation, startDetectionSession, startPreviewDetection } from '../src/detection';
import type { DetectionItem } from '../src/detection';

const items: DetectionItem[] = [
  { id: 'milk', listId: 'active', name: 'Milk', checked: false },
  { id: 'foil', listId: 'active', name: 'Tin foil', checked: false },
  { id: 'butter', listId: 'active', name: 'Butter', checked: false },
  { id: 'checked', listId: 'active', name: 'Cheese', checked: true },
  { id: 'other', listId: 'other', name: 'Cheese', checked: false },
];

test('normalizes text and computes Jaro-Winkler', () => {
  assert.equal(normalizeDetectionText('  CRÈME—Fraîche!  '), 'creme fraiche');
  assert.equal(jaroWinkler('', 'a'), 0);
  assert.equal(jaroWinkler('same', 'same'), 1);
  assert.ok(Math.abs(jaroWinkler('martha', 'marhta') - 0.9611111111111111) < 1e-10);
});

test('matches complete OCR words, seeded aliases and fuzzy text only in the active unticked list', () => {
  const result = matchDetectedText('MILK\nAluminium Foil\nButtr\nCHEESE', 'active', items);
  assert.deepEqual(result.map(({ itemId, kind }) => [itemId, kind]), [
    ['milk', 'exact'], ['foil', 'alias'], ['butter', 'fuzzy'],
  ]);
  assert.equal(matchDetectedText('silk', 'active', items).length, 0);
  assert.equal(jaroWinkler('butter', 'bztter'), 0.9);
  assert.equal(matchDetectedText('bztter', 'active', items).length, 0);
  assert.equal(matchDetectedText('milk', '', items).length, 0);
  assert.deepEqual(matchDetectedText('Yorkshire puddings', 'active', [
    { id: 'puds', listId: 'active', name: 'Yorkshire puds', checked: false },
  ]).map((candidate) => candidate.kind), ['alias']);
});

test('canonical names participate and aliases work in either direction', () => {
  const candidates = matchDetectedText('tin foil and whole milk', 'active', [
    { id: 'f', listId: 'active', name: 'Aluminium foil', checked: false },
    { id: 'm', listId: 'active', name: 'Whole milk 2L', canonicalName: 'milk', checked: false },
  ]);
  assert.deepEqual(new Set(candidates.map((candidate) => candidate.itemId)), new Set(['f', 'm']));
});

test('two consecutive unmatched scans produce a miss, and a match resets it', () => {
  const first = recordDetectionScan(startDetectionSession('active'), '', items);
  assert.equal(first.status, 'idle');
  const second = recordDetectionScan(first, 'unrelated', items);
  assert.equal(second.status, 'miss');
  assert.equal(second.consecutiveMisses, 2);
  const found = recordDetectionScan(second, 'milk', items);
  assert.equal(found.status, 'suggestions');
  assert.equal(found.consecutiveMisses, 0);
  const next = recordDetectionScan(found, '', items);
  assert.equal(next.status, 'idle');
  assert.deepEqual(next.candidates, []);
});

test('explicit confirmation validates current list and item, without mutating it', () => {
  const session = recordDetectionScan(startDetectionSession('active'), 'milk', items);
  assert.equal(confirmDetectionCandidate(session, 'active', 'milk', items), 'milk');
  assert.equal(items[0].checked, false);
  assert.equal(confirmDetectionCandidate(session, 'other', 'milk', items), null);
  assert.equal(confirmDetectionCandidate(session, 'active', 'foil', items), null);
  assert.equal(confirmDetectionCandidate(session, 'active', 'milk', []), null);
  assert.equal(confirmDetectionCandidate(session, 'active', 'milk', [{ ...items[0], checked: true }]), null);
  assert.equal(confirmDetectionCandidate(session, 'active', 'milk', [{ ...items[0], name: 'Oat milk' }]), null);
  assert.equal(confirmDetectionCandidate(recordDetectionScan(session, '', items), 'active', 'milk', items), null);
});

test('all Christmas seed items have aliases including requested broad terms', async () => {
  const { christmasItems } = await import('../src/db/seed');
  const examples = [
    'spuds', 'carrot', 'rutabaga', 'broccolini', 'brussels sprouts', 'whole chicken', 'gammon', 'sausage',
    'pigs in a blanket', 'salted butter', 'cheese cake', 'stuffing', 'chicken gravy granules',
    'beef gravy granules', 'mint jelly', 'clear honey', 'english mustard', 'quality street chocolates',
    'celebrations chocolates', 'pineapple juice', 'spiced rum spirit', 'kitchen foil', 'dish soap',
    'roast potatoes', 'yorkshire pudding', 'strawberry cake', 'black forest cake',
  ];
  assert.equal(examples.length, christmasItems.length);
  christmasItems.forEach((seed, index) => {
    const item = { id: String(index), listId: 'active', name: seed.name, checked: false };
    assert.equal(matchDetectedText(examples[index], 'active', [item])[0]?.itemId, item.id, seed.name);
  });
  const required: Record<string, string[]> = {
    'Ham or beef': ['gammon', 'unsmoked gammon', 'roast beef', 'beef joint'],
    'Stuffing, big': ['stuffing'], Sprouts: ['brussels sprouts'],
    'Pineapple juice (cartons)': ['pineapple juice'],
    'Tin foil': ['aluminium foil', 'kitchen foil', 'foil'],
    'Roasters (goose fat)': ['goose fat', 'roast potatoes'],
    'Yorkshire puds': ['yorkshire pudding', 'yorkshire puddings'],
  };
  for (const [name, aliases] of Object.entries(required)) {
    for (const alias of aliases) {
      assert.equal(matchDetectedText(alias, 'active', [{ id: 'a', listId: 'active', name, checked: false }])[0]?.itemId, 'a', `${name}: ${alias}`);
    }
  }
});

test('custom aliases are scoped by both list and item, including scan sessions', () => {
  const candidates: DetectionItem[] = [
    { id: 'same', listId: 'active', name: 'Milk', checked: false },
    { id: 'other', listId: 'active', name: 'Cheese', checked: false },
    { id: 'same', listId: 'another-list', name: 'Milk', checked: false },
  ];
  const aliases = [
    { listId: 'another-list', itemId: 'same', aliases: ['secret code'] },
    { listId: 'active', itemId: 'other', aliases: ['custom cheese'] },
  ];
  assert.deepEqual(matchDetectedText('secret code', 'active', candidates, aliases), []);
  assert.deepEqual(matchDetectedText('custom cheese', 'active', candidates, aliases).map((c) => c.itemId), ['other']);
  assert.deepEqual(recordDetectionScan(startDetectionSession('active'), 'custom cheese', candidates, aliases).candidates.map((c) => c.itemId), ['other']);
  assert.deepEqual(matchDetectedText('custom cheese', 'another-list', candidates, aliases), []);
});

test('preview OCR uses active list user aliases', () => {
  const custom = [{ id: 'tea', listId: 'active', name: 'Tea', checked: false }];
  const aliases = [{ listId: 'active', itemId: 'tea', aliases: ['breakfast blend'] }];
  assert.equal(receivePreviewResult(startPreviewDetection('active'), { kind: 'scan', text: 'BREAKFAST BLEND' }, custom).status, 'scanning');
  const found = receivePreviewResult(startPreviewDetection('active'), { kind: 'scan', text: 'BREAKFAST BLEND' }, custom, aliases);
  assert.equal(found.status, 'hit');
  assert.deepEqual(found.session.candidates.map(({ itemId, kind }) => [itemId, kind]), [['tea', 'alias']]);
  assert.equal(receivePreviewResult(startPreviewDetection('other'), { kind: 'scan', text: 'BREAKFAST BLEND' }, custom, aliases).status, 'scanning');
});

test('only explicit successful OCR scans, including empty text, count as scans', async () => {
  const { classifyOcrResult } = await import('../src/detection/ocrResult');
  assert.deepEqual(classifyOcrResult(null), { kind: 'error' });
  assert.deepEqual(classifyOcrResult(undefined), { kind: 'error' });
  assert.deepEqual(classifyOcrResult({ status: 'error', text: '' }), { kind: 'error' });
  assert.deepEqual(classifyOcrResult({ status: 'ok', text: '' }), { kind: 'scan', text: '' });
  assert.deepEqual(classifyOcrResult({ status: 'ok', text: 'Milk' }), { kind: 'scan', text: 'Milk' });
  assert.deepEqual(classifyOcrResult({ unexpected: true }), { kind: 'error' });
});

test('successful empty OCR scans trigger miss; a recognition failure is not a scan', async () => {
  const { classifyOcrResult } = await import('../src/detection/ocrResult');
  let state = startDetectionSession('active');
  for (const nativeResult of [{ status: 'ok', text: '' }, { status: 'error' }, { status: 'ok', text: '' }]) {
    const result = classifyOcrResult(nativeResult);
    if (result.kind === 'scan') state = recordDetectionScan(state, result.text, items);
    if (nativeResult.status === 'error') assert.equal(state.consecutiveMisses, 1);
  }
  assert.equal(state.status, 'miss');
});

test('preview reports scan, miss, hit and error while holding hits for confirmation', () => {
  let state = startPreviewDetection('active');
  state = receivePreviewResult(state, { kind: 'scan', text: '' }, items);
  assert.equal(state.status, 'scanning');
  state = receivePreviewResult(state, { kind: 'scan', text: '' }, items);
  assert.equal(state.status, 'miss');
  state = receivePreviewResult(state, { kind: 'error' }, items);
  assert.equal(state.status, 'error');
  state = receivePreviewResult(state, { kind: 'scan', text: '' }, items);
  assert.equal(state.status, 'scanning');
  state = receivePreviewResult(state, { kind: 'scan', text: 'milk cheese' }, items);
  assert.equal(state.status, 'hit');
  assert.deepEqual(state.session.candidates.map((candidate) => candidate.itemId), ['milk']);
  const held = receivePreviewResult(state, { kind: 'scan', text: '' }, items);
  assert.equal(held, state);
  assert.equal(items[0].checked, false);
  assert.equal(confirmDetectionCandidate(held.session, 'other', 'milk', items), null);
});

test('confirmation rechecks quantity and unit as well as current list and checked state', () => {
  const milk = { ...items[0], quantity: 2, unit: 'each' };
  const session = recordDetectionScan(startDetectionSession('active'), 'milk', [milk]);
  assert.equal(resolveDetectionConfirmation(session, 'active', 'milk', [milk], milk), milk);
  assert.equal(resolveDetectionConfirmation(session, 'active', 'milk', [{ ...milk, quantity: 3 }], milk), null);
  assert.equal(resolveDetectionConfirmation(session, 'active', 'milk', [{ ...milk, unit: 'litre' }], milk), null);
  assert.equal(resolveDetectionConfirmation(session, 'active', 'milk', [{ ...milk, checked: true }], milk), null);
  assert.equal(resolveDetectionConfirmation(session, 'other', 'milk', [milk], milk), null);
});
