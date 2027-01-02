// Google Sign-In, full account backup (lists, custom recipes, all customisations),
// and one-way full-access household sharing via Cloud Firestore.
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  reauthenticateWithPopup,
  reauthenticateWithCredential,
  deleteUser,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  setLogLevel,
  getFirestore,
  enableIndexedDbPersistence,
  doc,
  setDoc,
  addDoc,
  deleteDoc,
  collection,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  runTransaction,
  writeBatch,
  query,
  where,
  orderBy,
  startAfter,
  documentId,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

try {
  setLogLevel('silent');
} catch {}

const firebaseConfig = {
  projectId: 'thinking-trees-x3zd3',
  appId: '1:8462655381:web:84b6f251013fa7af34209c',
  apiKey: 'AIzaSyBNEuUJlhG12O_lrxDQG3-VUTQmfFSR2uc',
  authDomain: 'thinking-trees-x3zd3.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-shoppinghelper-b4a1c2c6-da8f-4ec9-b578-a34a337eb758',
  storageBucket: 'thinking-trees-x3zd3.firebasestorage.app',
  messagingSenderId: '8462655381',
  measurementId: '',
  oAuthClientId: '8462655381-54ut26vnu6gsqof3tsvvfpnm71t5pn52.apps.googleusercontent.com',
  recaptchaSiteKey: '',
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const functions = getFunctions(app, 'europe-west2');

try {
  enableIndexedDbPersistence(db).catch((err) => {
    console.warn('Firestore persistence note:', err && err.code);
  });
} catch (err) {
  console.warn('Firestore persistence unavailable:', err);
}

// Structured error handling aligned with Firestore rules & blueprint
const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

function handleFirestoreError(error, operationType, path) {
  const user = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: user ? user.uid : null,
      email: user ? user.email : null,
      emailVerified: user ? user.emailVerified : null,
      isAnonymous: user ? user.isAnonymous : null,
      tenantId: user ? user.tenantId : null,
      providerInfo: user && Array.isArray(user.providerData)
        ? user.providerData.map((p) => ({
            providerId: p.providerId || null,
            email: p.email || null,
          }))
        : [],
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return new Error(JSON.stringify(errInfo));
}

// Startup connectivity check
async function testConnection() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.indexOf('the client is offline') !== -1 || msg.indexOf('unavailable') !== -1) {
      console.warn('Firestore offline note: backend currently unreachable, operating with local offline persistence.');
    }
  }
}
if (typeof window !== 'undefined') {
  setTimeout(() => {
    testConnection().catch(() => {});
  }, 2500);
  window.addEventListener('online', () => {
    testConnection().catch(() => {});
  });
} else {
  testConnection().catch(() => {});
}

const STORE_KEY = 'aislemate-store-v1';
const SHOP_KEY = 'aislemate-store-id';
const VOICE_ON_KEY = 'aislemate-voice-on';
const VOICE_URI_KEY = 'aislemate-voice-uri';
const HIDE_AISLES_KEY = 'aislemate-hide-aisles';
const CFG_KEY = 'aisleagent_household_v2';
const PENDING_INVITE_KEY = 'aislemate-pending-invite-v1';
const PENDING_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // aligned with INVITE_TTL_MS
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_DOC_BYTES = 900000;
const NOTIFY_PREF_KEY = 'aislemate-hh-notify-v1';
const NOTIFY_PROMPTED_KEY = 'aislemate-hh-notify-prompted-v1';
const SCAN_SHARING_PREF_KEY = 'aislemate-scan-sharing-v1';
const PUSH_DEBOUNCE_MS = 1500;
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// All user customisation keys inside `store` that sync to spaces/{uid}/profile/settings
const OBJECT_CUSTOM_KEYS = [
  'aisleOverrides',
  'aisleKeywordOverrides',
  'aisleItemOrder',
  'useLearnedOrder',
  'storeLayouts',
  'storeAisles',
  'shelfSpots',
  'barcodes',
  'barcodeItemLinks',
  'budgets',
  'templateOverrides',
  'preferences',
  'usage',
];
const ARRAY_CUSTOM_KEYS = [
  'customStores',
  'customTemplates',
  'favourites',
  'dietaryRequirements',
  'bookmarkedRecipes',
];
const SCALAR_CUSTOM_KEYS = [
  'showCelebrations',
  'reviewPromptAnswered',
  'activeId',
  'noListSelected',
];

let cfg = { ownerUid: '', joinedOwners: [], leftOwners: {}, ownerNames: {}, lastInviteCode: '', lastSyncAt: 0 };
try {
  const saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
  if (saved && typeof saved === 'object') {
    cfg.ownerUid = typeof saved.ownerUid === 'string' ? saved.ownerUid : '';
    cfg.joinedOwners = Array.isArray(saved.joinedOwners) ? saved.joinedOwners.filter(Boolean).slice(0, 20) : [];
    cfg.leftOwners = saved.leftOwners && typeof saved.leftOwners === 'object' && !Array.isArray(saved.leftOwners)
      ? Object.assign({}, saved.leftOwners)
      : {};
    cfg.ownerNames = saved.ownerNames && typeof saved.ownerNames === 'object' ? Object.assign({}, saved.ownerNames) : {};
    cfg.lastInviteCode = typeof saved.lastInviteCode === 'string' ? saved.lastInviteCode : '';
    cfg.lastSyncAt = Number(saved.lastSyncAt) || 0;
  }
} catch {}

function saveCfg() {
  try {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  } catch {}
}

function normalizeInviteCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function getPendingInviteCode() {
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING_INVITE_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return '';
    const code = normalizeInviteCode(raw.code);
    if (!/^[A-Z0-9]{10}$/.test(code)) {
      localStorage.removeItem(PENDING_INVITE_KEY);
      return '';
    }
    if (Date.now() - (Number(raw.savedAt) || 0) > PENDING_INVITE_TTL_MS) {
      localStorage.removeItem(PENDING_INVITE_KEY);
      return '';
    }
    return code;
  } catch {
    return '';
  }
}

function setPendingInviteCode(code) {
  const clean = normalizeInviteCode(code);
  try {
    if (!clean) {
      localStorage.removeItem(PENDING_INVITE_KEY);
    } else if (/^[A-Z0-9]{10}$/.test(clean)) {
      localStorage.setItem(PENDING_INVITE_KEY, JSON.stringify({ code: clean, savedAt: Date.now() }));
    }
  } catch {}
}

function captureInviteFromUrl() {
  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get('invite') || url.searchParams.get('code');
    if (!param) return;
    const clean = normalizeInviteCode(param);
    if (/^[A-Z0-9]{10}$/.test(clean)) {
      setPendingInviteCode(clean);
    }
    url.searchParams.delete('invite');
    url.searchParams.delete('code');
    const nextUrl = url.pathname + (url.search || '') + (url.hash || '');
    window.history.replaceState({}, document.title, nextUrl);
  } catch {}
}
captureInviteFromUrl();

// Invite links must open the installed Android app (App Link on
// www.aisleagent.co.uk/invite) or fall back to the website landing
// page -> Play Store. Never share a github.io/web-app link again.
const PUBLIC_INVITE_URL = 'https://www.aisleagent.co.uk/invite';

function getInviteUrl(code) {
  const clean = normalizeInviteCode(code);
  if (!clean) return '';
  return PUBLIC_INVITE_URL + '?code=' + encodeURIComponent(clean);
}

function getInviteMessage(code) {
  const link = getInviteUrl(code);
  const who = currentUser ? getDisplayName(currentUser) : 'me';
  return 'Join my household shopping lists on AisleAgent with ' + who + '. Tap this link, install the app if needed, sign in with Google, and we’ll both see and edit each other’s lists: ' + link;
}

function getOwnerDisplayName(ownerUid) {
  if (!ownerUid) return 'Household';
  if (cfg.ownerNames && cfg.ownerNames[ownerUid]) return cfg.ownerNames[ownerUid];
  const hit = cachedMembers.find((m) => m && m.memberId === ownerUid);
  if (hit && hit.name) return hit.name;
  return 'Household';
}

function getListOwnerInfo(listId) {
  const str = String(listId || '');
  if (str.indexOf('s~') !== 0) {
    return { isShared: false, ownerUid: currentUser ? currentUser.uid : '', ownerName: '' };
  }
  const parts = str.split('~');
  const ownerUid = parts[1] || '';
  return {
    isShared: true,
    ownerUid,
    ownerName: getOwnerDisplayName(ownerUid),
  };
}

let currentUser = null;
let authReady = false;
let guestMode = false;
let authGateError = '';
let authGateBusy = false;
let authGateUnlockedUid = null;
let syncStatus = 'idle'; // idle | syncing | synced | offline | error
let syncErrorText = '';
let pushTimer = null;
let applyingRemote = false;
let initialSyncDoneForUid = null;
let initialLoadSucceeded = false;
let initialSyncFailedForUid = null;
let pushInFlight = false;
let pushInFlightPromise = null;
let pushQueued = false;
let cachedMembers = [];
let membersListenerInitialized = false;
let initialSyncRetryTimer = null;
let initialSyncRetryAttempt = 0;
const listenerRetryTimers = new Map(); // key -> timer
const listenerRetryAttempts = new Map(); // key -> attempt count
let lastSuccessfulSyncAt = 0; // verified push or pull this session
let redeemingPendingInvite = false;

const seenLists = new Map();     // localListId -> fingerprint JSON
const seenRecipes = new Map();   // safeRecipeId -> fingerprint JSON
let seenSettingsFingerprint = '';

let unsubOwnLists = null;
let unsubOwnRecipes = null;
let unsubOwnSettings = null;
let unsubOwnMembers = null;
const joinedUnsubs = new Map();  // ownerUid -> unsubscribe fn
const initializedListSpaces = new Set(); // ownerUid values whose initial snapshot has finished
let pendingOpenListId = '';

// Capture ?openList= if launched from a notification click
function captureOpenListFromUrl() {
  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get('openList');
    if (!param) return;
    pendingOpenListId = String(param).slice(0, 260);
    url.searchParams.delete('openList');
    const nextUrl = url.pathname + (url.search || '') + (url.hash || '');
    window.history.replaceState({}, document.title, nextUrl);
  } catch {}
}
captureOpenListFromUrl();

function getNotifyPref() {
  try {
    const v = localStorage.getItem(NOTIFY_PREF_KEY);
    if (v === null) return true;
    return v === '1';
  } catch {
    return true;
  }
}

function setNotifyPref(on) {
  try {
    localStorage.setItem(NOTIFY_PREF_KEY, on ? '1' : '0');
  } catch {}
}

function hasNativeNotify() {
  return Boolean(window.NativeNotify && typeof window.NativeNotify.show === 'function' && window.NativeNotify.isSupported && window.NativeNotify.isSupported());
}

function getNotifyPermission() {
  if (hasNativeNotify()) {
    try { return String(window.NativeNotify.getPermission() || 'default'); } catch { return 'default'; }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return String(Notification.permission || 'default');
  }
  return 'unsupported';
}

function hasPromptedAlerts() {
  try { return localStorage.getItem(NOTIFY_PROMPTED_KEY) === '1'; } catch { return false; }
}

function markAlertsPrompted() {
  try { localStorage.setItem(NOTIFY_PROMPTED_KEY, '1'); } catch {}
}

async function requestNotifyPermission() {
  if (hasNativeNotify()) {
    try { window.NativeNotify.requestPermission(); } catch {}
    return getNotifyPermission();
  }
  if (typeof window !== 'undefined' && 'Notification' in window && typeof Notification.requestPermission === 'function') {
    const res = await Notification.requestPermission();
    if (res === 'granted') setNotifyPref(true);
    else if (res === 'denied') setNotifyPref(false);
    renderCard();
    return String(res || 'default');
  }
  return 'unsupported';
}

function hasNativePush() {
  return hasNativeNotify() && typeof window.NativeNotify.registerPush === 'function';
}

// Must match listNotifyKey in functions/notify.js: push payloads carry this instead of any uid.
function listNotifyKey(localId) {
  const s = String(localId || '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return 'k~' + h.toString(16);
}

let savedPushToken = '';

function pushWanted() {
  return isVerifiedGoogleUser(currentUser) && getNotifyPref() && getNotifyPermission() === 'granted';
}

function syncPushRegistration() {
  if (!hasNativePush() || !isVerifiedGoogleUser(currentUser)) return;
  if (pushWanted()) {
    try { window.NativeNotify.registerPush(); } catch {}
  } else if (!getNotifyPref()) {
    removePushDevice().catch(() => {});
  }
}

async function savePushToken(detail) {
  if (!pushWanted()) return;
  const token = String((detail && detail.token) || '');
  const deviceId = String((detail && detail.deviceId) || '');
  if (!token || token.length > 4096 || !deviceId) return;
  const uid = currentUser.uid;
  const key = uid + ':' + token;
  if (key === savedPushToken) return;
  savedPushToken = key;
  try {
    await setDoc(doc(db, 'spaces', uid, 'devices', safeDocId(deviceId, 'device')), {
      ownerId: uid,
      token,
      platform: 'android',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    savedPushToken = '';
    console.warn('Push token save failed:', err && err.code);
  }
}

// Call while still signed in: the rules only let the owner delete their device doc.
async function removePushDevice() {
  if (!hasNativePush()) return;
  savedPushToken = '';
  const user = currentUser;
  if (isVerifiedGoogleUser(user)) {
    try {
      const deviceId = safeDocId(window.NativeNotify.getPushDeviceId(), 'device');
      await Promise.race([
        deleteDoc(doc(db, 'spaces', user.uid, 'devices', deviceId)),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    } catch {}
  }
  try { window.NativeNotify.unregisterPush(); } catch {}
}

function consumeNativeOpenList() {
  if (!window.NativeNotify || typeof window.NativeNotify.consumeOpenListId !== 'function') return;
  try {
    const id = window.NativeNotify.consumeOpenListId();
    if (id) openListFromNotification(id);
  } catch {}
}

function maybeAutoPromptAlerts(isUserGesture) {
  if (!isVerifiedGoogleUser(currentUser)) return;
  if (!getNotifyPref()) return;
  if (getNotifyPermission() !== 'default') return;
  if (hasPromptedAlerts()) return;
  if (hasNativeNotify()) {
    markAlertsPrompted();
    requestNotifyPermission().catch(() => {});
    return;
  }
  if (!isUserGesture) return;
  markAlertsPrompted();
  requestNotifyPermission().catch(() => {});
}

function collectListItemMap(list) {
  const map = new Map();
  const secs = list && Array.isArray(list.sections) ? list.sections : [];
  for (let i = 0; i < secs.length; i++) {
    const sec = secs[i];
    const items = sec && Array.isArray(sec.items) ? sec.items : [];
    for (let j = 0; j < items.length; j++) {
      const it = items[j];
      if (!it || !it.name) continue;
      const key = String(sec.id || '') + '::' + String(it.name);
      const norm = String(it.name).trim().toLowerCase();
      map.set(key, { name: String(it.name).trim(), norm, qty: it.qty, unit: it.unit || '' });
    }
  }
  return map;
}

function formatItemNames(names) {
  const list = names.slice(0, 3);
  if (names.length > 3) return list.join(', ') + ' +' + (names.length - 3) + ' more';
  if (list.length === 2) return list[0] + ' and ' + list[1];
  return list.join(', ');
}

function summarizeListChange(prevList, nextList, isAdded) {
  const listName = clampText(nextList && nextList.name, 50, 'Shopping list');
  const nextMap = collectListItemMap(nextList);
  if (isAdded || !prevList) {
    const count = nextMap.size;
    return {
      listName,
      body: count > 0
        ? 'Created with ' + count + ' item' + (count === 1 ? '' : 's')
        : 'Created a new shopping list',
    };
  }

  const prevMap = collectListItemMap(prevList);
  const prevNorms = new Set();
  const nextNorms = new Set();
  prevMap.forEach((v) => prevNorms.add(v.norm));
  nextMap.forEach((v) => nextNorms.add(v.norm));

  const added = [];
  const addedSeen = new Set();
  nextMap.forEach((v) => {
    if (!prevNorms.has(v.norm) && !addedSeen.has(v.norm)) {
      addedSeen.add(v.norm);
      added.push(v.name);
    }
  });

  const removed = [];
  const removedSeen = new Set();
  prevMap.forEach((v) => {
    if (!nextNorms.has(v.norm) && !removedSeen.has(v.norm)) {
      removedSeen.add(v.norm);
      removed.push(v.name);
    }
  });

  const prevDone = new Set(Array.isArray(prevList.done) ? prevList.done : []);
  const nextDone = new Set(Array.isArray(nextList.done) ? nextList.done : []);
  const ticked = [];
  const unticked = [];
  nextDone.forEach((k) => {
    if (!prevDone.has(k) && nextMap.has(k)) ticked.push(nextMap.get(k).name);
  });
  prevDone.forEach((k) => {
    if (!nextDone.has(k) && nextMap.has(k)) unticked.push(nextMap.get(k).name);
  });

  const parts = [];
  if (added.length) parts.push('Added ' + formatItemNames(added));
  if (removed.length) parts.push('Removed ' + formatItemNames(removed));
  if (ticked.length) parts.push('Ticked off ' + formatItemNames(ticked));
  if (!added.length && !removed.length && !ticked.length && unticked.length) {
    parts.push('Unchecked ' + formatItemNames(unticked));
  }
  if (!parts.length) {
    const prevName = String(prevList.name || '').trim();
    const nextName = String(nextList.name || '').trim();
    if (prevName !== nextName) {
      parts.push('Renamed list from “' + prevName + '”');
    } else {
      const prevMeals = Array.isArray(prevList.meals) ? prevList.meals.length : 0;
      const nextMeals = Array.isArray(nextList.meals) ? nextList.meals.length : 0;
      if (nextMeals > prevMeals) parts.push('Added a meal to the list');
      else if (nextMeals < prevMeals) parts.push('Removed a meal from the list');
      else parts.push('Updated items on the list');
    }
  }
  return { listName, body: parts.join(' · ') };
}

function sendChangeNotification(title, body, localId) {
  // Always surface a friendly in-app toast when the app is visible
  if (document.visibilityState === 'visible') {
    notifyToast(title + ': ' + body);
    return;
  }
  if (!getNotifyPref()) return;
  const perm = getNotifyPermission();
  if (perm !== 'granted') return;

  // Same tag as the FCM notification, so the two replace each other.
  const tag = 'aislemate-list-' + safeDocId(listNotifyKey(localId || 'shared'), 'list');
  if (hasNativeNotify()) {
    try { window.NativeNotify.show(title, body, tag, String(localId || '')); } catch {}
    return;
  }

  const options = {
    body,
    tag,
    renotify: true,
    icon: './assets/icon.png',
    badge: './assets/icon.png',
    data: { listId: String(localId || '') },
  };
  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready
        .then((reg) => reg && reg.showNotification ? reg.showNotification(title, options) : null)
        .catch(() => {
          try { new Notification(title, options); } catch {}
        });
    } else if ('Notification' in window) {
      new Notification(title, options);
    }
  } catch {}
}

function openListFromNotification(listId) {
  let id = String(listId || '').trim();
  if (!id) return false;
  if (id.indexOf('k~') === 0) {
    const appStore = getAppStore();
    const match = appStore && Array.isArray(appStore.lists)
      && appStore.lists.find((l) => l && listNotifyKey(l.id) === id);
    if (match) id = match.id;
  }
  if (!isVerifiedGoogleUser(currentUser)) {
    if (id.indexOf('s~') === 0 || !guestMode) {
      pendingOpenListId = id;
      if (id.indexOf('s~') === 0) {
        guestMode = false;
        authGateError = 'Sign in with Google to view someone else’s shared list.';
      }
      updateAuthGate();
      return false;
    }
  }
  const s = getAppStore();
  if (!s || !Array.isArray(s.lists) || !s.lists.some((l) => l && l.id === id)) {
    pendingOpenListId = id;
    return false;
  }
  pendingOpenListId = '';
  if (typeof window.switchList === 'function') {
    try { window.switchList(id); } catch {}
  } else {
    s.activeId = id;
    s.noListSelected = false;
  }
  if (typeof window.showView === 'function') {
    try { window.showView('list'); } catch {}
  }
  return true;
}

function notifyToast(text) {
  if (typeof window.toast === 'function') {
    try { window.toast(text); } catch {}
  }
}

function escHtml(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeDocId(raw, prefix) {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
  if (cleaned) return cleaned;
  return (prefix || 'id') + '-' + Date.now();
}

function isValidInviteCode(code) {
  return typeof code === 'string' && /^[A-Z0-9]{10}$/.test(code);
}

function clampText(val, maxLen, fallback) {
  const s = String(val == null ? '' : val).trim();
  if (!s) return fallback;
  return s.slice(0, maxLen);
}

function getAppStore() {
  try {
    if (typeof store !== 'undefined' && store && typeof store === 'object') return store;
  } catch {}
  return null;
}

// Convert JS value into a pure Firestore-safe native structure (strips undefined, _* keys, non-finite numbers, and wraps nested arrays)
function sanitizeForFirestore(value, depth, insideArray) {
  const level = depth || 0;
  if (level > 14) return null;
  if (value === null || value === undefined) return null;
  const t = typeof value;
  if (t === 'boolean' || t === 'string') return value;
  if (t === 'number') return Number.isFinite(value) ? value : 0;
  if (Array.isArray(value)) {
    const out = [];
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol') continue;
      out.push(sanitizeForFirestore(item, level + 1, true));
    }
    return insideArray ? { __amArr: out } : out;
  }
  if (value instanceof Set) {
    return sanitizeForFirestore(Array.from(value), level + 1, Boolean(insideArray));
  }
  if (t === 'object') {
    const out = {};
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!k || k.charAt(0) === '_') {
        // Preserve our own nested-array wrapper when already encoded
        if (k !== '__amArr') continue;
      }
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      // Remove stale keys from old firebase-sync.js
      if (k === 'cloudId' || k === 'uid') continue;
      const v = value[k];
      if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
      out[k] = sanitizeForFirestore(v, level + 1, false);
    }
    return out;
  }
  return null;
}

// Reverse nested-array wrappers when loading documents back from Firestore into local app state
function restoreFromFirestore(value, depth) {
  const level = depth || 0;
  if (level > 16 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => restoreFromFirestore(item, level + 1));
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length === 1 && keys[0] === '__amArr' && Array.isArray(value.__amArr)) {
      return restoreFromFirestore(value.__amArr, level + 1);
    }
    const out = {};
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = restoreFromFirestore(value[k], level + 1);
    }
    return out;
  }
  return value;
}

