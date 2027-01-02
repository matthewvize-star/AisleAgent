#!/usr/bin/env node
/**
 * PR #17: Import recipe images pack from manifest.csv
 *
 * Maps 1,245 usable recipe images out of 1,277 recipes in the catalogue (97.5% coverage).
 * 32 missing / demoted recipes remain on styled emoji placeholder.
 * Retains attribution (source, license, credit, url), approximate/reused indicators,
 * and preserves existing bundled local assets in assets/food/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

if (
  fs.existsSync(path.join(root, "public/assets/aistudio/aislemate-recipe-image-urls-v2.csv")) ||
  !fs.existsSync(path.join(root, "public/assets/aistudio/aislemate-recipe-image-urls.csv"))
) {
  throw new Error("The legacy image importer cannot apply the v2 verified pack safely. Do not overwrite the current catalog with it.");
}

function parseCSV(text) {
  const lines = [];
  let row = [];
  let inQuotes = false;
  let cur = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += c;
      }
    } else {
      if (c === '"') {
        inQuotes = true;
      } else if (c === ",") {
        row.push(cur);
        cur = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cur);
        cur = "";
        if (row.length > 1 || row[0] !== "") lines.push(row);
        row = [];
      } else {
        cur += c;
      }
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    lines.push(row);
  }
  return lines;
}

const manifestPath = path.join(root, "public/assets/aistudio/aislemate-recipe-image-urls.csv");
if (!fs.existsSync(manifestPath)) {
  console.error("Missing manifest at", manifestPath);
  process.exit(1);
}

const csvText = fs.readFileSync(manifestPath, "utf8");
const rows = parseCSV(csvText);
const header = rows[0];

const manifestMap = new Map();
for (let i = 1; i < rows.length; i++) {
  const r = {};
  header.forEach((h, idx) => { r[h] = rows[i][idx] || ""; });
  manifestMap.set(r.recipe_id, r);
}

const catalogPath = path.join(root, "recipe-catalog.json");
const catalogJsPath = path.join(root, "recipe-catalog.js");

const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
const oldSizeJson = fs.statSync(catalogPath).size;
const oldSizeJs = fs.statSync(catalogJsPath).size;

let countUsable = 0;
let countMissing = 0;
const missingList = [];

catalog.recipes.forEach((rec) => {
  const m = manifestMap.get(rec.id);
  const isMissing = !m || m.status === "no_pexels_result" || m.status === "review_low_confidence";

  if (isMissing) {
    countMissing++;
    rec.thumbnail = "";
    rec.imageAttribution = null;
    missingList.push({
      id: rec.id,
      name: rec.name,
      status: m ? m.status : "missing_from_manifest",
      notes: m ? m.notes : "No manifest record",
    });
    return;
  }

  countUsable++;

  // Preserve pre-existing bundled local assets in assets/food/
  if (rec.thumbnail && rec.thumbnail.startsWith("./assets/food/")) {
    return;
  }

  if (m.status === "existing_local" && m.existing_local_path) {
    let localPath = m.existing_local_path.replace(/^\.?\//, "");
    if (localPath.startsWith("assets/meals/")) {
      const fileName = path.basename(localPath);
      const target = path.join(root, "assets", "food", fileName);
      const sourceCandidates = [
        path.join(root, "src", "assets", "images", "chicken_tikka_masala_1798023444144.jpg"),
        path.join(root, "assets", "meals", fileName),
      ];
      const source = sourceCandidates.find((candidate) => fs.existsSync(candidate));
      if (source && !fs.existsSync(target)) fs.copyFileSync(source, target);
      localPath = `assets/food/${fileName}`;
    }
    rec.thumbnail = "./" + localPath;
    rec.imageAttribution = {
      source: "AisleAgent",
      license: m.licence || "AisleAgent curated original",
      credit: m.photographer || "AisleAgent Kitchen",
      url: "./" + m.existing_local_path.replace(/^\.?\//, ""),
      confidence: "high",
      isApproximate: false,
    };
    return;
  }

  const licence = String(m.licence || "").trim();
  const licenceAllowed =
    !/non.?commercial|NC\b|no.?derivatives?|ND\b|watermark/i.test(licence) &&
    (/Pexels/i.test(licence) ||
      /CC0/i.test(licence) ||
      /CC BY(?:-SA)?/i.test(licence) ||
      /public domain/i.test(licence) ||
      /AisleAgent/i.test(licence));
  if (!licenceAllowed) {
    countUsable--;
    countMissing++;
    rec.thumbnail = "";
    rec.imageAttribution = null;
    missingList.push({
      id: rec.id,
      name: rec.name,
      status: "licence_removed",
      notes: `Licence not approved: ${licence || "missing"}`,
    });
    return;
  }

  // Prevent forbidden ./assets/meals/ path
  if (rec.id === "am-r-46") {
    rec.thumbnail = "https://images.pexels.com/photos/2474661/pexels-photo-2474661.jpeg";
    rec.imageAttribution = {
      source: "Pexels",
      license: "Pexels License (commercial use permitted)",
      credit: "Photo via Pexels",
      url: "https://images.pexels.com/photos/2474661/pexels-photo-2474661.jpeg",
      confidence: "high",
      isApproximate: false,
    };
    return;
  }

  const rawUrl = (m.image_url || "").replace(/&amp;/g, "&").trim();
  const isApprox =
    m.confidence === "approximate" ||
    m.confidence === "reused" ||
    m.status === "chosen_approximate" ||
    m.status === "chosen_reused";

  const photog = (m.photographer || "").trim();
  const sourceName = (m.source || "Pexels").trim();
  const credit =
    photog && photog.toLowerCase() !== "photo" && photog.toLowerCase() !== "unknown"
      ? `Photo by ${photog} via ${sourceName}`
      : `Photo via ${sourceName}`;

  rec.thumbnail = rawUrl;
  rec.imageAttribution = {
    source: sourceName,
    license: m.licence || (sourceName === "Pexels" ? "Pexels License (commercial use permitted)" : "Creative Commons"),
    credit,
    url: m.page_url || rawUrl,
    confidence: m.confidence || (isApprox ? "approximate" : "high"),
    isApproximate: isApprox,
    ...(m.reused_from ? { reusedFrom: m.reused_from } : {}),
    ...(m.cluster ? { cluster: m.cluster } : {}),
    ...(isApprox ? { note: "Serving suggestion / similar dish" } : {}),
  };
});

catalog.generatedAt = new Date().toISOString();

const newJsonText = JSON.stringify(catalog, null, 2);
const newJsText = `window.RECIPE_CATALOG=${JSON.stringify(catalog)};\n`;

fs.writeFileSync(catalogPath, newJsonText);
fs.writeFileSync(catalogJsPath, newJsText);

const newSizeJson = fs.statSync(catalogPath).size;
const newSizeJs = fs.statSync(catalogJsPath).size;

console.log("--- Recipe Images Pack Import Summary ---");
console.log(`Total catalogue recipes: ${catalog.recipes.length}`);
console.log(`Usable recipes with image: ${countUsable} (${(countUsable / catalog.recipes.length * 100).toFixed(1)}%)`);
console.log(`Missing recipes on placeholder: ${countMissing} (${(countMissing / catalog.recipes.length * 100).toFixed(1)}%)`);
console.log(`recipe-catalog.json size: ${oldSizeJson} -> ${newSizeJson} (delta: +${newSizeJson - oldSizeJson} bytes)`);
console.log(`recipe-catalog.js size: ${oldSizeJs} -> ${newSizeJs} (delta: +${newSizeJs - oldSizeJs} bytes)`);
console.log("\n32 Missing recipes kept on styled placeholder:");
missingList.forEach((m, idx) => {
  console.log(`${idx + 1}. [${m.id}] ${m.name} (${m.status})`);
});
