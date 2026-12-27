// Account-level sharing: a person you invite can view and edit ALL your lists (one-way).
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore, enableIndexedDbPersistence, doc, setDoc, deleteDoc, collection, getDoc, getDocs, onSnapshot, writeBatch } from 'firebase/firestore';

const app = initializeApp({ projectId: "thinking-trees-x3zd3", appId: "1:8462655381:web:84b6f251013fa7af34209c",
  apiKey: "AIzaSyBNEuUJlhG12O_lrxDQG3-VUTQmfFSR2uc", authDomain: "thinking-trees-x3zd3.firebaseapp.com" });
const db = getFirestore(app, "ai-studio-shoppinghelper-b4a1c2c6-da8f-4ec9-b578-a34a337eb758");
enableIndexedDbPersistence(db).catch(() => {});
const auth = getAuth(app);
const KEY = "aisleagent_household_v1";
let cfg = { sharing: false, joined: {} };
try { cfg = { ...cfg, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch {}
const keep = () => localStorage.setItem(KEY, JSON.stringify(cfg));
let uid = null, timer = null;
const seen = {};          // local list id -> last synced JSON
const watching = {};      // owner uid -> unsubscribe

async function signIn() {
  if (uid) return uid;
  await auth.authStateReady();
  uid = (auth.currentUser || (await signInAnonymously(auth)).user).uid;
  return uid;
}
const pack = l => JSON.stringify(l, (k, v) => k.startsWith('_') ? undefined : v);
const where = id => { const p = id.split('~'); return p[0] === 's' ? { owner: p[1], list: p.slice(2).join('~') } : { owner: uid, list: id }; };
const ref = id => { const w = where(id); return doc(db, 'spaces', w.owner, 'lists', w.list); };

function redraw() {
  try { localStorage.setItem('aislemate-store-v1', pack(store)); } catch {}
  for (const fn of ['updateHeader', 'refreshCurrent', 'renderListsManager', 'renderListChooser']) { try { window[fn]?.(); } catch {} }
}

async function push() {
  if (!uid) return;
  const present = new Set();
  for (const l of store.lists) {
    present.add(l.id);
    const foreign = l.id.startsWith('s~');
    if (!foreign && !cfg.sharing) continue;
    const json = pack({ ...l, id: where(l.id).list });
    if (seen[l.id] === json) continue;
    seen[l.id] = json;
    setDoc(ref(l.id), { data: json, updatedAt: Date.now() }).catch(e => { delete seen[l.id]; console.warn('Sync failed', e.code); });
  }
  // Only the owner's deletions are passed on
  for (const id of Object.keys(seen)) {
    if (!present.has(id) && !id.startsWith('s~')) { delete seen[id]; deleteDoc(ref(id)).catch(() => {}); }
  }
}

function watch(owner) {
  if (watching[owner]) return;
  const mine = owner === uid;
  watching[owner] = onSnapshot(collection(db, 'spaces', owner, 'lists'), snap => {
    let changed = false;
    snap.docChanges().forEach(c => {
      if (c.doc.metadata.hasPendingWrites) return;
      const id = mine ? c.doc.id : `s~${owner}~${c.doc.id}`;
      const i = store.lists.findIndex(l => l.id === id);
      if (c.type === 'removed') {
        delete seen[id];
        if (i >= 0) { store.lists.splice(i, 1); changed = true; }
        return;
      }
      const json = c.doc.data().data;
      if (seen[id] === json) return;
      seen[id] = json;
      const list = { ...JSON.parse(json), id };
      if (i >= 0) store.lists[i] = list; else store.lists.push(list);
      changed = true;
    });
    if (changed) redraw();
  }, () => { // access removed
    delete watching[owner];
    if (mine) return;
    delete cfg.joined[owner]; keep();
    store.lists = store.lists.filter(l => !l.id.startsWith(`s~${owner}~`)); redraw();
  });
}

async function start() {
  await signIn();
  if (cfg.sharing) watch(uid);
  Object.keys(cfg.joined).forEach(watch);
  push();
}

const originalSave = window.saveStore;
window.saveStore = function () { originalSave(); clearTimeout(timer); timer = setTimeout(push, 800); };

async function invite() {
  await signIn();
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = [...crypto.getRandomValues(new Uint8Array(10))].map(n => abc[n % 32]).join('');
  await setDoc(doc(db, 'invites', code), { owner: uid });
  cfg.sharing = true; keep(); watch(uid); push();
  return code;
}

async function join(code, name) {
  await signIn();
  const inv = await getDoc(doc(db, 'invites', code));
  if (!inv.exists()) throw new Error('Code not found or already used');
  const owner = inv.data().owner;
  if (owner === uid) throw new Error('That is your own code');
  const b = writeBatch(db);
  b.set(doc(db, 'spaces', owner, 'members', uid), { code, name });
  b.delete(doc(db, 'invites', code));
  await b.commit();
  cfg.joined[owner] = true; keep(); watch(owner);
}

async function open() {
  let d = document.getElementById('hhDialog');
  if (!d) { d = document.createElement('dialog'); d.id = 'hhDialog'; d.style.cssText = 'max-width:90vw;border-radius:12px;padding:16px'; document.body.append(d); }
  d.innerHTML = `<h3>Full access sharing</h3>
    <p>People you invite can see, edit and add to all your lists.</p>
    <button data-a="invite">Invite someone to my lists</button>
    <p><input id="hhName" placeholder="Your name" maxlength="30"><input id="hhCode" placeholder="Their code" maxlength="10"></p>
    <button data-a="join">Get access to their lists</button>
    <p id="hhMsg" role="status"></p><div id="hhMembers"></div><button data-a="close">Close</button>`;
  d.showModal();
  const msg = t => d.querySelector('#hhMsg').textContent = t;
  d.querySelector('[data-a=close]').onclick = () => d.close();
  d.querySelector('[data-a=invite]').onclick = async () => {
    try { msg(`Give them this one-use code: ${await invite()}`); } catch (e) { msg('Could not create a code: ' + (e.code || e.message)); }
  };
  d.querySelector('[data-a=join]').onclick = async () => {
    try { await join(d.querySelector('#hhCode').value.trim().toUpperCase(), d.querySelector('#hhName').value.trim() || 'Someone'); msg('Done. Their lists are now in your lists.'); }
    catch (e) { msg(e.code || e.message); }
  };
  try {
    await signIn();
    (await getDocs(collection(db, 'spaces', uid, 'members'))).forEach(m => {
      const row = document.createElement('p'), b = document.createElement('button');
      b.textContent = 'Remove';
      b.onclick = () => deleteDoc(m.ref).then(() => row.remove());
      row.append(`${m.data().name} has access `, b);
      d.querySelector('#hhMembers').append(row);
    });
  } catch (e) { msg('Sharing is unavailable: ' + (e.code || e.message)); }
}

document.addEventListener('click', e => { if (e.target.closest?.('#hhOpen')) open(); });
window.addEventListener('load', () => {
  const share = document.getElementById('shareList');
  if (share && !document.getElementById('hhOpen')) {
    const b = document.createElement('button'); b.id = 'hhOpen'; b.type = 'button'; b.textContent = 'Full access';
    share.after(b);
  }
  if (cfg.sharing || Object.keys(cfg.joined).length) start().catch(e => console.warn('Sharing offline', e));
});