function canonicalStringify(value) {
  if (value === null || value === undefined) return 'null';
  const t = typeof value;
  if (t === 'boolean' || t === 'string') return JSON.stringify(value);
  if (t === 'number') return Number.isFinite(value) ? JSON.stringify(value) : '0';
  if (Array.isArray(value)) {
    let out = '[';
    for (let i = 0; i < value.length; i++) {
      if (i > 0) out += ',';
      out += canonicalStringify(value[i]);
    }
    return out + ']';
  }
  if (t === 'object') {
    const keys = Object.keys(value).sort();
    let out = '{';
    let first = true;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = value[k];
      if (v === undefined) continue;
      if (!first) out += ',';
      first = false;
      out += JSON.stringify(k) + ':' + canonicalStringify(v);
    }
    return out + '}';
  }
  return 'null';
}

function stableJson(obj) {
  return canonicalStringify(sanitizeForFirestore(obj, 0, false));
}

function formatRelativeSync(ts) {
  const n = Number(ts) || 0;
  if (!n) return '';
  const diff = Math.max(0, Date.now() - n);
  if (diff < 45000) return 'Just now';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return mins + (mins === 1 ? ' min ago' : ' mins ago');
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs + (hrs === 1 ? ' hr ago' : ' hrs ago');
  try {
    return new Date(n).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

function formatJoinedDate(ts) {
  try {
    let d = null;
    if (ts && typeof ts.toDate === 'function') d = ts.toDate();
    else if (ts && typeof ts.seconds === 'number') d = new Date(ts.seconds * 1000);
    else if (typeof ts === 'number' && ts > 0) d = new Date(ts);
    if (!d || Number.isNaN(d.getTime())) return '';
    return 'Joined ' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

function confirmAction(title, message, confirmLabel, onConfirm, isDanger) {
  if (typeof window._amConfirm === 'function') {
    window._amConfirm(title, message, confirmLabel, onConfirm, Boolean(isDanger));
    return;
  }
  let dlg = document.getElementById('amSyncConfirmDialog');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'amSyncConfirmDialog';
    document.body.appendChild(dlg);
  }
  dlg.innerHTML = ''
    + '<h3 style="margin:0 0 .45rem;font-size:1.1rem">' + escHtml(title) + '</h3>'
    + '<p style="margin:0 0 1rem;font-size:.9rem;color:var(--muted);line-height:1.45">' + escHtml(message) + '</p>'
    + '<div style="display:flex;gap:.55rem;justify-content:flex-end;flex-wrap:wrap">'
    + '  <button type="button" class="list-btn" id="amSyncConfirmCancel" style="min-height:44px">Cancel</button>'
    + '  <button type="button" class="' + (isDanger ? 'list-btn danger' : 'add-btn primary') + '" id="amSyncConfirmOk" style="min-height:44px">' + escHtml(confirmLabel) + '</button>'
    + '</div>';
  const cancelBtn = dlg.querySelector('#amSyncConfirmCancel');
  const okBtn = dlg.querySelector('#amSyncConfirmOk');
  if (cancelBtn) cancelBtn.onclick = () => dlg.close();
  if (okBtn) okBtn.onclick = () => { dlg.close(); onConfirm(); };
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.open = true;
}

function stripForeignListsFromStore() {
  const s = getAppStore();
  if (!s || !Array.isArray(s.lists)) return;
  const before = s.lists.length;
  s.lists = s.lists.filter((l) => !l || String(l.id || '').indexOf('s~') !== 0);
  if (s.lists.length !== before) {
    if (s.activeId && String(s.activeId).indexOf('s~') === 0) {
      s.activeId = s.lists[0] ? s.lists[0].id : '';
      s.noListSelected = s.lists.length === 0;
    }
  }
}

function clearSeenListsForOwner(ownerUid) {
  const prefix = 's~' + ownerUid + '~';
  Array.from(seenLists.keys()).forEach((k) => {
    if (String(k).indexOf(prefix) === 0) seenLists.delete(k);
  });
}

function resetLocalAccountData() {
  const s = getAppStore();
  if (s) {
    s.lists = [];
    s.activeId = '';
    s.noListSelected = true;
    s.customRecipes = [];
    s.customStores = [];
    s.customTemplates = [];
    s.favourites = [];
    s.dietaryRequirements = [];
    s.bookmarkedRecipes = [];
    s.history = [];
    s.trips = [];
    for (let i = 0; i < OBJECT_CUSTOM_KEYS.length; i++) {
      const k = OBJECT_CUSTOM_KEYS[i];
      if (k === 'preferences') {
        s[k] = { ingredients: {}, cuisines: {}, methods: {} };
      } else {
        s[k] = {};
      }
    }
  }
  try { localStorage.removeItem(STORE_KEY); } catch {}
}

function parseListLocation(localId, uid) {
  const s = String(localId || '');
  if (s.indexOf('s~') === 0) {
    const parts = s.split('~');
    if (parts.length >= 3 && parts[1]) {
      return {
        foreign: true,
        owner: parts[1],
        listId: safeDocId(parts.slice(2).join('~'), 'list'),
      };
    }
  }
  return {
    foreign: false,
    owner: uid,
    listId: safeDocId(s, 'list'),
  };
}

function getDisplayName(user) {
  if (!user) return 'Member';
  const raw = user.displayName || (user.email ? user.email.split('@')[0] : 'Member');
  return clampText(raw, 60, 'Member');
}

function isVerifiedGoogleUser(user) {
  return Boolean(user && !user.isAnonymous && user.emailVerified);
}

function isSignedIn() {
  return isVerifiedGoogleUser(currentUser);
}

function isGuestMode() {
  return Boolean(guestMode && !isVerifiedGoogleUser(currentUser));
}

function canSaveAndShare() {
  return isVerifiedGoogleUser(currentUser);
}

function persistLocalStoreOnly() {
  const s = getAppStore();
  if (!s) return;
  try {
    const serialized = JSON.stringify(s, (k, v) => (k && k.charAt(0) === '_' ? undefined : v));
    localStorage.setItem(STORE_KEY, serialized);
  } catch (err) {
    console.warn('Could not persist local store:', err);
  }
}

function redrawApp() {
  persistLocalStoreOnly();
  const fns = [
    'updateHeader',
    'refreshCurrent',
    'renderFullList',
    'renderListsManager',
    'renderListChooser',
    'updateMealSelectionIndicators',
  ];
  for (let i = 0; i < fns.length; i++) {
    const fn = window[fns[i]];
    if (typeof fn === 'function') {
      try { fn(); } catch {}
    }
  }
  renderCard();
  syncHeaderBtn();
  window.dispatchEvent(new CustomEvent('aislemate-cloud-state-changed', { detail: getState() }));
}

function collectLocalSettings() {
  const s = getAppStore() || {};
  const settings = {};
  for (let i = 0; i < OBJECT_CUSTOM_KEYS.length; i++) {
    const k = OBJECT_CUSTOM_KEYS[i];
    if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) {
      settings[k] = sanitizeForFirestore(s[k]);
    }
  }
  for (let i = 0; i < ARRAY_CUSTOM_KEYS.length; i++) {
    const k = ARRAY_CUSTOM_KEYS[i];
    if (Array.isArray(s[k])) {
      settings[k] = sanitizeForFirestore(s[k]);
    }
  }
  for (let i = 0; i < SCALAR_CUSTOM_KEYS.length; i++) {
    const k = SCALAR_CUSTOM_KEYS[i];
    if (s[k] !== undefined) {
      settings[k] = sanitizeForFirestore(s[k]);
    }
  }
  if (Array.isArray(s.history)) {
    settings.history = sanitizeForFirestore(s.history.slice(-150));
  }
  if (Array.isArray(s.trips)) {
    settings.trips = sanitizeForFirestore(s.trips.slice(-100));
  }
  settings.leftOwners = sanitizeForFirestore(
    cfg.leftOwners && typeof cfg.leftOwners === 'object' ? cfg.leftOwners : {}
  );
  settings.uiPrefs = {
    shopId: String(localStorage.getItem(SHOP_KEY) || 'tesco'),
    voiceOn: localStorage.getItem(VOICE_ON_KEY) === '1',
    voiceUri: String(localStorage.getItem(VOICE_URI_KEY) || ''),
    hideAisles: localStorage.getItem(HIDE_AISLES_KEY) === '1',
  };
  return settings;
}

function unionByKey(localArr, remoteArr, keyFn) {
  const out = [];
  const seen = new Set();
  const r = Array.isArray(remoteArr) ? remoteArr : [];
  const l = Array.isArray(localArr) ? localArr : [];
  for (let i = 0; i < r.length; i++) {
    const k = keyFn(r[i]);
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push(r[i]);
    }
  }
  for (let i = 0; i < l.length; i++) {
    const k = keyFn(l[i]);
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push(l[i]);
    }
  }
  return out;
}

function applyRemoteSettings(rawRemoteSettings, remoteJoinedOwners, isInitialMerge) {
  const s = getAppStore();
  if (!s || !rawRemoteSettings || typeof rawRemoteSettings !== 'object') return false;
  const remoteSettings = restoreFromFirestore(rawRemoteSettings);
  let changed = false;

  for (let i = 0; i < OBJECT_CUSTOM_KEYS.length; i++) {
    const k = OBJECT_CUSTOM_KEYS[i];
    if (remoteSettings[k] && typeof remoteSettings[k] === 'object' && !Array.isArray(remoteSettings[k])) {
      if (isInitialMerge && s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) {
        s[k] = Object.assign({}, s[k], remoteSettings[k]);
      } else {
        s[k] = JSON.parse(JSON.stringify(remoteSettings[k]));
      }
      changed = true;
    }
  }

  for (let i = 0; i < ARRAY_CUSTOM_KEYS.length; i++) {
    const k = ARRAY_CUSTOM_KEYS[i];
    if (Array.isArray(remoteSettings[k])) {
      if (isInitialMerge) {
        if (k === 'customStores' || k === 'customTemplates') {
          s[k] = unionByKey(s[k], remoteSettings[k], (x) => (x && x.id ? String(x.id) : ''));
        } else {
          s[k] = unionByKey(s[k], remoteSettings[k], (x) => (typeof x === 'string' ? x : JSON.stringify(x)));
        }
      } else {
        s[k] = JSON.parse(JSON.stringify(remoteSettings[k]));
      }
      changed = true;
    }
  }

  if (Array.isArray(remoteSettings.history)) {
    s.history = isInitialMerge
      ? unionByKey(s.history, remoteSettings.history, (x) => JSON.stringify(x)).slice(-150)
      : JSON.parse(JSON.stringify(remoteSettings.history));
    changed = true;
  }
  if (Array.isArray(remoteSettings.trips)) {
    s.trips = isInitialMerge
      ? unionByKey(s.trips, remoteSettings.trips, (x) => JSON.stringify(x)).slice(-100)
      : JSON.parse(JSON.stringify(remoteSettings.trips));
    changed = true;
  }

  for (let i = 0; i < SCALAR_CUSTOM_KEYS.length; i++) {
    const k = SCALAR_CUSTOM_KEYS[i];
    if (remoteSettings[k] !== undefined) {
      if (k === 'activeId') {
        const exists = Array.isArray(s.lists) && s.lists.some((l) => l && l.id === remoteSettings[k]);
        if (exists) {
          s[k] = remoteSettings[k];
          changed = true;
        }
      } else if (k === 'noListSelected') {
        if (!(isInitialMerge && Array.isArray(s.lists) && s.lists.length > 0 && !remoteSettings[k])) {
          s[k] = Boolean(remoteSettings[k]);
          changed = true;
        }
      } else {
        s[k] = remoteSettings[k];
        changed = true;
      }
    }
  }

  if (remoteSettings.uiPrefs && typeof remoteSettings.uiPrefs === 'object') {
    const p = remoteSettings.uiPrefs;
    try {
      if (typeof p.shopId === 'string' && p.shopId) localStorage.setItem(SHOP_KEY, p.shopId);
      if (typeof p.voiceOn === 'boolean') localStorage.setItem(VOICE_ON_KEY, p.voiceOn ? '1' : '0');
      if (typeof p.voiceUri === 'string') localStorage.setItem(VOICE_URI_KEY, p.voiceUri);
      if (typeof p.hideAisles === 'boolean') localStorage.setItem(HIDE_AISLES_KEY, p.hideAisles ? '1' : '0');
    } catch {}
    changed = true;
  }

  if (remoteSettings.leftOwners && typeof remoteSettings.leftOwners === 'object' && !Array.isArray(remoteSettings.leftOwners)) {
    const cleanLeft = {};
    const lKeys = Object.keys(remoteSettings.leftOwners).slice(0, 50);
    for (let i = 0; i < lKeys.length; i++) {
      const k = lKeys[i];
      const v = remoteSettings.leftOwners[k];
      if (k && typeof v === 'string' && v) cleanLeft[k] = v.slice(0, 32);
    }
    const nextLeft = isInitialMerge
      ? Object.assign({}, cfg.leftOwners || {}, cleanLeft)
      : cleanLeft;
    if (canonicalStringify(nextLeft) !== canonicalStringify(cfg.leftOwners || {})) {
      cfg.leftOwners = nextLeft;
      saveCfg();
      changed = true;
    }
  }

  if (Array.isArray(remoteJoinedOwners)) {
    const cleanRemote = remoteJoinedOwners.filter((x) => typeof x === 'string' && x.length > 0).slice(0, 20);
    const nextOwners = isInitialMerge
      ? unionByKey(cfg.joinedOwners, cleanRemote, (x) => String(x || '')).slice(0, 20)
      : unionByKey([], cleanRemote, (x) => String(x || '')).slice(0, 20);
    if (JSON.stringify(nextOwners) !== JSON.stringify(cfg.joinedOwners)) {
      const removedOwners = cfg.joinedOwners.filter((o) => nextOwners.indexOf(o) === -1);
      cfg.joinedOwners = nextOwners;
      for (let i = 0; i < removedOwners.length; i++) {
        const goneUid = removedOwners[i];
        const unsub = joinedUnsubs.get(goneUid);
        if (unsub) {
          try { unsub(); } catch {}
          joinedUnsubs.delete(goneUid);
        }
        initializedListSpaces.delete(goneUid);
        clearSeenListsForOwner(goneUid);
        if (cfg.ownerNames && cfg.ownerNames[goneUid] && !cachedMembers.some((m) => m && m.memberId === goneUid)) {
          delete cfg.ownerNames[goneUid];
        }
        if (Array.isArray(s.lists)) {
          s.lists = s.lists.filter((l) => !l || String(l.id || '').indexOf('s~' + goneUid + '~') !== 0);
          if (s.activeId && String(s.activeId).indexOf('s~' + goneUid + '~') === 0) {
            s.activeId = s.lists[0] ? s.lists[0].id : '';
            s.noListSelected = s.lists.length === 0;
          }
        }
      }
      saveCfg();
      changed = true;
    }
  }

  return changed;
}

function getNormalizedRecipeId(recipe) {
  if (!recipe) return 'cr-' + Date.now();
  return safeDocId(recipe.id || ('cr-' + (recipe.name || 'recipe')), 'cr');
}

function stopAllListeners() {
  if (unsubOwnLists) { try { unsubOwnLists(); } catch {} unsubOwnLists = null; }
  if (unsubOwnRecipes) { try { unsubOwnRecipes(); } catch {} unsubOwnRecipes = null; }
  if (unsubOwnSettings) { try { unsubOwnSettings(); } catch {} unsubOwnSettings = null; }
  if (unsubOwnMembers) { try { unsubOwnMembers(); } catch {} unsubOwnMembers = null; }
  joinedUnsubs.forEach((fn) => { try { fn(); } catch {} });
  joinedUnsubs.clear();
  cachedMembers = [];
  membersListenerInitialized = false;
  initializedListSpaces.clear();
  listenerRetryTimers.forEach((t) => clearTimeout(t));
  listenerRetryTimers.clear();
  listenerRetryAttempts.clear();
  if (initialSyncRetryTimer) { clearTimeout(initialSyncRetryTimer); initialSyncRetryTimer = null; }
  lastSuccessfulSyncAt = 0;
}

function clearSyncTracking() {
  seenLists.clear();
  seenRecipes.clear();
  seenSettingsFingerprint = '';
  initialSyncDoneForUid = null;
  initialLoadSucceeded = false;
  initialSyncFailedForUid = null;
  if (typeof invalidateOwnCommunityShareCache === 'function') invalidateOwnCommunityShareCache();
}

function setStatus(status, errText) {
  syncStatus = status;
  syncErrorText = errText || '';
  renderCard();
  syncHeaderBtn();
}

function listenersAttached() {
  return Boolean(unsubOwnLists && unsubOwnMembers);
}
function scheduleListenerRetry(key, attachFn) {
  if (listenerRetryTimers.has(key)) return;
  const attempt = (listenerRetryAttempts.get(key) || 0) + 1;
  listenerRetryAttempts.set(key, attempt);
  const delays = [5000, 15000, 60000];
  const delay = delays[Math.min(attempt - 1, delays.length - 1)];
  const timer = setTimeout(() => {
    listenerRetryTimers.delete(key);
    if (isVerifiedGoogleUser(currentUser)) {
      try { attachFn(); } catch {}
    }
  }, delay);
  listenerRetryTimers.set(key, timer);
}
function clearListenerRetry(key) {
  const t = listenerRetryTimers.get(key);
  if (t) clearTimeout(t);
  listenerRetryTimers.delete(key);
  listenerRetryAttempts.delete(key);
}
function scheduleInitialSyncRetry(user) {
  if (initialSyncRetryTimer) return;
  const delays = [5000, 15000, 60000];
  const delay = delays[Math.min(initialSyncRetryAttempt, delays.length - 1)];
  initialSyncRetryAttempt += 1;
  initialSyncRetryTimer = setTimeout(() => {
    initialSyncRetryTimer = null;
    if (isVerifiedGoogleUser(currentUser) && currentUser.uid === user.uid
        && initialSyncDoneForUid !== user.uid) {
      performInitialSync(currentUser).catch(() => {});
    }
  }, delay);
}
function attachAllListeners(uid) {
  attachSpaceListsListener(uid);
  attachOwnRecipesListener(uid);
  attachOwnSettingsListener(uid);
  attachOwnMembersListener(uid);
  (cfg.joinedOwners || []).forEach((ownerUid) => {
    if (ownerUid && ownerUid !== uid) attachSpaceListsListener(ownerUid);
  });
}

function schedulePush(delayMs) {
  if (!isVerifiedGoogleUser(currentUser) || applyingRemote) return;
  // Partial initial-sync failure must not permanently block pushes:
  // if listeners attached, pushing is safe and desirable.
  if (!initialLoadSucceeded && !listenersAttached()) return;
  if (initialSyncDoneForUid && initialSyncDoneForUid !== currentUser.uid) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushChanges().catch(() => {});
  }, typeof delayMs === 'number' ? delayMs : PUSH_DEBOUNCE_MS);
}

