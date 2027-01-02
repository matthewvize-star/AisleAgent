const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

// Load pure ShoppingCore logic
const ShoppingCore = require(path.join(root, "shopping-core.js"));

test("firestore.rules enforces strict create-only validation and no client reads/updates/deletes for /scans, /shop_totals, and /feedback", () => {
  const rules = read("firestore.rules");

  for (const col of ["scans", "shop_totals", "feedback"]) {
    assert.match(
      rules,
      new RegExp(`match \\/${col}\\/\\{[^}]+\\}`),
      `Missing match block for /${col}`
    );
  }

  for (const fn of ["isValidAnonymousScan", "isValidShopTotal", "isValidFeedback"]) {
    assert.ok(rules.includes(`function ${fn}(`), `Missing helper ${fn}`);
  }

  assert.match(rules, /match \/scans\/\{scanId\}[\s\S]*?allow get, list, update, delete: if false;/);
  assert.match(rules, /match \/shop_totals\/\{totalId\}[\s\S]*?allow get, list, update, delete: if false;/);
  assert.match(rules, /match \/feedback\/\{feedbackId\}[\s\S]*?allow get, list, update, delete: if false;/);

  assert.match(rules, /scannedAt == request\.time/);
  assert.match(rules, /data\.barcode\.size\(\) <= 64/);
  assert.match(rules, /data\.productName\.size\(\) <= 160/);
  assert.match(rules, /allow create: if isVerified\(\) && isValidId\(scanId\) && isValidAnonymousScan\(incoming\(\)\);/);
  assert.match(rules, /recordedAt == request\.time/);
  assert.match(rules, /createdAt == request\.time/);

  const blueprint = JSON.parse(read("firebase-blueprint.json"));
  assert.ok(blueprint.entities.AnonymousScan, "Expected AnonymousScan in firebase-blueprint.json");
  assert.ok(blueprint.entities.ShopTotal, "Expected ShopTotal in firebase-blueprint.json");
  assert.ok(blueprint.entities.Feedback, "Expected Feedback in firebase-blueprint.json");
});

