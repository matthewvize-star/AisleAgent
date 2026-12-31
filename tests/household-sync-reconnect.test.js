const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');

test('household sync allows invite-backed reconnect after one-way leave or remove', () => {
  const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const sync = fs.readFileSync(path.join(root, 'household-sync.js'), 'utf8');

  assert.ok(rules.includes('function hasValidMutualInviteProof(owner, member)'));
  assert.match(rules, /match \/spaces\/\{owner\}\/members\/\{member\}[\s\S]*?allow create:[\s\S]*?hasValidMutualInviteProof\(owner, member\);/);
  assert.match(rules, /match \/spaces\/\{owner\}\/members\/\{member\}[\s\S]*?allow update:[\s\S]*?incoming\(\)\.ownerId == existing\(\)\.ownerId[\s\S]*?incoming\(\)\.memberId == existing\(\)\.memberId[\s\S]*?affectedKeys\(\)\.hasOnly\(\['code', 'name', 'joinedAt'\]\)[\s\S]*?hasValidMutualInviteProof\(owner, member\);/);
  assert.ok(!/match \/spaces\/\{owner\}\/members\/\{member\}[\s\S]{0,1200}allow update: if false;/.test(rules));

  const acceptStart = sync.indexOf('async function joinHousehold(');
  const acceptEnd = sync.indexOf('function cleanupLocalJoinedOwner(', acceptStart);
  assert.ok(acceptStart >= 0 && acceptEnd > acceptStart);
  const accept = sync.slice(acceptStart, acceptEnd);
  assert.ok(accept.includes("getDoc(doc(db, 'spaces', owner, 'members', uid))"));
  assert.ok(accept.includes("getDoc(doc(db, 'spaces', uid, 'members', owner))"));
  assert.ok(accept.includes('if (theirSideExists && mySideExists)'));
  assert.ok(accept.includes('cfg.joinedOwners.indexOf(owner) === -1'));
  assert.ok(accept.includes("batch.set(doc(db, 'spaces', owner, 'members', uid)"));
  assert.ok(accept.includes("batch.set(doc(db, 'spaces', uid, 'members', owner)"));
  assert.ok(accept.includes("batch.delete(doc(db, 'invites', code))"));
});