async function pushChanges() {
  if (!isVerifiedGoogleUser(currentUser) || applyingRemote) return;
  if (!initialLoadSucceeded && !listenersAttached()) return;
  if (initialSyncDoneForUid && initialSyncDoneForUid !== currentUser.uid) return;
  if (pushInFlight) {
    pushQueued = true;
    return pushInFlightPromise;
  }
  const s = getAppStore();
  if (!s) return;

  pushInFlight = true;
  const uid = currentUser.uid;
  let wroteAnything = false;
  let oversizedError = '';

  const runPromise = (async () => {
  try {
    const pendingOps = [];
    const MAX_BATCH_OPS = 400;
    const MAX_BATCH_BYTES = 4 * 1024 * 1024;
    const flushBatchOps = async () => {
      if (!pendingOps.length) return;
      let cursor = 0;
      while (cursor < pendingOps.length) {
        const chunk = [];
        let chunkBytes = 0;
        while (cursor < pendingOps.length && chunk.length < MAX_BATCH_OPS) {
          const op = pendingOps[cursor];
          const opBytes = op.approxBytes || 1024;
          if (chunk.length > 0 && (chunkBytes + opBytes) > MAX_BATCH_BYTES) break;
          chunk.push(op);
          chunkBytes += opBytes;
          cursor++;
        }
        const batch = writeBatch(db);
        for (let k = 0; k < chunk.length; k++) {
          const op = chunk[k];
          if (op.type === 'delete') batch.delete(op.ref);
          else batch.set(op.ref, op.data);
        }
        try {
          await batch.commit();
          for (let k = 0; k < chunk.length; k++) {
            if (typeof chunk[k].onCommit === 'function') chunk[k].onCommit();
          }
          wroteAnything = true;
        } catch (err) {
          for (let k = 0; k < chunk.length; k++) {
            if (typeof chunk[k].rollback === 'function') chunk[k].rollback();
          }
          const firstOp = chunk[0] || {};
          throw handleFirestoreError(err, firstOp.opType || OperationType.WRITE, firstOp.path || ('spaces/' + uid));
        }
      }
      pendingOps.length = 0;
    };

    // 1. Sync shopping lists (own + joined household lists)
    const presentListIds = new Set();
    const lists = Array.isArray(s.lists) ? s.lists : [];
    for (let i = 0; i < lists.length; i++) {
      const l = lists[i];
      if (!l || !l.id) continue;
      const loc = parseListLocation(l.id, uid);
      presentListIds.add(l.id);
      let payloadObj = Object.assign({}, l, { id: loc.listId });
      if (Array.isArray(payloadObj.changeLog) && window.ShoppingCore?.normalizeChangeLog) {
        payloadObj.changeLog = window.ShoppingCore.normalizeChangeLog(payloadObj.changeLog, 50);
      }
      let cleanPayload = sanitizeForFirestore(payloadObj);
      let fp = canonicalStringify(cleanPayload);
      if (seenLists.get(l.id) === fp) continue;
      // Trim oldest changeLog entries first (halve repeatedly) before giving up on size
      while (fp.length > MAX_DOC_BYTES && Array.isArray(cleanPayload.changeLog) && cleanPayload.changeLog.length > 0) {
        const nextLen = Math.floor(cleanPayload.changeLog.length / 2);
        cleanPayload = Object.assign({}, cleanPayload, {
          changeLog: nextLen > 0 ? cleanPayload.changeLog.slice(0, nextLen) : [],
        });
        fp = canonicalStringify(cleanPayload);
        l.changeLog = cleanPayload.changeLog.slice();
      }
      if (fp.length > MAX_DOC_BYTES) {
        oversizedError = '“' + clampText(l.name, 40, 'A list') + '” is too large to sync. Remove old items and try again.';
        setStatus('error', oversizedError);
        continue;
      }

      const prevFp = seenLists.get(l.id);
      const localId = l.id;
      seenLists.set(localId, fp);
      pendingOps.push({
        type: 'set',
        ref: doc(db, 'spaces', loc.owner, 'lists', loc.listId),
        data: {
          ownerId: loc.owner,
          listId: loc.listId,
          name: clampText(l.name, 80, 'Shopping list'),
          payload: cleanPayload,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        },
        approxBytes: fp.length,
        opType: OperationType.WRITE,
        path: 'spaces/' + loc.owner + '/lists/' + loc.listId,
        rollback: () => {
          if (prevFp !== undefined) seenLists.set(localId, prevFp);
          else seenLists.delete(localId);
        },
      });
    }

    // Only delete owner's own deleted lists from Firestore
    const existingListIds = Array.from(seenLists.keys());
    for (let i = 0; i < existingListIds.length; i++) {
      const localId = existingListIds[i];
      if (presentListIds.has(localId)) continue;
      if (localId.indexOf('s~') === 0) {
        seenLists.delete(localId);
        continue;
      }
      const loc = parseListLocation(localId, uid);
      const prevFp = seenLists.get(localId);
      pendingOps.push({
        type: 'delete',
        ref: doc(db, 'spaces', loc.owner, 'lists', loc.listId),
        approxBytes: 256,
        opType: OperationType.DELETE,
        path: 'spaces/' + loc.owner + '/lists/' + loc.listId,
        onCommit: () => { seenLists.delete(localId); },
        rollback: () => {
          if (prevFp !== undefined) seenLists.set(localId, prevFp);
        },
      });
    }

    // 2. Sync custom recipes (one doc per recipe, owner-private)
    const presentRecipeIds = new Set();
    const recipes = Array.isArray(s.customRecipes) ? s.customRecipes : [];
    for (let i = 0; i < recipes.length; i++) {
      const r = recipes[i];
      if (!r || !r.name) continue;
      const rid = getNormalizedRecipeId(r);
      if (r.id !== rid) r.id = rid;
      presentRecipeIds.add(rid);
      const cleanRecipe = sanitizeForFirestore(Object.assign({}, r, { id: rid }));
      const fp = canonicalStringify(cleanRecipe);
      if (seenRecipes.get(rid) === fp) continue;
      if (fp.length > MAX_DOC_BYTES) {
        oversizedError = 'Custom recipe “' + clampText(r.name, 40, 'Recipe') + '” is too large to sync.';
        setStatus('error', oversizedError);
        continue;
      }

      const prevFp = seenRecipes.get(rid);
      seenRecipes.set(rid, fp);
      pendingOps.push({
        type: 'set',
        ref: doc(db, 'spaces', uid, 'customRecipes', rid),
        data: {
          ownerId: uid,
          recipeId: rid,
          name: clampText(r.name, 160, 'Custom recipe'),
          payload: cleanRecipe,
          updatedAt: serverTimestamp(),
        },
        approxBytes: fp.length,
        opType: OperationType.WRITE,
        path: 'spaces/' + uid + '/customRecipes/' + rid,
        rollback: () => {
          if (prevFp !== undefined) seenRecipes.set(rid, prevFp);
          else seenRecipes.delete(rid);
        },
      });
    }

    const existingRecipeIds = Array.from(seenRecipes.keys());
    for (let i = 0; i < existingRecipeIds.length; i++) {
      const rid = existingRecipeIds[i];
      if (presentRecipeIds.has(rid)) continue;
      const prevFp = seenRecipes.get(rid);
      pendingOps.push({
        type: 'delete',
        ref: doc(db, 'spaces', uid, 'customRecipes', rid),
        approxBytes: 256,
        opType: OperationType.DELETE,
        path: 'spaces/' + uid + '/customRecipes/' + rid,
        onCommit: () => { seenRecipes.delete(rid); },
        rollback: () => {
          if (prevFp !== undefined) seenRecipes.set(rid, prevFp);
        },
      });
    }

    // 3. Sync profile settings (all customisations + joined household owner UIDs)
    const settingsPayload = collectLocalSettings();
    const joinedOwners = Array.isArray(cfg.joinedOwners) ? cfg.joinedOwners.slice(0, 20) : [];
    const settingsDoc = {
      settings: settingsPayload,
      joinedOwners,
    };
    const settingsFp = canonicalStringify(settingsDoc);
    if (seenSettingsFingerprint !== settingsFp) {
      if (settingsFp.length > MAX_DOC_BYTES) {
        oversizedError = 'Your saved preferences are too large to sync. Clear old history items and try again.';
        setStatus('error', oversizedError);
      } else {
        const prevSettingsFp = seenSettingsFingerprint;
        seenSettingsFingerprint = settingsFp;
        pendingOps.push({
          type: 'set',
          ref: doc(db, 'spaces', uid, 'profile', 'settings'),
          data: {
            ownerId: uid,
            settings: settingsPayload,
            joinedOwners,
            updatedAt: serverTimestamp(),
          },
          approxBytes: settingsFp.length,
          opType: OperationType.WRITE,
          path: 'spaces/' + uid + '/profile/settings',
          rollback: () => { seenSettingsFingerprint = prevSettingsFp; },
        });
      }
    }

    await flushBatchOps();

    if (wroteAnything || !cfg.lastSyncAt) {
      cfg.lastSyncAt = Date.now();
      cfg.ownerUid = uid;
      saveCfg();
    }
    if (oversizedError) setStatus('error', oversizedError);
    else { lastSuccessfulSyncAt = Date.now(); setStatus('synced', ''); }
  } catch (err) {
    const isOffline = String(err && err.message).indexOf('offline') !== -1 || !navigator.onLine;
    setStatus(isOffline ? 'offline' : 'error', isOffline ? 'Offline — changes are saved on this device and will sync automatically.' : 'Sync couldn’t finish right now. Tap Retry sync or wait for the next save.');
  } finally {
    pushInFlight = false;
    pushInFlightPromise = null;
    if (pushQueued) {
      pushQueued = false;
      schedulePush(600);
    }
  }
  })();
  pushInFlightPromise = runPromise;
  return runPromise;
}

function attachSpaceListsListener(ownerUid) {
  if (!isVerifiedGoogleUser(currentUser) || !ownerUid) return;
  const uid = currentUser.uid;
  const isMine = ownerUid === uid;
  if (isMine && unsubOwnLists) return;
  if (!isMine && joinedUnsubs.has(ownerUid)) return;

  const path = 'spaces/' + ownerUid + '/lists';
  const q = query(collection(db, 'spaces', ownerUid, 'lists'), limit(100));
  const unsub = onSnapshot(q, (snapshot) => {
    const s = getAppStore();
    if (!s) return;
    const isInitialSnap = !initializedListSpaces.has(ownerUid);
    let changed = false;
    let needsCorrectionPush = false;
    const pendingAlerts = [];
    applyingRemote = true;
    window._amApplyingRemote = true;
    try {
      snapshot.docChanges().forEach((change) => {
        if (change.doc.metadata.hasPendingWrites) return;
        const localId = isMine ? change.doc.id : ('s~' + ownerUid + '~' + change.doc.id);
        const idx = s.lists.findIndex((l) => l && l.id === localId);
        const prevList = idx >= 0 ? s.lists[idx] : null;
        if (change.type === 'removed') {
          seenLists.delete(localId);
          if (idx >= 0) {
            const removedName = prevList && prevList.name ? prevList.name : 'Shared list';
            s.lists.splice(idx, 1);
            if (s.activeId === localId) {
              s.activeId = s.lists[0] ? s.lists[0].id : '';
              s.noListSelected = s.lists.length === 0;
            }
            changed = true;
            if (!isInitialSnap && !isMine) {
              pendingAlerts.push({
                title: getOwnerDisplayName(ownerUid) + ' removed a list',
                body: '“' + clampText(removedName, 60, 'Shared list') + '” was removed.',
                localId,
              });
            }
          }
          return;
        }
        const data = change.doc.data();
        if (!data || !data.payload || typeof data.payload !== 'object') return;
        const fp = stableJson(data.payload);
        if (seenLists.get(localId) === fp) return;
        seenLists.set(localId, fp);
        const nextList = Object.assign({}, restoreFromFirestore(JSON.parse(JSON.stringify(data.payload))), { id: localId });
        if (!Array.isArray(nextList.sections)) nextList.sections = [];
        if (!Array.isArray(nextList.done)) nextList.done = [];
        if (!Array.isArray(nextList.meals)) nextList.meals = [];
        if (prevList && window.ShoppingCore?.reconcileQtyIncreaseUnticks) {
          if (window.ShoppingCore.reconcileQtyIncreaseUnticks(prevList, nextList).length) needsCorrectionPush = true;
        }
        const localLog = prevList && Array.isArray(prevList.changeLog) ? prevList.changeLog : [];
        const remoteLog = Array.isArray(nextList.changeLog) ? nextList.changeLog : [];
        let mergedLog = window.ShoppingCore?.mergeChangeLogs
          ? window.ShoppingCore.mergeChangeLogs(localLog, remoteLog, 100)
          : remoteLog.concat(localLog).slice(0, 100);
        if (!isInitialSnap && data.updatedBy && data.updatedBy !== uid && remoteLog.length === 0) {
          const actorName = getOwnerDisplayName(data.updatedBy);
          const summary = summarizeListChange(prevList, nextList, change.type === 'added' && idx < 0);
          const synEntry = {
            id: 'syn-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
            type: 'edit',
            text: summary.body || ('Updated ' + summary.listName),
            actor: actorName,
            at: Date.now(),
          };
          mergedLog = window.ShoppingCore?.mergeChangeLogs
            ? window.ShoppingCore.mergeChangeLogs([synEntry], mergedLog, 100)
            : [synEntry, ...mergedLog].slice(0, 100);
          needsCorrectionPush = true;
        }
        nextList.changeLog = mergedLog;
        if (idx >= 0) {
          s.lists[idx] = nextList;
        } else {
          s.lists.push(nextList);
          if (!s.activeId || s.noListSelected) {
            s.activeId = localId;
            s.noListSelected = false;
          }
        }
        changed = true;

        // Queue alert only for remote edits made by someone else after initial load
        if (!isInitialSnap && data.updatedBy && data.updatedBy !== uid) {
          const actorName = getOwnerDisplayName(data.updatedBy);
          const summary = summarizeListChange(prevList, nextList, change.type === 'added' && idx < 0);
          pendingAlerts.push({
            title: actorName + ' updated ' + summary.listName,
            body: summary.body,
            localId,
          });
        }
      });
      initializedListSpaces.add(ownerUid);
      clearListenerRetry('lists:' + ownerUid);
      lastSuccessfulSyncAt = Date.now();
      if (changed) {
        cfg.lastSyncAt = Date.now();
        saveCfg();
        if (typeof window._amResyncAllChangeLogBaselines === 'function') window._amResyncAllChangeLogBaselines();
        redrawApp();
      }
      if (pendingOpenListId) {
        openListFromNotification(pendingOpenListId);
      }
    } finally {
      applyingRemote = false;
      window._amApplyingRemote = false;
    }
    if (needsCorrectionPush) schedulePush(600);
    for (let i = 0; i < pendingAlerts.length; i++) {
      const a = pendingAlerts[i];
      sendChangeNotification(a.title, a.body, a.localId);
    }
  }, (error) => {
    const isPermDenied = error && error.code === 'permission-denied';
    if (!isPermDenied || isMine) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    initializedListSpaces.delete(ownerUid);
    if (isMine) {
      unsubOwnLists = null;
      if (!isPermDenied) {
        setStatus(navigator.onLine ? 'error' : 'offline', 'Sync paused — retrying automatically.');
        scheduleListenerRetry('lists:' + ownerUid, () => attachSpaceListsListener(ownerUid));
      }
      return;
    }
    if (!isPermDenied) {
      // Transient error — re-attach with backoff, do not revoke access
      joinedUnsubs.delete(ownerUid);
      setStatus(navigator.onLine ? 'error' : 'offline', 'Sync paused — retrying automatically.');
      scheduleListenerRetry('lists:' + ownerUid, () => attachSpaceListsListener(ownerUid));
      return;
    }
    // Access revoked by owner — detach cleanly, mark as removed so reloads don't re-subscribe, and clear their lists locally
    const formerName = getOwnerDisplayName(ownerUid);
    const memberRec = cachedMembers.find((m) => m && m.memberId === ownerUid);
    if (!cfg.leftOwners || typeof cfg.leftOwners !== 'object') cfg.leftOwners = {};
    cfg.leftOwners[ownerUid] = (memberRec && memberRec.code) ? memberRec.code : 'revoked';
    joinedUnsubs.delete(ownerUid);
    clearSeenListsForOwner(ownerUid);
    cfg.joinedOwners = cfg.joinedOwners.filter((o) => o !== ownerUid);
    if (cfg.ownerNames && cfg.ownerNames[ownerUid] && !memberRec) delete cfg.ownerNames[ownerUid];
    saveCfg();
    const s = getAppStore();
    if (s) {
      applyingRemote = true;
      try {
        s.lists = s.lists.filter((l) => !l || String(l.id).indexOf('s~' + ownerUid + '~') !== 0);
        if (s.activeId && String(s.activeId).indexOf('s~' + ownerUid + '~') === 0) {
          s.activeId = s.lists[0] ? s.lists[0].id : '';
          s.noListSelected = s.lists.length === 0;
        }
        redrawApp();
      } finally {
        applyingRemote = false;
      }
    }
    notifyToast('Disconnected from ' + formerName + '’s shared lists.');
    schedulePush(400);
  });

  if (isMine) {
    unsubOwnLists = unsub;
  } else {
    joinedUnsubs.set(ownerUid, unsub);
  }
}

function attachOwnRecipesListener(uid) {
  if (unsubOwnRecipes) return;
  const path = 'spaces/' + uid + '/customRecipes';
  const q = query(collection(db, 'spaces', uid, 'customRecipes'), limit(100));
  unsubOwnRecipes = onSnapshot(q, (snapshot) => {
    const s = getAppStore();
    if (!s) return;
    if (!Array.isArray(s.customRecipes)) s.customRecipes = [];
    let changed = false;
    applyingRemote = true;
    try {
      snapshot.docChanges().forEach((change) => {
        if (change.doc.metadata.hasPendingWrites) return;
        const rid = change.doc.id;
        const idx = s.customRecipes.findIndex((r) => r && getNormalizedRecipeId(r) === rid);
        if (change.type === 'removed') {
          seenRecipes.delete(rid);
          if (idx >= 0) {
            s.customRecipes.splice(idx, 1);
            changed = true;
          }
          return;
        }
        const data = change.doc.data();
        if (!data || !data.payload || typeof data.payload !== 'object') return;
        const fp = stableJson(data.payload);
        if (seenRecipes.get(rid) === fp) return;
        seenRecipes.set(rid, fp);
        const nextRec = Object.assign({}, restoreFromFirestore(JSON.parse(JSON.stringify(data.payload))), { id: rid });
        if (idx >= 0) s.customRecipes[idx] = nextRec;
        else s.customRecipes.push(nextRec);
        changed = true;
      });
      if (changed) redrawApp();
    } finally {
      applyingRemote = false;
    }
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, path);
    unsubOwnRecipes = null;
    if (!error || error.code !== 'permission-denied') {
      scheduleListenerRetry('recipes', () => attachOwnRecipesListener(uid));
    }
  });
}

function attachOwnSettingsListener(uid) {
  if (unsubOwnSettings) return;
  const path = 'spaces/' + uid + '/profile/settings';
  unsubOwnSettings = onSnapshot(doc(db, 'spaces', uid, 'profile', 'settings'), (snap) => {
    if (!snap.exists() || snap.metadata.hasPendingWrites) return;
    const data = snap.data();
    if (!data || !data.settings) return;
    const fp = stableJson({
      settings: data.settings,
      joinedOwners: Array.isArray(data.joinedOwners) ? data.joinedOwners : [],
    });
    if (seenSettingsFingerprint === fp) return;
    seenSettingsFingerprint = fp;
    applyingRemote = true;
    try {
      const changed = applyRemoteSettings(data.settings, data.joinedOwners, false);
      if (changed) {
        cfg.joinedOwners.forEach((ownerUid) => {
          if (ownerUid && ownerUid !== uid) attachSpaceListsListener(ownerUid);
        });
        redrawApp();
      }
    } finally {
      applyingRemote = false;
    }
  }, (error) => {
    handleFirestoreError(error, OperationType.GET, path);
    unsubOwnSettings = null;
    if (!error || error.code !== 'permission-denied') {
      scheduleListenerRetry('settings', () => attachOwnSettingsListener(uid));
    }
  });
}

