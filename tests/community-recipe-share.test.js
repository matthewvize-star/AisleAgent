'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const path = require('node:path');

function fakeFunctions() {
  const documents = new Map();
  function makeTimestamp(ms) {
    return {
      _ms: ms,
      toMillis: () => ms,
    };
  }
  const Timestamp = {
    fromMillis: (ms) => makeTimestamp(ms),
    now: () => makeTimestamp(Date.now()),
  };
  function snapshot(ref) {
    const data = documents.get(ref.path);
    return { ref, id: ref.path.split('/').pop(), exists: data !== undefined, data: () => data };
  }
  function ref(docPath) {
    return {
      path: docPath,
      get: async () => snapshot(ref(docPath)),
      set: async (data) => documents.set(docPath, data),
      update: async (data) => documents.set(docPath, { ...documents.get(docPath), ...data }),
      delete: async () => documents.delete(docPath),
    };
  }
  function collection(prefix) {
    const q = {
      prefix,
      filters: [],
      max: Infinity,
      cursor: null,
      orderField: '__name__',
      where(field, op, value) {
        this.filters.push({ field, op, value });
        return this;
      },
      orderBy(field = '__name__') {
        this.orderField = field;
        return this;
      },
      limit(n) {
        this.max = n;
        return this;
      },
      startAfter(docOrId) {
        this.cursor = docOrId && typeof docOrId === 'object' && 'id' in docOrId ? docOrId : docOrId;
        return this;
      },
      async get() {
        let docs = [...documents.keys()]
          .filter((p) => p.startsWith(`${prefix}/`) && !p.slice(prefix.length + 1).includes('/'))
          .sort()
          .map((p) => snapshot(ref(p)));

        for (const f of this.filters) {
          docs = docs.filter((d) => {
            const val = d.data() ? d.data()[f.field] : undefined;
            if (f.op === '==') return val === f.value;
            if (f.op === '<') {
              const lhs = val && typeof val.toMillis === 'function' ? val.toMillis() : val;
              const rhs = f.value && typeof f.value.toMillis === 'function' ? f.value.toMillis() : f.value;
              return typeof lhs === 'number' && typeof rhs === 'number' && lhs < rhs;
            }
            throw new Error(`Unsupported query operator ${f.op}`);
          });
        }

        if (this.orderField === 'submittedAt') {
          docs.sort((a, b) => (a.data().submittedAt?.toMillis?.() || 0) - (b.data().submittedAt?.toMillis?.() || 0));
        }

        if (this.cursor) {
          if (typeof this.cursor === 'string') {
            docs = docs.filter((d) => d.id > this.cursor);
          } else {
            const idx = docs.findIndex((d) => d.id === this.cursor.id);
            if (idx >= 0) docs = docs.slice(idx + 1);
          }
        }
        docs = docs.slice(0, this.max);
        return { docs, size: docs.length, empty: docs.length === 0 };
      },
    };
    return q;
  }
  const db = {
    doc: ref,
    collection,
    async runTransaction(fn) {
      return fn({
        get: (target) => target.get(),
        getAll: (...targets) => Promise.all(targets.map((target) => target.get())),
        create: (target, data) => { if (documents.has(target.path)) throw new Error('Already exists'); documents.set(target.path, data); },
        set: (target, data) => documents.set(target.path, data),
        update: (target, data) => documents.set(target.path, { ...documents.get(target.path), ...data }),
        delete: (target) => documents.delete(target.path),
      });
    },
  };
  class HttpsError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }
  const modules = {
    'firebase-admin/app': { initializeApp: () => ({}) },
    'firebase-admin/firestore': {
      getFirestore: () => db,
      FieldValue: { serverTimestamp: () => Timestamp.now() },
      FieldPath: { documentId: () => '__name__' },
      Timestamp,
    },
    'firebase-admin/messaging': { getMessaging: () => ({}) },
    'firebase-functions/v2/firestore': { onDocumentWritten: (options, handler) => ({ run: handler }) },
    'firebase-functions/v2/https': { onCall: (options, handler) => ({ run: handler }), HttpsError },
    'firebase-functions/v2/scheduler': { onSchedule: (options, handler) => ({ run: handler }) },
    'firebase-functions/logger': { warn() {}, info() {} },
    './notify': { notifyListChange() {} },
    crypto,
  };
  const context = { exports: {}, require: (name) => {
    if (!modules[name]) throw new Error(`Unexpected dependency ${name}`);
    return modules[name];
  }, Buffer };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../functions/index.js'), 'utf8'), context);
  return { functions: context.exports, db, documents, Timestamp };
}

