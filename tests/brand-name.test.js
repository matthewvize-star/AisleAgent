const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");

const USER_FACING_FILES = [
  "index.html",
  "privacy-policy.html",
  "terms-of-service.html",
  "manifest.json",
  "c.js",
  "aislemate-features.js",
  "weekly-nudges.js",
  "shopping-core.js",
  "household-sync.js",
  "live-scan.js",
  "offline-data.js",
  "product-catalog.js",
  "assets/add-product.js",
  "prices.js",
  "photo-ocr.js",
  "paddle-ocr.js",
  "cloud-ocr.js",
  "monetization-config.js",
  "recipe-catalog.js",
  "sw.js",
  "logo.svg",
  "branding/logo.svg",
  "branding/logo-dark-background.svg",
  "branding/logo-light-background.svg",
  "branding/favicon.svg",
  "branding/symbol.svg",
  "branding/monochrome.svg",
  "shopguide-android/app/src/main/AndroidManifest.xml",
  "shopguide-android/app/src/main/res/values/strings.xml",
  "shopguide-android/app/src/main/res/xml/shortcuts.xml",
  "shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java",
];

const BRAND_RE = /aisle\s*mate/gi;

function surroundingToken(source, index, length) {
  let start = index;
  let end = index + length;
  while (start > 0 && /[A-Za-z0-9_.-]/.test(source[start - 1])) start -= 1;
  while (end < source.length && /[A-Za-z0-9_.-]/.test(source[end])) end += 1;
  return source.slice(start, end);
}

function isAllowedInternalIdentifier(token) {
  const allowed = (value) =>
    /^aislemate-[a-z0-9._-]+$/i.test(value) ||
    /^aislemate_[a-z0-9_]+$/i.test(value) ||
    /^aislemate\.db$/i.test(value) ||
    /^AisleMate[A-Z][A-Za-z0-9]*$/.test(value);
  if (allowed(token)) return true;
  return token.split(".").some((part) => allowed(part));
}

function findDisallowedBrandHits(relPath, source) {
  const hits = [];
  BRAND_RE.lastIndex = 0;
  let match;
  while ((match = BRAND_RE.exec(source))) {
    const token = surroundingToken(source, match.index, match[0].length);
    if (isAllowedInternalIdentifier(token)) continue;
    // Android notification tags are internal delivery IDs, not on-screen labels.
    if (relPath.endsWith("MainActivity.java") && /^aislemate$/i.test(token)) continue;
    const line = source.slice(0, match.index).split("\n").length;
    hits.push(`${relPath}:${line}: ${token}`);
  }
  return hits;
}

test("user-facing app strings use the AisleAgent brand name", () => {
  const hits = [];
  for (const rel of USER_FACING_FILES) {
    const full = path.join(root, rel);
    assert.ok(fs.existsSync(full), `Missing user-facing file ${rel}`);
    hits.push(...findDisallowedBrandHits(rel, fs.readFileSync(full, "utf8")));
  }
  assert.deepEqual(hits, [], `Found leftover AisleMate brand text:\n${hits.join("\n")}`);
});

test("core chrome, manifest, legal pages, and Android label say AisleAgent", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  const privacy = fs.readFileSync(path.join(root, "privacy-policy.html"), "utf8");
  const terms = fs.readFileSync(path.join(root, "terms-of-service.html"), "utf8");
  const androidManifest = fs.readFileSync(
    path.join(root, "shopguide-android/app/src/main/AndroidManifest.xml"),
    "utf8"
  );
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");

  assert.match(html, /<title>AisleAgent:/);
  assert.match(html, /<h1>AisleAgent<\/h1>/);
  assert.equal(manifest.name.startsWith("AisleAgent"), true);
  assert.equal(manifest.short_name, "AisleAgent");
  assert.match(privacy, /AisleAgent Privacy Policy/);
  assert.match(terms, /AisleAgent Terms of Service/);
  assert.match(androidManifest, /android:label="AisleAgent"/);
  assert.ok(features.includes("Welcome to AisleAgent"));
  assert.ok(cjs.includes("Share AisleAgent"));
});