function attachOwnMembersListener(uid) {
  if (unsubOwnMembers) return;
  const path = 'spaces/' + uid + '/members';
  const q = query(collection(db, 'spaces', uid, 'members'), limit(50));
  unsubOwnMembers = onSnapshot(q, (snapshot) => {
    let shouldPush = false;
    let needsRedraw = false;
    const prevNames = JSON.stringify(cfg.ownerNames || {});
    if (!cfg.leftOwners || typeof cfg.leftOwners !== 'object') cfg.leftOwners = {};

    snapshot.docChanges().forEach((change) => {
      const partnerId = change.doc.id;
      const data = change.doc.data() || {};
      if (!partnerId || partnerId === uid) return;

      if (change.type === 'removed') {
        if (!membersListenerInitialized) return;
        const removedName = getOwnerDisplayName(partnerId);
        // Only remove from people with access to YOUR lists — do NOT force-leave THEIR lists
        if (cfg.joinedOwners.indexOf(partnerId) === -1 && cfg.ownerNames && cfg.ownerNames[partnerId]) {
          delete cfg.ownerNames[partnerId];
        }
        notifyToast(removedName + ' no longer has access to your lists.');
        needsRedraw = true;
        return;
      }

      const partnerName = clampText(data.name, 60, 'Household member');
      const inviteCode = typeof data.code === 'string' ? data.code : '';
      if (!cfg.ownerNames || typeof cfg.ownerNames !== 'object') cfg.ownerNames = {};
      cfg.ownerNames[partnerId] = partnerName;

      // Respect explicit "Leave" unless they reconnected with a brand-new invite code
      const leftMarker = cfg.leftOwners[partnerId];
      const isFreshReconnect = Boolean(leftMarker && inviteCode && leftMarker !== inviteCode);
      if (isFreshReconnect) {
        delete cfg.leftOwners[partnerId];
        shouldPush = true;
      }
      if (!leftMarker || isFreshReconnect) {
        if (cfg.joinedOwners.indexOf(partnerId) === -1) {
          cfg.joinedOwners = cfg.joinedOwners.concat([partnerId]).slice(0, 20);
          shouldPush = true;
        }
        attachSpaceListsListener(partnerId);
      }
    });

    cachedMembers = [];
    snapshot.forEach((d) => {
      const data = d.data() || {};
      cachedMembers.push({
        memberId: d.id,
        name: clampText(data.name, 60, 'Household member'),
        code: typeof data.code === 'string' ? data.code : '',
        joinedAt: data.joinedAt || null,
      });
    });

    if (prevNames !== JSON.stringify(cfg.ownerNames || {})) {
      needsRedraw = true;
    }
    saveCfg();
    if (needsRedraw) redrawApp();
    renderCard();
    syncHeaderBtn();
    if (shouldPush) schedulePush(500);
    membersListenerInitialized = true;
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, path);
    unsubOwnMembers = null;
    membersListenerInitialized = false;
    if (!error || error.code !== 'permission-denied') {
      setStatus(navigator.onLine ? 'error' : 'offline', 'Sync paused — retrying automatically.');
      scheduleListenerRetry('members', () => attachOwnMembersListener(uid));
    }
  });
}

async function performInitialSync(user) {
  if (!isVerifiedGoogleUser(user)) return;
  const uid = user.uid;
  const s = getAppStore();
  if (!s) return;

  // Strict account isolation: never merge Account A's private data into Account B
  if (cfg.ownerUid && cfg.ownerUid !== uid) {
    resetLocalAccountData();
    cfg.joinedOwners = [];
    cfg.leftOwners = {};
    cfg.ownerNames = {};
    cfg.lastInviteCode = '';
    cfg.lastSyncAt = 0;
    cfg.ownerUid = uid;
    saveCfg();
  }

  setStatus('syncing', '');
  applyingRemote = true;
  let loadedOk = false;
  let partialFailure = false;

  try {
    // Load in parallel, but ONE failed read must not kill all sync.
    // allSettled: merge what succeeded, attach listeners regardless,
    // retry the initial load with backoff for the failed slice(s).
    const settled = await Promise.allSettled([
      getDoc(doc(db, 'spaces', uid, 'profile', 'settings')),
      getDocs(query(collection(db, 'spaces', uid, 'lists'), limit(100))),
      getDocs(query(collection(db, 'spaces', uid, 'customRecipes'), limit(100))),
    ]);
    const emptySnap = { exists: () => false, data: () => null, forEach: () => {} };
    const [settingsSnap, listsSnap, recipesSnap] = settled.map((r) => {
      if (r.status === 'fulfilled') return r.value;
      partialFailure = true;
      console.warn('Initial sync partial failure:', r.reason && r.reason.code);
      return emptySnap;
    });

    // Merge lists: cloud wins on ID match; purely-local lists are kept and uploaded next
    if (!Array.isArray(s.lists)) s.lists = [];
    listsSnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (!data || !data.payload || typeof data.payload !== 'object') return;
      const localId = docSnap.id;
      const fp = stableJson(data.payload);
      seenLists.set(localId, fp);
      const nextList = Object.assign({}, restoreFromFirestore(JSON.parse(JSON.stringify(data.payload))), { id: localId });
      if (!Array.isArray(nextList.sections)) nextList.sections = [];
      if (!Array.isArray(nextList.done)) nextList.done = [];
      if (!Array.isArray(nextList.meals)) nextList.meals = [];
      const idx = s.lists.findIndex((l) => l && l.id === localId);
      if (idx >= 0) s.lists[idx] = nextList;
      else s.lists.push(nextList);
    });

    // Merge custom recipes
    if (!Array.isArray(s.customRecipes)) s.customRecipes = [];
    recipesSnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (!data || !data.payload || typeof data.payload !== 'object') return;
      const rid = docSnap.id;
      const fp = stableJson(data.payload);
      seenRecipes.set(rid, fp);
      const nextRec = Object.assign({}, restoreFromFirestore(JSON.parse(JSON.stringify(data.payload))), { id: rid });
      const idx = s.customRecipes.findIndex((r) => r && getNormalizedRecipeId(r) === rid);
      if (idx >= 0) s.customRecipes[idx] = nextRec;
      else s.customRecipes.push(nextRec);
    });

    // Merge settings & customisations (and joined household spaces)
    if (settingsSnap.exists()) {
      const data = settingsSnap.data();
      if (data && data.settings) {
        applyRemoteSettings(data.settings, data.joinedOwners, true);
        seenSettingsFingerprint = stableJson({
          settings: data.settings,
          joinedOwners: Array.isArray(data.joinedOwners) ? data.joinedOwners : [],
        });
      }
    }

    if (s.lists.length > 0 && (!s.activeId || !s.lists.some((l) => l && l.id === s.activeId))) {
      s.activeId = s.lists[0].id;
      s.noListSelected = false;
    }

    cfg.ownerUid = uid;
    saveCfg();
    if (partialFailure) {
      // Degraded, not dead: listeners attach below, pushes allowed,
      // status stays honest, initial load retries with backoff.
      initialLoadSucceeded = false;
      initialSyncFailedForUid = uid;
      initialSyncDoneForUid = null;
      loadedOk = true;
      redrawApp();
      setStatus(navigator.onLine ? 'error' : 'offline',
        'Sync paused — some cloud data could not load. Retrying automatically.');
      scheduleInitialSyncRetry(user);
    } else {
      initialLoadSucceeded = true;
      initialSyncFailedForUid = null;
      initialSyncDoneForUid = uid;
      initialSyncRetryAttempt = 0;
      lastSuccessfulSyncAt = Date.now();
      loadedOk = true;
      redrawApp();
    }
  } catch (err) {
    console.warn('Initial cloud sync warning:', err);
    initialLoadSucceeded = false;
    initialSyncDoneForUid = null;
    initialSyncFailedForUid = uid;
    const isOffline = !navigator.onLine || String(err && err.message).indexOf('offline') !== -1;
    setStatus(
      isOffline ? 'offline' : 'error',
      isOffline
        ? 'Offline — showing saved lists on this device. Will sync automatically when reconnected.'
        : 'Sync paused — could not load your cloud backup yet. Local lists are safe. Retrying automatically.'
    );
    scheduleInitialSyncRetry(user);
    loadedOk = true; // still attach listeners below; never leave sync dead
  } finally {
    applyingRemote = false;
  }

  if (!loadedOk) return;

  // Attach real-time listeners even after partial/total initial failure
  attachAllListeners(uid);

  // Push any purely-local lists, custom recipes, or merged customisations up to cloud
  await pushChanges();

  // If the user opened an invite link before signing in, finish connecting automatically
  await redeemPendingInviteIfReady();

  // If opened from a list-update notification, jump to that list
  if (pendingOpenListId) {
    openListFromNotification(pendingOpenListId);
  }
}

// Entry point for Android App Link (www.aisleagent.co.uk/invite?code=)
// and any other deep link: store code, redeem now if signed in.
function acceptInviteCode(rawCode) {
  const code = normalizeInviteCode(rawCode);
  if (!/^[A-Z0-9]{10}$/.test(code)) return false;
  setPendingInviteCode(code);
  if (isVerifiedGoogleUser(currentUser)) {
    redeemPendingInviteIfReady().catch(() => {});
  } else {
    guestMode = false;
    authGateError = 'Sign in with Google to join the household you were invited to.';
    updateAuthGate();
  }
  return true;
}

async function redeemPendingInviteIfReady() {
  if (redeemingPendingInvite || !isVerifiedGoogleUser(currentUser)) return;
  const code = getPendingInviteCode();
  if (!code) return;
  redeemingPendingInvite = true;
  try {
    const res = await joinHousehold(code, getDisplayName(currentUser));
    setPendingInviteCode('');
    updateAuthGate();
    notifyToast('Connected! You and ' + res.ownerName + ' can now share each other’s lists.');
    maybeAutoPromptAlerts(false);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || '');
    const isOffline = msg.toLowerCase().indexOf('offline') !== -1 || !navigator.onLine;
    if (!isOffline) {
      setPendingInviteCode('');
    }
    if (msg.indexOf('own invite') !== -1) {
      notifyToast('That’s your own invite link — send it to someone else on WhatsApp.');
    } else if (msg.indexOf('already used') !== -1 || msg.indexOf('not found') !== -1) {
      notifyToast('That invite link has already been used or expired.');
    } else if (isOffline) {
      notifyToast('You’re offline — we’ll apply your invite link once you reconnect.');
    } else {
      notifyToast(msg || 'Could not apply invite link.');
    }
  } finally {
    redeemingPendingInvite = false;
  }
}

function hasNativeGoogleAuth() {
  try {
    return Boolean(
      window.NativeGoogleAuth
      && typeof window.NativeGoogleAuth.signIn === 'function'
      && (typeof window.NativeGoogleAuth.isSupported !== 'function' || window.NativeGoogleAuth.isSupported())
    );
  } catch {
    return false;
  }
}

let pendingNativeAuthReject = null;
function requestNativeGoogleIdToken() {
  if (typeof pendingNativeAuthReject === 'function') {
    try { pendingNativeAuthReject(new Error('Sign-in cancelled.')); } catch {}
    pendingNativeAuthReject = null;
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      if (pendingNativeAuthReject === cancelFn) pendingNativeAuthReject = null;
      window.__amNativeGoogleAuthCallback = null;
      reject(new Error('Google sign-in timed out. Please try again.'));
    }, 120000);
    const cancelFn = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (pendingNativeAuthReject === cancelFn) pendingNativeAuthReject = null;
      window.__amNativeGoogleAuthCallback = null;
      reject(err);
    };
    pendingNativeAuthReject = cancelFn;
    window.__amNativeGoogleAuthCallback = (idToken, errorCode, errorMessage) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (pendingNativeAuthReject === cancelFn) pendingNativeAuthReject = null;
      window.__amNativeGoogleAuthCallback = null;
      if (idToken) {
        resolve(String(idToken));
      } else if (errorCode === 'CANCELLED') {
        reject(new Error('Sign-in cancelled.'));
      } else {
        reject(new Error(errorMessage || 'Google sign-in failed. Please try again.'));
      }
    };
    try {
      window.NativeGoogleAuth.signIn();
    } catch (err) {
      cancelFn(new Error('Could not open Google sign-in on this device.'));
    }
  });
}

function clearNativeGoogleAuthState() {
  try {
    if (hasNativeGoogleAuth() && typeof window.NativeGoogleAuth.signOut === 'function') {
      window.NativeGoogleAuth.signOut();
    }
  } catch {}
}

async function signInWithGoogle() {
  try {
    let result;
    if (hasNativeGoogleAuth()) {
      const idToken = await requestNativeGoogleIdToken();
      const credential = GoogleAuthProvider.credential(idToken);
      result = await signInWithCredential(auth, credential);
    } else {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      result = await signInWithPopup(auth, provider);
    }
    currentUser = result.user;
    if (!result.user.emailVerified) {
      throw new Error('Your Google email must be verified to use cloud sync.');
    }
    guestMode = false;
    authGateError = '';
    notifyToast('Signed in as ' + getDisplayName(result.user) + '. Syncing your lists & recipes…');
    return result.user;
  } catch (err) {
    const code = err && err.code;
    if (code === 'auth/popup-blocked') {
      throw new Error('Pop-up blocked. Please allow pop-ups for this site and try again.');
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Sign-in cancelled.');
    }
    if (code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/web-storage-unsupported') {
      throw new Error('Google sign-in isn’t supported in this browser view. Open AisleAgent in Chrome or Safari to sign in.');
    }
    if (String(err && err.message || '').indexOf('disallowed_useragent') !== -1) {
      throw new Error('Google blocks web pop-up sign-in inside embedded apps. Please open AisleAgent in your browser or install the latest update.');
    }
    throw err;
  }
}

async function deleteInviteDocBestEffort(code) {
  const clean = normalizeInviteCode(code);
  if (!isValidInviteCode(clean)) return;
  try {
    await deleteDoc(doc(db, 'invites', clean));
  } catch {}
}

async function revokeInvite() {
  if (!isVerifiedGoogleUser(currentUser) || !cfg.lastInviteCode) return;
  const oldCode = cfg.lastInviteCode;
  await deleteInviteDocBestEffort(oldCode);
  cfg.lastInviteCode = '';
  saveCfg();
  renderCard();
}

async function signOutUser(clearDeviceData) {
  clearTimeout(pushTimer);
  // Best-effort flush of latest changes before signing out
  if (!clearDeviceData && isVerifiedGoogleUser(currentUser) && initialLoadSucceeded && initialSyncDoneForUid === currentUser.uid) {
    try { await pushChanges(); } catch {}
  }
  stopAllListeners();
  clearSyncTracking();
  // Always clear synced personal & household lists from device when signing out so unsigned-in mode retains no saved data
  applyingRemote = true;
  try {
    resetLocalAccountData();
    cfg.ownerUid = '';
    cfg.lastSyncAt = 0;
  } finally {
    applyingRemote = false;
  }
  cfg.joinedOwners = [];
  cfg.leftOwners = {};
  cfg.ownerNames = {};
  cfg.lastInviteCode = '';
  saveCfg();
  await removePushDevice();
  clearNativeGoogleAuthState();
  await signOut(auth);
  currentUser = null;
  guestMode = false;
  authGateUnlockedUid = null;
  authGateError = '';
  setStatus('idle', '');
  redrawApp();
  updateAuthGate();
  notifyToast('Signed out. Your lists stay backed up in your Google account and were cleared from this device.');
}

async function deleteAccountAndData() {
  const user = auth.currentUser;
  if (!isVerifiedGoogleUser(user)) {
    throw new Error('Please sign in with Google first.');
  }
  const uid = user.uid;
  clearTimeout(pushTimer);

  // Re-authenticate first if needed so we never delete Firestore data and fail on deleteUser()
  const doReauthIfNeeded = async () => {
    if (hasNativeGoogleAuth()) {
      const idToken = await requestNativeGoogleIdToken();
      await reauthenticateWithCredential(user, GoogleAuthProvider.credential(idToken));
      return;
    }
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await reauthenticateWithPopup(user, provider);
  };

  // Keep withdrawal possible even when account deletion removes private mappings.
  await withdrawAllOwnCommunityRecipes(uid);

  // Delete pending invite, member links, lists, custom recipes, and settings
  if (cfg.lastInviteCode) {
    await deleteInviteDocBestEffort(cfg.lastInviteCode);
  }

  const memberIds = new Set();
  cachedMembers.forEach((m) => { if (m && m.memberId) memberIds.add(m.memberId); });
  cfg.joinedOwners.forEach((o) => { if (o) memberIds.add(o); });
  try {
    const memSnap = await getDocs(query(collection(db, 'spaces', uid, 'members'), limit(50)));
    memSnap.forEach((d) => memberIds.add(d.id));
  } catch {}
  const partnerUids = Array.from(memberIds).filter((partnerUid) => partnerUid && partnerUid !== uid);
  for (let i = 0; i < partnerUids.length; i += 400) {
    try {
      const ownMemBatch = writeBatch(db);
      partnerUids.slice(i, i + 400).forEach((partnerUid) => {
        ownMemBatch.delete(doc(db, 'spaces', uid, 'members', partnerUid));
      });
      await ownMemBatch.commit();
    } catch {}
  }
  for (const partnerUid of partnerUids) {
    try { await deleteDoc(doc(db, 'spaces', partnerUid, 'members', uid)); } catch {}
  }

  const deleteCollectionDocs = async (colName) => {
    const snap = await getDocs(query(collection(db, 'spaces', uid, colName), limit(100)));
    const docs = snap.docs || [];
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  };

  try {
    await deleteCollectionDocs('lists');
    await deleteCollectionDocs('customRecipes');
    await deleteDoc(doc(db, 'spaces', uid, 'profile', 'settings')).catch(() => {});
    // Best effort: invalidating the token below also makes any leftover doc unusable.
    await deleteCollectionDocs('devices').catch(() => {});
    await removePushDevice();
  } catch (err) {
    throw handleFirestoreError(err, OperationType.DELETE, 'spaces/' + uid);
  }

  try {
    await deleteUser(user);
  } catch (err) {
    if (err && err.code === 'auth/requires-recent-login') {
      await doReauthIfNeeded();
      await deleteUser(user);
    } else {
      throw err;
    }
  }

  stopAllListeners();
  clearSyncTracking();
  applyingRemote = true;
  try {
    resetLocalAccountData();
  } finally {
    applyingRemote = false;
  }
  cfg = { ownerUid: '', joinedOwners: [], leftOwners: {}, ownerNames: {}, lastInviteCode: '', lastSyncAt: 0 };
  saveCfg();
  clearNativeGoogleAuthState();
  currentUser = null;
  authGateUnlockedUid = null;
  authGateError = '';
  setStatus('idle', '');
  redrawApp();
  updateAuthGate();
  notifyToast('Your account and cloud data have been deleted.');
}

