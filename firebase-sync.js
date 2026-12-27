import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { 
  getFirestore, enableIndexedDbPersistence, doc, setDoc, getDoc, updateDoc, 
  deleteDoc, collection, addDoc, query, where, onSnapshot, getDocs, 
  arrayUnion, arrayRemove, writeBatch 
} from 'firebase/firestore';
import firebaseConfig from './firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

try {
  enableIndexedDbPersistence(db).catch((err) => {
    console.warn("Firestore persistence note:", err.code);
  });
} catch (e) {
  console.warn("Persistence not supported", e);
}

signInAnonymously(auth).catch((err) => {
  console.error("Anonymous auth failed:", err);
});

let currentSharedCode = null;
let unsubscribeItems = null;

function generateListCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 7; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export async function createSharedList() {
  if (!auth.currentUser) return null;
  const code = generateListCode();
  const uid = auth.currentUser.uid;
  try {
    await setDoc(doc(db, 'lists', code), {
      members: [uid],
      createdAt: Date.now()
    });
    currentSharedCode = code;
    startSync(code);
    return code;
  } catch (err) {
    console.error("Error creating shared list:", err);
    throw err;
  }
}

export async function joinSharedList(code) {
  if (!auth.currentUser) return false;
  code = String(code || "").trim().toUpperCase();
  if (code.length !== 7) throw new Error("Invalid 7-character code");
  const uid = auth.currentUser.uid;
  const listRef = doc(db, 'lists', code);
  const snap = await getDoc(listRef);
  if (!snap.exists()) throw new Error("List not found");
  
  await updateDoc(listRef, {
    members: arrayUnion(uid)
  });
  currentSharedCode = code;
  startSync(code);
  return true;
}

export async function leaveSharedList() {
  if (!auth.currentUser || !currentSharedCode) return;
  const code = currentSharedCode;
  const uid = auth.currentUser.uid;
  const listRef = doc(db, 'lists', code);
  
  if (unsubscribeItems) {
    unsubscribeItems();
    unsubscribeItems = null;
  }

  try {
    await updateDoc(listRef, {
      members: arrayRemove(uid)
    });
    const q = query(collection(db, 'items'), where('listId', '==', code), where('uid', '==', uid));
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    console.error("Error leaving list:", err);
  }
  currentSharedCode = null;
}

export async function addSharedItem(name) {
  if (!auth.currentUser || !currentSharedCode) return;
  const nameStr = String(name || "").trim();
  if (!nameStr) return;
  const uid = auth.currentUser.uid;
  try {
    await addDoc(collection(db, 'items'), {
      listId: currentSharedCode,
      name: nameStr,
      ticked: false,
      uid,
      createdAt: Date.now()
    });
  } catch (err) {
    console.error("Error adding shared item:", err);
  }
}

export async function toggleSharedItem(itemId, ticked) {
  if (!auth.currentUser || !currentSharedCode) return;
  try {
    const itemRef = doc(db, 'items', itemId);
    await updateDoc(itemRef, { ticked: Boolean(ticked) });
  } catch (err) {
    console.error("Error updating shared item:", err);
  }
}

export async function deleteSharedItem(itemId) {
  if (!auth.currentUser || !currentSharedCode) return;
  try {
    await deleteDoc(doc(db, 'items', itemId));
  } catch (err) {
    console.error("Error deleting shared item:", err);
  }
}

function startSync(code) {
  if (unsubscribeItems) {
    unsubscribeItems();
    unsubscribeItems = null;
  }
  const q = query(collection(db, 'items'), where('listId', '==', code));
  unsubscribeItems = onSnapshot(q, (snapshot) => {
    const items = [];
    snapshot.forEach((docSnap) => {
      items.push({ id: docSnap.id, ...docSnap.data() });
    });
    window.dispatchEvent(new CustomEvent('aislemate-shared-items-updated', { detail: { code, items } }));
  }, (error) => {
    console.error("Shared items snapshot error:", error);
  });
}

window.AisleCloudSync = {
  createSharedList,
  joinSharedList,
  leaveSharedList,
  addSharedItem,
  toggleSharedItem,
  deleteSharedItem,
  getCurrentCode: () => currentSharedCode
};
