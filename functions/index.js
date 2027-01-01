'use strict';

const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue, FieldPath, Timestamp } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const logger = require('firebase-functions/logger');
const { notifyListChange } = require('./notify');
const crypto = require('crypto');

const DATABASE = 'ai-studio-shoppinghelper-b4a1c2c6-da8f-4ec9-b578-a34a337eb758';

const app = initializeApp();
const db = getFirestore(app, DATABASE);

exports.notifySharedListChange = onDocumentWritten(
  {
    document: 'spaces/{owner}/lists/{listId}',
    database: DATABASE,
    region: 'europe-west2',
    maxInstances: 10,
  },
  async (event) => {
    const change = event.data;
    if (!change || !change.after.exists) return;
    const result = await notifyListChange({
      before: change.before.exists ? change.before.data() : null,
      after: change.after.data(),
      owner: event.params.owner,
      listId: event.params.listId,
      db,
      messaging: getMessaging(app),
    });
    // Counts only: never log uids, emails, tokens or list contents.
    if (result.sent || result.failed) logger.info('Shared list push', result);
  }
);

const CONSENT_VERSION = 'community-share-v1';
const DAILY_SUBMISSION_LIMIT = 10;

function requireVerifiedGoogleUser(request) {
  const auth = request.auth;
  if (!auth || !auth.token || auth.token.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'Sign in with a verified Google account to use community recipe sharing.');
  }
  if (!auth.token.firebase || auth.token.firebase.sign_in_provider !== 'google.com') {
    throw new HttpsError('unauthenticated', 'Sign in with a verified Google account.');
  }
  return auth.uid;
}

function validRecipeId(value) {
  return typeof value === 'string'
    && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

function clampText(value, max, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const text = value.trim();
  if (text.length > max) throw new HttpsError('invalid-argument', `A recipe field exceeds ${max} characters.`);
  return text;
}

function canonicalIngredients(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 50) {
    throw new HttpsError('invalid-argument', 'A community recipe needs 1 to 50 ingredients.');
  }
  return value.map((item) => {
    if (typeof item === 'string') {
      const text = clampText(item, 300);
      if (!text) throw new HttpsError('invalid-argument', 'An ingredient is empty.');
      return text;
    }
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new HttpsError('invalid-argument', 'An ingredient has an unsupported format.');
    }
    if (Object.keys(item).some((key) => !['name', 'display', 'qty', 'unit'].includes(key))) {
      throw new HttpsError('invalid-argument', 'An ingredient contains unsupported fields.');
    }
    const display = clampText(item.display, 300);
    const name = clampText(item.name, 200);
    const qty = typeof item.qty === 'number' || typeof item.qty === 'string'
      ? clampText(String(item.qty), 20)
      : '';
    const unit = clampText(item.unit, 30);
    const text = display || [qty, unit, name].filter(Boolean).join(' ').trim();
    if (!text) throw new HttpsError('invalid-argument', 'An ingredient is empty.');
    if (text.length > 300) throw new HttpsError('invalid-argument', 'An ingredient exceeds 300 characters.');
    return text;
  });
}

function optionalNumber(value, min, max) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new HttpsError('invalid-argument', 'A recipe quantity or time is out of range.');
  }
  return value;
}

function optionalShortString(value, max) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new HttpsError('invalid-argument', 'A recipe label is invalid.');
  const text = clampText(value, max);
  if (!text) return null;
  return text;
}

function canonicalDietary(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpsError('invalid-argument', 'Dietary flags are invalid.');
  }
  const allowed = new Set(['vegetarian', 'vegan', 'glutenFree', 'dairyFree', 'nutFree', 'halal', 'kosher']);
  const out = {};
  for (const [key, flag] of Object.entries(value)) {
    if (!allowed.has(key) || typeof flag !== 'boolean') {
      throw new HttpsError('invalid-argument', 'Dietary flags contain unsupported fields.');
    }
    out[key] = flag;
  }
  return out;
}