async function createInvite() {
  if (!isVerifiedGoogleUser(currentUser)) {
    throw new Error('Please sign in with Google first.');
  }
  const uid = currentUser.uid;
  const previousCode = cfg.lastInviteCode;
  const arr = new Uint8Array(10);
  crypto.getRandomValues(arr);
  let code = '';
  for (let i = 0; i < 10; i++) {
    code += INVITE_ALPHABET.charAt(arr[i] % INVITE_ALPHABET.length);
  }
  const path = 'invites/' + code;
  try {
    await setDoc(doc(db, 'invites', code), {
      owner: uid,
      ownerName: getDisplayName(currentUser),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    throw handleFirestoreError(err, OperationType.CREATE, path);
  }
  if (previousCode && previousCode !== code) {
    deleteInviteDocBestEffort(previousCode);
  }
  cfg.lastInviteCode = code;
  saveCfg();
  await pushChanges();
  renderCard();
  return code;
}

async function joinHousehold(rawCode, rawName) {
  if (!isVerifiedGoogleUser(currentUser)) {
    throw new Error('Please sign in with Google first.');
  }
  const code = normalizeInviteCode(rawCode);
  if (!isValidInviteCode(code)) {
    throw new Error('Please enter a valid 10-character invite code.');
  }
  const uid = currentUser.uid;
  const invPath = 'invites/' + code;
  let invSnap;
  try {
    invSnap = await getDoc(doc(db, 'invites', code));
  } catch (err) {
    throw handleFirestoreError(err, OperationType.GET, invPath);
  }
  if (!invSnap.exists()) {
    throw new Error('Invite code not found or already used.');
  }
  const invData = invSnap.data() || {};
  const owner = invData.owner;
  if (!owner) throw new Error('Invite code is invalid.');
  if (owner === uid) throw new Error('That is your own invite code.');

  const createdMs = invData.createdAt && typeof invData.createdAt.toMillis === 'function'
    ? invData.createdAt.toMillis()
    : 0;
  if (createdMs && (Date.now() - createdMs) > INVITE_TTL_MS) {
    throw new Error('That invite link has expired (links last 7 days). Ask them to create a new one.');
  }

  const memberName = clampText(rawName || getDisplayName(currentUser), 60, 'Household member');
  const invOwnerName = clampText(invData.ownerName, 60, 'Household');

  // Only short-circuit when BOTH directions exist on Firestore.
  // After a one-way leave or remove, one doc remains and the other is missing;
  // continuing lets the atomic batch recreate the missing side and rotate the
  // existing side's code to the new single-use invite.
  let theirSideExists = false;
  let mySideExists = false;
  try {
    const [theirSnap, mySnap] = await Promise.all([
      getDoc(doc(db, 'spaces', owner, 'members', uid)),
      getDoc(doc(db, 'spaces', uid, 'members', owner)),
    ]);
    theirSideExists = theirSnap.exists();
    mySideExists = mySnap.exists();
  } catch (err) {
    throw handleFirestoreError(err, OperationType.GET, 'spaces/' + owner + '/members/' + uid);
  }
  if (theirSideExists && mySideExists) {
    if (!cfg.ownerNames || typeof cfg.ownerNames !== 'object') cfg.ownerNames = {};
    cfg.ownerNames[owner] = invOwnerName;
    if (cfg.leftOwners && cfg.leftOwners[owner]) delete cfg.leftOwners[owner];
    if (cfg.joinedOwners.indexOf(owner) === -1) {
      cfg.joinedOwners = cfg.joinedOwners.concat([owner]).slice(0, 20);
      saveCfg();
      attachSpaceListsListener(owner);
      await pushChanges();
      redrawApp();
      renderCard();
    }
    return { owner, ownerName: invOwnerName, alreadyConnected: true };
  }

  // Mutual two-way connection + single-use invite consumption in one atomic batch
  const batch = writeBatch(db);
  batch.set(doc(db, 'spaces', owner, 'members', uid), {
    ownerId: owner,
    memberId: uid,
    code,
    name: memberName,
    joinedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', uid, 'members', owner), {
    ownerId: uid,
    memberId: owner,
    code,
    name: invOwnerName,
    joinedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'invites', code));
  try {
    await batch.commit();
  } catch (err) {
    if (err && err.code === 'permission-denied') {
      throw new Error('That invite link could not be applied (it may have expired or already been used).');
    }
    throw handleFirestoreError(err, OperationType.WRITE, 'spaces/' + owner + '/members/' + uid);
  }

  if (!cfg.ownerNames || typeof cfg.ownerNames !== 'object') cfg.ownerNames = {};
  cfg.ownerNames[owner] = invOwnerName;
  if (cfg.leftOwners && cfg.leftOwners[owner]) delete cfg.leftOwners[owner];
  if (cfg.joinedOwners.indexOf(owner) === -1) {
    cfg.joinedOwners = cfg.joinedOwners.concat([owner]).slice(0, 20);
  }
  saveCfg();
  attachSpaceListsListener(owner);
  await pushChanges();
  redrawApp();
  renderCard();
  return { owner, ownerName: invOwnerName };
}

function cleanupLocalJoinedOwner(ownerUid) {
  const unsub = joinedUnsubs.get(ownerUid);
  if (unsub) {
    try { unsub(); } catch {}
    joinedUnsubs.delete(ownerUid);
  }
  initializedListSpaces.delete(ownerUid);
  clearSeenListsForOwner(ownerUid);
  cfg.joinedOwners = cfg.joinedOwners.filter((o) => o !== ownerUid);
  if (cfg.ownerNames && cfg.ownerNames[ownerUid] && !cachedMembers.some((m) => m && m.memberId === ownerUid)) {
    delete cfg.ownerNames[ownerUid];
  }
  saveCfg();
  const s = getAppStore();
  if (s && Array.isArray(s.lists)) {
    applyingRemote = true;
    try {
      s.lists = s.lists.filter((l) => !l || String(l.id).indexOf('s~' + ownerUid + '~') !== 0);
      if (s.activeId && String(s.activeId).indexOf('s~' + ownerUid + '~') === 0) {
        s.activeId = s.lists[0] ? s.lists[0].id : '';
        s.noListSelected = s.lists.length === 0;
      }
      redrawApp();
    } finally {
      applyingRemote = false;
    }
  }
}

// One-way: revoke someone's access to YOUR lists without leaving their lists
async function removeMember(memberId) {
  if (!isVerifiedGoogleUser(currentUser) || !memberId) return;
  const uid = currentUser.uid;
  const path = 'spaces/' + uid + '/members/' + memberId;
  try {
    await deleteDoc(doc(db, 'spaces', uid, 'members', memberId));
  } catch (err) {
    throw handleFirestoreError(err, OperationType.DELETE, path);
  }
  cachedMembers = cachedMembers.filter((m) => m && m.memberId !== memberId);
  if (cfg.joinedOwners.indexOf(memberId) === -1 && cfg.ownerNames && cfg.ownerNames[memberId]) {
    delete cfg.ownerNames[memberId];
    saveCfg();
  }
  renderCard();
  syncHeaderBtn();
}

// One-way: leave someone else's lists without revoking their access to yours
async function leaveHousehold(ownerUid) {
  if (!isVerifiedGoogleUser(currentUser) || !ownerUid) return;
  const uid = currentUser.uid;
  const memberRec = cachedMembers.find((m) => m && m.memberId === ownerUid);
  if (!cfg.leftOwners || typeof cfg.leftOwners !== 'object') cfg.leftOwners = {};
  cfg.leftOwners[ownerUid] = (memberRec && memberRec.code) ? memberRec.code : 'left';
  saveCfg();
  const path = 'spaces/' + ownerUid + '/members/' + uid;
  try {
    await deleteDoc(doc(db, 'spaces', ownerUid, 'members', uid));
  } catch (err) {
    // If already revoked by the owner, still clean up locally
    if (!err || err.code !== 'permission-denied') {
      throw handleFirestoreError(err, OperationType.DELETE, path);
    }
  }
  cleanupLocalJoinedOwner(ownerUid);
  await pushChanges();
  renderCard();
  syncHeaderBtn();
}

async function disconnectHouseholdMember(partnerUid) {
  if (!isVerifiedGoogleUser(currentUser) || !partnerUid) return;
  const uid = currentUser.uid;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'spaces', uid, 'members', partnerUid));
  batch.delete(doc(db, 'spaces', partnerUid, 'members', uid));
  try {
    await batch.commit();
  } catch {
    try { await deleteDoc(doc(db, 'spaces', uid, 'members', partnerUid)); } catch {}
    try { await deleteDoc(doc(db, 'spaces', partnerUid, 'members', uid)); } catch {}
  }
  cachedMembers = cachedMembers.filter((m) => m && m.memberId !== partnerUid);
  cleanupLocalJoinedOwner(partnerUid);
  await pushChanges();
  renderCard();
  syncHeaderBtn();
}

function confirmRemoveMember(memberUid, memberName, onDone) {
  const safeName = memberName || getOwnerDisplayName(memberUid) || 'this person';
  const alsoHasTheirs = cfg.joinedOwners.indexOf(memberUid) !== -1;
  confirmAction(
    'Remove ' + safeName + '’s access?',
    safeName + ' will immediately stop seeing and editing your shopping lists.'
      + (alsoHasTheirs ? ' You’ll still be able to see their lists unless you leave them below.' : ' Your lists stay safe on your account.'),
    'Remove access',
    async () => {
      try {
        await removeMember(memberUid);
        notifyToast('Removed ' + safeName + '’s access to your lists.');
        if (typeof onDone === 'function') onDone();
      } catch {
        notifyToast('Could not remove access right now.');
      }
    },
    true
  );
}

function confirmLeaveHousehold(ownerUid, ownerName, onDone) {
  const safeName = ownerName || getOwnerDisplayName(ownerUid) || 'this household';
  const alsoHasMine = cachedMembers.some((m) => m && m.memberId === ownerUid);
  confirmAction(
    'Leave ' + safeName + '’s lists?',
    'You will stop seeing and editing ' + safeName + '’s shared shopping lists.'
      + (alsoHasMine ? ' They’ll still have access to your lists unless you remove them separately.' : ' Your own lists stay safe.'),
    'Leave lists',
    async () => {
      try {
        await leaveHousehold(ownerUid);
        notifyToast('You left ' + safeName + '’s shared lists.');
        if (typeof onDone === 'function') onDone();
      } catch {
        notifyToast('Could not leave lists right now.');
      }
    },
    true
  );
}

function getState() {
  const signedIn = isVerifiedGoogleUser(currentUser);
  return {
    authReady,
    signedIn,
    guestMode: Boolean(guestMode && !signedIn),
    canSaveAndShare: signedIn,
    user: currentUser
      ? {
          uid: currentUser.uid,
          email: currentUser.email || '',
          displayName: getDisplayName(currentUser),
          emailVerified: Boolean(currentUser.emailVerified),
        }
      : null,
    syncStatus,
    syncErrorText,
    joinedCount: cfg.joinedOwners.length,
    joinedOwners: cfg.joinedOwners.slice(),
    members: cachedMembers.slice(),
    lastInviteCode: cfg.lastInviteCode || '',
    lastSyncAt: cfg.lastSyncAt || 0,
    lastSuccessfulSyncAt,
    listenersAttached: listenersAttached(),
  };
}

function syncHeaderBtn() {
  const hdrCode = document.getElementById('headerShareCode');
  const hdrBtn = document.getElementById('btnHeaderShare');
  const hdrIcon = document.getElementById('headerShareIcon');
  if (!hdrCode || !hdrBtn) return;
  const signedIn = isVerifiedGoogleUser(currentUser);
  const inGuest = Boolean(guestMode && !signedIn);
  const hasHousehold = Boolean(cfg.joinedOwners.length || cachedMembers.length);
  // Honest status: membership alone is NOT sync. "Shared"/"Synced"
  // only when listeners are attached and a push/pull has verified.
  const verified = listenersAttached() && lastSuccessfulSyncAt > 0
    && syncStatus !== 'error' && syncStatus !== 'offline';
  const isShared = signedIn && hasHousehold && verified;
  hdrBtn.classList.toggle('is-synced', signedIn && verified && !isShared);
  hdrBtn.classList.toggle('is-shared', isShared);
  hdrBtn.classList.toggle('is-guest', inGuest);
  hdrBtn.style.background = '';
  hdrBtn.style.borderColor = '';
  hdrBtn.style.color = '';
  if (signedIn) {
    hdrCode.textContent = syncStatus === 'syncing' ? 'Syncing…'
      : syncStatus === 'offline' ? 'Offline'
      : syncStatus === 'error' ? 'Sync paused'
      : !verified ? 'Sync paused'
      : (isShared ? 'Shared' : 'Synced');
    hdrBtn.setAttribute('title', 'Signed in as ' + getDisplayName(currentUser) + ' — tap to manage sync & sharing');
    if (hdrIcon) {
      hdrIcon.innerHTML = isShared
        ? '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'
        : '<path d="M17.5 19H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 17.8 9a4 4 0 0 1-.3 10Z"/><path d="m9.5 13.5 2 2 3.5-3.5"/>';
    }
  } else {
    hdrCode.textContent = inGuest ? 'Local mode' : 'Sign in';
    hdrBtn.setAttribute('title', 'Browsing without Google Sign-In — device settings & caches stay saved locally; sign in to sync lists & share.');
    if (hdrIcon) {
      hdrIcon.innerHTML = '<path d="M17.5 19H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 17.8 9a4 4 0 0 1-.3 10Z"/>';
    }
  }
}

function ensureCardMounted() {
  let card = document.getElementById('amCloudSyncCard');
  if (!card) {
    card = document.createElement('div');
    card.id = 'amCloudSyncCard';
    card.className = 'am-cloud-sync-card';
  } else {
    card.style.cssText = '';
    card.className = 'am-cloud-sync-card';
  }
  const viewListsEl = document.getElementById('viewLists');
  if (viewListsEl) {
    const supportEl = document.getElementById('amSupportCard');
    if (supportEl && supportEl.parentElement === viewListsEl) {
      if (supportEl.nextElementSibling !== card) {
        supportEl.after(card);
      }
    } else if (card.parentElement !== viewListsEl || viewListsEl.firstElementChild !== card) {
      viewListsEl.prepend(card);
    }
  }
  return card;
}

function statusBadgeHtml() {
  if (!isVerifiedGoogleUser(currentUser)) {
    return '<span class="am-sync-badge is-local">Local only · Sign in to sync</span>';
  }
  if (syncStatus === 'syncing') {
    return '<span class="am-sync-badge is-syncing">Syncing…</span>';
  }
  if (syncStatus === 'offline') {
    return '<span class="am-sync-badge is-offline">Offline · queued</span>';
  }
  if (syncStatus === 'error') {
    return '<span class="am-sync-badge is-error">Sync paused</span>';
  }
  const rel = formatRelativeSync(cfg.lastSyncAt);
  return '<span class="am-sync-badge is-synced">● Synced' + (rel ? ' · ' + escHtml(rel) : '') + '</span>';
}

function renderCard() {
  const card = ensureCardMounted();
  if (!card) return;
  const st = getState();
  const s = getAppStore();
  const ownListCount = s && Array.isArray(s.lists) ? s.lists.filter((l) => l && String(l.id).indexOf('s~') !== 0).length : 0;
  const recipeCount = s && Array.isArray(s.customRecipes) ? s.customRecipes.length : 0;

  const allLists = s && Array.isArray(s.lists) ? s.lists : [];
  const membersWithAccess = st.signedIn ? st.members.filter((m) => m && m.memberId) : [];
  const membersHtml = membersWithAccess.length
    ? membersWithAccess.map((m) => {
        const joinedLabel = formatJoinedDate(m.joinedAt);
        return '<div class="am-sync-member-row">'
          + '<div style="min-width:0;flex:1">'
          + '  <div class="am-sync-member-name">' + escHtml(m.name || getOwnerDisplayName(m.memberId)) + '</div>'
          + '  <div class="am-sync-member-sub">Can view &amp; edit your lists' + (joinedLabel ? ' · ' + escHtml(joinedLabel) : '') + '</div>'
          + '</div>'
          + '<button type="button" class="list-btn danger am-sync-btn-sm" data-hh-remove-member="' + escHtml(m.memberId) + '" data-hh-name="' + escHtml(m.name || getOwnerDisplayName(m.memberId)) + '">Remove</button>'
          + '</div>';
      }).join('')
    : '<div class="am-sync-empty">Only you have access to your lists right now.</div>';

  const joinedOwnersList = st.signedIn ? st.joinedOwners.filter(Boolean) : [];
  const joinedHtml = joinedOwnersList.length
    ? joinedOwnersList.map((ownerUid) => {
        const ownerName = getOwnerDisplayName(ownerUid);
        const listCount = allLists.filter((l) => l && String(l.id || '').indexOf('s~' + ownerUid + '~') === 0).length;
        const subText = listCount > 0
          ? listCount + ' shared list' + (listCount === 1 ? '' : 's') + ' · You can view & edit'
          : 'No lists shared yet · You can view & edit';
        return '<div class="am-sync-member-row">'
          + '<div style="min-width:0;flex:1">'
          + '  <div class="am-sync-member-name">' + escHtml(ownerName) + '</div>'
          + '  <div class="am-sync-member-sub">' + escHtml(subText) + '</div>'
          + '</div>'
          + '<button type="button" class="list-btn danger am-sync-btn-sm" data-hh-leave-owner="' + escHtml(ownerUid) + '" data-hh-name="' + escHtml(ownerName) + '">Leave</button>'
          + '</div>';
      }).join('')
    : '<div class="am-sync-empty">You haven’t joined anyone else’s lists yet.</div>';

  const inviteUrl = st.lastInviteCode ? getInviteUrl(st.lastInviteCode) : '';
  const inviteMsg = st.lastInviteCode ? getInviteMessage(st.lastInviteCode) : '';
  const waHref = inviteMsg ? ('https://wa.me/?text=' + encodeURIComponent(inviteMsg)) : '';
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const notifyPerm = getNotifyPermission();
  const notifyOn = getNotifyPref();
  const notifyHtml = st.signedIn && notifyPerm !== 'unsupported'
    ? '<div class="am-sync-section">'
      + '  <div class="am-sync-row">'
      + '    <div class="am-sync-row-copy">'
      + '      <div class="am-sync-row-title">List change alerts</div>'
      + '      <div class="am-sync-row-sub">'
      +          (notifyPerm === 'granted' && notifyOn
                    ? 'On — alerts when someone updates a shared list'
                    : notifyPerm === 'granted'
                    ? 'Muted — turn back on anytime'
                    : notifyPerm === 'denied'
                    ? 'Blocked in browser or device settings'
                    : 'On by default — allow notifications on this device')
      + '      </div>'
      + '    </div>'
      +      (notifyPerm === 'granted'
                ? '<button type="button" class="list-btn am-sync-btn-sm" id="btnHhToggleNotify">' + (notifyOn ? 'Mute' : 'Turn on') + '</button>'
                : notifyPerm === 'default'
                ? '<button type="button" class="add-btn primary am-sync-btn-sm" id="btnHhEnableNotify">Allow alerts</button>'
                : '')
      + '  </div>'
      + '  <div class="am-sync-footnote">Alerts arrive while AisleAgent is open or running in the background.</div>'
      + '</div>'
    : '';

  const cloudIconSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.5 19H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 17.8 9a4 4 0 0 1-.3 10Z"/></svg>';

  card.innerHTML = ''
    + '<div class="am-sync-head">'
    + '  <h3 class="am-sync-title">' + cloudIconSvg + '<span>Account &amp; Household Sharing</span></h3>'
    + statusBadgeHtml()
    + '</div>'
    + '<p class="am-sync-lead">'
    + (st.signedIn
        ? '  Lists, custom recipes, shops, aisles, and preferences stay backed up to your Google account. Invite someone with a one-use link so you can both view and edit each other’s lists.'
        : '  You’re using AisleAgent without signing in. App preferences and caches stay saved locally on this device, while cloud sync, list backups, templates, custom recipes, and household sharing require Google Sign-In.')
    + '</p>'
    + '<div class="am-sync-section">'
    + '  <div class="am-sync-acct">'
    + '    <div style="min-width:160px;flex:1">'
    + '      <div class="am-sync-eyebrow">Google Account</div>'
    + '      <div class="am-sync-email">'
    +          (st.signedIn ? escHtml(st.user.email || st.user.displayName) : 'Not signed in')
    + '      </div>'
    +        (st.signedIn
              ? '<div class="am-sync-meta">' + ownListCount + ' list' + (ownListCount === 1 ? '' : 's') + ' · ' + recipeCount + ' custom recipe' + (recipeCount === 1 ? '' : 's') + ' · customisations synced</div>'
              : '<div class="am-sync-meta">Sign in anytime to back up your shopping lists, custom recipes &amp; sharing across devices.</div>')
    + '    </div>'
    + '    <div>'
    +        (st.signedIn
              ? '<button type="button" class="list-btn am-sync-btn-sm" id="btnHhSignOut">Sign out</button>'
              : '<button type="button" class="add-btn primary am-sync-btn-sm" id="btnHhSignIn" style="display:inline-flex;align-items:center;gap:.45rem">'
                + GOOGLE_LOGO_SVG
                + 'Sign in with Google</button>')
    + '    </div>'
    + '  </div>'
    + '</div>'
    + (st.syncErrorText
        ? '<div class="am-sync-alert-bar" role="status">'
          + '<span>' + escHtml(st.syncErrorText) + '</span>'
          + '<button type="button" class="list-btn am-sync-btn-sm" id="btnHhRetrySync">Retry sync</button>'
          + '</div>'
        : '')
    + notifyHtml
    + (st.signedIn
      ? '<div class="am-sync-section">'
        + '  <div class="am-sync-row-title">Share your lists</div>'
        + '  <div class="am-sync-row-sub" style="margin-top:.18rem">Send a one-use invite link (valid for 7 days). They must sign in with Google to view or edit your lists—your custom recipes and preferences stay private.</div>'
        + '  <div class="am-sync-actions">'
        + '    <button type="button" class="add-btn primary am-sync-primary" id="btnHhInvite">' + (st.lastInviteCode ? 'Create new link' : 'Create invite link') + '</button>'
        + '    <button type="button" class="list-btn" id="btnHhSyncNow">Sync now</button>'
        + '  </div>'
        + (st.lastInviteCode
          ? '<div class="am-sync-invite-box">'
            + '  <div class="am-sync-eyebrow" style="color:var(--primary);margin-bottom:.5rem">Ready to send · expires in 7 days</div>'
            + '  <div style="display:flex;gap:.5rem;flex-wrap:wrap">'
            + '    <a class="am-wa-btn" href="' + escHtml(waHref) + '" target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>'
            + (canNativeShare ? '    <button type="button" class="list-btn am-sync-btn-sm" id="btnHhShareLink">Share…</button>' : '')
            + '    <button type="button" class="list-btn am-sync-btn-sm" id="btnHhCopyLink">Copy link</button>'
            + '  </div>'
            + '  <div class="am-sync-invite-code">'
            + '    <div style="font-size:.76rem;color:var(--muted)">Code: <span class="am-sync-code-pill">' + escHtml(st.lastInviteCode) + '</span></div>'
            + '    <div style="display:flex;gap:.4rem;flex-wrap:wrap">'
            + '      <button type="button" class="list-btn am-sync-btn-sm" id="btnHhCopyCode">Copy</button>'
            + '      <button type="button" class="list-btn danger am-sync-btn-sm" id="btnHhRevokeInvite">Revoke</button>'
            + '    </div>'
            + '  </div>'
            + '</div>'
          : '')
        + '</div>'
        + '<div class="am-sync-section">'
        + '  <div class="am-sync-subhead">'
        + '    <span class="am-sync-eyebrow">People with access to your lists</span>'
        + (membersWithAccess.length ? '    <span class="am-sync-count">' + membersWithAccess.length + '</span>' : '')
        + '  </div>'
        + membersHtml
        + '</div>'
        + '<div class="am-sync-section">'
        + '  <div class="am-sync-subhead">'
        + '    <span class="am-sync-eyebrow">Other people’s lists you can access</span>'
        + (joinedOwnersList.length ? '    <span class="am-sync-count">' + joinedOwnersList.length + '</span>' : '')
        + '  </div>'
        + joinedHtml
        + '</div>'
        + '<details class="am-sync-disclosure">'
        + '  <summary>Have an invite code instead?</summary>'
        + '  <div class="am-sync-disclosure-body">'
        + '    <input type="text" id="inputHhName" placeholder="Your name (shown to them)" maxlength="60" value="' + escHtml(st.user.displayName) + '" style="min-height:46px;padding:.5rem .85rem;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);font-size:.95rem">'
        + '    <div style="display:flex;gap:.5rem">'
        + '      <input type="text" id="inputHhCode" placeholder="10-char invite code" maxlength="10" style="flex:1;min-height:46px;padding:.5rem .85rem;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);text-transform:uppercase;font-weight:800;letter-spacing:.08em">'
        + '      <button type="button" class="list-btn primary" id="btnHhJoin" style="min-height:46px;padding:.45rem 1.15rem;font-weight:750">Connect</button>'
        + '    </div>'
        + '  </div>'
        + '</details>'
      : '')
    + '<div class="am-sync-footer">'
    + '  <div class="am-sync-footer-links">'
    + '    <a href="privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a>'
    + '    <a href="terms-of-service.html" target="_blank" rel="noopener noreferrer">Terms</a>'
    + '  </div>'
    + (st.signedIn ? '  <button type="button" class="am-sync-link-danger" id="btnHhDeleteAccount">Delete account &amp; data</button>' : '')
    + '</div>';

  const btnIn = card.querySelector('#btnHhSignIn');
  if (btnIn) {
    btnIn.onclick = async () => {
      try {
        btnIn.disabled = true;
        await signInWithGoogle();
      } catch (err) {
        notifyToast(err instanceof Error ? err.message : 'Google sign-in failed.');
      } finally {
        btnIn.disabled = false;
      }
    };
  }

  const btnOut = card.querySelector('#btnHhSignOut');
  if (btnOut) {
    btnOut.onclick = () => {
      confirmAction(
        'Sign out?',
        'Your lists, custom recipes, and settings stay backed up in your Google account, and will be cleared from this device until you sign back in.',
        'Sign out',
        async () => {
          try {
            btnOut.disabled = true;
            await signOutUser(true);
          } catch {
            notifyToast('Could not sign out right now.');
          } finally {
            btnOut.disabled = false;
          }
        },
        false
      );
    };
  }

  const btnRetry = card.querySelector('#btnHhRetrySync');
  if (btnRetry) {
    btnRetry.onclick = async () => {
      if (!isVerifiedGoogleUser(currentUser)) return;
      btnRetry.disabled = true;
      try {
        if (!initialLoadSucceeded) {
          await performInitialSync(currentUser);
        } else {
          await pushChanges();
        }
      } finally {
        btnRetry.disabled = false;
      }
    };
  }

  const btnInv = card.querySelector('#btnHhInvite');
  if (btnInv) {
    btnInv.onclick = async () => {
      try {
        btnInv.disabled = true;
        maybeAutoPromptAlerts(true);
        const code = await createInvite();
        notifyToast('Invite link ready — valid for 7 days.');
        const url = getInviteUrl(code);
        if (!url) notifyToast('Invite code created: ' + code);
      } catch (err) {
        notifyToast(err instanceof Error ? err.message : 'Could not create invite link.');
      } finally {
        btnInv.disabled = false;
      }
    };
  }

  const btnRevoke = card.querySelector('#btnHhRevokeInvite');
  if (btnRevoke) {
    btnRevoke.onclick = () => {
      confirmAction(
        'Revoke invite link?',
        'Anyone with this unused link or code will no longer be able to connect to your household.',
        'Revoke link',
        async () => {
          btnRevoke.disabled = true;
          try {
            await revokeInvite();
            notifyToast('Invite link revoked.');
          } catch {
            notifyToast('Could not revoke link right now.');
          } finally {
            btnRevoke.disabled = false;
          }
        },
        true
      );
    };
  }

  const btnSync = card.querySelector('#btnHhSyncNow');
  if (btnSync) {
    btnSync.onclick = async () => {
      try {
        btnSync.disabled = true;
        if (!initialLoadSucceeded) {
          await performInitialSync(currentUser);
        } else {
          await pushChanges();
        }
        if (syncStatus === 'synced') {
          notifyToast('All lists, recipes & customisations synced.');
        }
      } catch {
        notifyToast('Sync could not finish right now.');
      } finally {
        btnSync.disabled = false;
      }
    };
  }

  const btnShareLink = card.querySelector('#btnHhShareLink');
  if (btnShareLink && st.lastInviteCode && canNativeShare) {
    btnShareLink.onclick = async () => {
      try {
        await navigator.share({
          title: 'AisleAgent household invite',
          text: inviteMsg,
          url: inviteUrl,
        });
      } catch (err) {
        if (!err || err.name !== 'AbortError') {
          notifyToast('Could not open share menu — try Copy link.');
        }
      }
    };
  }

  const btnCopyLink = card.querySelector('#btnHhCopyLink');
  if (btnCopyLink && inviteUrl) {
    btnCopyLink.onclick = async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(inviteUrl);
          notifyToast('Invite link copied.');
        } else {
          notifyToast('Invite link ready: ' + inviteUrl);
        }
      } catch {
        notifyToast('Could not copy link automatically.');
      }
    };
  }

  const btnCopy = card.querySelector('#btnHhCopyCode');
  if (btnCopy && st.lastInviteCode) {
    btnCopy.onclick = async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(st.lastInviteCode);
          notifyToast('Copied invite code: ' + st.lastInviteCode);
        } else {
          notifyToast('Invite code: ' + st.lastInviteCode);
        }
      } catch {
        notifyToast('Invite code: ' + st.lastInviteCode);
      }
    };
  }

  const btnJoin = card.querySelector('#btnHhJoin');
  if (btnJoin) {
    btnJoin.onclick = async () => {
      const codeInput = card.querySelector('#inputHhCode');
      const nameInput = card.querySelector('#inputHhName');
      const code = codeInput ? codeInput.value : '';
      const name = nameInput ? nameInput.value : '';
      try {
        btnJoin.disabled = true;
        maybeAutoPromptAlerts(true);
        const res = await joinHousehold(code, name);
        if (res.alreadyConnected) {
          notifyToast('You’re already connected with ' + res.ownerName + '.');
        } else {
          notifyToast('Connected! You and ' + res.ownerName + ' can now share each other’s lists.');
        }
      } catch (err) {
        notifyToast(err instanceof Error ? err.message : 'Could not connect.');
      } finally {
        btnJoin.disabled = false;
      }
    };
  }

  const btnEnableNotify = card.querySelector('#btnHhEnableNotify');
  if (btnEnableNotify) {
    btnEnableNotify.onclick = async () => {
      try {
        btnEnableNotify.disabled = true;
        const perm = await requestNotifyPermission();
        if (perm === 'granted') {
          setNotifyPref(true);
          notifyToast('List change alerts turned on.');
        } else if (perm === 'denied') {
          notifyToast('Notifications are blocked in your browser or device settings.');
        }
      } catch {
        notifyToast('Could not enable alerts right now.');
      } finally {
        btnEnableNotify.disabled = false;
        renderCard();
      }
    };
  }

  const btnToggleNotify = card.querySelector('#btnHhToggleNotify');
  if (btnToggleNotify) {
    btnToggleNotify.onclick = () => {
      const next = !getNotifyPref();
      setNotifyPref(next);
      syncPushRegistration();
      notifyToast(next ? 'List change alerts turned on.' : 'List change alerts muted.');
      renderCard();
    };
  }

  const btnDelete = card.querySelector('#btnHhDeleteAccount');
  if (btnDelete) {
    btnDelete.onclick = () => {
      confirmAction(
        'Delete account & cloud data?',
        'This permanently deletes your AisleAgent account, all cloud-backed lists, custom recipes, settings, household connections, and clears this device. This cannot be undone.',
        'Delete permanently',
        async () => {
          btnDelete.disabled = true;
          try {
            await deleteAccountAndData();
          } catch (err) {
            const msg = err instanceof Error ? err.message : '';
            notifyToast(msg && msg.indexOf('{') !== 0 ? msg : 'Could not delete account right now. Please sign in again and retry.');
          } finally {
            btnDelete.disabled = false;
          }
        },
        true
      );
    };
  }

  card.querySelectorAll('[data-hh-remove-member]').forEach((b) => {
    b.onclick = () => {
      const memberUid = b.getAttribute('data-hh-remove-member');
      const memberName = b.getAttribute('data-hh-name') || 'this person';
      confirmRemoveMember(memberUid, memberName);
    };
  });

  card.querySelectorAll('[data-hh-leave-owner]').forEach((b) => {
    b.onclick = () => {
      const ownerUid = b.getAttribute('data-hh-leave-owner');
      const ownerName = b.getAttribute('data-hh-name') || 'this household';
      confirmLeaveHousehold(ownerUid, ownerName);
    };
  });
}