test('approved community ingredients use existing parsing and batch cooking', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../c.js'), 'utf8');
  const start = source.indexOf('let communityRecipes = [];');
  const end = source.indexOf('function customRecipeMeals(query)', start);
  assert.ok(start >= 0 && end > start);
  const ShoppingCore = require('../shopping-core');
  let published = [{
    id: '0123456789abcdef0123456789abcdef0123',
    title: 'Synthetic rice supper',
    ingredients: ['600g rice', '2 carrots'],
    instructions: 'Cook thoroughly.',
  }];
  const context = {
    ShoppingCore, console,
    window: { AisleHouseholdSync: { listPublishedCommunityRecipes: async () => published }, addEventListener() {} },
  };
  vm.createContext(context);
  vm.runInContext(source.slice(start, end), context);
  await vm.runInContext('refreshCommunityRecipes()', context);
  const meal = vm.runInContext('communityRecipes[0]', context);
  assert.equal(meal.category, 'AisleAgent community');
  assert.equal(meal.thumbnail, '');
  assert.equal(meal.ingredients[0].name, 'rice');
  const batch = ShoppingCore.computePlannerBatching([
    meal, { name: 'Another supper', ingredients: [{ name: 'rice', qty: 600, unit: 'g' }] },
  ]);
  assert.equal(batch.consolidatedItems.find((item) => item.norm === 'rice').displayQty, '1.2 kg');
  published = [];
  await vm.runInContext('refreshCommunityRecipes()', context);
  assert.equal(vm.runInContext('communityRecipes.length', context), 0);
});