function buildCommunityRecipe(recipe) {
  if (!recipe || typeof recipe !== 'object' || Array.isArray(recipe)) {
    throw new HttpsError('invalid-argument', 'A private recipe could not be read.');
  }
  const title = clampText(recipe.name || recipe.title, 160);
  if (title.length < 1) throw new HttpsError('invalid-argument', 'The recipe needs a name.');
  const instructions = clampText(recipe.instructions || recipe.method, 5000);
  if (!instructions) throw new HttpsError('invalid-argument', 'The recipe needs a method.');

  const data = {
    title,
    ingredients: canonicalIngredients(recipe.ingredients),
    instructions,
    status: 'pending',
    consentVersion: CONSENT_VERSION,
    submittedAt: FieldValue.serverTimestamp(),
    source: 'user-community',
  };

  const servings = optionalNumber(recipe.servings, 1, 20);
  const prepTimeMins = optionalNumber(recipe.prepTimeMins, 0, 1440);
  const cookTimeMins = optionalNumber(recipe.cookTimeMins, 0, 1440);
  const category = optionalShortString(recipe.category, 40);
  const mealType = optionalShortString(recipe.mealType, 40);
  const cuisine = optionalShortString(recipe.cuisine, 60);
  const dietary = canonicalDietary(recipe.dietary);
  const allergenNotes = optionalShortString(recipe.allergenNotes, 600);

  if (servings !== null) data.servings = servings;
  if (prepTimeMins !== null) data.prepTimeMins = prepTimeMins;
  if (cookTimeMins !== null) data.cookTimeMins = cookTimeMins;
  if (category) data.category = category;
  if (mealType) data.mealType = mealType;
  if (cuisine) data.cuisine = cuisine;
  if (dietary) data.dietary = dietary;
  if (allergenNotes) data.allergenNotes = allergenNotes;
  return data;
}

function publishedRecipe(id, input) {
  if (!/^[a-f0-9]{36}$/.test(id) || !input || input.status !== 'approved'
    || input.source !== 'user-community' || input.consentVersion !== CONSENT_VERSION) return null;
  const clean = buildCommunityRecipe({
    name: input.title, ingredients: input.ingredients, instructions: input.instructions,
    servings: input.servings, prepTimeMins: input.prepTimeMins, cookTimeMins: input.cookTimeMins,
    category: input.category, mealType: input.mealType, cuisine: input.cuisine,
    dietary: input.dietary, allergenNotes: input.allergenNotes,
  });
  delete clean.submittedAt;
  delete clean.consentVersion;
  clean.status = 'approved';
  return { id, ...clean };
}

exports.shareCommunityRecipe = onCall(
  { region: 'europe-west2', cors: true, maxInstances: 10 },
  async (request) => {
    const uid = requireVerifiedGoogleUser(request);
    const recipeId = request.data && request.data.recipeId;
    if (!validRecipeId(recipeId)) throw new HttpsError('invalid-argument', 'Could not identify this private recipe.');
    if (!request.data || request.data.consentVersion !== CONSENT_VERSION) {
      throw new HttpsError('invalid-argument', 'Please confirm the current sharing terms.');
    }
    const allowedRecipeFields = ['name', 'ingredients', 'instructions', 'servings', 'prepTimeMins',
      'cookTimeMins', 'category', 'mealType', 'cuisine', 'dietary', 'allergenNotes'];
    if (Object.keys(request.data).some((key) => !['recipeId', 'recipe', 'consentVersion'].includes(key))
      || !request.data.recipe || typeof request.data.recipe !== 'object' || Array.isArray(request.data.recipe)
      || Object.keys(request.data.recipe).some((key) => !allowedRecipeFields.includes(key))
      || Buffer.byteLength(JSON.stringify(request.data.recipe), 'utf8') > 65536) {
      throw new HttpsError('invalid-argument', 'The recipe contains unsupported or oversized data.');
    }
    const communityData = buildCommunityRecipe(request.data.recipe);
    const mappingRef = db.doc(`spaces/${uid}/communityRecipeShares/${recipeId}`);
    const limitRef = db.doc(`communitySubmissionLimits/${uid}`);
    const privateRecipeRef = db.doc(`spaces/${uid}/customRecipes/${recipeId}`);

    try {
      const result = await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(mappingRef);
        if (existing.exists) {
          const mapping = existing.data();
          if (mapping.status !== 'withdrawn') {
            const existingCommunity = await transaction.get(db.doc(`community_recipes/${mapping.submissionId}`));
            const existingStatus = existingCommunity.exists ? existingCommunity.data().status : mapping.status;
            return {
              submissionId: mapping.submissionId,
              status: ['pending', 'approved', 'rejected'].includes(existingStatus) ? existingStatus : mapping.status,
              duplicate: true,
            };
          }
        }

        const privateRecipe = await transaction.get(privateRecipeRef);
        if (!privateRecipe.exists) {
          throw new HttpsError('failed-precondition', 'Wait for your private recipe to sync, then try sharing again.');
        }
        const limitSnap = await transaction.get(limitRef);
        const day = new Date().toISOString().slice(0, 10);
        let count = 0;
        if (limitSnap.exists) {
          const limit = limitSnap.data();
          if (limit.day === day) count = Number(limit.count) || 0;
        }
        if (count >= DAILY_SUBMISSION_LIMIT) {
          throw new HttpsError('resource-exhausted', 'Daily community recipe limit reached. Please try again tomorrow.');
        }

        const submissionId = crypto.randomBytes(18).toString('hex');
        const communityRef = db.doc(`community_recipes/${submissionId}`);
        const now = FieldValue.serverTimestamp();
        transaction.create(communityRef, communityData);
        transaction.set(mappingRef, {
          ownerId: uid,
          recipeId,
          submissionId,
          status: 'pending',
          consentVersion: CONSENT_VERSION,
          sharedAt: now,
          updatedAt: now,
        });
        transaction.set(limitRef, { day, count: count + 1, updatedAt: now });
        return { submissionId, status: 'pending', duplicate: false };
      });
      return result;
    } catch (err) {
      if (err instanceof HttpsError) throw err;
      logger.warn('Community recipe share failed', { recipeIdLength: recipeId.length });
      throw new HttpsError('internal', 'Could not submit the recipe. Please retry.');
    }
  }
);

