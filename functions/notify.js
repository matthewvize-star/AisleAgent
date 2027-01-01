'use strict';

const CHANNEL_ID = 'household_updates';
const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

function clamp(value, max, fallback) {
  const text = String(value == null ? '' : value).trim();
  return text ? text.slice(0, max) : fallback;
}

// Must match listNotifyKey in household-sync.js.
function listNotifyKey(localId) {
  const s = String(localId || '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return 'k~' + h.toString(16);
}

function indexItems(list) {
  const map = new Map();
  const sections = list && list.payload && Array.isArray(list.payload.sections) ? list.payload.sections : [];
  for (const section of sections) {
    for (const item of (section && Array.isArray(section.items) ? section.items : [])) {
      if (!item || !item.name) continue;
      map.set(String((section.id || '')) + '::' + String(item.name), {
        name: String(item.name).trim(),
        norm: String(item.name).trim().toLowerCase(),
        qty: String(item.qty == null ? '' : item.qty),
        unit: String(item.unit || ''),
      });
    }
  }
  return map;
}

function diffList(before, after) {
  const prev = indexItems(before);
  const next = indexItems(after);
  const prevByName = new Map([...prev.values()].map((item) => [item.norm, item]));
  const added = new Map();
  const changed = new Map();
  for (const item of next.values()) {
    const old = prevByName.get(item.norm);
    if (!old) added.set(item.norm, item.name);
  }
  for (const [key, item] of next) {
    const old = prev.get(key);
    if (old && (old.qty !== item.qty || old.unit !== item.unit)) changed.set(item.norm, item.name);
  }
  const doneBefore = new Set(before && before.payload && Array.isArray(before.payload.done) ? before.payload.done : []);
  const doneAfter = after && after.payload && Array.isArray(after.payload.done) ? after.payload.done : [];
  const ticked = new Map();
  for (const key of doneAfter) {
    const item = next.get(key);
    if (item && !doneBefore.has(key)) ticked.set(item.norm, item.name);
  }
  return { added: [...added.values()], ticked: [...ticked.values()], changed: [...changed.values()] };
}

function formatNames(names) {
  const shown = names.slice(0, 3).map((name) => clamp(name, 40, 'an item'));
  if (names.length > 3) return shown.join(', ') + ' +' + (names.length - 3) + ' more';
  return shown.length > 1 ? shown.slice(0, -1).join(', ') + ' and ' + shown[shown.length - 1] : shown[0];
}

function describeChange(actorName, listName, changes) {
  const parts = [];
  if (changes.added.length) parts.push('added ' + formatNames(changes.added) + ' to ' + listName);
  if (changes.ticked.length) parts.push('ticked off ' + formatNames(changes.ticked) + ' on ' + listName);
  if (changes.changed.length) parts.push('changed the quantity of ' + formatNames(changes.changed) + ' on ' + listName);
  return actorName + ' ' + parts.join(' and ');
}

function safeName(doc) {
  const name = doc && doc.exists ? clamp(doc.data().name, 40, '') : '';
  return name && !name.includes('@') ? name : 'Someone';
}

async function readDevices(db, uid) {
  const snap = await db.collection(`spaces/${uid}/devices`).limit(20).get();
  return snap.docs
    .map((doc) => ({ ref: doc.ref, token: doc.data().token }))
    .filter((device) => typeof device.token === 'string' && device.token);
}

async function notifyListChange({ before, after, owner, listId, db, messaging }) {
  const result = { sent: 0, failed: 0, pruned: 0 };
  if (!after || !after.updatedBy) return result;
  const changes = diffList(before, after);
  // Cost guard: most writes (change log, sync echoes) stop here without any reads.
  if (!changes.added.length && !changes.ticked.length && !changes.changed.length) return result;

  const actor = after.updatedBy;
  const members = await db.collection(`spaces/${owner}/members`).limit(50).get();
  const recipients = [...new Set([owner, ...members.docs.map((doc) => doc.id)])].filter((uid) => uid !== actor);
  if (!recipients.length) return result;

  const actorTokens = new Set((await readDevices(db, actor)).map((device) => device.token));
  const listName = clamp(after.name, 50, 'your list');
  const actorMember = actor === owner ? null : await db.doc(`spaces/${owner}/members/${actor}`).get();

  for (const recipient of recipients) {
    const devices = (await readDevices(db, recipient)).filter((device) => !actorTokens.has(device.token));
    if (!devices.length) continue;
    // Member docs are stored per viewer: spaces/{viewer}/members/{other}.name is the other's name.
    const nameDoc = actorMember || await db.doc(`spaces/${recipient}/members/${owner}`).get();
    const key = listNotifyKey(recipient === owner ? listId : `s~${owner}~${listId}`);
    const tag = 'aislemate-list-' + key.replace(/~/g, '-');
    const response = await messaging.sendEachForMulticast({
      tokens: devices.map((device) => device.token),
      notification: { title: listName, body: describeChange(safeName(nameDoc), listName, changes) },
      data: { openListId: key },
      android: {
        collapseKey: tag,
        priority: 'high',
        notification: { channelId: CHANNEL_ID, tag },
      },
    });
    const stale = [];
    response.responses.forEach((r, i) => {
      if (r.success) result.sent += 1;
      else {
        result.failed += 1;
        if (r.error && INVALID_TOKEN_CODES.has(r.error.code)) stale.push(devices[i].ref.delete());
      }
    });
    await Promise.all(stale);
    result.pruned += stale.length;
  }
  return result;
}

module.exports = { notifyListChange, diffList, describeChange, listNotifyKey };
