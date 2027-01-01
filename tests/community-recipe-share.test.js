'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const path = require('node:path');

function fakeFunctions() {
  const documents = new Map();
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
      prefix, value: null, max: Infinity, cursor: null,
      where(field, op, value) { assert.equal(field, 'status'); assert.equal(op, '=='); this.value = value; return this; },
      orderBy() { return this; },
      limit(n) { this.max = n; return this; },
      startAfter(id) { this.cursor = id; return this; },
      async get() {
        const docs = [...documents.keys()].filter((p) => p.startsWith(`${prefix}/`) && !p.slice(prefix.length + 1).includes('/'))
          .sort().map((p) => snapshot(ref(p)))
          .filter((d) => (!this.value || d.data().status === this.value) && (!this.cursor || d.id > this.cursor))
          .slice(0, this.max);
        return { docs, size: docs.length, empty: docs.length === 0 };
      },
    };
    return q;
  }
  const db = {
    doc: ref, collection,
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
    'firebase-admin/firestore': { getFirestore: () => db, FieldValue: { serverTimestamp: () => 'server-time' }, FieldPath: { documentId: () => '__name__' } },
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
  return { functions: context.exports, db, documents };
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
  assert.deepEqual(Object.keys(saved).sort(), ['consentVersion', 'cuisine', 'ingredients', 'instructions', 'source', 'status', 'submittedAt', 'title']);
  assert.equal(saved.instructions, recipe.instructions);
  assert.equal(saved.status, 'pending');
  assert.equal((await run()).submissionId, first.submissionId);
  assert.equal((await f.listPublishedCommunityRecipes.run({ data: {} })).recipes.length, 0);

  await community.update({ status: 'approved' });
  const published = await f.listPublishedCommunityRecipes.run({ data: {} });
  assert.equal(published.recipes.length, 1);
  assert.equal(published.recipes[0].title, recipe.name);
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