exports.withdrawCommunityRecipe = onCall(
  { region: 'europe-west2', cors: true, maxInstances: 10 },
  async (request) => {
    const uid = requireVerifiedGoogleUser(request);
    const recipeId = request.data && request.data.recipeId;
    if (!validRecipeId(recipeId)) throw new HttpsError('invalid-argument', 'Could not identify this private recipe.');
    const mappingRef = db.doc(`spaces/${uid}/communityRecipeShares/${recipeId}`);

    try {
      await db.runTransaction(async (transaction) => {
        const mappingSnap = await transaction.get(mappingRef);
        if (!mappingSnap.exists) throw new HttpsError('not-found', 'This recipe has no community submission.');
        const mapping = mappingSnap.data();
        if (mapping.ownerId !== uid) throw new HttpsError('permission-denied', 'You cannot withdraw this recipe.');
        if (!mapping.submissionId || typeof mapping.submissionId !== 'string') {
          throw new HttpsError('failed-precondition', 'The community submission could not be found.');
        }
        const communityRef = db.doc(`community_recipes/${mapping.submissionId}`);
        const tombstoneRef = db.doc(`community_recipe_withdrawals/${mapping.submissionId}`);
        transaction.set(tombstoneRef, { withdrawnAt: FieldValue.serverTimestamp() });
        transaction.set(communityRef, { status: 'withdrawn' });
        transaction.update(mappingRef, { status: 'withdrawn', updatedAt: FieldValue.serverTimestamp() });
      });
      return { status: 'withdrawn' };
    } catch (err) {
      if (err instanceof HttpsError) throw err;
      logger.warn('Community recipe withdrawal failed', { recipeIdLength: recipeId.length });
      throw new HttpsError('internal', 'Could not withdraw the recipe. Please retry.');
    }
  }
);

exports.withdrawAllCommunityRecipes = onCall(
  { region: 'europe-west2', cors: true, timeoutSeconds: 300, maxInstances: 10 },
  async (request) => {
    const uid = requireVerifiedGoogleUser(request);
    const shares = db.collection(`spaces/${uid}/communityRecipeShares`);
    while (true) {
      const page = await shares.limit(100).get();
      if (page.empty) break;
      for (const share of page.docs) {
        await db.runTransaction(async (transaction) => {
          const current = await transaction.get(share.ref);
          if (!current.exists) return;
          const mapping = current.data();
          if (mapping.ownerId !== uid || !/^[a-f0-9]{36}$/.test(mapping.submissionId || '')) {
            throw new HttpsError('failed-precondition', 'A community share could not be withdrawn.');
          }
          transaction.set(db.doc(`community_recipe_withdrawals/${mapping.submissionId}`), {
            withdrawnAt: FieldValue.serverTimestamp(),
          });
          transaction.set(db.doc(`community_recipes/${mapping.submissionId}`), { status: 'withdrawn' });
          transaction.delete(share.ref);
        });
      }
    }
    await db.doc(`communitySubmissionLimits/${uid}`).delete();
    return { withdrawn: true };
  }
);

