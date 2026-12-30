import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { 
  getFirestore, enableIndexedDbPersistence, doc, setDoc, getDoc, updateDoc, 
  deleteDoc, collection, addDoc, query, where, onSnapshot, getDocs, 
  arrayUnion, arrayRemove, writeBatch 
} from 'firebase/firestore';

const firebaseConfig = {
  projectId: "thinking-trees-x3zd3",
  appId: "1:8462655381:web:84b6f251013fa7af34209c",
  apiKey: "AIzaSyBNEuUJlhG12O_lrxDQG3-VUTQmfFSR2uc",
  authDomain: "thinking-trees-x3zd3.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-shoppinghelper-b4a1c2c6-da8f-4ec9-b578-a34a337eb758",
  storageBucket: "thinking-trees-x3zd3.firebasestorage.app",
  messagingSenderId: "8462655381",
  measurementId: "",
  oAuthClientId: "8462655381-54ut26vnu6gsqof3tsvvfpnm71t5pn52.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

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

const SAVED_CODE_KEY = "aislemate_shared_list_code";
let currentSharedCode = localStorage.getItem(SAVED_CODE_KEY) || null;
let unsubscribeItems = null;

function ensureAuthUser() {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        unsub();
        resolve(user);
      }
    });
    setTimeout(() => {
      if (!auth.currentUser) resolve(null);
    }, 600);
  });
}

let authInitialized = false;

// Initial auth state check
onAuthStateChanged(auth, (user) => {
  authInitialized = true;
  window.dispatchEvent(new CustomEvent('aislemate-auth-changed', { detail: { user } }));
  if (user && currentSharedCode && !unsubscribeItems) {
    startSync(currentSharedCode);
  }
});

function generateListCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 7; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export async function signInWithGoogle() {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    window.dispatchEvent(new CustomEvent('aislemate-auth-changed', { detail: { user: result.user } }));
    return result.user;
  } catch (err) {
    console.error("Google sign-in error:", err);
    throw err;
  }
}

export async function signOutUser() {
  try {
    if (unsubscribeItems) {
      unsubscribeItems();
      unsubscribeItems = null;
    }
    currentSharedCode = null;
    localStorage.removeItem(SAVED_CODE_KEY);
    await signOut(auth);
    window.dispatchEvent(new CustomEvent('aislemate-auth-changed', { detail: { user: null } }));
  } catch (err) {
    console.error("Sign out error:", err);
    throw err;
  }
}

export async function createSharedList() {
  let user = auth.currentUser;
  if (!user) {
    try {
      user = await signInWithGoogle();
    } catch {
      throw new Error("Please sign in with Google to create and share lists.");
    }
  }
  const code = generateListCode();
  const uid = user.uid;
  const email = user.email || user.displayName || "Collaborator";
  try {
    await setDoc(doc(db, 'lists', code), {
      ownerUid: uid,
      ownerName: email,
      members: [uid],
      createdAt: Date.now()
    });
    currentSharedCode = code;
    localStorage.setItem(SAVED_CODE_KEY, code);
    startSync(code);
    return code;
  } catch (err) {
    console.error("Error creating shared list:", err);
    throw err;
  }
}

export async function joinSharedList(code) {
  let user = auth.currentUser;
  if (!user) {
    try {
      user = await signInWithGoogle();
    } catch {
      throw new Error("Please sign in with Google to join shared lists.");
    }
  }
  code = String(code || "").trim().toUpperCase();
  if (code.length !== 7) throw new Error("Invalid 7-character code");
  const uid = user.uid;
  const listRef = doc(db, 'lists', code);
  const snap = await getDoc(listRef);
  if (!snap.exists()) throw new Error("List not found");
  
  await updateDoc(listRef, {
    members: arrayUnion(uid)
  });
  currentSharedCode = code;
  localStorage.setItem(SAVED_CODE_KEY, code);
  startSync(code);
  return true;
}

export async function leaveSharedList() {
  const user = await ensureAuthUser();
  if (!user || !currentSharedCode) return;
  const code = currentSharedCode;
  const uid = user.uid;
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
  localStorage.removeItem(SAVED_CODE_KEY);
  window.dispatchEvent(new CustomEvent('aislemate-shared-items-updated', { detail: { code: null, items: [] } }));
}

export async function addSharedItem(name) {
  const user = await ensureAuthUser();
  if (!user || !currentSharedCode) return;
  const nameStr = String(name || "").trim();
  if (!nameStr) return;
  const uid = user.uid;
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
  const user = await ensureAuthUser();
  if (!user || !currentSharedCode) return;
  try {
    const itemRef = doc(db, 'items', itemId);
    await updateDoc(itemRef, { ticked: Boolean(ticked) });
  } catch (err) {
    console.error("Error updating shared item:", err);
  }
}

export async function deleteSharedItem(itemId) {
  const user = await ensureAuthUser();
  if (!user || !currentSharedCode) return;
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
  signInWithGoogle,
  signOutUser,
  createSharedList,
  joinSharedList,
  leaveSharedList,
  addSharedItem,
  toggleSharedItem,
  deleteSharedItem,
  getCurrentCode: () => currentSharedCode,
  getCurrentUser: () => auth.currentUser
};

