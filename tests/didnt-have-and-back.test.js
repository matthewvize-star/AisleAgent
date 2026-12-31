const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');

test('Didn\'t have items bypass checkout blocking and offer a clean new list at the end', () => {
  const js = fs.readFileSync(path.join(root, 'aislemate-features.js'), 'utf8');

  assert.ok(js.includes('function missingSet(list = activeList())'));
  assert.ok(js.includes('function toggleItemMissing('));
  assert.ok(js.includes('function createListFromMissing('));
  assert.ok(js.includes('remainingIn = (sec) => baseRemainingIn(sec).filter((it) => !isItemMissing(sec, it));'));
  assert.ok(js.includes('s.items.filter((it) => !isItemMissing(s, it))'));
  assert.ok(js.includes('Didn\'t have it'));
  assert.ok(js.includes('am-summary-missing'));
  assert.ok(js.includes('am-finish-missing'));
  assert.ok(js.includes('Finish & move ${missingEntries.length} to a new list'));
});

test('All aisles and Back to aisles from Before the tills return to the overview without snapping back', () => {
  const js = fs.readFileSync(path.join(root, 'aislemate-features.js'), 'utf8');

  assert.ok(js.includes('let allowBrowseFinishedAisles = false;'));
  assert.ok(js.includes('if (!allowBrowseFinishedAisles && itemCountNow > 0 && remainingCount === 0 && aisleIndex < secs.length)'));
  assert.ok(js.includes('btnPrev.textContent = "← Back to aisles";'));
  assert.ok(js.includes('secTitle.textContent = "Another shop down!";'));
  assert.ok(js.includes('...buildFinishListOptionNodes(list)'));
  assert.match(js, /allAislesBtn\.addEventListener\("click",[\s\S]*?if \(secsNow\.length > 0 && aisleIndex >= secsNow\.length && endOfShopStep === 3\)[\s\S]*?endOfShopStep = 2;[\s\S]*?allowBrowseFinishedAisles = true;[\s\S]*?aisleIndex = -1;[\s\S]*?\}, true\);/);
  assert.match(js, /#\w*btnPrev"\)\?\.addEventListener\("click", \(e\) => \{[\s\S]*?e\.stopImmediatePropagation\(\);[\s\S]*?allowBrowseFinishedAisles = true;[\s\S]*?aisleIndex = -1;[\s\S]*?\}, true\);/);
  assert.match(js, /const shoutAllBtn = btn\("All aisles", \(\) => \{[\s\S]*?allowBrowseFinishedAisles = true;[\s\S]*?aisleIndex = -1;/);
});

test('Trolley trophy card shows an expandable score breakdown', () => {
  const js = fs.readFileSync(path.join(root, 'aislemate-features.js'), 'utf8');

  assert.ok(js.includes('am-trophy-breakdown'));
  assert.ok(js.includes('Score breakdown'));
  assert.ok(js.includes('runStats.pointsBreakdown'));
});

test('Top header and Ready to cook banner stay aligned and clean', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'aislemate-features.js'), 'utf8');

  assert.ok(html.includes('.header-cloud-btn.is-guest{color:var(--muted)}'));
  assert.ok(!html.includes('am-header-list-tag'));
  assert.ok(js.includes('#listName::before,.list-switch::before'));
  assert.ok(js.includes('border-radius:999px!important'));
  assert.ok(js.includes('if (app && strip.parentElement !== app)'));
  assert.ok(js.includes('am-ready-strip-kicker'));
  assert.ok(js.includes('/^(?:That’s the lot|Ready for the tills)/i.test(text)'));
});

test('Step 3 shows inline list options without Finish this shop button or bottom back, and transitions to Ready to cook', () => {
  const js = fs.readFileSync(path.join(root, 'aislemate-features.js'), 'utf8');

  assert.ok(js.includes('if (topBackBtn) topBackBtn.textContent = "← Back";'));
  assert.ok(js.includes('if (navRow) navRow.hidden = true;'));
  assert.ok(!js.includes('btn("Finish this shop"'));
  assert.ok(js.includes('let postShopCookMeals = [];'));
  assert.ok(js.includes('function capturePostShopCookMeals(list)'));
  assert.ok(js.includes('function makePostShopReadyCookCard(meals)'));
  assert.ok(js.includes('if (postShopCookMeals.length > 0 && aisleIndex < 0)'));
  assert.ok(js.includes('const meals = (inEndOfShop || inPostCook) ? [] : readyCookMeals(activeList());'));
});

