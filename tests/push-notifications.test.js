const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { notifyListChange, diffList, listNotifyKey } = require('../functions/notify.js');

const list = (items, done = [], updatedBy = 'bob') => ({
  name: 'Weekly shop',
  updatedBy,
  payload: { sections: [{ id: 'dairy', items }], done },
});

function fakeDb(docs) {
  const deleted = [];
  let reads = 0;
  const snap = (p) => ({ id: p.split('/').pop(), exists: p in docs, data: () => docs[p], ref: { delete: async () => deleted.push(p) } });
  return {
    deleted,
    get reads() { return reads; },
    doc: (p) => ({ get: async () => { reads += 1; return snap(p); } }),
    collection: (c) => ({
      limit: () => ({
        get: async () => {
          reads += 1;
          return { docs: Object.keys(docs).filter((p) => p.startsWith(c + '/') && p.split('/').length === c.split('/').length + 1).map(snap) };
        },
      }),
    }),
  };
}

function fakeMessaging(failures = {}) {
  const sent = [];
  return {
    sent,
    sendEachForMulticast: async (message) => {
      sent.push(message);
      return { responses: message.tokens.map((t) => (failures[t] ? { success: false, error: { code: failures[t] } } : { success: true })) };
    },
  };
}

const household = {
  'spaces/alice/members/bob': { name: 'Bob' },
  'spaces/alice/members/cat': { name: 'Cat' },
  'spaces/bob/members/alice': { name: 'Alice' },
  'spaces/cat/members/alice': { name: 'Alice' },
  'spaces/alice/devices/a1': { token: 'alice-token' },
  'spaces/bob/devices/b1': { token: 'bob-token' },
  'spaces/cat/devices/c1': { token: 'cat-token' },
  'spaces/cat/devices/c2': { token: 'cat-dead' },
};

test('diff reports added, ticked and quantity changes but not removals', () => {
  const before = list([{ name: 'Milk', qty: 1 }, { name: 'Eggs', qty: 6 }, { name: 'Jam' }]);
  const after = list([{ name: 'Milk', qty: 2 }, { name: 'Eggs', qty: 6 }, { name: 'Bread' }], ['dairy::Eggs']);
  assert.deepEqual(diffList(before, after), { added: ['Bread'], ticked: ['Eggs'], changed: ['Milk'] });
});

test('notifies other members only, with no uid in the payload, and prunes dead tokens', async () => {
  const db = fakeDb(household);
  const messaging = fakeMessaging({ 'cat-dead': 'messaging/registration-token-not-registered' });
  const result = await notifyListChange({
    before: list([]), after: list([{ name: 'Milk' }]), owner: 'alice', listId: 'list-1', db, messaging,
  });
  assert.deepEqual(messaging.sent.flatMap((m) => m.tokens).sort(), ['alice-token', 'cat-dead', 'cat-token']);
  assert.equal(messaging.sent[0].notification.body, 'Bob added Milk to Weekly shop');
  assert.equal(messaging.sent[0].data.openListId, listNotifyKey('list-1'));
  assert.equal(messaging.sent[1].data.openListId, listNotifyKey('s~alice~list-1'));
  assert.doesNotMatch(JSON.stringify(messaging.sent.map(({ tokens, ...rest }) => rest)), /alice|\bbob\b|\bcat\b/);
  assert.deepEqual(db.deleted, ['spaces/cat/devices/c2']);
  assert.deepEqual(result, { sent: 2, failed: 1, pruned: 1 });
});

test('owner edits use the name each member knows them by; other send errors keep the token', async () => {
  const db = fakeDb(household);
  const messaging = fakeMessaging({ 'cat-token': 'messaging/internal-error' });
  await notifyListChange({
    before: list([{ name: 'Milk' }]), after: list([{ name: 'Milk' }], ['dairy::Milk'], 'alice'),
    owner: 'alice', listId: 'list-1', db, messaging,
  });
  assert.deepEqual(messaging.sent.flatMap((m) => m.tokens).sort(), ['bob-token', 'cat-dead', 'cat-token']);
  assert.equal(messaging.sent[0].notification.body, 'Alice ticked off Milk on Weekly shop');
  assert.deepEqual(db.deleted, []);
});

test('a write with no item change costs no reads and sends nothing', async () => {
  const db = fakeDb(household);
  const messaging = fakeMessaging();
  await notifyListChange({
    before: list([{ name: 'Milk' }]), after: list([{ name: 'Milk' }]), owner: 'alice', listId: 'list-1', db, messaging,
  });
  assert.equal(db.reads, 0);
  assert.equal(messaging.sent.length, 0);
});

test('app and function derive the same list key', () => {
  const source = fs.readFileSync(path.join(__dirname, '../household-sync.js'), 'utf8');
  const fn = source.match(/function listNotifyKey\(localId\) \{[\s\S]*?\n\}/)[0];
  const clientKey = vm.runInNewContext(`(${fn})`);
  for (const id of ['list-1', 's~abc123~list-1767225600000']) {
    assert.equal(clientKey(id), listNotifyKey(id));
  }
});