function openDialog() {
  if (typeof window.showView === 'function') {
    window.showView('lists');
  }
  const card = ensureCardMounted();
  renderCard();
  if (card) {
    setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }
}

let saveStoreHooked = false;
function hookSaveStore() {
  if (saveStoreHooked) return;
  if (typeof window.saveStore !== 'function') return;
  saveStoreHooked = true;
  const orig = window.saveStore;
  window.saveStore = function () {
    const res = orig.apply(this, arguments);
    schedulePush();
    return res;
  };
}

function hookUiPrefEvents() {
  window.addEventListener('aislemate-voices-updated', () => schedulePush());
  window.addEventListener('aislemate-notify-permission', () => {
    if (getNotifyPermission() === 'granted') setNotifyPref(true);
    syncPushRegistration();
    renderCard();
  });
  window.addEventListener('aislemate-push-token', (e) => {
    savePushToken(e && e.detail).catch(() => {});
  });
  window.__amConsumeOpenList = consumeNativeOpenList;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncPushRegistration();
  });
  document.addEventListener('click', (e) => {
    const t = e && e.target;
    if (!t || typeof t.closest !== 'function') return;
    if (t.closest('#amAuthGate') || t.closest('#btnHhEnableNotify') || t.closest('#btnHhToggleNotify') || t.closest('#btnHhSignOut')) return;
    if (!isVerifiedGoogleUser(currentUser) || authGateUnlockedUid !== currentUser.uid) return;
    if (!cfg.joinedOwners.length && !cachedMembers.length) return;
    maybeAutoPromptAlerts(true);
  });
  if ('serviceWorker' in navigator && typeof navigator.serviceWorker.addEventListener === 'function') {
    navigator.serviceWorker.addEventListener('message', (event) => {
      const msg = event && event.data;
      if (msg && msg.type === 'aislemate-open-list' && msg.listId) {
        openListFromNotification(msg.listId);
      }
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && isVerifiedGoogleUser(currentUser) && initialLoadSucceeded) {
      pushChanges().catch(() => {});
    }
  });
  window.addEventListener('online', () => {
    if (!isVerifiedGoogleUser(currentUser)) return;
    if (!initialLoadSucceeded && initialSyncFailedForUid === currentUser.uid) {
      performInitialSync(currentUser).catch(() => {});
    } else if (initialLoadSucceeded) {
      pushChanges().catch(() => {});
    }
  });
  window.addEventListener('offline', () => {
    if (!isVerifiedGoogleUser(currentUser)) return;
    setStatus('offline', 'Offline — changes are saved on this device and will sync automatically.');
  });
  document.addEventListener('change', (e) => {
    const id = e.target && e.target.id;
    if (id === 'voiceSelect' || id === 'amStoreSelect' || id === 'storePicker') {
      schedulePush();
    }
  });
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('#hhOpen')) {
      openDialog();
    }
  });
}

function injectShareShortcut() {
  const share = document.getElementById('shareList');
  if (share && !document.getElementById('hhOpen')) {
    const b = document.createElement('button');
    b.id = 'hhOpen';
    b.type = 'button';
    b.textContent = 'Account backup & household sharing';
    b.style.cssText = 'grid-column:1 / -1;';
    share.parentElement ? share.parentElement.append(b) : share.after(b);
  }
}

const GOOGLE_LOGO_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">'
  + '<path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>'
  + '<path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>'
  + '<path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>'
  + '<path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>'
  + '</svg>';

function ensureAuthGateEl() {
  let gate = document.getElementById('amAuthGate');
  if (!gate && document.body) {
    gate = document.createElement('div');
    gate.id = 'amAuthGate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'amAuthGateTitle');
    document.body.prepend(gate);
  }
  return gate;
}

function promptSignInForFeature(title, message) {
  if (isVerifiedGoogleUser(currentUser)) return false;
  let dlg = document.getElementById('amSignInFeatureDialog');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'amSignInFeatureDialog';
    document.body.appendChild(dlg);
  }
  const heading = title || 'Sign in with Google';
  const desc = message || 'You’re using AisleAgent without signing in. Local device preferences stay saved here; sign in with Google to save cloud backups and unlock sharing.';
  dlg.innerHTML = ''
    + '<h3 style="margin:0 0 .45rem;font-size:1.12rem">' + escHtml(heading) + '</h3>'
    + '<p style="margin:0 0 1rem;font-size:.9rem;color:var(--muted);line-height:1.48">' + escHtml(desc) + '</p>'
    + '<div style="display:flex;gap:.55rem;justify-content:flex-end;flex-wrap:wrap">'
    + '  <button type="button" class="list-btn" id="amFeatSignInCancel" style="min-height:46px">Not now</button>'
    + '  <button type="button" class="add-btn primary" id="amFeatSignInGoogle" style="min-height:46px;display:inline-flex;align-items:center;gap:.45rem">'
    +      GOOGLE_LOGO_SVG
    + '    <span>Sign in with Google</span>'
    + '  </button>'
    + '</div>';
  const btnCancel = dlg.querySelector('#amFeatSignInCancel');
  const btnGo = dlg.querySelector('#amFeatSignInGoogle');
  if (btnCancel) btnCancel.onclick = () => dlg.close();
  if (btnGo) {
    btnGo.onclick = async () => {
      btnGo.disabled = true;
      try {
        await signInWithGoogle();
        if (dlg.open) dlg.close();
      } catch (err) {
        notifyToast(err instanceof Error ? err.message : 'Google sign-in failed.');
      } finally {
        btnGo.disabled = false;
      }
    };
  }
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.open = true;
  return true;
}

function requiresSignInForSharedList() {
  return Boolean(getPendingInviteCode()) || String(pendingOpenListId || '').indexOf('s~') === 0;
}

function enterGuestMode() {
  if (isVerifiedGoogleUser(currentUser)) return;
  if (requiresSignInForSharedList()) {
    guestMode = false;
    authGateError = 'Sign in with Google to join or view someone else’s shared list.';
    updateAuthGate();
    return;
  }
  guestMode = true;
  authGateError = '';
  applyingRemote = true;
  try {
    if (cfg.ownerUid) {
      resetLocalAccountData();
      cfg.ownerUid = '';
      cfg.joinedOwners = [];
      cfg.leftOwners = {};
      cfg.ownerNames = {};
      cfg.lastInviteCode = '';
      cfg.lastSyncAt = 0;
      saveCfg();
    } else {
      stripForeignListsFromStore();
    }
  } finally {
    applyingRemote = false;
  }
  updateAuthGate();
  redrawApp();
  notifyToast('Continuing without signing in — your list stays on this device. Cloud backup, templates, and sharing need sign-in.');
}

function openSignInGate() {
  guestMode = false;
  authGateError = '';
  updateAuthGate();
}

function updateAuthGate() {
  const gate = ensureAuthGateEl();
  if (!gate) return;

  const verified = isVerifiedGoogleUser(currentUser);
  const sharedSignInRequired = !verified && requiresSignInForSharedList();
  if (sharedSignInRequired && guestMode) {
    guestMode = false;
  }
  if (authReady && (verified || (guestMode && !sharedSignInRequired))) {
    gate.hidden = true;
    gate.setAttribute('data-state', 'unlocked');
    if (document.body) document.body.style.overflow = '';
    const unlockKey = verified ? currentUser.uid : 'guest';
    if (authGateUnlockedUid !== unlockKey) {
      authGateUnlockedUid = unlockKey;
      try {
        window.dispatchEvent(new CustomEvent('aislemate-auth-unlocked', { detail: { uid: verified ? currentUser.uid : null, guest: !verified } }));
      } catch {}
    }
    return;
  }

  gate.hidden = false;
  if (document.body) document.body.style.overflow = 'hidden';

  if (!authReady) {
    if (gate.getAttribute('data-state') === 'loading') return;
    gate.setAttribute('data-state', 'loading');
    gate.innerHTML = ''
      + '<div class="am-auth-card">'
      + '  <div class="am-auth-brand" aria-hidden="true">A</div>'
      + '  <div class="am-auth-spinner" aria-hidden="true"></div>'
      + '  <h2 id="amAuthGateTitle" class="am-auth-title">Checking your account…</h2>'
      + '  <p class="am-auth-desc" style="margin-bottom:0">Getting AisleAgent ready</p>'
      + '</div>';
    return;
  }

  const unverifiedEmail = Boolean(currentUser && !currentUser.isAnonymous && !currentUser.emailVerified);
  const pendingInvite = getPendingInviteCode();
  const pendingSharedList = String(pendingOpenListId || '').indexOf('s~') === 0;
  const effectiveError = authGateError || (unverifiedEmail ? 'Please verify your Google email address before continuing, or choose a different Google account.' : '');

  gate.setAttribute('data-state', 'signin');
  gate.innerHTML = ''
    + '<div class="am-auth-card">'
    + '  <div class="am-auth-brand" aria-hidden="true">A</div>'
    + '  <h2 id="amAuthGateTitle" class="am-auth-title">'
    +    (pendingInvite ? 'Sign in to view shared lists' : pendingSharedList ? 'Sign in to view shared list' : 'Sign in to AisleAgent')
    + '  </h2>'
    + (pendingInvite
        ? '  <p class="am-auth-invite-note">Someone invited you to share their shopping lists. Sign in with Google to connect—guests cannot view someone else’s list.</p>'
        : pendingSharedList
        ? '  <p class="am-auth-invite-note">Sign in with Google to open this shared shopping list—guests cannot view someone else’s list.</p>'
        : '  <p class="am-auth-desc">Back up your shopping lists, custom recipes, and store customisations securely in the cloud and keep everything perfectly in sync across all your phones and tablets.</p>'
          + '  <ul class="am-auth-points">'
          + '    <li>Automatic cloud backups &amp; multi-device sync</li>'
          + '    <li>Publish your custom recipes &amp; vote in the community</li>'
          + '    <li>Live household list sharing with family &amp; partners</li>'
          + '  </ul>')
    + '  <button type="button" class="am-auth-google-btn" id="btnAuthGateGoogle"' + (authGateBusy ? ' disabled' : '') + '>'
    +      GOOGLE_LOGO_SVG
    + '    <span>' + (authGateBusy ? 'Opening Google sign-in…' : 'Sign in with Google') + '</span>'
    + '  </button>'
    + (!unverifiedEmail && !sharedSignInRequired
        ? '  <button type="button" class="am-auth-guest-btn" id="btnAuthGateGuest"' + (authGateBusy ? ' disabled' : '') + '>Continue without signing in</button>'
          + '  <p class="am-auth-guest-note">Your list stays on this device. Cloud backup, templates, saved recipes, and sharing need sign-in.</p>'
        : !unverifiedEmail && sharedSignInRequired
        ? '  <button type="button" class="am-auth-guest-btn" id="btnAuthGateDeclineInvite"' + (authGateBusy ? ' disabled' : '') + '>'
          + (pendingInvite ? 'Decline invite &amp; continue without signing in' : 'Skip shared list &amp; continue without signing in')
          + '</button>'
          + '  <p class="am-auth-guest-note">Local device only — shared lists stay hidden, local settings stay here, and cloud sync &amp; sharing are off.</p>'
        : unverifiedEmail
        ? '  <button type="button" class="am-auth-secondary-btn" id="btnAuthGateSignOut">Use a different account</button>'
        : '')
    + '  <p class="am-auth-error" id="amAuthGateError" role="status" aria-live="polite"' + (effectiveError ? '' : ' hidden') + '>' + escHtml(effectiveError) + '</p>'
    + (!unverifiedEmail
        ? '  <label class="am-auth-consent" for="amAuthGateScanSharing">'
          + '    <input type="checkbox" id="amAuthGateScanSharing"' + (getScanSharingPref() ? ' checked' : '') + ' />'
          + '    <span class="am-auth-consent-copy">'
          + '      <strong>Share anonymous product scans</strong>'
          + '      <span>Helps improve AisleAgent. No personal details shared — toggle off anytime.</span>'
          + '    </span>'
          + '  </label>'
        : '')
    + '  <p class="am-auth-note">' + (sharedSignInRequired ? 'Shared lists require a Google account so only trusted members can view and edit them.' : 'If you start a list without signing in, signing in later saves it to your account.') + '</p>'
    + '  <p class="am-auth-legal"><a href="privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a> · <a href="terms-of-service.html" target="_blank" rel="noopener noreferrer">Terms of Service</a></p>'
    + '</div>';

  const scanSharingCb = gate.querySelector('#amAuthGateScanSharing');
  if (scanSharingCb) {
    scanSharingCb.onchange = () => {
      setScanSharingPref(Boolean(scanSharingCb.checked));
    };
  }

  const btnGoogle = gate.querySelector('#btnAuthGateGoogle');
  if (btnGoogle) {
    btnGoogle.onclick = async () => {
      authGateBusy = true;
      authGateError = '';
      updateAuthGate();
      try {
        await signInWithGoogle();
      } catch (err) {
        authGateError = err instanceof Error ? err.message : 'Google sign-in failed. Please try again.';
      } finally {
        authGateBusy = false;
        updateAuthGate();
      }
    };
  }

  const btnGuest = gate.querySelector('#btnAuthGateGuest');
  if (btnGuest) {
    btnGuest.onclick = () => {
      enterGuestMode();
    };
  }

  const btnDeclineInvite = gate.querySelector('#btnAuthGateDeclineInvite');
  if (btnDeclineInvite) {
    btnDeclineInvite.onclick = () => {
      setPendingInviteCode('');
      pendingOpenListId = '';
      authGateError = '';
      enterGuestMode();
    };
  }

  const btnAlt = gate.querySelector('#btnAuthGateSignOut');
  if (btnAlt) {
    btnAlt.onclick = async () => {
      authGateError = '';
      try {
        await signOutUser(true);
      } catch {
        authGateError = 'Could not sign out right now. Please try again.';
        updateAuthGate();
      }
    };
  }
}

