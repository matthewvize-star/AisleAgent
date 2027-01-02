'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const PhotoGuard = require('../recipe-photo-guard.js');

const root = path.resolve(__dirname, '..');

test('recipe-photo-guard.js is wired into index.html, server.js, sw.js, build.gradle, and MainActivity.java', () => {
  assert.ok(fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('src="recipe-photo-guard.js"'));
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes('"/recipe-photo-guard.js"'));
  assert.ok(fs.readFileSync(path.join(root, 'sw.js'), 'utf8').includes('"./recipe-photo-guard.js"'));
  assert.ok(fs.readFileSync(path.join(root, 'shopguide-android/app/build.gradle'), 'utf8').includes("'recipe-photo-guard.js'"));
  assert.ok(
    fs.readFileSync(
      path.join(root, 'shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java'),
      'utf8'
    ).includes('"recipe-photo-guard.js"')
  );
});

test('validatePhotoFile allows JPG/PNG/WebP under 15MB and rejects SVG/HTML/oversized files', () => {
  assert.equal(PhotoGuard.validatePhotoFile({ type: 'image/jpeg', size: 120_000 }).ok, true);
  assert.equal(PhotoGuard.validatePhotoFile({ type: 'image/png', size: 500_000 }).ok, true);
  assert.equal(PhotoGuard.validatePhotoFile({ type: 'image/webp', size: 80_000 }).ok, true);
  assert.equal(PhotoGuard.validatePhotoFile({ type: 'image/svg+xml', size: 2048 }).ok, false);
  assert.equal(PhotoGuard.validatePhotoFile({ type: 'image/gif', size: 2048 }).ok, false);
  assert.equal(PhotoGuard.validatePhotoFile({ type: 'text/html', size: 200 }).ok, false);
  assert.equal(PhotoGuard.validatePhotoFile({ type: 'image/jpeg', size: 0 }).ok, false);
  assert.equal(PhotoGuard.validatePhotoFile({ type: 'image/jpeg', size: 20 * 1024 * 1024 }).ok, false);
});

