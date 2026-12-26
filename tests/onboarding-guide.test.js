const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");

test("First-launch how-to guide renders 5 steps, Next/Back/Skip flow, persistence key, and replay entry points", () => {
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");

  // 1. Persistence flag checked on first launch and marked when skipped, closed, or finished
  assert.ok(features.includes('const ONBOARDING_SEEN_KEY = "aislemate-onboarding-seen-v1";'));
  assert.ok(features.includes('localStorage.getItem(ONBOARDING_SEEN_KEY) !== "1"'));
  assert.ok(features.includes('localStorage.setItem(ONBOARDING_SEEN_KEY, "1")'));

  // 2. Covers welcome, list & adding, recipes, aisle shopping & map, and More/customisation
  assert.ok(features.includes("Welcome to AisleAgent"));
  assert.ok(features.includes("Create your shopping list"));
  assert.ok(features.includes("Plan recipes & check cupboards"));
  assert.ok(features.includes("Shop aisle by aisle"));
  assert.ok(features.includes("Customise & More"));

  // 3. Next, Back, Skip, Get started, step counter, and replay entry points
  assert.ok(features.includes('id: "amOnboardingDialog"'));
  assert.ok(features.includes("Step ${onboardingStep + 1} of ${total}"));
  assert.ok(features.includes('btn("Skip", closeGuide, "am-guide-skip")'));
  assert.ok(features.includes('isLast ? "Get started" : "Next"'));
  assert.ok(features.includes('btn("Back", () => { onboardingStep--; renderOnboardingStep(); }, "list-btn")'));
  assert.ok(features.includes('btn("Open how-to guide", () => openOnboardingGuide(0), "list-btn")'));
  assert.ok(features.includes('btn("How to use AisleAgent", () => window._amOpenHowToGuide?.(), "am-no-list-guide-btn")'));
  assert.ok(features.includes('window._amOpenHowToGuide = openOnboardingGuide;'));
});