// Listen to auth state changes (Google Sign-In only)
onAuthStateChanged(auth, (user) => {
  authReady = true;
  const prevUid = currentUser ? currentUser.uid : null;
  currentUser = user || null;
  const nextUid = user ? user.uid : null;
  if (!user) {
    scanQueue = [];
    seenThisShop.clear();
    if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
  }

  if (prevUid !== nextUid) {
    stopAllListeners();
    clearSyncTracking();
  }

  if (isVerifiedGoogleUser(user)) {
    guestMode = false;
    authGateError = '';
    syncPushRegistration();
    if (initialSyncDoneForUid !== user.uid) {
      performInitialSync(user).catch((err) => {
        console.warn('Sync start error:', err);
      });
    }
  } else {
    savedPushToken = '';
    // Covers sessions that ended without signOutUser (e.g. revoked or deleted elsewhere).
    if (!user && hasNativePush()) {
      try { window.NativeNotify.unregisterPush(); } catch {}
    }
    if (requiresSignInForSharedList()) {
      guestMode = false;
    }
    if (!guestMode) authGateUnlockedUid = null;
    applyingRemote = true;
    try {
      stripForeignListsFromStore();
    } finally {
      applyingRemote = false;
    }
    setStatus('idle', '');
  }

  updateAuthGate();
  renderCard();
  syncHeaderBtn();
  try {
    window.dispatchEvent(new CustomEvent('aislemate-cloud-state-changed', { detail: getState() }));
  } catch {}
});

function initDomHooks() {
  consumeNativeOpenList();
  hookSaveStore();
  injectShareShortcut();
  ensureCardMounted();
  updateAuthGate();
  if (typeof window.updateHeader === 'function') window.updateHeader();
  renderCard();
  syncHeaderBtn();
}

hookUiPrefEvents();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDomHooks);
} else {
  initDomHooks();
}
window.addEventListener('load', () => {
  hookSaveStore();
  injectShareShortcut();
  ensureCardMounted();
  updateAuthGate();
  if (typeof window.updateHeader === 'function') window.updateHeader();
  renderCard();
  syncHeaderBtn();
});