test('Cook mode launches directly, supports read-only recipe info, and offers Cooked it photo/Facebook share & feedback', () => {
  const cjs = fs.readFileSync(path.join(root, 'c.js'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'aislemate-features.js'), 'utf8');

  assert.ok(features.includes('if (cook && typeof window._amStartCookMode === "function")'));
  assert.ok(features.includes('if (opts.readOnly)'));
  assert.ok(cjs.includes('am-cook-info-btn'));
  assert.ok(cjs.includes('openRecipe(meal,{readOnly:true})'));
  assert.ok(cjs.includes('cookBtn.hidden=Boolean(opts&&opts.readOnly);'));
  assert.ok(cjs.includes('$("#recipeAdd").hidden=Boolean(opts&&opts.readOnly)'));

  assert.ok(cjs.includes('renderCookedShare()'));
  assert.ok(cjs.includes('photoInput.accept="image/*"'));
  assert.ok(cjs.includes('Share to Facebook'));
  assert.ok(cjs.includes('https://www.facebook.com/sharer/sharer.php'));
  assert.ok(cjs.includes('navigator.canShare?.({files:[cookedPhotoFile]})'));
  assert.ok(cjs.includes('am-cook-feedback-card'));
  assert.ok(cjs.includes('⭐ Leave a review'));
  assert.ok(cjs.includes('context:"cooked_it"'));
  assert.ok(!cjs.includes('window.open('));
});

test('Cook mode and Ready to cook section persist across reloads and stay accessible outside checkout', () => {
  const cjs = fs.readFileSync(path.join(root, 'c.js'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'aislemate-features.js'), 'utf8');

  assert.ok(cjs.includes('const COOK_STATE_KEY="aislemate-cook-state-v1";'));
  assert.ok(cjs.includes('window._amRestoreCookSession=()=>{'));
  assert.ok(cjs.includes('amRecipesReadyCard'));
  assert.ok(cjs.includes('aislemate-active-view-v1'));
  assert.ok(cjs.includes('window._amIsBoughtCookMeal?.(m)'));

  assert.ok(features.includes('POST_COOK_STORAGE_KEY = "aislemate-post-cook-meals-v1"'));
  assert.ok(features.includes('BOUGHT_COOK_STORAGE_KEY = "aislemate-bought-meals-v1"'));
  assert.ok(features.includes('window._amAllReadyToCookMeals = readyCookMeals;'));
  assert.ok(features.includes('openReadyCookChooser('));
  assert.ok(features.includes('window._amRestoreCookSession?.();'));
});

test('List view separates Full list and Add items into subtabs with compact Usuals and tab-switching Forgot button', () => {
  const features = fs.readFileSync(path.join(root, 'aislemate-features.js'), 'utf8');
  const cjs = fs.readFileSync(path.join(root, 'c.js'), 'utf8');

  assert.ok(features.includes('am-list-subtabs'));
  assert.ok(features.includes('📋 Full list'));
  assert.ok(features.includes('＋ Add items'));
  assert.ok(features.includes('id: "amListForgotBtn"'));
  assert.ok(features.includes('+ Forgot to add something?'));
  assert.ok(features.includes('function switchListSubtab('));
  assert.ok(features.includes('aislemate-active-list-subtab-v1'));
  assert.ok(features.includes('Recents & Favourites'));
  assert.ok(features.includes('Clear Ready to cook?'));
  assert.ok(features.includes('✓ Confirm'));
  assert.ok(features.includes('am-undo-confirm-btn'));
  assert.ok(features.includes('am-empty-list-card'));
  assert.ok(features.includes('if (count === 0 && budget === 0 && !budgetEditing)'));
  assert.ok(!features.includes('prices reported for'));
  assert.ok(cjs.includes('window._amMarkMealCooked=markMealCooked;'));
});