exports.getCommunityRecipeShareStatus = onCall(
  { region: 'europe-west2', cors: true, maxInstances: 10 },
  async (request) => {
    const uid = requireVerifiedGoogleUser(request);
    const recipeId = request.data && request.data.recipeId;
    if (!validRecipeId(recipeId)) throw new HttpsError('invalid-argument', 'Could not identify this private recipe.');
    const mappingRef = db.doc(`spaces/${uid}/communityRecipeShares/${recipeId}`);
    const mappingSnap = await mappingRef.get();
    if (!mappingSnap.exists) return { status: null };
    const mapping = mappingSnap.data();
    if (mapping.ownerId !== uid) throw new HttpsError('permission-denied', 'This submission is not yours.');
    if (mapping.status === 'withdrawn') return { status: 'withdrawn', submissionId: mapping.submissionId };
    if (!mapping.submissionId) return { status: mapping.status || null };
    const communitySnap = await db.doc(`community_recipes/${mapping.submissionId}`).get();
    if (!communitySnap.exists) return { status: 'rejected', submissionId: mapping.submissionId };
    const status = communitySnap.data().status;
    if (!['pending', 'approved', 'rejected', 'withdrawn'].includes(status)) return { status: mapping.status || null };
    if (status === 'approved') {
      const tombstone = await db.doc(`community_recipe_withdrawals/${mapping.submissionId}`).get();
      if (tombstone.exists) return { status: 'withdrawn', submissionId: mapping.submissionId };
      try {
        if (!publishedRecipe(mapping.submissionId, communitySnap.data())) {
          return { status: 'rejected', submissionId: mapping.submissionId };
        }
      } catch (error) {
        logger.warn('Invalid approved community recipe omitted', { code: error.code || 'invalid' });
        return { status: 'rejected', submissionId: mapping.submissionId };
      }
    }
    return { status, submissionId: mapping.submissionId };
  }
);

exports.listPublishedCommunityRecipes = onCall(
  { region: 'europe-west2', cors: true, maxInstances: 10 },
  async (request) => {
    const cursor = request.data && request.data.cursor;
    if (cursor != null && (typeof cursor !== 'string' || !/^[a-f0-9]{36}$/.test(cursor))) {
      throw new HttpsError('invalid-argument', 'Invalid page cursor.');
    }
    let query = db.collection('community_recipes').where('status', '==', 'approved')
      .orderBy(FieldPath.documentId()).limit(100);
    if (cursor) query = query.startAfter(cursor);
    const { snapshot, tombstones } = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(query);
      const tombstones = snapshot.empty ? [] : await transaction.getAll(
        ...snapshot.docs.map((doc) => db.doc(`community_recipe_withdrawals/${doc.id}`))
      );
      return { snapshot, tombstones };
    });
    const recipes = [];
    snapshot.docs.forEach((doc, index) => {
      if (tombstones[index].exists || !/^[a-f0-9]{36}$/.test(doc.id)) return;
      try {
        const recipe = publishedRecipe(doc.id, doc.data());
        if (recipe) recipes.push(recipe);
      } catch (error) {
        logger.warn('Invalid approved community recipe omitted', { code: error.code || 'invalid' });
      }
    });
    return { recipes, nextCursor: snapshot.size === 100 ? snapshot.docs[snapshot.size - 1].id : null };
  }
);

exports.redactRejectedCommunityRecipe = onDocumentWritten(
  { document: 'community_recipes/{submissionId}', database: DATABASE, region: 'europe-west2', maxInstances: 10 },
  async (event) => {
    if (!event.data || !event.data.after.exists || event.data.after.data().status !== 'rejected') return;
    await db.runTransaction(async (transaction) => {
      const ref = event.data.after.ref;
      const current = await transaction.get(ref);
      if (current.exists && current.data().status === 'rejected' && Object.keys(current.data()).length > 1) {
        transaction.set(ref, { status: 'rejected' });
      }
    });
  }
);

exports.expirePendingCommunityRecipes = onSchedule(
  { schedule: 'every 24 hours', region: 'europe-west2', timeoutSeconds: 540 },
  async () => {
    const cutoff = Timestamp.fromMillis(Date.now() - 90 * 24 * 60 * 60 * 1000);
    let cursor = null;
    while (true) {
      let query = db.collection('community_recipes')
        .where('submittedAt', '<', cutoff).orderBy('submittedAt').limit(100);
      if (cursor) query = query.startAfter(cursor);
      const page = await query.get();
      if (page.empty) break;
      for (const doc of page.docs) {
        if (doc.data().status !== 'pending') continue;
        await db.runTransaction(async (transaction) => {
          const current = await transaction.get(doc.ref);
          const data = current.exists ? current.data() : null;
          if (data && data.status === 'pending' && data.submittedAt
            && data.submittedAt.toMillis() < cutoff.toMillis()) {
            transaction.set(doc.ref, { status: 'rejected' });
          }
        });
      }
      cursor = page.docs[page.docs.length - 1];
      if (page.size < 100) break;
    }
  }
);
