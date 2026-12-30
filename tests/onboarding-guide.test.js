const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");

test("First-launch guide renders 3 preference screens, Skip/Back/Finish, persistence key, and replay entry points", () => {
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");

  assert.ok(features.includes('const ONBOARDING_SEEN_KEY = "aislemate-onboarding-seen-v1";'));
  assert.ok(features.includes('localStorage.getItem(ONBOARDING_SEEN_KEY) !== "1"'));
  assert.ok(features.includes('localStorage.setItem(ONBOARDING_SEEN_KEY, "1")'));

  assert.ok(features.includes("Welcome to AisleAgent"));
  assert.ok(features.includes("Food preferences"));
  assert.ok(features.includes("App choices"));
  assert.ok(features.includes("Recipes. List. Route."));
  assert.ok(!features.includes("Create your shopping list"));
  assert.ok(!features.includes("Plan recipes & check cupboards"));

  assert.ok(features.includes('id: "amOnboardingDialog"'));
  assert.ok(features.includes("Step ${onboardingStep + 1} of ${total}"));
  assert.ok(features.includes('btn("Skip", skipGuide, "am-guide-skip")'));
  assert.ok(features.includes('isFirst ? "Get started" : (isLast ? "Finish" : "Next")'));
  assert.ok(features.includes('btn("Back", () => { onboardingStep--; renderOnboardingStep(); }, "list-btn")'));
  assert.ok(features.includes('btn("Open how-to guide", () => openOnboardingGuide(0), "list-btn")'));
  assert.ok(features.includes('btn("How to use AisleAgent", () => window._amOpenHowToGuide?.(), "am-no-list-guide-btn")'));
  assert.ok(features.includes('window._amOpenHowToGuide = openOnboardingGuide;'));
});