test('isSafeImageDataUrl and isValidMealImage block SVG/XSS/javascript URLs and allow compact JPEG/WebP', () => {
  const validJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
  const validWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4';
  assert.equal(PhotoGuard.isSafeImageDataUrl(validJpeg), true);
  assert.equal(PhotoGuard.isSafeImageDataUrl(validWebp), true);
  assert.equal(PhotoGuard.isValidMealImage(validJpeg), true);
  assert.equal(PhotoGuard.isValidMealImage('https://images.pexels.com/photos/123.jpeg'), true);
  assert.equal(PhotoGuard.isValidMealImage('./assets/food/lasagne.jpg'), true);

  assert.equal(PhotoGuard.isSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(PhotoGuard.isValidMealImage('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(PhotoGuard.isValidMealImage('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(PhotoGuard.isValidMealImage('javascript:alert(1)'), false);
  assert.equal(PhotoGuard.isValidMealImage('http://insecure.example.com/pic.jpg'), false);
  assert.equal(PhotoGuard.isSafeImageDataUrl('data:image/jpeg;base64,' + 'A'.repeat(70000)), false);
});

test('evaluateNsfwPredictions strictly blocks Porn, Hentai, and high Sexy scores', () => {
  const safe = PhotoGuard.evaluateNsfwPredictions([
    { className: 'Neutral', probability: 0.94 },
    { className: 'Drawing', probability: 0.03 },
    { className: 'Sexy', probability: 0.02 },
    { className: 'Porn', probability: 0.005 },
    { className: 'Hentai', probability: 0.005 },
  ]);
  assert.equal(safe.safe, true);

  const explicit = PhotoGuard.evaluateNsfwPredictions([
    { className: 'Porn', probability: 0.55 },
    { className: 'Neutral', probability: 0.40 },
  ]);
  assert.equal(explicit.safe, false);

  const hentai = PhotoGuard.evaluateNsfwPredictions([
    { className: 'Hentai', probability: 0.48 },
    { className: 'Neutral', probability: 0.50 },
  ]);
  assert.equal(hentai.safe, false);

  const sexy = PhotoGuard.evaluateNsfwPredictions([
    { className: 'Sexy', probability: 0.72 },
    { className: 'Neutral', probability: 0.25 },
  ]);
  assert.equal(sexy.safe, false);

  const combined = PhotoGuard.evaluateNsfwPredictions([
    { className: 'Porn', probability: 0.25 },
    { className: 'Sexy', probability: 0.45 },
    { className: 'Neutral', probability: 0.30 },
  ]);
  assert.equal(combined.safe, false);
});

test('evaluateFoodPredictions accepts meals/dishes/cookware and rejects obvious non-food images', () => {
  const pasta = PhotoGuard.evaluateFoodPredictions([
    { className: 'carbonara', probability: 0.62 },
    { className: 'plate', probability: 0.21 },
  ]);
  assert.equal(pasta.looksLikeFood, true);

  const stew = PhotoGuard.evaluateFoodPredictions([
    { className: 'soup bowl', probability: 0.14 },
    { className: 'crock pot', probability: 0.08 },
  ]);
  assert.equal(stew.looksLikeFood, true);

  const swimwear = PhotoGuard.evaluateFoodPredictions([
    { className: 'bikini, two-piece', probability: 0.65 },
    { className: 'maillot', probability: 0.2 },
  ]);
  assert.equal(swimwear.looksLikeFood, false);

  const screenshot = PhotoGuard.evaluateFoodPredictions([
    { className: 'web site, website', probability: 0.78 },
  ]);
  assert.equal(screenshot.looksLikeFood, false);

  const randomDog = PhotoGuard.evaluateFoodPredictions([
    { className: 'golden retriever', probability: 0.91 },
    { className: 'labrador retriever', probability: 0.05 },
  ]);
  assert.equal(randomDog.looksLikeFood, false);
});

test('combineModerationResults and canPublishPhotoToCommunity block unverified offline photos from Community', () => {
  const approved = PhotoGuard.combineModerationResults(
    PhotoGuard.evaluateNsfwPredictions([{ className: 'Neutral', probability: 0.95 }]),
    PhotoGuard.evaluateFoodPredictions([{ className: 'pizza', probability: 0.8 }]),
    1000
  );
  assert.equal(approved.status, 'approved');
  assert.equal(approved.communityEligible, true);

  const dataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
  assert.equal(PhotoGuard.canPublishPhotoToCommunity({ thumbnail: dataUrl, photoModeration: approved }), true);

  const unverified = PhotoGuard.combineModerationResults({ uncertain: true }, { uncertain: true }, 1000);
  assert.equal(unverified.status, 'unverified');
  assert.equal(unverified.communityEligible, false);
  assert.equal(PhotoGuard.canPublishPhotoToCommunity({ thumbnail: dataUrl, photoModeration: unverified }), false);
  assert.equal(PhotoGuard.canPublishPhotoToCommunity({ thumbnail: dataUrl }), false);

  const rejected = PhotoGuard.combineModerationResults(
    PhotoGuard.evaluateNsfwPredictions([{ className: 'Porn', probability: 0.9 }]),
    PhotoGuard.evaluateFoodPredictions([{ className: 'pizza', probability: 0.8 }]),
    1000
  );
  assert.equal(rejected.status, 'rejected');
  assert.equal(PhotoGuard.canPublishPhotoToCommunity({ thumbnail: dataUrl, photoModeration: rejected }), false);
});

test('firestore.rules and firebase-blueprint.json enforce separate community_recipe_photos with 2-report auto-hide', () => {
  const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const bp = JSON.parse(fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8'));

  assert.ok(rules.includes('match /community_recipe_photos/{submissionId}'));
  assert.ok(rules.includes('match /reports/{reporterId}'));
  assert.ok(rules.includes('data:image/(jpeg|webp);base64,'));
  assert.ok(rules.includes('incoming().reports >= 2 && incoming().status == \'hidden\''));
  assert.ok(rules.includes('isValidRecipePhotoReportSync(submissionId)'));
  assert.equal(rules.includes("|| resource.data.status == 'hidden'"), false);

  assert.ok(bp.entities.CommunityRecipePhoto);
  assert.ok(bp.entities.CommunityRecipePhotoReport);
  assert.ok(bp.firestore['/community_recipe_photos/{submissionId}']);
  assert.ok(bp.firestore['/community_recipe_photos/{submissionId}/reports/{reporterId}']);
  assert.ok(bp.entities.CommunityRecipe.properties.hasPhoto);
  assert.ok(bp.entities.CommunityRecipe.properties.photoStatus);
});

test('computeFitDimensions scales large photos down preserving aspect ratio', () => {
  assert.deepEqual(PhotoGuard.computeFitDimensions(1920, 1080, 640, 480), { width: 640, height: 360 });
  assert.deepEqual(PhotoGuard.computeFitDimensions(800, 1200, 640, 480), { width: 320, height: 480 });
  assert.deepEqual(PhotoGuard.computeFitDimensions(400, 300, 640, 480), { width: 400, height: 300 });
});
