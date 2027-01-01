const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("Bug #1: usuals chips stabilize during rapid double-taps without shifting siblings", () => {
  const cjs = read("c.js");
  const features = read("aislemate-features.js");

  assert.ok(cjs.includes("usualsRebuildTimer"));
  assert.match(cjs, /b\.disabled\s*=\s*true[\s\S]{0,120}usualsRebuildTimer\s*=\s*setTimeout\(renderUsuals,\s*900\)/);

  assert.ok(features.includes("pendingAddedUsuals"));
  assert.ok(features.includes("usualsRebuildTimer"));
  assert.match(features, /setTimeout\(\(\)\s*=>\s*\{[\s\S]{0,160}renderUsualsCard\(\{\s*force:\s*true\s*\}\)/);
});

test("Bug #2: toast renders above open modal dialogs and custom recipe dialog has no nested form", () => {
  const cjs = read("c.js");
  const features = read("aislemate-features.js");

  assert.match(cjs, /popover.*manual|setAttribute\(["']popover["'],\s*["']manual["']\)/);
  assert.ok(cjs.includes("showPopover"));
  assert.ok(features.includes("showPopover"));
  assert.match(cjs, /dialog\[open\]/);
  assert.match(features, /dialog\[open\]/);

  // Ensure #customRecipeForm does not contain a nested <form>
  const formStart = cjs.indexOf("customRecipeForm");
  assert.ok(formStart >= 0);
  const customDialogStart = cjs.indexOf("function openCustomRecipeDialog");
  assert.ok(customDialogStart >= 0);
  const customDialogSlice = cjs.slice(customDialogStart, customDialogStart + 12000);
  assert.equal(/make\(\s*["']form["']/.test(customDialogSlice.slice(customDialogSlice.indexOf("addForm") - 30, customDialogSlice.indexOf("addForm") + 120)), false);
});

test("Bug #3: meal search reports offline database matches accurately without false empty messages", () => {
  const cjs = read("c.js");
  const start = cjs.indexOf("async function searchMeals()");
  const end = cjs.indexOf("function scheduleMealSearch()", start);
  assert.ok(start >= 0 && end > start);
  const fn = cjs.slice(start, end);

  assert.ok(fn.includes("const localMatches=houseMeals(query);"));
  assert.ok(fn.includes("from your offline recipe database."));
  assert.ok(!fn.includes(".slice(0,20)"), "searchMeals must not truncate online results at 20");
  // Catch block must also check shown/localMatches before saying no saved recipes
  const catchPart = fn.slice(fn.indexOf("catch(error)"));
  assert.ok(catchPart.includes("shown.length"));
  assert.ok(catchPart.includes("Offline or unavailable · showing all ${shown.length}"));
});

test("Recipe search shows all matches without 20/40 caps, searches catalog ingredients, and protects cache on offline errors", () => {
  const cjs = read("c.js");
  const rStart = cjs.indexOf("function renderMealResults(meals){");
  const rEnd = cjs.indexOf("function updateMealSelectionIndicators()", rStart);
  assert.ok(rStart >= 0 && rEnd > rStart);
  assert.ok(!cjs.slice(rStart, rEnd).includes(".slice(0,40)"), "renderMealResults must not slice results at 40");

  const hStart = cjs.indexOf("function houseMeals(query){");
  const hEnd = cjs.indexOf("// Partners for single items", hStart);
  assert.ok(hStart >= 0 && hEnd > hStart);
  const hFn = cjs.slice(hStart, hEnd);
  assert.ok(hFn.includes("recipeIngredientText(m)"));
  assert.ok(hFn.includes("if(!words.length)return ranked.slice(0,40);"));

  const pStart = cjs.indexOf("async function searchRecipeProviders(");
  const pEnd = cjs.indexOf("async function searchMeals()", pStart);
  assert.ok(pStart >= 0 && pEnd > pStart);
  assert.ok(cjs.slice(pStart, pEnd).includes("if(enabled.length&&fulfilled.every(r=>!r.ok))"));
});

test("Bug #4: older Android WebView compatibility (no unguarded structuredClone, no .at(), no logical assignment)", () => {
  const runtimeFiles = ["c.js", "aislemate-features.js", "paddle-ocr.js"];
  for (const file of runtimeFiles) {
    const src = read(file);
    assert.equal(/\.at\(\s*-?\d+\s*\)/.test(src), false, `${file} must not use Array.prototype.at()`);
    assert.equal(/(\|\||&&|\?\?)=[^=]/.test(src), false, `${file} must not use logical assignment (||=, &&=, ??=)`);

    const matches = [...src.matchAll(/structuredClone\s*\(/g)];
    for (const m of matches) {
      const ctx = src.slice(Math.max(0, m.index - 80), m.index + 40);
      assert.match(ctx, /typeof\s+structuredClone\s*===?\s*["']function["']/, `${file} has unguarded structuredClone: ${ctx}`);
    }
  }

  // Template cards expose data-template-id for reliable targeting & fallback storeId
  const features = read("aislemate-features.js");
  assert.ok(features.includes('card.setAttribute("data-template-id", tmpl.id)'));
});

test("Bug #5: persistDone still persists store updates with placeholder list, and add callers guard _isPlaceholder", () => {
  const cjs = read("c.js");
  const pdStart = cjs.indexOf("function persistDone()");
  const pdEnd = cjs.indexOf("}", pdStart);
  assert.ok(pdStart >= 0 && pdEnd > pdStart);
  const pd = cjs.slice(pdStart, pdEnd + 1);
  assert.match(pd, /if\(!list\._isPlaceholder\)/);
  assert.ok(pd.includes("saveStore()"));

  const apStart = cjs.indexOf("function addProductToList(");
  const apEnd = cjs.indexOf("supermarketSelect.addEventListener", apStart);
  assert.ok(apStart >= 0 && apEnd > apStart);
  const ap = cjs.slice(apStart, apEnd);
  assert.ok(ap.includes("if(list._isPlaceholder)"));

  assert.match(cjs, /const add=items=>\{const list=activeList\(\);if\(list\._isPlaceholder\)/);
});

test("Layout #6-#11: brand mark SVG sizing, single-line title, wrapping subtabs/tips, button contrast, route order, and large-font dialog spacing", () => {
  const html = read("index.html");
  const cjs = read("c.js");
  const features = read("aislemate-features.js");

  // #6: .brand-mark SVG has explicit dimensions
  assert.match(cjs, /<svg[^>]+width="100%"\s+height="100%"/);
  assert.match(html, /\.brand-mark svg\{[^}]*width:100%;height:100%/);

  // #7: AisleAgent title stays single-line
  assert.match(html, /header h1[^{]*\{[^}]*white-space:nowrap/);
  assert.match(features, /header h1[^{]*\{[^}]*white-space:nowrap/);

  // #8: Recipe subtabs wrap at <=360px and ad preview hides secondary text on tiny screens
  assert.match(cjs, /@media\(max-width:360px\)\{\.am-recipe-subtabs\{flex-wrap:wrap\}/);
  assert.match(features, /@media\(max-width:380px\)\{[\s\S]{0,120}\.am-ad-preview-copy>span:last-child\{display:none\}/);

  // #9: --primary-ink high contrast for light & dark themes
  assert.match(html, /--primary-ink:#FFFFFF/i);
  assert.match(html, /--primary-ink:#093622/i);
  assert.match(features, /\.am-interstitial-btn\{[^}]*color:var\(--primary-ink\)/);

  // #10: Aisle tips wrap instead of truncating
  assert.match(features, /\.am-aisle-copy small\{[^}]*white-space:normal/);

  // #11: Route progress sits below item subtitle
  const subIdx = features.indexOf("...(sub ? [sub] : [])");
  const progIdx = features.indexOf("...(routeProgress ? [routeProgress] : [])");
  assert.ok(subIdx >= 0 && progIdx > subIdx);

  // Rewarded ad close button clears badge and title cleanly at 320px + large font
  assert.match(features, /\.am-interstitial-card\{[^}]*padding:4rem/);
  assert.match(features, /\.am-interstitial-badge\{[^}]*max-width:calc\(100% - 3rem\)/);
});

test("List toolbar uses always-compact mode and unambiguous All/Remaining segmented switch", () => {
  const features = read("aislemate-features.js");
  assert.match(features, /document\.body\.classList\.add\("am-compact"\);/);
  assert.ok(!features.includes("compactToggle"));
  assert.ok(!features.includes('"Comfy"'));
  assert.match(features, /className:\s*"am-filter-seg"/);
  assert.match(features, /filterAllBtn\.classList\.toggle\("active",\s*!showOnlyRemaining\)/);
  assert.match(features, /filterRemBtn\.classList\.toggle\("active",\s*showOnlyRemaining\)/);
});

test("List view uses inline review rows with stepper, remove+undo, and single always-open Add items entry (no Review overlay)", () => {
  const features = read("aislemate-features.js");
  assert.ok(!features.includes("amReviewDialog"));
  assert.ok(!features.includes('"am-review-trigger"'));
  assert.ok(!features.includes("openReviewListDialog"));
  assert.ok(!features.includes('"am-list-quick-add"'));
  assert.match(features, /function isAddDrawerVisible\(\)\s*\{\s*return !store\.noListSelected && store\.lists\.length > 0;/);
  assert.match(features, /function renderReviewListRow\(sec, it\)/);
  assert.match(features, /className:\s*"am-list-undo"/);
});

test("Weekly essentials lists Toilet roll as 1 pack rather than 9 loose rolls", () => {
  const cjs = read("c.js");
  assert.match(cjs, /house:\[\{name:"Toilet roll",qty:1,unit:"pack",note:"9-roll pack"\}\]/);
});

test("List view includes Hide aisles / Show aisles toggle and always keeps shown aisles expanded", () => {
  const features = read("aislemate-features.js");
  assert.match(features, /aislemate-hide-aisles/);
  assert.match(features, /hideAislesBtn\.textContent\s*=\s*hideAisles\s*\?\s*"Show aisles"\s*:\s*"Hide aisles"/);
  assert.match(features, /section-card am-flat-list/);
  assert.ok(!features.includes("foldAllBtn"));
  assert.ok(!features.includes("syncFoldBtn"));
  assert.ok(!features.includes("collapsedAisles"));
  assert.ok(!features.includes("am-chev"));
  assert.ok(!features.includes("Expand all"));
  assert.ok(!features.includes("Fold all"));
});

test("List view flags recipe ingredients cleanly, preserves sources across edits/pairings, and opens recipe dialog", () => {
  const features = read("aislemate-features.js");
  const cjs = read("c.js");
  const server = read("server.js");
  assert.match(features, /ShoppingCore\?\.getRecipeSources/);
  assert.match(features, /className:\s*"am-lr-recipe"/);
  assert.match(features, /openMealFromListSource\(src\)/);
  assert.match(features, /openRecipe\(meal\)/);
  assert.ok(!features.includes("delete latest.item.sources;"));
  assert.match(cjs, /controllerchange/);
  assert.match(server, /no-cache, must-revalidate/);
});

test("Service worker cache bumped beyond aislemate-v136", () => {
  const sw = read("sw.js");
  const version = sw.match(/const CACHE = "aislemate-v(\d+)";/);
  assert.ok(version && Number(version[1]) > 136);
});

test("Recipe card footer stacks full price and time above 44px View and Add buttons", () => {
  const html = read("index.html");
  const features = read("aislemate-features.js");
  assert.match(html, /\.meal-card-footer\{[^}]*flex-direction:\s*column/);
  assert.match(features, /#app \.meal-card-footer\{[^}]*flex-direction:column/);
  assert.match(html, /\.meal-card-stats\{[^}]*width:\s*100%/);
  assert.match(features, /#app \.meal-card-stats\{[^}]*width:100%/);
  assert.match(html, /\.meal-card-price\{[^}]*white-space:\s*normal/);
  assert.match(features, /#app \.meal-card-price\{[^}]*white-space:normal/);
  assert.equal(/\.meal-card-price\{[^}]*white-space:\s*nowrap/.test(html), false);
  assert.equal(/#app \.meal-card-price\{[^}]*white-space:nowrap/.test(features), false);
  assert.match(html, /\.meal-card-actions\{[^}]*width:\s*100%/);
  assert.match(features, /#app \.meal-card-actions\{[^}]*width:100%/);
  assert.match(html, /\.meal-card-actions :is\(\.add-btn,\.list-btn\)\{[^}]*min-height:\s*48px/);
  assert.match(features, /#app \.meal-card-actions :is\(\.add-btn,\.list-btn\)\{[^}]*min-height:48px/);
});

test("Recipe cards and detail hide Not test-cooked while keeping Check label", () => {
  const cjs = read("c.js");
  assert.equal(cjs.includes("Not test-cooked"), false);
  assert.ok(cjs.includes('if(activeReqs.length)metaParts.push("Check label")'));
  assert.ok(cjs.includes("untested:Boolean(meal.untested)"));
});

test("Recipe card price omits minutes and the clock row uses prep plus cook", () => {
  const html = read("index.html");
  const cjs = read("c.js");
  assert.equal(html.includes("timeBit"), false);
  assert.equal(html.includes("priceText+timeBit"), false);
  assert.ok(html.includes('priceEl.textContent=priceText'));
  assert.ok(cjs.includes("const cookMins=(prepMins>0&&cookOnlyMins>0)?prepMins+cookOnlyMins:(Number(meal.totalTimeMins)||cookOnlyMins||prepMins||0);"));
  assert.equal(cjs.includes("Number(meal.cookTimeMins)||Number(meal.totalTimeMins)||Number(meal.prepTimeMins)"), false);
});

test("Optional sign-in lets users continue unsigned in with saving and sharing disabled", () => {
  const sync = read("household-sync.js");
  const cjs = read("c.js");
  const features = read("aislemate-features.js");
  const rules = read("firestore.rules");
  const privacy = read("privacy-policy.html");
  const terms = read("terms-of-service.html");

  assert.match(sync, /btnAuthGateGuest/);
  assert.match(sync, /btnAuthGateDeclineInvite/);
  assert.match(sync, /Continue without signing in/);
  assert.match(sync, /Decline invite/);
  assert.match(sync, /canSaveAndShare/);
  assert.match(sync, /enterGuestMode/);
  assert.match(sync, /requiresSignInForSharedList/);
  assert.match(sync, /!unverifiedEmail && !sharedSignInRequired/);
  assert.match(sync, /!unverifiedEmail && sharedSignInRequired/);
  assert.match(sync, /stripForeignListsFromStore/);
  assert.match(sync, /if \(!isVerifiedGoogleUser\(currentUser\)\) return;/);

  assert.match(cjs, /function saveStore\(\)\{/);
  assert.ok(cjs.includes("localStorage.setItem(STORE_KEY"));
  assert.ok(cjs.includes("aislemate-guest-recipes-v1"));
  assert.match(cjs, /getSharedOwnerInfo\(id\)\.isShared&&!canSaveAndShare\(\)/);
  assert.match(cjs, /customRecipeBtn/);
  assert.match(cjs, /toggleRecipeBookmark/);
  assert.match(cjs, /syncAppSharePanel/);
  assert.match(cjs, /No saved lists yet/);
  const guestFn = sync.slice(sync.indexOf("function enterGuestMode()"), sync.indexOf("function openSignInGate()"));
  assert.equal(guestFn.includes("localStorage.removeItem(STORE_KEY)"), false);

  assert.match(features, /am-guest-lock-card/);
  assert.match(features, /backupGuestGate/);
  assert.match(features, /Saving templates is turned off/);
  assert.match(features, /Custom shops & aisles are turned off/);
  assert.match(features, /listShareBtn\.hidden = totalN === 0;/);

  assert.match(rules, /allow get:\s*if isVerified\(\) && isValidInviteCode\(code\)/);
  assert.match(rules, /allow get:\s*if isVerified\(\) && isValidId\(owner\) && isValidId\(listId\) && isSpaceMember\(owner\)/);

  assert.match(privacy, /Google Sign-In is optional/);
  assert.match(terms, /Optional Google Sign-In/);
});

test("Recipes top buttons have balanced spacing and What's for dinner follows exact monetisation rules while 5-dinner reward stays unchanged", () => {
  const html = read("index.html");
  const cjs = read("c.js");
  const features = read("aislemate-features.js");

  // Top spacing around .am-recipe-subtabs and #planWeek
  assert.match(cjs, /\.am-recipe-subtabs\{[^}]*margin:0 0 \.75rem/);
  assert.match(html, /#planWeek\{[^}]*margin:0 0 \.75rem/);
  assert.match(html, /#amPlannerHost #planWeek\{margin:0\}/);

  // Plan 5 dinners for me reward stays unchanged
  assert.match(features, /function showDinnerPlanAdGate\(onUnlock\)/);
  assert.match(features, /planWeekBtn\.onclick[\s\S]{0,260}showDinnerPlanAdGate/);

  // No visible credits, counter, or "0 credits" anywhere in What's for dinner UI
  assert.equal(html.includes("teaFreeTag"), false);
  assert.equal(html.includes("free left"), false);
  assert.equal(features.includes("teaFreeTag"), false);
  assert.equal(/free left|0 credits|free picks? left/i.test(features), false);

  // Session suggestion history is preserved across reopens & top-ups (no teaSeen.clear() on open)
  assert.equal(html.includes("teaSeen.clear()"), false);
  assert.ok(html.includes("window._amTeaController"));
  assert.ok(html.includes("isGenuinelyNew"));

  // Exact neutral popup copy + £1.49 upsell (per user follow-up) + early-close toast + no-fill once/day
  assert.ok(features.includes("Want 3 more suggestions?"));
  assert.ok(features.includes("Watch a short advert and we'll add 3 more dinner suggestions."));
  assert.ok(features.includes('textContent: "Watch advert"'));
  assert.ok(features.includes('textContent: "Not now"'));
  assert.ok(features.includes("Remove all ads · ${price}"));
  assert.ok(features.includes("Advert not finished — no suggestions added."));
  assert.ok(features.includes("grantTeaNoFillOnce"));
  assert.equal(/support us|help keep free/i.test(features), false);
  assert.match(features, /function runTeaPickWithGate\(/);
  assert.match(features, /whatsForTeaBtn\.onclick[\s\S]{0,200}runTeaPickWithGate/);
  assert.match(features, /teaSpinBtn\.onclick[\s\S]{0,200}runTeaPickWithGate/);
});

test("Support card handles active timer cleanly without duplicate loading boxes, shows live time and lets user stack 5m", () => {
  const features = read("aislemate-features.js");

  // Clock runs continuously across all tabs
  assert.match(features, /function startRecipeAccessTicker\(\)/);
  assert.equal(features.includes('if (currentMonTab !== "recipes" || document.hidden || st.adFree)'), false);

  // Active timer badge styling and display
  assert.match(features, /\.am-support-timer-row/);
  assert.match(features, /🟢 \$\{timeText\} ad-free remaining/);
  assert.match(features, /Add 5 more minutes \(\+5m\)/);

  // No duplicate loading ad paragraph when button is already loading/ready
  assert.match(features, /if \(st\.rewardedLoading\) return \{ mode: "loading", disabled: true, label: "Loading ad…", status: "" \};/);
  assert.match(features, /if \(st\.rewardedReady\) return \{ mode: "ready", disabled: false, label: readyLabel, status: "" \};/);
  assert.match(features, /return \{ mode: "error", disabled: false, label: "Try again", status: "No ad is ready right now\. Tap Try again\." \};/);
});

test("What's for dinner reward does not add 5 minutes to the 5-minute timer", () => {
  const features = read("aislemate-features.js");
  const java = read("shopguide-android/app/src/main/java/app/aisleagent/shopping/MonetizationManager.java");

  // Java showRewardedAdForFeature does not extend rewardFreeUntilMs or set rewardedAdEarned
  assert.match(java, /boolean showRewardedAdForFeature\(\)\s*\{\s*return showRewardedAdInternal\(false\);\s*\}/);
  assert.match(java, /if \(grantTabWindow\) \{\s*long graceUntil = Math\.max\(rewardFreeUntilMs/);

  // JS only grants +5m window if awaitingRecipesWindowRewardNative is true, not for feature unlocks
  assert.match(features, /let awaitingRecipesWindowRewardNative = false;/);
  assert.match(features, /awaitingRecipesWindowRewardNative = true;/);
  assert.match(features, /if \(awaitingRecipesWindowRewardNative\) \{\s*awaitingRecipesWindowRewardNative = false;/);
});