test('submission and publication handlers enforce consent, privacy and withdrawal', async () => {
  const { functions: f, db, documents } = fakeFunctions();
  const auth = { uid: 'user-1', token: { email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
  const recipe = { name: 'Bean stew', ingredients: ['1 tin beans', '2 carrots'], instructions: 'Cook thoroughly.\nServe hot.', cuisine: 'Test' };
  const data = { recipeId: 'recipe-1', recipe, consentVersion: 'community-share-v1' };
  const run = (input = data, user = auth) => f.shareCommunityRecipe.run({ data: input, auth: user });

  await assert.rejects(run(data, null), { code: 'unauthenticated' });
  await assert.rejects(run(data, { uid: 'guest', token: { email_verified: true, firebase: { sign_in_provider: 'anonymous' } } }), { code: 'unauthenticated' });
  await assert.rejects(run({ ...data, consentVersion: 'old' }), { code: 'invalid-argument' });
  await assert.rejects(run({ ...data, recipe: { ...recipe, photoUrl: 'no' } }), { code: 'invalid-argument' });
  await assert.rejects(run({ ...data, status: 'approved' }), { code: 'invalid-argument' });
  await assert.rejects(run({ ...data, recipe: { ...recipe, ingredients: ['x'.repeat(301)] } }), { code: 'invalid-argument' });
  await assert.rejects(run(), { code: 'failed-precondition' });
  await db.doc('spaces/user-1/customRecipes/recipe-1').set({ payload: recipe });
  assert.equal([...documents.keys()].filter((key) => key.startsWith('community_recipes/')).length, 0);

  const first = await run();
  const community = db.doc(`community_recipes/${first.submissionId}`);
  const saved = (await community.get()).data();
  assert.deepEqual(Object.keys(saved).sort(), ['consentVersion', 'cuisine', 'downvotes', 'ingredients', 'instructions', 'source', 'status', 'submittedAt', 'title', 'upvotes']);
  assert.equal(saved.instructions, recipe.instructions);
  assert.equal(saved.status, 'approved');
  assert.equal(saved.upvotes, 0);
  assert.equal(saved.downvotes, 0);
  assert.equal((await run()).submissionId, first.submissionId);
  const published = await f.listPublishedCommunityRecipes.run({ data: {} });
  assert.equal(published.recipes.length, 1);
  assert.equal(published.recipes[0].title, recipe.name);

  // Voting: 1 vote per user, toggle, switch, and auto-hide after 3+ net downvotes
  const voterA = { uid: 'voter-a', token: { email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
  const voterB = { uid: 'voter-b', token: { email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
  const voterC = { uid: 'voter-c', token: { email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
  const v1 = await f.voteCommunityRecipe.run({ auth: voterA, data: { submissionId: first.submissionId, vote: 1 } });
  assert.equal(v1.upvotes, 1);
  assert.equal(v1.downvotes, 0);
  assert.equal(v1.userVote, 1);
  const v1Switch = await f.voteCommunityRecipe.run({ auth: voterA, data: { submissionId: first.submissionId, vote: -1 } });
  assert.equal(v1Switch.upvotes, 0);
  assert.equal(v1Switch.downvotes, 1);
  assert.equal(v1Switch.hidden, false);
  await f.voteCommunityRecipe.run({ auth: voterB, data: { submissionId: first.submissionId, vote: -1 } });
  const v3 = await f.voteCommunityRecipe.run({ auth: voterC, data: { submissionId: first.submissionId, vote: -1 } });
  assert.equal(v3.downvotes, 3);
  assert.equal(v3.status, 'hidden');
  assert.equal(v3.hidden, true);
  assert.equal((await f.listPublishedCommunityRecipes.run({ data: {} })).recipes.length, 0);

  await assert.rejects(f.withdrawCommunityRecipe.run({ auth: { ...auth, uid: 'other' }, data: { recipeId: 'recipe-1' } }), { code: 'not-found' });
  await f.withdrawCommunityRecipe.run({ auth, data: { recipeId: 'recipe-1' } });
  assert.equal((await community.get()).data().status, 'withdrawn');
  assert.equal(Object.keys((await community.get()).data()).length, 1);
  await community.set({ ...saved, status: 'approved' });
  assert.equal((await f.listPublishedCommunityRecipes.run({ data: {} })).recipes.length, 0);
  assert.equal((await f.getCommunityRecipeShareStatus.run({ auth, data: { recipeId: 'recipe-1' } })).status, 'withdrawn');
  assert.equal((await db.doc('spaces/user-1/customRecipes/recipe-1').get()).exists, true);

  for (let i = 2; i <= 10; i++) {
    const recipeId = `recipe-${i}`;
    await db.doc(`spaces/user-1/customRecipes/${recipeId}`).set({ payload: recipe });
    await run({ ...data, recipeId });
  }
  await db.doc('spaces/user-1/customRecipes/recipe-11').set({ payload: recipe });
  await assert.rejects(run({ ...data, recipeId: 'recipe-11' }), { code: 'resource-exhausted' });
  assert.equal((await run({ ...data, recipeId: 'recipe-2' })).duplicate, true);

  const secondId = (await run({ ...data, recipeId: 'recipe-2' })).submissionId;
  const rejected = db.doc(`community_recipes/${secondId}`);
  await rejected.update({ status: 'rejected' });
  await f.redactRejectedCommunityRecipe.run({ data: { after: { exists: true, data: () => ({ status: 'rejected' }), ref: rejected } } });
  assert.equal(Object.keys((await rejected.get()).data()).length, 1);
  assert.equal((await rejected.get()).data().status, 'rejected');
});

test('community sharing, moderation, publication and withdrawal', {
  skip: !process.env.FIRESTORE_EMULATOR_HOST,
}, async () => {
  const { getFirestore } = require('../functions/node_modules/firebase-admin/firestore');
  const functions = require('../functions');
  const database = 'ai-studio-shoppinghelper-b4a1c2c6-da8f-4ec9-b578-a34a337eb758';
  const db = getFirestore(database);
  const uid = `test-${Date.now()}`;
  const auth = { uid, token: { email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
  const recipe = { name: 'Test bean stew', ingredients: ['1 tin beans', '2 carrots'], instructions: 'Cook thoroughly.\nServe hot.', cuisine: 'Test' };
  const data = { recipeId: 'recipe-1', recipe, consentVersion: 'community-share-v1' };
  const share = (body = data, user = auth) => functions.shareCommunityRecipe.run({ data: body, auth: user });
  const privateRef = db.doc(`spaces/${uid}/customRecipes/recipe-1`);
  await privateRef.set({ ownerId: uid, recipeId: 'recipe-1', name: recipe.name, payload: recipe });
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  const project = process.env.GCLOUD_PROJECT || 'demo-aisleagent';
  const root = `http://${host}/v1/projects/${project}/databases/${database}/documents`;
  const token = (provider) => {
    const encode = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
    return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: uid, user_id: uid, aud: project, iss: `https://securetoken.google.com/${project}`, iat: 1, exp: 9999999999, email_verified: true, firebase: { sign_in_provider: provider } })}.`;
  };
  const googleHeaders = { 'content-type': 'application/json', authorization: `Bearer ${token('google.com')}` };
  assert.equal((await fetch(`${root}/spaces/${uid}/customRecipes/recipe-1`, { headers: googleHeaders })).status, 200,
    'emulator recognises a verified owner');

  assert.equal((await db.collection('community_recipes').get()).size, 0);
  await assert.rejects(share(data, null), { code: 'unauthenticated' });
  await assert.rejects(share(data, { uid, token: { email_verified: true, firebase: { sign_in_provider: 'anonymous' } } }), { code: 'unauthenticated' });
  await assert.rejects(share({ ...data, recipe: { ...recipe, photoUrl: 'https://example.invalid' } }), { code: 'invalid-argument' });
  await assert.rejects(share({ ...data, recipe: { ...recipe, ingredients: ['x'.repeat(301)] } }), { code: 'invalid-argument' });
  assert.equal((await db.collection('community_recipes').get()).size, 0);

  const submission = await share();
  assert.equal(submission.status, 'pending');
  const communityRef = db.doc(`community_recipes/${submission.submissionId}`);
  const saved = (await communityRef.get()).data();
  assert.deepEqual(Object.keys(saved).sort(), ['consentVersion', 'cuisine', 'ingredients', 'instructions', 'source', 'status', 'submittedAt', 'title']);
  assert.equal(saved.instructions, recipe.instructions);
  assert.equal((await share()).submissionId, submission.submissionId);
  assert.equal((await db.collection('community_recipes').get()).size, 1);
  assert.deepEqual((await functions.listPublishedCommunityRecipes.run({ data: {} })).recipes, []);
  await assert.rejects(functions.withdrawCommunityRecipe.run({ auth: { ...auth, uid: 'other' }, data: { recipeId: data.recipeId } }), { code: 'not-found' });
  assert.equal((await fetch(`${root}/spaces/${uid}/customRecipes/recipe-1`, { method: 'DELETE', headers: googleHeaders })).status, 403,
    'a shared private recipe cannot be deleted before withdrawal');

  const existingUrl = `${root}/community_recipes/${submission.submissionId}`;
  assert.equal((await fetch(existingUrl, { headers: googleHeaders })).status, 403, 'pending submissions are not client-readable');
  assert.equal((await fetch(existingUrl, { method: 'PATCH', headers: googleHeaders,
    body: JSON.stringify({ fields: { title: { stringValue: 'Edited' } } }) })).status, 403,
  'clients cannot edit submissions');

  await communityRef.update({ status: 'approved' });
  const approved = await functions.listPublishedCommunityRecipes.run({ data: {} });
  assert.equal(approved.recipes.length, 1);
  assert.equal(approved.recipes[0].title, recipe.name);
  assert.equal((await functions.getCommunityRecipeShareStatus.run({ auth, data: { recipeId: data.recipeId } })).status, 'approved');
  await functions.withdrawCommunityRecipe.run({ auth, data: { recipeId: data.recipeId } });
  assert.deepEqual((await communityRef.get()).data(), { status: 'withdrawn' });
  assert.deepEqual((await functions.listPublishedCommunityRecipes.run({ data: {} })).recipes, []);
  await communityRef.set({ ...saved, status: 'approved' });
  assert.deepEqual((await functions.listPublishedCommunityRecipes.run({ data: {} })).recipes, []);
  assert.equal((await functions.getCommunityRecipeShareStatus.run({ auth, data: { recipeId: data.recipeId } })).status, 'withdrawn');
  assert.equal((await privateRef.get()).data().name, recipe.name);

  const url = `${root}/community_recipes/client-created`;
  for (const bearer of [null, token('anonymous'), token('google.com')]) {
    const headers = { 'content-type': 'application/json', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) };
    const result = await fetch(url, { method: 'PATCH', headers, body: JSON.stringify({ fields: { title: { stringValue: 'No' }, status: { stringValue: 'pending' } } }) });
    assert.equal(result.status, 403, 'clients cannot create community submissions');
    const read = await fetch(url, { headers });
    assert.equal(read.status, 403, 'clients cannot read community submissions');
  }
});

test('validation rejects malformed types, oversized payloads, and retains tombstones on re-share & bulk account withdrawal', async () => {
  const { functions: f, db, documents, Timestamp } = fakeFunctions();
  const auth = { uid: 'user-val', token: { email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
  const baseRecipe = { name: 'Synthetic Pasta', ingredients: ['200g pasta', '1 tin tomatoes'], instructions: 'Boil pasta and heat sauce.' };
  await db.doc('spaces/user-val/customRecipes/r1').set({ payload: baseRecipe });

  const share = (input) => f.shareCommunityRecipe.run({ data: input, auth });

  await assert.rejects(share(['invalid-array']), { code: 'invalid-argument' });
  await assert.rejects(share({ recipeId: 'r1', consentVersion: 'community-share-v1', recipe: { ...baseRecipe, name: 123 } }), { code: 'invalid-argument' });
  await assert.rejects(share({ recipeId: 'r1', consentVersion: 'community-share-v1', recipe: { ...baseRecipe, instructions: 'x'.repeat(5001) } }), { code: 'invalid-argument' });
  await assert.rejects(share({ recipeId: 'r1', consentVersion: 'community-share-v1', recipe: { ...baseRecipe, ingredients: Array.from({ length: 51 }, (_, i) => `1 item ${i}`) } }), { code: 'invalid-argument' });
  await assert.rejects(share({ recipeId: 'r1', consentVersion: 'community-share-v1', recipe: { ...baseRecipe, ingredients: [{ display: 123 }] } }), { code: 'invalid-argument' });
  await assert.rejects(share({ recipeId: 'r1', consentVersion: 'community-share-v1', recipe: { ...baseRecipe, ingredients: [{ name: 'peas', qty: NaN }] } }), { code: 'invalid-argument' });
  await assert.rejects(share({ recipeId: 'r1', consentVersion: 'community-share-v1', recipe: { ...baseRecipe, allergenNotes: 'x'.repeat(65600) } }), { code: 'invalid-argument' });

  const first = await share({ recipeId: 'r1', consentVersion: 'community-share-v1', recipe: { ...baseRecipe, dietary: {} } });
  const savedFirst = (await db.doc(`community_recipes/${first.submissionId}`).get()).data();
  assert.equal('dietary' in savedFirst, false, 'empty dietary object should not be persisted');

  await f.withdrawCommunityRecipe.run({ auth, data: { recipeId: 'r1' } });
  assert.equal((await db.doc(`community_recipe_withdrawals/${first.submissionId}`).get()).exists, true);

  // Re-sharing after withdrawal must generate a new submissionId while preserving tombstone on the withdrawn ID
  const second = await share({ recipeId: 'r1', consentVersion: 'community-share-v1', recipe: baseRecipe });
  assert.equal(second.duplicate, false);
  assert.notEqual(second.submissionId, first.submissionId);
  assert.equal((await db.doc(`community_recipe_withdrawals/${first.submissionId}`).get()).exists, true);

  // Bulk withdrawal during account deletion creates tombstones, removes shares/limit docs, and blocks stale re-approval
  await db.doc(`community_recipes/${second.submissionId}`).update({ status: 'approved' });
  assert.equal((await f.listPublishedCommunityRecipes.run({ data: {} })).recipes.length, 1);

  await f.withdrawAllCommunityRecipes.run({ auth, data: {} });
  assert.equal((await db.doc(`community_recipe_withdrawals/${second.submissionId}`).get()).exists, true);
  assert.equal((await db.doc('spaces/user-val/communityRecipeShares/r1').get()).exists, false);
  assert.equal((await db.doc('communitySubmissionLimits/user-val').get()).exists, false);

  await db.doc(`community_recipes/${second.submissionId}`).set({ ...savedFirst, status: 'approved' });
  assert.equal((await f.listPublishedCommunityRecipes.run({ data: {} })).recipes.length, 0);

  // Scheduled expiration (>90d pending redacted; <90d pending & >90d approved untouched)
  const oldMs = Date.now() - 95 * 24 * 60 * 60 * 1000;
  const recentMs = Date.now() - 10 * 24 * 60 * 60 * 1000;
  const oldPendingId = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const freshPendingId = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
  const oldApprovedId = 'cccccccccccccccccccccccccccccccccccc';
  await db.doc(`community_recipes/${oldPendingId}`).set({ ...savedFirst, status: 'pending', submittedAt: Timestamp.fromMillis(oldMs) });
  await db.doc(`community_recipes/${freshPendingId}`).set({ ...savedFirst, status: 'pending', submittedAt: Timestamp.fromMillis(recentMs) });
  await db.doc(`community_recipes/${oldApprovedId}`).set({ ...savedFirst, status: 'approved', submittedAt: Timestamp.fromMillis(oldMs) });

  await f.expirePendingCommunityRecipes.run();
  const expiredDoc = (await db.doc(`community_recipes/${oldPendingId}`).get()).data();
  assert.deepEqual(Object.keys(expiredDoc), ['status']);
  assert.equal(expiredDoc.status, 'rejected');
  assert.equal((await db.doc(`community_recipes/${freshPendingId}`).get()).data().status, 'pending');
  assert.equal((await db.doc(`community_recipes/${oldApprovedId}`).get()).data().status, 'approved');
  assert.ok(documents.size > 0);
});

test('approved community recipes work in dinner planner, never inherit built-in photos, and client code avoids window.confirm', () => {
  const ShoppingCore = require('../shopping-core');
  assert.equal(ShoppingCore.isDinnerEligible({
    id: 'community-abc',
    name: 'Carbonara',
    category: 'AisleAgent community',
    mealType: '',
    source: 'user-community',
    ingredients: ['200g spaghetti', '2 eggs', '100g bacon'],
  }), true);

  const cjs = fs.readFileSync(path.join(__dirname, '../c.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const features = fs.readFileSync(path.join(__dirname, '../aislemate-features.js'), 'utf8');
  const sync = fs.readFileSync(path.join(__dirname, '../household-sync.js'), 'utf8');
  const rules = fs.readFileSync(path.join(__dirname, '../firestore.rules'), 'utf8');

  assert.equal(cjs.includes('window.confirm('), false, 'c.js must use non-blocking dialogs instead of window.confirm');
  assert.match(cjs, /window\.addEventListener\("online"/);
  assert.match(cjs, /amCommunityRetry/);
  assert.match(cjs, /retryBtn\.hidden\s*=\s*!communityRecipesUnavailable/);
  assert.equal(cjs.includes('mealRetry.hidden=!communityRecipesUnavailable'), false, 'Browse should not show community retry errors');
  assert.match(cjs.slice(cjs.indexOf('function houseMeals'), cjs.indexOf('function searchRecipeProviders')), /\[\.\.\.HOUSE_MEALS,\s*\.\.\.communityRecipes\]/);
  assert.match(cjs.slice(cjs.indexOf('async function openRecipe'), cjs.indexOf('function findDuplicateInList')), /user-community/);
  assert.match(cjs.slice(cjs.indexOf('function renderPlannerSubtab'), cjs.indexOf('function renderMyRecipesTab')), /isCommMeal/);
  assert.match(cjs.slice(cjs.indexOf('function renderMyRecipesTab'), cjs.indexOf('function switchRecipeSubtab')), /isCommSaved/);
  assert.match(html.slice(html.indexOf('function drawTea()'), html.indexOf('function drawTea()') + 1500), /user-community/);
  assert.match(features.slice(features.indexOf('function openMealFromListSource'), features.indexOf('function renderReviewListRow')), /isComm/);
  assert.match(sync.slice(sync.indexOf('async function shareCommunityRecipe'), sync.indexOf('async function withdrawCommunityRecipe')), /pushChanges\(\)/);
  assert.equal(sync.includes("httpsCallable(functions, 'shareCommunityRecipe')"), false, 'shareCommunityRecipe should run directly via Firestore without calling undeployed Cloud Functions');
  assert.equal(sync.includes("httpsCallable(functions, 'listPublishedCommunityRecipes'"), false, 'listPublishedCommunityRecipes should query Firestore directly without calling undeployed Cloud Functions');
  assert.match(rules, /match \/community_recipes\/\{submissionId\}[\s\S]*allow list: if resource\.data\.status == 'approved'/);
  assert.match(rules, /match \/votes\/\{voterId\}[\s\S]*allow get: if isOwner\(voterId\)/);
  assert.match(rules, /incoming\(\)\.downvotes >= 3 && \(incoming\(\)\.downvotes - incoming\(\)\.upvotes\) >= 3/);
  assert.match(rules, /match \/community_recipe_withdrawals\/\{submissionId\}[\s\S]*allow list, update, delete: if false/);
  assert.match(rules, /match \/spaces\/\{owner\}\/communityRecipeShares\/\{shareId\}[\s\S]*allow get, list: if isOwner\(owner\)/);
  assert.match(rules.slice(rules.indexOf('match /spaces/{owner}/customRecipes/{recipeId}'), rules.indexOf('function isValidSubmissionId')), /!exists\(.*communityRecipeShares/);
});

test('formatCommunityError maps internal/permission/unavailable errors and community UI renders disclaimer, vote buttons, share toggle, info button, and Community subtab', () => {
  const sync = fs.readFileSync(path.join(__dirname, '../household-sync.js'), 'utf8');
  const start = sync.indexOf('function formatCommunityError(');
  const end = sync.indexOf('const COMMUNITY_CONSENT_VERSION', start);
  assert.ok(start >= 0 && end > start);
  const context = {};
  vm.createContext(context);
  vm.runInContext(sync.slice(start, end), context);

  const fallback = 'Could not publish to the community right now.';
  assert.equal(context.formatCommunityError({ code: 'functions/internal', message: 'internal' }, fallback), fallback);
  assert.equal(context.formatCommunityError({ code: 'unavailable', message: 'unavailable' }, fallback), fallback);
  assert.equal(context.formatCommunityError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }, fallback), fallback);
  assert.equal(context.formatCommunityError({ message: '' }, fallback), fallback);
  assert.equal(context.formatCommunityError({ code: 'resource-exhausted', message: 'Daily limit reached.' }, fallback), 'Daily limit reached.');

  const cjs = fs.readFileSync(path.join(__dirname, '../c.js'), 'utf8');
  assert.match(cjs, /function openCommunityRecipeShareInfoDialog\(\)/);
  assert.match(cjs, /id="communityShareErr"/);
  assert.match(cjs, /id="crShareInfoBtn"/);
  assert.match(cjs, /id="crShareToggle" role="switch" aria-checked="true"/);
  assert.match(cjs, /let shareWithCommunity = !editMeal;/);
  assert.match(cjs, /shareInfoBtn\.onclick = \(\) => openCommunityRecipeShareInfoDialog\(\)/);
  assert.match(cjs, /recipeCommunityBox/);
  assert.match(cjs, /Community-created recipe — please check/);
  assert.match(cjs, /recipeVoteUpBtn/);
  assert.match(cjs, /recipeVoteDownBtn/);
  assert.match(cjs, /data-sub="community"/);
  assert.match(cjs, /amCommunitySection/);
  assert.match(cjs, /id="amCommunitySearch"/);
  assert.match(cjs, /function renderCommunityTab\(\)/);
  assert.match(cjs, /am-community-search-divider/);
  assert.match(cjs, /data-mytab="saved"/);
  assert.match(cjs, /data-mytab="custom"[^>]*>.*Created By Me/);
  assert.match(cjs, /data-mytab="web"[^>]*>.*Saved from Web/);
  assert.match(cjs, /amMySavedPane/);
  assert.match(cjs, /amMyCustomPane/);
  assert.match(cjs, /amMyWebPane/);
  assert.match(cjs, /const targetMyTab = sourceUrl \? "web" : "custom";/);
  assert.ok(cjs.indexOf('data-sub="myrecipes"') < cjs.indexOf('data-sub="community"'), 'Community subtab should appear after My Recipes at the end');
  assert.match(cjs, /id="amCommunityShareBtn"[^>]*>\+ Add mine</);
  assert.match(cjs, /shareBtn\.addEventListener\("click",[\s\S]*activeMyRecipesTab = "custom"[\s\S]*switchRecipeSubtab\("myrecipes"\)/);
});

test('web-imported community recipes store sourceUrl, drop public instructions, and enforce safe URL validation', async () => {
  const sync = fs.readFileSync(path.join(__dirname, '../household-sync.js'), 'utf8');
  const clampStart = sync.indexOf('function clampText(');
  const clampEnd = sync.indexOf('function getAppStore(', clampStart);
  const helperStart = sync.indexOf('function sanitizeRecipeSourceUrl(');
  const helperEnd = sync.indexOf('async function withdrawAllOwnCommunityRecipes(', helperStart);
  assert.ok(clampStart >= 0 && clampEnd > clampStart && helperStart >= 0 && helperEnd > helperStart);

  const ctx = { URL, COMMUNITY_CONSENT_VERSION: 'community-share-v1' };
  vm.createContext(ctx);
  vm.runInContext(sync.slice(clampStart, clampEnd) + '\n' + sync.slice(helperStart, helperEnd), ctx);

  // Web-imported recipe WITH private instructions: publish sourceUrl, omit instructions
  const imported = ctx.buildSanitizedCommunityRecipe({
    name: 'Creamy Tomato Pasta',
    ingredients: ['200g pasta', '1 tin chopped tomatoes'],
    instructions: 'Copied website method that must stay private.',
    sourceUrl: 'https://www.bbcgoodfood.com/recipes/creamy-tomato-pasta',
  });
  assert.equal(imported.sourceUrl, 'https://www.bbcgoodfood.com/recipes/creamy-tomato-pasta');
  assert.equal('instructions' in imported, false, 'public community copy must drop imported instructions');

  // Web-imported recipe WITHOUT instructions succeeds when sourceUrl is valid
  const linkOnly = ctx.buildSanitizedCommunityRecipe({
    name: 'Simple Soup',
    ingredients: ['2 carrots'],
    sourceUrl: 'http://example.org/soup',
  });
  assert.equal(linkOnly.sourceUrl, 'http://example.org/soup');
  assert.equal('instructions' in linkOnly, false);

  // Unsafe URLs must never be stored and fall back to requiring instructions
  for (const badUrl of ['javascript:alert(1)', 'data:text/html,<script>', 'ftp://example.com/a', 'not-a-url']) {
    assert.equal(ctx.sanitizeRecipeSourceUrl(badUrl), '');
    assert.throws(() => ctx.buildSanitizedCommunityRecipe({
      name: 'Unsafe Link Recipe',
      ingredients: ['1 onion'],
      sourceUrl: badUrl,
    }), /instructions or a source recipe link/i);
  }

  // Manual recipe (no sourceUrl) still requires instructions
  assert.throws(() => ctx.buildSanitizedCommunityRecipe({
    name: 'Manual Stew',
    ingredients: ['2 potatoes'],
  }), /instructions or a source recipe link/i);

  // refreshCommunityRecipes keeps sourceUrl and drops instructions when sourceUrl is present
  const cjs = fs.readFileSync(path.join(__dirname, '../c.js'), 'utf8');
  const commStart = cjs.indexOf('let communityRecipes = [];');
  const commEnd = cjs.indexOf('function customRecipeMeals(query)', commStart);
  const ShoppingCore = require('../shopping-core');
  const cCtx = {
    ShoppingCore,
    console,
    window: {
      AisleHouseholdSync: {
        listPublishedCommunityRecipes: async () => [{
          id: 'fedcba9876543210fedcba9876543210fedc',
          title: 'Linked Curry',
          ingredients: ['400g chicken'],
          instructions: 'Should be cleared when sourceUrl exists',
          sourceUrl: 'https://www.recipetineats.com/chicken-curry/',
        }],
      },
      addEventListener() {},
    },
  };
  vm.createContext(cCtx);
  vm.runInContext(cjs.slice(commStart, commEnd), cCtx);
  await vm.runInContext('refreshCommunityRecipes()', cCtx);
  const mapped = vm.runInContext('communityRecipes[0]', cCtx);
  assert.equal(mapped.sourceUrl, 'https://www.recipetineats.com/chicken-curry/');
  assert.equal(mapped.instructions, '');

  // firestore.rules enforces sourceUrl format and mutual exclusivity with instructions
  const rules = fs.readFileSync(path.join(__dirname, '../firestore.rules'), 'utf8');
  assert.match(rules, /'sourceUrl' in data && !\('instructions' in data\)/);
  assert.match(rules, /data\.sourceUrl\.matches\('\^https\?:\/\/\.\*'\)/);

  // c.js renders safe external website button, hides Cook mode without steps, and saves sourceUrl privately
  assert.match(cjs, /recipeSourceMethodBox/);
  assert.match(cjs, /View method on website ↗/);
  assert.match(cjs, /linkBtn\.rel="noopener noreferrer"/);
  assert.match(cjs, /cookBtn\.hidden=Boolean\(\(opts&&\(opts\.readOnly\|\|opts\.viewOnly\)\)\|\|!steps\.length\)/);
  assert.match(cjs, /savedRec = \{ \.\.\.store\.customRecipes\[matchIdx\], name, cuisine, ingredients, instructions, thumbnail, sourceUrl \}/);
  assert.match(cjs, /function openDeleteRecipeDialog\(/);
  assert.match(cjs, /Withdraw & delete/);
  assert.match(cjs, /\.am-my-subtabs\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(cjs, /\.am-my-card-primary\{display:grid;grid-template-columns:1fr 1fr/);
});

test('Firestore optimization: composite index, blueprint sync, hardened rules, batching, caching, and pagination', async () => {
  const indexes = JSON.parse(fs.readFileSync(path.join(__dirname, '../firestore.indexes.json'), 'utf8'));
  const fbJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../firebase.json'), 'utf8'));
  const blueprint = JSON.parse(fs.readFileSync(path.join(__dirname, '../firebase-blueprint.json'), 'utf8'));
  const rules = fs.readFileSync(path.join(__dirname, '../firestore.rules'), 'utf8');
  const sync = fs.readFileSync(path.join(__dirname, '../household-sync.js'), 'utf8');
  const cjs = fs.readFileSync(path.join(__dirname, '../c.js'), 'utf8');

  // 1. Composite index & firebase.json wiring
  assert.equal(fbJson.firestore[0].indexes, 'firestore.indexes.json');
  const commIndex = indexes.indexes.find((idx) => idx.collectionGroup === 'community_recipes');
  assert.ok(commIndex);
  assert.deepEqual(commIndex.fields, [
    { fieldPath: 'status', order: 'ASCENDING' },
    { fieldPath: 'upvotes', order: 'DESCENDING' },
    { fieldPath: '__name__', order: 'ASCENDING' },
  ]);

  // 2. Blueprint synced with actual schema
  assert.ok(blueprint.firestore['/spaces/{owner}/communityRecipeShares/{submissionId}']);
  assert.equal(blueprint.firestore['/spaces/{owner}/communityRecipeShares/{recipeId}'], undefined);
  assert.ok(blueprint.entities.AnonymousScan.properties.aisle);
  assert.ok(blueprint.entities.AnonymousScan.properties.store);
  assert.deepEqual(blueprint.entities.Device.properties.platform.enum, ['android']);
  assert.equal(blueprint.entities.Device.properties.token.minLength, 1);

  // 3. Hardened Firestore rules
  assert.match(rules, /function isSpaceMember\(owner\)\s*\{\s*return isVerified\(\) &&/);
  assert.match(rules, /data\.dietary\.keys\(\)\.hasOnly\(\['vegetarian', 'vegan', 'glutenFree', 'dairyFree', 'nutFree', 'halal', 'kosher'\]\)/);
  assert.match(rules, /getAfter\(\/databases\/\$\(database\)\/documents\/spaces\/\$\(request\.auth\.uid\)\/communityRecipeShares\/\$\(submissionId\)\)\.data\.ownerId == request\.auth\.uid/);
  assert.match(rules, /getAfter\(\/databases\/\$\(database\)\/documents\/spaces\/\$\(request\.auth\.uid\)\/communityRecipeShares\/\$\(submissionId\)\)\.data\.status == 'approved'/);
  assert.match(rules, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['status'\]\)/);
  assert.match(rules, /existsAfter\(\/databases\/\$\(database\)\/documents\/community_recipe_withdrawals\/\$\(submissionId\)\)/);
  assert.match(rules, /match \/scans\/\{scanId\}[\s\S]*allow create: if isVerified\(\) && isValidId\(scanId\) && isValidAnonymousScan\(incoming\(\)\);/);

  // 4. Batched writes & reduced changeLog cap in household-sync.js
  const pushSlice = sync.slice(sync.indexOf('async function pushChanges()'), sync.indexOf('async function deleteAccountAndData()'));
  assert.match(pushSlice, /writeBatch\(db\)/);
  assert.match(pushSlice, /MAX_BATCH_OPS = 400/);
  assert.match(pushSlice, /normalizeChangeLog\(payloadObj\.changeLog, 50\)/);
  const delSlice = sync.slice(sync.indexOf('async function deleteAccountAndData()'), sync.indexOf('async function shareCommunityRecipe'));
  assert.match(delSlice, /ownMemBatch = writeBatch\(db\)/);

  // 5. Cached share lookup (no N+1 per-card query) & exports
  assert.match(sync, /async function listOwnCommunityRecipeShares\(/);
  assert.match(sync, /invalidateOwnCommunityShareCache\(\)/);
  assert.match(sync, /async function listPublishedCommunityRecipesPage\(/);
  assert.match(sync, /failed-precondition/);
  assert.match(sync, /orderBy\('upvotes', 'desc'\), orderBy\(documentId\(\)\)/);
  assert.match(sync, /listOwnCommunityRecipeShares,/);
  assert.match(sync, /listPublishedCommunityRecipesPage,/);

  const cardStart = cjs.indexOf('function renderPrivateRecipeCard(');
  const cardEnd = cjs.indexOf('const customGrid = section.querySelector("#customRecipesGrid")', cardStart);
  const cardBody = cjs.slice(cardStart, cardEnd);
  assert.equal(cardBody.slice(cardBody.indexOf('utilityRow.append')).includes('getCommunityRecipeShareStatus'), false);
  assert.match(cjs, /window\.AisleHouseholdSync\.listOwnCommunityRecipeShares\(\)\.then/);
  assert.match(cjs, /id="amCommunityLoadMoreBtn"/);

  // 6. Paginated append behaviour in refreshCommunityRecipes
  const commStart = cjs.indexOf('let communityRecipes = [];');
  const commEnd = cjs.indexOf('function customRecipeMeals(query)', commStart);
  const ShoppingCore = require('../shopping-core');
  let calls = 0;
  const cCtx = {
    ShoppingCore,
    console,
    window: {
      AisleHouseholdSync: {
        listPublishedCommunityRecipesPage: async ({ cursor } = {}) => {
          calls++;
          if (!cursor) {
            return {
              recipes: [{ id: '111111111111111111111111111111111111', title: 'Page 1 Curry', ingredients: ['1 onion'], instructions: 'Cook.' }],
              nextCursor: { id: 'cursor-1' },
              hasMore: true,
            };
          }
          return {
            recipes: [
              { id: '111111111111111111111111111111111111', title: 'Page 1 Curry', ingredients: ['1 onion'], instructions: 'Cook.' },
              { id: '222222222222222222222222222222222222', title: 'Page 2 Soup', ingredients: ['2 carrots'], instructions: 'Simmer.' },
            ],
            nextCursor: null,
            hasMore: false,
          };
        },
      },
      addEventListener() {},
    },
  };
  vm.createContext(cCtx);
  vm.runInContext(cjs.slice(commStart, commEnd), cCtx);
  await vm.runInContext('refreshCommunityRecipes()', cCtx);
  assert.equal(vm.runInContext('communityRecipes.length', cCtx), 1);
  assert.equal(vm.runInContext('communityHasMore', cCtx), true);
  await vm.runInContext('refreshCommunityRecipes({ append: true })', cCtx);
  assert.equal(calls, 2);
  assert.equal(vm.runInContext('communityRecipes.length', cCtx), 2);
  assert.equal(vm.runInContext('communityHasMore', cCtx), false);
});