function getScanSharingPref() {
  try {
    return localStorage.getItem(SCAN_SHARING_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

function setScanSharingPref(on) {
  try {
    localStorage.setItem(SCAN_SHARING_PREF_KEY, on ? '1' : '0');
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent('aislemate-scan-sharing-changed', { detail: { on: Boolean(on), enabled: Boolean(on) } }));
  } catch {}
}

function canWriteAnonymousCommunityData() {
  return Boolean(
    authReady &&
    isVerifiedGoogleUser(currentUser) &&
    getScanSharingPref() &&
    (typeof navigator === 'undefined' || navigator.onLine !== false)
  );
}

const SCAN_Q_MAX=100, SCAN_FLUSH_N=10, SCAN_FLUSH_MS=15000,
      SCAN_RETRY_MS=30000;
let scanQueue=[];
let scanRetried=false;
let scanTimer=null;
const seenThisShop=new Set();

function scanLogGate(){
  const user=auth.currentUser;
  const signedIn=Boolean(user && !user.isAnonymous);
  let consentOn=true;
  try{consentOn=localStorage.getItem("aislemate-scan-sharing-v1")!=="0";}catch{consentOn=true;}
  return signedIn && consentOn;
}

function sanitiseScanField(v, max){
  return String(v||"").trim().replace(/\s+/g," ").slice(0, max);
}

function enqueueScanLog(input){
  if(!scanLogGate())return;
  const barcode=sanitiseScanField(input&&input.barcode, 64);
  const productName=sanitiseScanField(input&&input.productName, 120);
  const brand=sanitiseScanField(input&&input.brand, 80);
  const category=sanitiseScanField(input&&input.category, 80);
  // Aisle the user picked it up from (app aisle id, e.g. "dairy") and the
  // supermarket chain slug (e.g. "tesco") — never branch/location/PII.
  const aisle=sanitiseScanField(input&&input.aisle, 40).toLowerCase().replace(/[^a-z0-9_-]/g,"");
  const store=sanitiseScanField(input&&input.store, 40).toLowerCase().replace(/[^a-z0-9_-]/g,"");
  if(!barcode||!productName)return;
  if(seenThisShop.has(barcode))return;
  seenThisShop.add(barcode);
  if(scanQueue.length>=SCAN_Q_MAX)scanQueue.shift();
  scanQueue.push({barcode, productName, brand, category,
    ...(aisle?{aisle}:{}), ...(store?{store}:{})});
  if(scanQueue.length>=SCAN_FLUSH_N)flushScanLog();
  else if(!scanTimer)scanTimer=setTimeout(flushScanLog, SCAN_FLUSH_MS);
}
function flushScanLog(){
  if(scanTimer){clearTimeout(scanTimer);scanTimer=null;}
  if(!scanQueue.length)return;
  if(!scanLogGate()){scanQueue=[];return;}
  const docs=scanQueue.splice(0,scanQueue.length);
  const writeDocs=(list,includeAisleStore)=>{
    const batch=writeBatch(db);
    list.forEach(d=>batch.set(doc(collection(db,"scans")),{
      barcode:d.barcode,
      productName:d.productName,
      brand:d.brand,
      category:d.category,
      ...(includeAisleStore&&d.aisle?{aisle:d.aisle}:{}),
      ...(includeAisleStore&&d.store?{store:d.store}:{}),
      scannedAt:serverTimestamp()
    }));
    return batch.commit();
  };
  writeDocs(docs,true).then(()=>{scanRetried=false;}).catch(err=>{
    // Rules not yet re-published for aisle/store: retry once without the
    // optional fields so scan logs are not lost in the meantime.
    if(err?.code==="permission-denied"&&docs.some(d=>d.aisle||d.store)){
      writeDocs(docs,false).then(()=>{scanRetried=false;}).catch(()=>{});
      return;
    }
    console.warn("scan-log", err?.code==="permission-denied"
      ?"permission-denied":err?.code==="unavailable"
      ?"unavailable":"other");
    if(!scanRetried){
      scanRetried=true;
      setTimeout(()=>{if(scanLogGate()){scanQueue.unshift(...docs);flushScanLog();}}, SCAN_RETRY_MS);
    }
  });
}

function clearScanLogQueue(){
  scanQueue=[];
  if(scanTimer){clearTimeout(scanTimer);scanTimer=null;}
}

if(typeof window!=="undefined"){
  window.AisleScanLog={
    enqueue:enqueueScanLog,
    flush:flushScanLog,
    _test:{
      queue:()=>scanQueue.slice(),
      clear:()=>{scanQueue=[];},
      gate:()=>scanLogGate()
    }
  };
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")flushScanLog();});
  window.addEventListener("pagehide",()=>{flushScanLog();});
  window.addEventListener("aislemate-shop-completed",()=>{flushScanLog();seenThisShop.clear();});
  window.addEventListener("aislemate-scan-sharing-changed",(ev)=>{
    const d=ev&&ev.detail||{};
    if(d.on===false||d.enabled===false){clearScanLogQueue();}
  });
}

// Fire-and-forget anonymous barcode scan log. Strictly no uid/email/device/household IDs.
async function logAnonymousScan(input) {
  enqueueScanLog(input);
  return true;
}

// Fire-and-forget anonymous basket total comparison log. Strictly no uid/email/device/household IDs.
async function logAnonymousShopTotal(input) {
  try {
    if (!canWriteAnonymousCommunityData()) return false;
    const storeSlug = String((input && input.store) || 'other').trim().toLowerCase().replace(/[^a-z0-9\-_]/g, '').slice(0, 40) || 'other';
    const estimatedTotal = Number(input && input.estimatedTotal);
    const actualTotal = Number(input && input.actualTotal);
    const itemCount = Math.round(Number(input && input.itemCount));
    const currency = String((input && input.currency) || 'GBP').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'GBP';
    if (!Number.isFinite(estimatedTotal) || estimatedTotal < 0 || estimatedTotal > 5000) return false;
    if (!Number.isFinite(actualTotal) || actualTotal <= 0 || actualTotal > 5000) return false;
    if (!Number.isFinite(itemCount) || itemCount < 0 || itemCount > 500) return false;
    await addDoc(collection(db, 'shop_totals'), {
      store: storeSlug,
      estimatedTotal: Math.round(estimatedTotal * 100) / 100,
      actualTotal: Math.round(actualTotal * 100) / 100,
      itemCount,
      currency,
      recordedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

// Optional anonymous feedback submission for "Not really" review prompt. No PII stored.
async function logAnonymousFeedback(input) {
  try {
    if (!authReady || !isVerifiedGoogleUser(currentUser)) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    const message = clampText(input && input.message, 600, '');
    if (message.length < 3) return false;
    const rawContext = clampText(input && input.context, 40, 'end_of_shop').toLowerCase();
    const context = rawContext.replace(/[^a-z0-9_-]/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'end_of_shop';
    await addDoc(collection(db, 'feedback'), {
      message,
      context,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

function formatCommunityError(err, fallback) {
  const code = String((err && err.code) || '').toLowerCase();
  const msg = String((err && err.message) || '').trim();
  const low = msg.toLowerCase();
  if (
    !msg ||
    low === 'internal' ||
    low === 'unavailable' ||
    low === 'unknown' ||
    low === 'missing or insufficient permissions.' ||
    code === 'functions/internal' ||
    code === 'functions/unavailable' ||
    code === 'internal' ||
    code === 'unavailable' ||
    code === 'permission-denied' ||
    code === 'firestore/permission-denied'
  ) {
    return fallback;
  }
  return msg;
}

const COMMUNITY_CONSENT_VERSION = 'community-share-v1';
const COMMUNITY_DAILY_LIMIT = 10;
const COMMUNITY_DOWNVOTE_HIDE_THRESHOLD = 3;
const COMMUNITY_PHOTO_REPORT_HIDE_THRESHOLD = 2;
const COMMUNITY_PHOTO_REASONS = new Set(['inappropriate', 'not-food', 'spam', 'copyright']);
const COMMUNITY_SAFE_DATA_RX = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;

function buildCommunityPhotoPayload(recipe) {
  if (!recipe || typeof recipe !== 'object') return { payload: null, skippedUnverified: false };
  const rawThumb = typeof recipe.thumbnail === 'string' ? recipe.thumbnail.trim() : '';
  if (!rawThumb) return { payload: null, skippedUnverified: false };
  if (rawThumb.startsWith('data:')) {
    const isSafe = rawThumb.length <= 65000 && COMMUNITY_SAFE_DATA_RX.test(rawThumb);
    const mod = recipe.photoModeration;
    const isApproved = Boolean(
      isSafe && mod && mod.status === 'approved' && mod.communityEligible === true
    );
    if (!isApproved) {
      return { payload: null, skippedUnverified: true };
    }
    return {
      payload: {
        photoData: rawThumb,
        status: 'approved',
        reports: 0,
        moderation: 'on-device-v1',
      },
      skippedUnverified: false,
    };
  }
  if (rawThumb.startsWith('https://') && rawThumb.length <= 1000) {
    if (recipe.photoModeration && recipe.photoModeration.status === 'rejected') {
      return { payload: null, skippedUnverified: true };
    }
    return {
      payload: {
        photoUrl: rawThumb,
        status: 'approved',
        reports: 0,
        moderation: 'url-external',
      },
      skippedUnverified: false,
    };
  }
  return { payload: null, skippedUnverified: false };
}

function generateCommunitySubmissionId() {
  const bytes = new Uint8Array(18);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sanitizeRecipeSourceUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000 || !/^https?:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const href = parsed.toString();
    if (href.length < 8 || href.length > 1000) return '';
    return href;
  } catch {
    return '';
  }
}

function buildSanitizedCommunityRecipe(recipe) {
  if (!recipe || typeof recipe !== 'object' || Array.isArray(recipe)) {
    throw new Error('Could not read the recipe details.');
  }
  const title = clampText(recipe.name !== undefined ? recipe.name : recipe.title, 160, '');
  if (!title) throw new Error('Add a recipe name before sharing with the community.');
  const sourceUrl = sanitizeRecipeSourceUrl(recipe.sourceUrl || (recipe.attribution && recipe.attribution.url));
  const instructions = sourceUrl
    ? ''
    : clampText(recipe.instructions !== undefined ? recipe.instructions : recipe.method, 5000, '');
  if (!sourceUrl && !instructions) {
    throw new Error('Add cooking instructions or a source recipe link before sharing with the community.');
  }
  const rawIngs = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  const ingredients = rawIngs
    .map((item) => {
      if (typeof item === 'string') return clampText(item, 300, '');
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const display = clampText(item.display, 300, '');
        if (display) return display;
        const qty = item.qty !== undefined && item.qty !== null ? clampText(String(item.qty), 20, '') : '';
        const unit = clampText(item.unit, 30, '');
        const name = clampText(item.name, 200, '');
        return clampText([qty, unit, name].filter(Boolean).join(' ').trim(), 300, '');
      }
      return '';
    })
    .filter(Boolean)
    .slice(0, 50);
  if (!ingredients.length) throw new Error('Add at least one ingredient before sharing with the community.');

  const docData = {
    title,
    ingredients,
    status: 'approved',
    upvotes: 0,
    downvotes: 0,
    consentVersion: COMMUNITY_CONSENT_VERSION,
    source: 'user-community',
  };
  if (sourceUrl) docData.sourceUrl = sourceUrl;
  else docData.instructions = instructions;

  if (typeof recipe.servings === 'number' && Number.isFinite(recipe.servings) && recipe.servings >= 1 && recipe.servings <= 20) {
    docData.servings = recipe.servings;
  }
  if (typeof recipe.prepTimeMins === 'number' && Number.isFinite(recipe.prepTimeMins) && recipe.prepTimeMins >= 0 && recipe.prepTimeMins <= 1440) {
    docData.prepTimeMins = recipe.prepTimeMins;
  }
  if (typeof recipe.cookTimeMins === 'number' && Number.isFinite(recipe.cookTimeMins) && recipe.cookTimeMins >= 0 && recipe.cookTimeMins <= 1440) {
    docData.cookTimeMins = recipe.cookTimeMins;
  }
  const category = clampText(recipe.category, 40, '');
  const mealType = clampText(recipe.mealType, 40, '');
  const cuisine = clampText(recipe.cuisine, 60, '');
  const allergenNotes = clampText(recipe.allergenNotes, 600, '');
  if (category) docData.category = category;
  if (mealType) docData.mealType = mealType;
  if (cuisine) docData.cuisine = cuisine;
  if (allergenNotes) docData.allergenNotes = allergenNotes;

  if (recipe.dietary && typeof recipe.dietary === 'object' && !Array.isArray(recipe.dietary)) {
    const allowedFlags = ['vegetarian', 'vegan', 'glutenFree', 'dairyFree', 'nutFree', 'halal', 'kosher'];
    const cleanDietary = {};
    for (const k of allowedFlags) {
      if (typeof recipe.dietary[k] === 'boolean') cleanDietary[k] = recipe.dietary[k];
    }
    if (Object.keys(cleanDietary).length) docData.dietary = cleanDietary;
  }
  return docData;
}

async function withdrawAllOwnCommunityRecipes(uid) {
  if (!uid) return;
  const sharesSnap = await getDocs(query(collection(db, 'spaces', uid, 'communityRecipeShares'), limit(100)));
  if (sharesSnap.empty) return;
  const docs = sharesSnap.docs || [];
  for (let i = 0; i < docs.length; i += 100) {
    const batch = writeBatch(db);
    docs.slice(i, i + 100).forEach((d) => {
      const data = d.data() || {};
      const sid = /^[a-f0-9]{36}$/.test(data.submissionId || '') ? data.submissionId : d.id;
      if (/^[a-f0-9]{36}$/.test(sid)) {
        batch.update(doc(db, 'community_recipes', sid), { status: 'withdrawn' });
        batch.set(doc(db, 'community_recipe_withdrawals', sid), { withdrawnAt: serverTimestamp() });
      }
      batch.delete(d.ref);
    });
    await batch.commit();
  }
}

let ownShareCacheUid = null;
let ownShareCacheAt = 0;
let ownShareCacheByRecipeId = null;
let ownShareCacheDocs = null;
let ownShareCachePromise = null;
const OWN_SHARE_CACHE_TTL_MS = 60 * 1000;

function invalidateOwnCommunityShareCache() {
  ownShareCacheUid = null;
  ownShareCacheAt = 0;
  ownShareCacheByRecipeId = null;
  ownShareCacheDocs = null;
  ownShareCachePromise = null;
}

function buildOwnShareMap(docs) {
  const byRecipeId = {};
  for (const entry of docs) {
    if (!entry || !entry.recipeId) continue;
    const prev = byRecipeId[entry.recipeId];
    if (!prev || (entry.sharedAtMs || 0) >= (prev.sharedAtMs || 0)) {
      byRecipeId[entry.recipeId] = {
        submissionId: entry.submissionId,
        status: entry.status,
        sharedAtMs: entry.sharedAtMs || 0,
      };
    }
  }
  return byRecipeId;
}

async function loadOwnCommunityShareEntries(forceRefresh = false) {
  if (!isVerifiedGoogleUser(currentUser)) return [];
  const uid = currentUser.uid;
  const fresh = !forceRefresh
    && ownShareCacheUid === uid
    && Array.isArray(ownShareCacheDocs)
    && (Date.now() - ownShareCacheAt) < OWN_SHARE_CACHE_TTL_MS;
  if (fresh) return ownShareCacheDocs;
  if (ownShareCachePromise && ownShareCacheUid === uid && !forceRefresh) return ownShareCachePromise;
  ownShareCacheUid = uid;
  const task = (async () => {
    const sharesSnap = await getDocs(query(collection(db, 'spaces', uid, 'communityRecipeShares'), limit(100)));
    const entries = (sharesSnap.docs || []).map((d) => {
      const m = d.data() || {};
      const sharedAtMs = m.sharedAt && typeof m.sharedAt.toMillis === 'function' ? m.sharedAt.toMillis() : 0;
      return {
        id: d.id,
        recipeId: m.recipeId ? String(m.recipeId) : '',
        submissionId: m.submissionId ? String(m.submissionId) : d.id,
        status: m.status ? String(m.status) : 'approved',
        sharedAtMs,
      };
    });
    if (ownShareCacheUid === uid) {
      ownShareCacheDocs = entries;
      ownShareCacheByRecipeId = buildOwnShareMap(entries);
      ownShareCacheAt = Date.now();
    }
    return entries;
  })();
  ownShareCachePromise = task;
  try {
    return await task;
  } finally {
    if (ownShareCachePromise === task) ownShareCachePromise = null;
  }
}

async function listOwnCommunityRecipeShares(forceRefresh = false) {
  if (!isVerifiedGoogleUser(currentUser)) return {};
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return ownShareCacheUid === currentUser.uid && ownShareCacheByRecipeId
      ? { ...ownShareCacheByRecipeId }
      : {};
  }
  try {
    await loadOwnCommunityShareEntries(forceRefresh);
    return ownShareCacheUid === currentUser.uid && ownShareCacheByRecipeId
      ? { ...ownShareCacheByRecipeId }
      : {};
  } catch (err) {
    throw new Error(formatCommunityError(err, 'Could not check your shared recipes right now.'));
  }
}

async function shareCommunityRecipe(recipeId, recipe) {
  if (!isVerifiedGoogleUser(currentUser)) {
    throw new Error('Sign in with Google before sharing a recipe.');
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are offline. Reconnect, then share again; your private recipe is unchanged.');
  }
  const uid = currentUser.uid;
  const rid = clampText(recipeId, 128, '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!rid) throw new Error('Could not identify this private recipe.');
  if (pushTimer) {
    clearTimeout(pushTimer);
    pushTimer = null;
  }
  if (pushInFlightPromise) {
    await pushInFlightPromise.catch(() => {});
  }
  if (!seenRecipes.has(rid)) {
    await pushChanges();
  }
  if (!seenRecipes.has(rid)) {
    throw new Error('Wait for your private recipe to sync, then try sharing again.');
  }

  const communityPayload = buildSanitizedCommunityRecipe(recipe);

  try {
    const shareEntries = await loadOwnCommunityShareEntries(false);
    const todayPrefix = new Date().toISOString().slice(0, 10);
    let todayCount = 0;

    for (const mapping of shareEntries) {
      if (mapping.sharedAtMs && new Date(mapping.sharedAtMs).toISOString().slice(0, 10) === todayPrefix) todayCount++;

      if (mapping.recipeId === rid && mapping.status !== 'withdrawn' && /^[a-f0-9]{36}$/.test(mapping.submissionId || '')) {
        let liveStatus = mapping.status || 'approved';
        try {
          const liveSnap = await getDoc(doc(db, 'community_recipes', mapping.submissionId));
          if (liveSnap.exists() && liveSnap.data().status) liveStatus = liveSnap.data().status;
        } catch {}
        if (liveStatus !== 'withdrawn') {
          return { submissionId: mapping.submissionId, status: liveStatus, duplicate: true };
        }
      }
    }

    if (todayCount >= COMMUNITY_DAILY_LIMIT) {
      throw new Error('Daily community recipe limit reached. Please try again tomorrow.');
    }

    const submissionId = generateCommunitySubmissionId();
    const { payload: photoPayload, skippedUnverified } = buildCommunityPhotoPayload(recipe);
    const recipeDocData = {
      ...communityPayload,
      submittedAt: serverTimestamp(),
    };
    if (photoPayload) {
      recipeDocData.hasPhoto = true;
      recipeDocData.photoStatus = 'approved';
      recipeDocData.photoReports = 0;
      recipeDocData.photoModeration = photoPayload.moderation;
    }
    const batch = writeBatch(db);
    batch.set(doc(db, 'community_recipes', submissionId), recipeDocData);
    if (photoPayload) {
      batch.set(doc(db, 'community_recipe_photos', submissionId), {
        ...photoPayload,
        submittedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'spaces', uid, 'communityRecipeShares', submissionId), {
      ownerId: uid,
      recipeId: rid,
      submissionId,
      status: 'approved',
      consentVersion: COMMUNITY_CONSENT_VERSION,
      sharedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    const entry = { id: submissionId, recipeId: rid, submissionId, status: 'approved', sharedAtMs: Date.now() };
    if (ownShareCacheUid === uid && Array.isArray(ownShareCacheDocs)) {
      ownShareCacheDocs = [...ownShareCacheDocs, entry];
      ownShareCacheByRecipeId = buildOwnShareMap(ownShareCacheDocs);
      ownShareCacheAt = Date.now();
    } else {
      ownShareCacheUid = uid;
      ownShareCacheDocs = [entry];
      ownShareCacheByRecipeId = buildOwnShareMap(ownShareCacheDocs);
      ownShareCacheAt = Date.now();
    }
    return { submissionId, status: 'approved', duplicate: false, hasPhoto: Boolean(photoPayload), photoSkippedUnverified: skippedUnverified };
  } catch (err) {
    throw new Error(formatCommunityError(
      err,
      'Could not publish to the community right now. Check your connection and Firestore rules, then try again.'
    ));
  }
}

async function withdrawCommunityRecipe(recipeId) {
  if (!isVerifiedGoogleUser(currentUser)) {
    throw new Error('Sign in with Google before withdrawing a recipe.');
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are offline. Reconnect, then retry withdrawal; your private recipe is unchanged.');
  }
  const uid = currentUser.uid;
  const rid = clampText(recipeId, 128, '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!rid) throw new Error('Could not identify this private recipe.');

  try {
    const sharesSnap = await getDocs(query(collection(db, 'spaces', uid, 'communityRecipeShares'), where('recipeId', '==', rid), limit(20)));
    const active = (sharesSnap.docs || []).filter((d) => {
      const s = d.data() || {};
      return s.status !== 'withdrawn' && /^[a-f0-9]{36}$/.test(s.submissionId || '');
    });
    if (!active.length) {
      throw new Error('This recipe has no active community share.');
    }
    const withdrawnIds = new Set();
    const photoChecks = await Promise.all(active.map(async (d) => {
      const sid = d.data().submissionId;
      try {
        const snap = await getDoc(doc(db, 'community_recipe_photos', sid));
        return snap.exists() ? sid : null;
      } catch {
        return null;
      }
    }));
    const photoSids = new Set(photoChecks.filter(Boolean));
    const batch = writeBatch(db);
    for (const d of active) {
      const sid = d.data().submissionId;
      withdrawnIds.add(sid);
      batch.set(doc(db, 'community_recipe_withdrawals', sid), { withdrawnAt: serverTimestamp() });
      batch.update(doc(db, 'community_recipes', sid), { status: 'withdrawn' });
      if (photoSids.has(sid)) {
        batch.update(doc(db, 'community_recipe_photos', sid), { status: 'withdrawn' });
      }
      batch.update(d.ref, { status: 'withdrawn', updatedAt: serverTimestamp() });
    }
    await batch.commit();
    if (ownShareCacheUid === uid && Array.isArray(ownShareCacheDocs)) {
      ownShareCacheDocs = ownShareCacheDocs.map((e) => (
        withdrawnIds.has(e.submissionId) || e.recipeId === rid ? { ...e, status: 'withdrawn' } : e
      ));
      ownShareCacheByRecipeId = buildOwnShareMap(ownShareCacheDocs);
      ownShareCacheAt = Date.now();
    } else {
      invalidateOwnCommunityShareCache();
    }
    return { status: 'withdrawn' };
  } catch (err) {
    throw new Error(formatCommunityError(
      err,
      'Could not withdraw the community recipe right now. Please try again shortly.'
    ));
  }
}

async function getCommunityRecipeShareStatus(recipeId) {
  if (!isVerifiedGoogleUser(currentUser)) throw new Error('Sign in to check the community share.');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Reconnect to check the community share.');
  const uid = currentUser.uid;
  const rid = clampText(recipeId, 128, '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!rid) throw new Error('Could not identify this private recipe.');

  try {
    let latest = null;
    if (ownShareCacheUid === uid && ownShareCacheByRecipeId && (Date.now() - ownShareCacheAt) < OWN_SHARE_CACHE_TTL_MS) {
      latest = ownShareCacheByRecipeId[rid] || null;
      if (!latest) return { status: null };
    } else {
      const sharesSnap = await getDocs(query(collection(db, 'spaces', uid, 'communityRecipeShares'), where('recipeId', '==', rid), limit(20)));
      if (sharesSnap.empty) return { status: null };
      const sorted = [...sharesSnap.docs].sort((a, b) => {
        const am = a.data().sharedAt && typeof a.data().sharedAt.toMillis === 'function' ? a.data().sharedAt.toMillis() : 0;
        const bm = b.data().sharedAt && typeof b.data().sharedAt.toMillis === 'function' ? b.data().sharedAt.toMillis() : 0;
        return bm - am;
      });
      const raw = sorted[0].data() || {};
      latest = { status: raw.status || null, submissionId: raw.submissionId || sorted[0].id };
    }
    const sid = latest.submissionId;
    if (latest.status === 'withdrawn') return { status: 'withdrawn', submissionId: sid };
    if (!/^[a-f0-9]{36}$/.test(sid)) return { status: latest.status || null };
    const [communitySnap, tombstone] = await Promise.all([
      getDoc(doc(db, 'community_recipes', sid)),
      getDoc(doc(db, 'community_recipe_withdrawals', sid)),
    ]);
    if (tombstone.exists()) return { status: 'withdrawn', submissionId: sid };
    if (!communitySnap.exists()) return { status: latest.status || 'approved', submissionId: sid };
    const cdata = communitySnap.data() || {};
    return {
      status: cdata.status || latest.status || 'approved',
      submissionId: sid,
      upvotes: Math.max(0, Number(cdata.upvotes) || 0),
      downvotes: Math.max(0, Number(cdata.downvotes) || 0),
    };
  } catch (err) {
    throw new Error(formatCommunityError(err, 'Could not check the community share right now.'));
  }
}

function parseCommunityRecipeDoc(d) {
  if (!d || !/^[a-f0-9]{36}$/.test(d.id)) return null;
  const data = d.data() || {};
  if (data.status !== 'approved' || data.source !== 'user-community' || data.consentVersion !== COMMUNITY_CONSENT_VERSION) return null;
  const sourceUrl = sanitizeRecipeSourceUrl(data.sourceUrl);
  const hasInstructions = Boolean(data.instructions && String(data.instructions).trim());
  if (!data.title || !Array.isArray(data.ingredients) || !data.ingredients.length || (!sourceUrl && !hasInstructions)) return null;
  const upvotes = Math.max(0, Number(data.upvotes) || 0);
  const downvotes = Math.max(0, Number(data.downvotes) || 0);
  if (downvotes >= COMMUNITY_DOWNVOTE_HIDE_THRESHOLD && (downvotes - upvotes) >= COMMUNITY_DOWNVOTE_HIDE_THRESHOLD) return null;
  return {
    id: d.id,
    title: String(data.title),
    ingredients: data.ingredients.map((item) => String(item)),
    instructions: sourceUrl ? '' : String(data.instructions),
    sourceUrl: sourceUrl || undefined,
    status: 'approved',
    source: 'user-community',
    upvotes,
    downvotes,
    servings: typeof data.servings === 'number' ? data.servings : undefined,
    prepTimeMins: typeof data.prepTimeMins === 'number' ? data.prepTimeMins : undefined,
    cookTimeMins: typeof data.cookTimeMins === 'number' ? data.cookTimeMins : undefined,
    category: data.category ? String(data.category) : undefined,
    mealType: data.mealType ? String(data.mealType) : undefined,
    cuisine: data.cuisine ? String(data.cuisine) : undefined,
    dietary: data.dietary && typeof data.dietary === 'object' ? data.dietary : undefined,
    allergenNotes: data.allergenNotes ? String(data.allergenNotes) : undefined,
    hasPhoto: Boolean(data.hasPhoto && data.photoStatus !== 'hidden'),
    photoStatus: data.photoStatus ? String(data.photoStatus) : undefined,
    photoReports: Math.max(0, Number(data.photoReports) || 0),
    photoModeration: data.photoModeration ? String(data.photoModeration) : undefined,
  };
}

async function listPublishedCommunityRecipesPage(options = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You are offline.');
  const rawSize = Number(options && options.pageSize);
  const pageSize = Number.isFinite(rawSize) ? Math.min(100, Math.max(1, Math.floor(rawSize))) : 25;
  const cursor = options && options.cursor ? options.cursor : null;
  const colRef = collection(db, 'community_recipes');
  const buildIndexedQuery = () => {
    const constraints = [where('status', '==', 'approved'), orderBy('upvotes', 'desc'), orderBy(documentId())];
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(pageSize));
    return query(colRef, ...constraints);
  };
  const buildFallbackQuery = () => {
    const constraints = [where('status', '==', 'approved'), orderBy(documentId())];
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(pageSize));
    return query(colRef, ...constraints);
  };
  try {
    let snap;
    try {
      snap = await getDocs(buildIndexedQuery());
    } catch (indexErr) {
      if (indexErr && indexErr.code === 'failed-precondition') {
        snap = await getDocs(buildFallbackQuery());
      } else {
        throw indexErr;
      }
    }
    const rawDocs = snap.docs || [];
    const recipes = [];
    for (const d of rawDocs) {
      const parsed = parseCommunityRecipeDoc(d);
      if (parsed) recipes.push(parsed);
    }
    recipes.sort((a, b) => ((b.upvotes - b.downvotes) - (a.upvotes - a.downvotes)) || a.title.localeCompare(b.title));
    return {
      recipes,
      nextCursor: rawDocs.length ? rawDocs[rawDocs.length - 1] : null,
      hasMore: rawDocs.length === pageSize,
    };
  } catch (err) {
    throw new Error(formatCommunityError(err, 'Community recipes are unavailable right now.'));
  }
}

async function listPublishedCommunityRecipes() {
  const page = await listPublishedCommunityRecipesPage({ pageSize: 25 });
  return page.recipes;
}

async function getMyCommunityRecipeVote(submissionId) {
  if (!isVerifiedGoogleUser(currentUser)) return 0;
  const sid = clampText(submissionId, 64, '').replace(/[^a-f0-9]/g, '');
  if (!/^[a-f0-9]{36}$/.test(sid)) return 0;
  try {
    const snap = await getDoc(doc(db, 'community_recipes', sid, 'votes', currentUser.uid));
    if (!snap.exists()) return 0;
    const v = snap.data() && snap.data().vote;
    return v === 1 || v === -1 ? v : 0;
  } catch {
    return 0;
  }
}

async function voteCommunityRecipe(submissionId, desiredVote) {
  if (!isVerifiedGoogleUser(currentUser)) {
    throw new Error('Sign in with Google to vote on community recipes.');
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are offline. Reconnect to save your vote.');
  }
  const sid = clampText(submissionId, 64, '').replace(/[^a-f0-9]/g, '');
  if (!/^[a-f0-9]{36}$/.test(sid)) {
    throw new Error('Could not identify this community recipe.');
  }
  if (desiredVote !== 1 && desiredVote !== -1 && desiredVote !== 0) {
    throw new Error('Vote must be helpful or poor.');
  }
  const uid = currentUser.uid;
  const recipeRef = doc(db, 'community_recipes', sid);
  const voteRef = doc(db, 'community_recipes', sid, 'votes', uid);

  try {
    return await runTransaction(db, async (tx) => {
      const [recipeSnap, voteSnap] = await Promise.all([tx.get(recipeRef), tx.get(voteRef)]);
      if (!recipeSnap.exists()) throw new Error('This community recipe is no longer available.');
      const recipe = recipeSnap.data() || {};
      if (recipe.status !== 'approved') throw new Error('This community recipe is no longer published.');
      const oldVote = voteSnap.exists() && (voteSnap.data().vote === 1 || voteSnap.data().vote === -1) ? voteSnap.data().vote : 0;
      const nextVote = desiredVote === oldVote ? 0 : desiredVote;
      const upvotes = Math.max(0, (Number(recipe.upvotes) || 0) + (nextVote === 1 ? 1 : 0) - (oldVote === 1 ? 1 : 0));
      const downvotes = Math.max(0, (Number(recipe.downvotes) || 0) + (nextVote === -1 ? 1 : 0) - (oldVote === -1 ? 1 : 0));
      const nextStatus = (downvotes >= COMMUNITY_DOWNVOTE_HIDE_THRESHOLD && (downvotes - upvotes) >= COMMUNITY_DOWNVOTE_HIDE_THRESHOLD)
        ? 'hidden'
        : 'approved';

      if (nextVote === 0) tx.delete(voteRef);
      else tx.set(voteRef, { ownerId: uid, vote: nextVote, updatedAt: serverTimestamp() });
      tx.update(recipeRef, { upvotes, downvotes, status: nextStatus });

      return {
        submissionId: sid,
        upvotes,
        downvotes,
        userVote: nextVote,
        status: nextStatus,
        hidden: nextStatus === 'hidden',
      };
    });
  } catch (err) {
    throw new Error(formatCommunityError(err, 'Could not save your vote right now. Please try again.'));
  }
}

async function getCommunityRecipePhoto(submissionId) {
  const sid = clampText(submissionId, 64, '').replace(/[^a-f0-9]/g, '');
  if (!/^[a-f0-9]{36}$/.test(sid)) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const snap = await getDoc(doc(db, 'community_recipe_photos', sid));
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    if (data.status === 'hidden') return { status: 'hidden', reports: Math.max(0, Number(data.reports) || 0) };
    if (data.status !== 'approved') return null;
    const photoData = typeof data.photoData === 'string' && COMMUNITY_SAFE_DATA_RX.test(data.photoData) && data.photoData.length <= 65000
      ? data.photoData
      : '';
    const photoUrl = typeof data.photoUrl === 'string' && data.photoUrl.startsWith('https://') && data.photoUrl.length <= 1000
      ? data.photoUrl
      : '';
    if (!photoData && !photoUrl) return null;
    return {
      status: 'approved',
      photoData,
      photoUrl,
      moderation: data.moderation ? String(data.moderation) : '',
      reports: Math.max(0, Number(data.reports) || 0),
    };
  } catch {
    return null;
  }
}

async function reportCommunityRecipePhoto(submissionId, reason) {
  if (!isVerifiedGoogleUser(currentUser)) {
    throw new Error('Sign in with Google to report a photo.');
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are offline. Reconnect to report this photo.');
  }
  const sid = clampText(submissionId, 64, '').replace(/[^a-f0-9]/g, '');
  if (!/^[a-f0-9]{36}$/.test(sid)) {
    throw new Error('Could not identify this community photo.');
  }
  const cleanReason = COMMUNITY_PHOTO_REASONS.has(reason) ? reason : 'inappropriate';
  const uid = currentUser.uid;
  const photoRef = doc(db, 'community_recipe_photos', sid);
  const reportRef = doc(db, 'community_recipe_photos', sid, 'reports', uid);
  const recipeRef = doc(db, 'community_recipes', sid);

  try {
    return await runTransaction(db, async (tx) => {
      const recipeSnap = await tx.get(recipeRef);
      if (!recipeSnap.exists() || recipeSnap.data().status !== 'approved') {
        throw new Error('This community recipe is no longer available.');
      }
      if (recipeSnap.data().photoStatus === 'hidden') {
        return { submissionId: sid, reports: Math.max(0, Number(recipeSnap.data().photoReports) || 2), status: 'hidden', hidden: true, alreadyReported: false };
      }
      const [photoSnap, reportSnap] = await Promise.all([
        tx.get(photoRef),
        tx.get(reportRef),
      ]);
      if (!photoSnap.exists()) throw new Error('This photo is no longer available.');
      const photo = photoSnap.data() || {};
      if (photo.status === 'hidden') {
        return { submissionId: sid, reports: Math.max(0, Number(photo.reports) || 0), status: 'hidden', hidden: true, alreadyReported: reportSnap.exists() };
      }
      if (photo.status !== 'approved') throw new Error('This photo is no longer published.');
      if (reportSnap.exists()) {
        return {
          submissionId: sid,
          reports: Math.max(0, Number(photo.reports) || 0),
          status: photo.status,
          hidden: false,
          alreadyReported: true,
        };
      }
      const nextReports = Math.max(0, Number(photo.reports) || 0) + 1;
      const nextStatus = nextReports >= COMMUNITY_PHOTO_REPORT_HIDE_THRESHOLD ? 'hidden' : 'approved';
      tx.set(reportRef, { ownerId: uid, reason: cleanReason, createdAt: serverTimestamp() });
      tx.update(photoRef, { reports: nextReports, status: nextStatus });
      if (recipeSnap.exists() && recipeSnap.data().status === 'approved') {
        tx.update(recipeRef, { photoReports: nextReports, photoStatus: nextStatus });
      }
      return {
        submissionId: sid,
        reports: nextReports,
        status: nextStatus,
        hidden: nextStatus === 'hidden',
        alreadyReported: false,
      };
    });
  } catch (err) {
    throw new Error(formatCommunityError(err, 'Could not submit your photo report right now. Please try again.'));
  }
}

window.AisleHouseholdSync = {
  isSignedIn,
  isGuestMode,
  canSaveAndShare,
  getScanSharingPref,
  setScanSharingPref,
  logAnonymousScan,
  logAnonymousShopTotal,
  logAnonymousFeedback,
  shareCommunityRecipe,
  withdrawCommunityRecipe,
  getCommunityRecipeShareStatus,
  listOwnCommunityRecipeShares,
  listPublishedCommunityRecipes,
  listPublishedCommunityRecipesPage,
  getMyCommunityRecipeVote,
  voteCommunityRecipe,
  getCommunityRecipePhoto,
  reportCommunityRecipePhoto,
  enterGuestMode,
  openSignInGate,
  promptSignInForFeature,
  signInWithGoogle,
  signOutUser,
  deleteAccountAndData,
  createInvite,
  revokeInvite,
  getInviteUrl,
  getPendingInviteCode,
  joinHousehold,
  acceptInviteCode,
  getMyDisplayName: () => (currentUser ? getDisplayName(currentUser) : ''),
  removeMember,
  leaveHousehold,
  confirmRemoveMember,
  confirmLeaveHousehold,
  openListFromNotification,
  getListOwnerInfo,
  getState,
  flushNow: () => pushChanges(),
  schedulePush,
  openDialog,
  renderCard,
  syncHeaderBtn,
};