test("household-sync.js gates anonymous writes behind settled auth, consent toggle, online check, and omits PII", () => {
  const sync = read("household-sync.js");
  assert.match(sync, /SCAN_SHARING_PREF_KEY\s*=\s*['"]aislemate-scan-sharing-v1['"]/);
  assert.match(sync, /function getScanSharingPref\(/);
  assert.match(sync, /function setScanSharingPref\(/);
  assert.match(sync, /function canWriteAnonymousCommunityData\(/);
  assert.match(sync, /authReady\s*&&\s*isVerifiedGoogleUser\(currentUser\)/);
  assert.match(sync, /async function logAnonymousScan\(/);
  assert.match(sync, /async function logAnonymousShopTotal\(/);
  assert.match(sync, /async function logAnonymousFeedback\(/);
  assert.match(sync, /getScanSharingPref\(\)/);

  // Ensure auth flow stays untouched (GetSignInWithGoogleOption preserved)
  const mainJava = read("shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java");
  assert.ok(mainJava.includes("GetSignInWithGoogleOption"));
});

test("aislemate-features.js implements consent-gated analytics, unknown-barcode details form, refined end-of-shop & Finish dialog", () => {
  const js = read("aislemate-features.js");
  const html = read("index.html");

  // Analytics funnel events
  for (const ev of [
    "onboarding_finished",
    "first_list_created",
    "first_barcode_scan",
    "shop_finished",
    "paywall_seen",
    "subscription_started",
    "scanner_error",
  ]) {
    assert.ok(js.includes(`"${ev}"`), `Missing analytics event ${ev}`);
  }
  assert.ok(js.includes("window.AisleAnalytics"));

  // Scan-sharing Settings card + welcome screens (default on, synced via event)
  assert.ok(js.includes("amScanSharingDetails"));
  assert.ok(js.includes("Help improve AisleAgent by sharing anonymous product scans"));
  assert.ok(js.includes("Share anonymous scan data"));
  assert.ok(js.includes("aislemate-scan-sharing-changed"));
  const sync = read("household-sync.js");
  assert.ok(sync.includes("amAuthGateScanSharing"));
  assert.match(sync, /amAuthGateScanSharing[\s\S]*?getScanSharingPref\(\)/);
  assert.match(sync, /scanSharingCb\.onchange[\s\S]*?setScanSharingPref\(/);

  // Unknown-barcode "Tell us what this is" flow
  assert.ok(js.includes("Tell us what this is"));

  // End-of-shop summary: slim header + hide Scan barcode ONLY on end-of-shop
  assert.match(html, /body\.in-end-of-shop #btnCam\{display:none!important\}/);
  assert.match(html, /body\.in-end-of-shop \.header-list-label\{display:none\}/);
  assert.ok(js.includes("Estimated total"));
  assert.ok(js.includes("amActualTillCard"));
  assert.ok(js.includes("What did it actually cost?"));
  assert.ok(js.includes("logAnonymousFeedback"));
  assert.ok(js.includes("logAnonymousShopTotal"));
  assert.ok(js.includes("mailto:matthewvize@gmail.com"));

  // Finish shop dialog: X close, primary Just finish (keep list), secondary Save as template, danger Delete list, no full-width Cancel
  assert.ok(js.includes("Just finish (keep list)"));
  assert.ok(js.includes("Save as template…"));
  assert.ok(js.includes("Delete the finished list too"));
  assert.ok(js.includes("Delete list"));
});

test("camera scanner auto-recovery and Restart camera are present in live-scan.js and aislemate-features.js", () => {
  const liveScan = read("live-scan.js");
  const features = read("aislemate-features.js");

  for (const src of [liveScan, features]) {
    assert.ok(src.includes("Restart camera"), "Expected Restart camera button");
    assert.ok(src.includes("visibilitychange"), "Expected visibilitychange recovery listener");
    assert.ok(src.includes("scanner_error"), "Expected scanner_error tracking");
    assert.ok(src.includes("700"), "Expected single retry backoff");
  }
  assert.ok(liveScan.includes("recoveryAttempts"));
  assert.ok(features.includes("attemptBarcodeRecovery"));
});

test("Android home-screen shortcuts are configured in XML, strings, Manifest, MainActivity, and JS", () => {
  const shortcuts = read("shopguide-android/app/src/main/res/xml/shortcuts.xml");
  const strings = read("shopguide-android/app/src/main/res/values/strings.xml");
  const manifest = read("shopguide-android/app/src/main/AndroidManifest.xml");
  const mainJava = read("shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java");
  const features = read("aislemate-features.js");

  for (const id of ["scan_barcode", "add_item", "open_current_list"]) {
    assert.ok(shortcuts.includes(`android:shortcutId="${id}"`), `Missing shortcut ${id}`);
  }
  for (const action of ['"scan"', '"add"', '"list"']) {
    assert.ok(shortcuts.includes(action), `Missing shortcutAction extra ${action}`);
  }
  assert.ok(strings.includes("shortcut_scan_short"));
  assert.ok(strings.includes("shortcut_add_short"));
  assert.ok(strings.includes("shortcut_list_short"));
  assert.ok(manifest.includes('android:name="android.app.shortcuts"'));
  assert.ok(manifest.includes('android:resource="@xml/shortcuts"'));
  assert.ok(mainJava.includes('EXTRA_SHORTCUT_ACTION = "shortcutAction"'));
  assert.ok(mainJava.includes("aislemate-shortcut"));
  assert.ok(features.includes("aislemate-shortcut"));
  assert.ok(features.includes("__amPendingShortcut"));
});

test("Batched up for you card exists ONLY inside 5-Day Dinner Planner dialog in index.html", () => {
  const html = read("index.html");
  const features = read("aislemate-features.js");

  assert.equal((html.match(/id="weekBatchCard"/g) || []).length, 1);
  assert.ok(!features.includes("Batched up for you"), "Batch card must only appear inside #week dialog");

  const weekStart = html.indexOf('<dialog id="week">');
  const weekEnd = html.indexOf("</dialog>", weekStart);
  assert.ok(weekStart > -1 && weekEnd > weekStart);
  const weekBlock = html.slice(weekStart, weekEnd);
  assert.ok(weekBlock.includes('id="weekBatchCard"'));

  const teaStart = html.indexOf('<dialog id="teaDialog"');
  const teaEnd = html.indexOf("</dialog>", teaStart);
  assert.ok(teaStart > -1 && teaEnd > teaStart);
  assert.ok(!html.slice(teaStart, teaEnd).includes("weekBatchCard"));
});

test("ShoppingCore.computePlannerBatching merges mixed units, excludes cupboard items, reports WHY, and omits saving when prices are missing", () => {
  assert.equal(typeof ShoppingCore.computePlannerBatching, "function");

  const meals = [
    {
      name: "Pasta Bake",
      ingredients: [
        { name: "Beef mince", qty: 500, unit: "g" },
        { name: "Milk", qty: 500, unit: "ml" },
        { name: "Onion", qty: 1, unit: "each" },
        { name: "Garlic", qty: 2, unit: "each" },
      ],
    },
    {
      name: "Chilli",
      ingredients: [
        { name: "Beef mince", qty: 0.75, unit: "kg" },
        { name: "Milk", qty: 1, unit: "l" },
        { name: "Onion", qty: 2, unit: "each" },
        { name: "Kidney beans", qty: 2, unit: "tin" },
      ],
    },
  ];

  // With prices present for every item
  const priced = ShoppingCore.computePlannerBatching(meals, {
    excludedNorms: new Set(["garlic"]),
    estimatePriceFn: (item) => {
      if (item.norm === "onion") return 0.5;
      if (item.norm === "beef mince") return 4.0;
      if (item.norm === "milk") return 1.5;
      return 1.0;
    },
  });

  assert.equal(priced.excludedCount, 1);
  assert.ok(!priced.consolidatedItems.some((i) => i.norm === "garlic"));

  const mince = priced.sharedItems.find((i) => i.norm === "beef mince");
  assert.ok(mince, "Expected beef mince to be shared");
  assert.equal(mince.displayQty, "1.25 kg");
  assert.equal(mince.mealCount, 2);
  assert.deepEqual(mince.meals, ["Pasta Bake", "Chilli"]);
  assert.match(mince.reason, /Pasta Bake, Chilli/);

  const milk = priced.sharedItems.find((i) => i.norm === "milk");
  assert.ok(milk, "Expected milk to be shared");
  assert.equal(milk.displayQty, "1.5 l");

  assert.ok(priced.estimatedTotal !== null && priced.estimatedTotal > 0);
  assert.equal(priced.hasAllPrices, true);
  assert.equal(priced.hasAllSharedPrices, true);
  assert.ok(priced.estimatedSaving !== null && priced.estimatedSaving > 0);

  // When a shared ingredient price is missing, omit saving claim honestly
  const missingPrice = ShoppingCore.computePlannerBatching(meals, {
    estimatePriceFn: (item) => (item.norm === "beef mince" ? null : 1.0),
  });
  assert.equal(missingPrice.hasAllPrices, false);
  assert.equal(missingPrice.estimatedTotal, null);
  assert.equal(missingPrice.hasAllSharedPrices, false);
  assert.equal(missingPrice.estimatedSaving, null);
});
