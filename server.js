const path = require("path");
const dns = require("dns").promises;
const net = require("net");
const http = require("http");
const https = require("https");
const { Transform, pipeline } = require("stream");
const zlib = require("zlib");
const express = require("express");
const { MsEdgeTTS, OUTPUT_FORMAT } = require("msedge-tts");

const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const ROOT = __dirname;

const ALLOWED_FILES = new Set([
  "/index.html",
  "/c.js",
  "/live-scan.js",
  "/recipe-access.js",
  "/recipe-photo-guard.js",
  "/aislemate-features.js",
  "/weekly-nudges.js",
  "/shopping-core.js",
  "/offline-data.js",
  "/product-catalog.js",
  "/recipe-catalog.js",
  "/prices.js",
  "/photo-ocr.js",
  "/paddle-ocr.js",
  "/cloud-ocr.js",
  "/manifest.json",
  "/monetization-config.js",
  "/household-sync.js",
  "/sw.js",
  "/logo.svg",
  "/branding/favicon.svg",
  "/favicon.ico",
  "/privacy-policy.html",
  "/terms-of-service.html",
  "/app-ads.txt",
]);

const NEURAL_VOICES = [
  { id: "en-GB-LibbyNeural", name: "Libby", accent: "UK", gender: "Female", tag: "Warm & friendly", default: true },
  { id: "en-GB-SoniaNeural", name: "Sonia", accent: "UK", gender: "Female", tag: "Clear & calm" },
  { id: "en-GB-RyanNeural", name: "Ryan", accent: "UK", gender: "Male", tag: "Natural & upbeat" },
  { id: "en-GB-HollieNeural", name: "Hollie", accent: "UK", gender: "Female", tag: "Bright & natural" },
  { id: "en-GB-OliverNeural", name: "Oliver", accent: "UK", gender: "Male", tag: "Friendly & steady" },
  { id: "en-IE-EmilyNeural", name: "Emily", accent: "IE", gender: "Female", tag: "Warm Irish" },
  { id: "en-AU-NatashaNeural", name: "Natasha", accent: "AU", gender: "Female", tag: "Easy-going Aussie" },
  { id: "en-US-AvaNeural", name: "Ava", accent: "US", gender: "Female", tag: "Warm & smooth" },
];
const NEURAL_VOICE_IDS = new Set(NEURAL_VOICES.map((v) => v.id));
const ttsCache = new Map();
const TTS_CACHE_LIMIT = 80;

app.get("/tts-voices", (_req, res) => {
  res.json({ voices: NEURAL_VOICES });
});

function sendAudioBuffer(req, res, buffer, voice) {
  const total = buffer.length;
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("X-TTS-Voice", voice);

  const range = typeof req.headers.range === "string" ? req.headers.range : "";
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (match) {
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && start < total) {
      const slice = buffer.subarray(start, end + 1);
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
      res.setHeader("Content-Length", String(slice.length));
      return res.send(slice);
    }
    res.setHeader("Content-Range", `bytes */${total}`);
    return res.status(416).end();
  }

  res.setHeader("Content-Length", String(total));
  return res.send(buffer);
}

async function synthesizeNeural(voice, text) {
  const tts = new MsEdgeTTS();
  let timer;
  try {
    return await Promise.race([
      (async () => {
        await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
        const { audioStream } = tts.toStream(text);
        const chunks = [];
        await new Promise((resolve, reject) => {
          audioStream.on("data", (chunk) => chunks.push(chunk));
          audioStream.on("end", resolve);
          audioStream.on("error", (err) => {
            // When Edge TTS finishes transmitting speech and drops the socket before turn.end,
            // the accumulated chunks form valid MP3 frames that play cleanly.
            if (chunks.length > 0 && /Stream closed before the synthesis completed/i.test(err && err.message ? err.message : "")) {
              resolve();
            } else {
              reject(err);
            }
          });
        });
        const buf = Buffer.concat(chunks);
        if (!buf.length) throw new Error("Empty audio");
        return buf;
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("TTS timeout")), 8000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    try { tts.close(); } catch {}
  }
}

app.get("/tts", async (req, res) => {
  const rawVoice = typeof req.query.voice === "string" ? req.query.voice.trim() : "";
  const voice = NEURAL_VOICE_IDS.has(rawVoice) ? rawVoice : "en-GB-LibbyNeural";
  const rawText = typeof req.query.text === "string" ? req.query.text : "";
  const text = rawText.replace(/\s+/g, " ").trim().slice(0, 320);
  if (!text) {
    return res.status(400).json({ error: "Empty text" });
  }

  const cacheKey = `${voice}|${text}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    ttsCache.delete(cacheKey);
    ttsCache.set(cacheKey, cached);
    return sendAudioBuffer(req, res, cached, voice);
  }

  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (attempt > 0) {
        await new Promise((r) => setTimeout(r, 120 * attempt));
      }
      const audioBuffer = await synthesizeNeural(voice, text);
      ttsCache.set(cacheKey, audioBuffer);
      if (ttsCache.size > TTS_CACHE_LIMIT) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey !== undefined) ttsCache.delete(oldestKey);
      }
      return sendAudioBuffer(req, res, audioBuffer, voice);
    } catch (err) {
      lastErr = err;
    }
  }
  console.warn(`[TTS] Synthesis unavailable for ${voice} (${lastErr?.message || lastErr})`);
  return res.status(502).json({ error: "Voice temporarily unavailable" });
});

const OFF_UA = "AisleAgent/1.4 (Web)";
const PRICE_CODE_CACHE = new Map();
const PRICE_CODE_TTL_MS = 15 * 60 * 1000;
const PRICE_CODE_CACHE_LIMIT = 400;
const UK_PRICE_INDEX_TTL_MS = 30 * 60 * 1000;
let ukPriceIndex = { loadedAt: 0, promise: null, rows: [] };

const STORE_PATTERNS = {
  tesco: /\btesco\b/i,
  asda: /\basda\b/i,
  sainsburys: /\bsainsbury/i,
  morrisons: /\bmorrisons?\b/i,
  aldi: /\baldi\b/i,
  lidl: /\blidl\b/i,
  waitrose: /\bwaitrose\b/i,
  "marks-and-spencer": /\b(marks\s*&?\s*spencer|m\s*&\s*s)\b/i,
  coop: /\bco-?op\b/i,
  iceland: /\biceland\b/i,
  supervalu: /\bsuper\s*valu\b/i,
  centra: /\bcentra\b/i,
  ocado: /\bocado\b/i,
};

function storeMatchesShop(storeText, shopId) {
  const s = String(storeText || "").trim();
  const id = String(shopId || "").trim().toLowerCase();
  if (!s || !id) return false;
  const rx = STORE_PATTERNS[id];
  if (rx) return rx.test(s);
  const cleanId = id.replace(/^custom-/, "").replace(/-[a-z0-9]{4}$/, "").replace(/-/g, " ").trim();
  return cleanId.length >= 3 && s.toLowerCase().includes(cleanId);
}

function cleanTagText(raw) {
  return String(raw || "")
    .replace(/^[a-z]{2}:/i, "")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleCaseTag(raw) {
  const cleaned = cleanTagText(raw);
  return cleaned.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function normalizePriceRow(row) {
  const price = Number(row?.price);
  if (!(price > 0 && price < 500)) return null;
  const product = row.product && typeof row.product === "object" ? row.product : {};
  const loc = row.location && typeof row.location === "object" ? row.location : {};
  const code = String(row.product_code || product.code || "").replace(/\D/g, "");
  const name = String(product.product_name || row.product_name || "").trim();
  if (!name && !code) return null;
  const qty = product.product_quantity
    ? `${product.product_quantity}${product.product_quantity_unit || ""}`.trim()
    : "";
  const store = String(loc.osm_brand || loc.osm_name || "").trim() || "UK shop";
  const city = String(loc.osm_address_city || "").trim();
  const date = String(row.date || "").slice(0, 10);
  const brandsRaw = Array.isArray(product.brands_tags) ? product.brands_tags[0] : (product.brands || "");
  const brands = titleCaseTag(String(brandsRaw || "").split(",")[0]);
  const categories = Array.isArray(product.categories_tags) ? product.categories_tags : [];
  const categoryTag = String(row.category_tag || "").trim();
  return {
    code,
    name: name || (categoryTag ? titleCaseTag(categoryTag) : `Product ${code}`),
    brands,
    quantity: qty,
    categories,
    categoryTag,
    price: Math.round(price * 100) / 100,
    store,
    city,
    date,
    discounted: Boolean(row.price_is_discounted),
    image: String(product.image_url || "").startsWith("https://") ? product.image_url : "",
  };
}

function summarizePriceRows(rows, shopId = "") {
  const valid = rows.filter(Boolean).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (!valid.length) return null;
  const sortedPrices = valid.map((r) => r.price).sort((a, b) => a - b);
  const mid = sortedPrices[Math.floor(sortedPrices.length / 2)];
  const latest = valid[0];
  const shopRows = shopId ? valid.filter((r) => storeMatchesShop(r.store, shopId)) : [];
  const best = shopRows[0] || latest;
  const seen = new Set();
  const entries = [];
  for (const r of [...shopRows, ...valid]) {
    const key = `${r.store}|${r.price}|${r.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      price: r.price,
      store: r.store,
      city: r.city,
      date: r.date,
      discounted: r.discounted,
      productName: r.name,
      productCode: r.code,
    });
    if (entries.length >= 6) break;
  }
  return {
    code: latest.code,
    found: true,
    latestPrice: best.price,
    medianPrice: mid,
    minPrice: sortedPrices[0],
    maxPrice: sortedPrices[sortedPrices.length - 1],
    store: best.store,
    city: best.city,
    date: best.date,
    discounted: best.discounted,
    shopMatched: Boolean(shopRows.length),
    reports: valid.length,
    entries,
  };
}

async function fetchOpenPricesJson(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const upstream = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": OFF_UA, Accept: "application/json" },
    });
    if (!upstream.ok) return null;
    return await upstream.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function ensureUkPriceIndex() {
  const now = Date.now();
  if (ukPriceIndex.rows.length && now - ukPriceIndex.loadedAt < UK_PRICE_INDEX_TTL_MS) {
    return ukPriceIndex.rows;
  }
  if (ukPriceIndex.promise) return ukPriceIndex.promise;
  ukPriceIndex.promise = (async () => {
    const base = "https://prices.openfoodfacts.org/api/v1/prices?currency=GBP&size=100&order_by=-date";
    const first = await fetchOpenPricesJson(`${base}&page=1`, 9000);
    if (!first || !Array.isArray(first.items)) {
      return ukPriceIndex.rows;
    }
    const pages = Math.min(Number(first.pages) || 1, 25);
    const rawItems = [...first.items];
    for (let p = 2; p <= pages; p += 6) {
      const batch = [];
      for (let k = p; k < p + 6 && k <= pages; k++) {
        batch.push(fetchOpenPricesJson(`${base}&page=${k}`, 9000));
      }
      const results = await Promise.all(batch);
      for (const data of results) {
        if (data && Array.isArray(data.items)) rawItems.push(...data.items);
      }
    }
    const parsed = rawItems.map(normalizePriceRow).filter(Boolean);
    if (parsed.length) {
      ukPriceIndex.rows = parsed;
      ukPriceIndex.loadedAt = Date.now();
      for (const row of parsed) {
        if (!row.code) continue;
        const entry = PRICE_CODE_CACHE.get(row.code);
        if (!entry) {
          PRICE_CODE_CACHE.set(row.code, { savedAt: ukPriceIndex.loadedAt, rows: [row] });
        } else if (entry.savedAt === ukPriceIndex.loadedAt) {
          entry.rows.push(row);
        }
      }
      while (PRICE_CODE_CACHE.size > PRICE_CODE_CACHE_LIMIT) {
        const oldest = PRICE_CODE_CACHE.keys().next().value;
        if (oldest === undefined) break;
        PRICE_CODE_CACHE.delete(oldest);
      }
    }
    return ukPriceIndex.rows;
  })().finally(() => {
    ukPriceIndex.promise = null;
  });
  return ukPriceIndex.promise;
}

const QUERY_FILLER_WORDS = new Set(["a", "an", "and", "in", "of", "the", "with", "uk", "per"]);
function scorePriceMatch(row, query, shopId) {
  const qNorm = cleanTagText(query).toLowerCase();
  if (!qNorm) return 0;
  const tokens = qNorm.split(/\s+/).filter((t) => t.length >= 2 && !QUERY_FILLER_WORDS.has(t));
  if (!tokens.length) return 0;

  const nameLow = row.name.toLowerCase();
  const brandLow = row.brands.toLowerCase();
  const leafCats = [
    cleanTagText(row.categoryTag).toLowerCase(),
    ...row.categories.slice(-2).map((c) => cleanTagText(c).toLowerCase()),
  ].filter(Boolean);

  let hitsInName = 0;
  let hitsInLeaf = 0;
  for (const tok of tokens) {
    const inName = nameLow.includes(tok) || brandLow.includes(tok);
    const inLeaf = leafCats.some((c) => c.includes(tok));
    if (!inName && !inLeaf) return 0;
    if (inName) hitsInName++;
    if (inLeaf) hitsInLeaf++;
  }
  if (!hitsInName && !hitsInLeaf) return 0;

  let score = hitsInName * 40 + hitsInLeaf * 16;
  if (nameLow === qNorm) score += 120;
  else if (nameLow.startsWith(qNorm)) score += 60;
  else if (nameLow.includes(qNorm)) score += 45;
  for (const tok of tokens) {
    const wb = new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (wb.test(nameLow)) score += 20;
  }
  if (shopId && storeMatchesShop(row.store, shopId)) score += 35;

  // Mildly demote flavoured sauces/snacks or confectionery derivatives when searching for staple single ingredients
  if (tokens.length === 1 && !/sauce|flavour|crisps|biscuit|dip/i.test(qNorm) && /\b(sauce|bbq|flavour|flavoured|crisps)\b/i.test(nameLow)) {
    score -= 28;
  }
  if (qNorm === "milk" && /\b(chocolate|biscuit|bar|cake|shake|tea|coffee|butter)\b/i.test(nameLow)) {
    score -= 30;
  }
  // Recency boost
  const ageDays = row.date ? Math.max(0, (Date.now() - Date.parse(row.date)) / 86400000) : 999;
  if (ageDays <= 60) score += 18;
  else if (ageDays <= 180) score += 10;
  return score;
}

const OFF_STORE_SEARCH_TAG = {
  tesco: "tesco",
  sainsburys: "sainsbury-s",
  asda: "asda",
  morrisons: "morrisons",
  aldi: "aldi",
  lidl: "lidl",
  waitrose: "waitrose",
  "marks-and-spencer": "marks-and-spencer",
  coop: "co-op",
  iceland: "iceland",
  supervalu: "supervalu",
  centra: "centra",
  ocado: "ocado",
};

function mentionsCompetingRetailerServer(item, shopId) {
  const cleanId = String(shopId || "").trim().toLowerCase();
  const haystack = `${item?.product_name || item?.name || ""} ${item?.brands || ""} ${item?.store || ""}`.trim();
  if (!haystack) return false;
  for (const [rid, rx] of Object.entries(STORE_PATTERNS)) {
    if (rid !== cleanId && rx.test(haystack)) return true;
  }
  return false;
}

function serverMatchesStoreFilter(formattedHit, shopId) {
  const cleanId = String(shopId || "").trim().toLowerCase();
  if (!cleanId) return true;
  if (mentionsCompetingRetailerServer(formattedHit, cleanId)) return false;
  const offTag = OFF_STORE_SEARCH_TAG[cleanId];
  if (!offTag) return true;
  const haystack = `${formattedHit.product_name || ""} ${formattedHit.brands || ""}`;
  if (STORE_PATTERNS[cleanId] && STORE_PATTERNS[cleanId].test(haystack)) return true;
  const tags = (Array.isArray(formattedHit.stores_tags) ? formattedHit.stores_tags : [])
    .map((t) => String(t).toLowerCase().replace(/^[a-z]{2}:/i, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))
    .filter(Boolean);
  if (!tags.length) return false;
  const allowedTags = cleanId === "sainsburys" ? ["sainsbury-s", "sainsburys", "sainsbury"] : [offTag];
  return tags.some((t) => allowedTags.some((a) => t === a || t.startsWith(a + "-")));
}

function formatOffHit(hit) {
  const rawName = String(hit.product_name || hit.product_name_en || "").trim();
  const product_name = rawName ? rawName.charAt(0).toUpperCase() + rawName.slice(1) : "";
  return {
    ...hit,
    product_name,
    product_name_en: String(hit.product_name_en || product_name || "").trim(),
    brands: [].concat(hit.brands || []).map(titleCaseTag).filter(Boolean).join(", "),
    stores_tags: Array.isArray(hit.stores_tags) ? hit.stores_tags : [].concat(hit.stores || []),
    categories_tags: Array.isArray(hit.categories_tags)
      ? hit.categories_tags
      : typeof hit.categories === "string"
        ? hit.categories.split(",").map((s) => s.trim()).filter(Boolean)
        : [].concat(hit.categories || []).map((s) => String(s || "").trim()).filter(Boolean),
  };
}

async function fetchOffSearchQuery(q, pageSize, timeoutMs = 8000) {
  const target = new URL("https://search.openfoodfacts.org/search");
  target.searchParams.set("q", q);
  target.searchParams.set("page_size", String(pageSize));
  target.searchParams.set(
    "fields",
    "code,product_name,product_name_en,brands,quantity,image_front_small_url,stores,categories"
  );
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const upstream = await fetch(target, {
      signal: controller.signal,
      headers: { "User-Agent": OFF_UA, Accept: "application/json" },
    });
    if (!upstream.ok) {
      throw new Error(`Open Food Facts returned HTTP ${upstream.status}`);
    }
    return await upstream.json();
  } finally {
    clearTimeout(timeout);
  }
}

app.get("/off-search", async (req, res) => {
  const rawQuery = typeof req.query.q === "string" ? req.query.q : "";
  const terms = rawQuery.replace(/[^\p{L}\p{N}' &-]/gu, " ").trim();
  if (!terms) {
    return res.status(400).json({ error: "Empty search" });
  }
  const storeParam = typeof req.query.store === "string" ? req.query.store.trim().toLowerCase() : "";
  const offStore = OFF_STORE_SEARCH_TAG[storeParam] || "";

  try {
    const primaryData = offStore
      ? await fetchOffSearchQuery(`${terms} countries:"en:united-kingdom" stores:"${offStore}"`, 35)
      : await fetchOffSearchQuery(`${terms} countries:"en:united-kingdom"`, 35);

    const merged = [];
    const seenCodes = new Set();
    const collect = (hits, unverified) => {
      for (const rawHit of hits || []) {
        const formatted = formatOffHit(rawHit);
        if (unverified) {
          if (storeParam && mentionsCompetingRetailerServer(formatted, storeParam)) continue;
          formatted.storeUnverified = true;
        } else if (storeParam && !serverMatchesStoreFilter(formatted, storeParam)) continue;
        const code = String(formatted.code || "").trim();
        if (code && seenCodes.has(code)) continue;
        if (code) seenCodes.add(code);
        if (formatted.product_name) merged.push(formatted);
      }
    };
    collect(primaryData?.hits, false);
    // Store-tagged OFF coverage is patchy; top up thin results with untagged
    // UK matches (marked storeUnverified, ranked below store-tagged client-side).
    if (offStore && merged.length < 5) {
      try {
        const fallbackData = await fetchOffSearchQuery(`${terms} countries:"en:united-kingdom"`, 35);
        collect(fallbackData?.hits, true);
      } catch {}
    }
    return res.json({ count: merged.length, hits: merged });
  } catch {
    return res.status(502).json({ error: "Product search temporarily unavailable" });
  }
});

app.get("/off-price/:code", async (req, res) => {
  const code = String(req.params.code || "").replace(/\D/g, "");
  const shopId = typeof req.query.store === "string" ? req.query.store.trim() : "";
  if (code.length < 6 || code.length > 14) {
    return res.status(400).json({ error: "Invalid barcode" });
  }
  const now = Date.now();
  const cached = PRICE_CODE_CACHE.get(code);
  let rows = cached && now - cached.savedAt < PRICE_CODE_TTL_MS ? cached.rows : null;
  if (!rows) {
    const data = await fetchOpenPricesJson(
      `https://prices.openfoodfacts.org/api/v1/prices?currency=GBP&product_code=${encodeURIComponent(code)}&size=15&order_by=-date`
    );
    if (!data) {
      return res.status(502).json({ error: "Live price lookup temporarily unavailable" });
    }
    rows = (data.items || []).map(normalizePriceRow).filter(Boolean);
    PRICE_CODE_CACHE.set(code, { savedAt: now, rows });
    while (PRICE_CODE_CACHE.size > PRICE_CODE_CACHE_LIMIT) {
      const oldest = PRICE_CODE_CACHE.keys().next().value;
      if (oldest === undefined) break;
      PRICE_CODE_CACHE.delete(oldest);
    }
  }
  const summary = summarizePriceRows(rows, shopId);
  return res.json(summary || { code, found: false, reports: 0, entries: [] });
});

app.get("/off-prices", async (req, res) => {
  const shopId = typeof req.query.store === "string" ? req.query.store.trim() : "";
  const rawCodes = typeof req.query.codes === "string" ? req.query.codes : "";
  const rawQuery = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const now = Date.now();

  const codes = [...new Set(
    rawCodes.split(",")
      .map((c) => c.replace(/\D/g, ""))
      .filter((c) => c.length >= 6 && c.length <= 14)
  )].slice(0, 35);

  const pricesByCode = {};
  if (codes.length) {
    const missing = [];
    for (const code of codes) {
      const cached = PRICE_CODE_CACHE.get(code);
      if (cached && now - cached.savedAt < PRICE_CODE_TTL_MS) {
        const s = summarizePriceRows(cached.rows, shopId);
        if (s) pricesByCode[code] = s;
      } else {
        missing.push(code);
      }
    }
    if (missing.length) {
      const url = `https://prices.openfoodfacts.org/api/v1/prices?currency=GBP&product_code__in=${missing.join(",")}&size=100&order_by=-date`;
      const data = await fetchOpenPricesJson(url, 8000);
      const grouped = new Map(missing.map((c) => [c, []]));
      if (data && Array.isArray(data.items)) {
        for (const item of data.items) {
          const row = normalizePriceRow(item);
          if (!row || !row.code || !grouped.has(row.code)) continue;
          grouped.get(row.code).push(row);
        }
      }
      for (const [code, list] of grouped.entries()) {
        if (data) PRICE_CODE_CACHE.set(code, { savedAt: now, rows: list });
        const s = summarizePriceRows(list, shopId);
        if (s) pricesByCode[code] = s;
      }
      while (PRICE_CODE_CACHE.size > PRICE_CODE_CACHE_LIMIT) {
        const oldest = PRICE_CODE_CACHE.keys().next().value;
        if (oldest === undefined) break;
        PRICE_CODE_CACHE.delete(oldest);
      }
    }
  }

  let matches = [];
  let summary = null;
  if (rawQuery.length >= 2) {
    const indexRows = await ensureUkPriceIndex();
    const scored = [];
    const hasShopFilter = Boolean(shopId);
    const isKnownShopFilter = Boolean(STORE_PATTERNS[String(shopId || "").toLowerCase()]);
    for (const row of indexRows) {
      if (hasShopFilter && mentionsCompetingRetailerServer(row, shopId)) continue;
      if (isKnownShopFilter && !storeMatchesShop(row.store, shopId)) continue;
      const sc = scorePriceMatch(row, rawQuery, shopId);
      if (sc > 0) scored.push({ row, sc });
    }
    scored.sort((a, b) => b.sc - a.sc || String(b.row.date).localeCompare(String(a.row.date)));
    const dedup = new Set();
    for (const { row, sc } of scored) {
      const key = `${row.code || row.name.toLowerCase()}|${row.store.toLowerCase()}`;
      if (dedup.has(key)) continue;
      dedup.add(key);
      matches.push({
        code: row.code,
        name: row.name,
        brands: row.brands,
        quantity: row.quantity,
        price: row.price,
        store: row.store,
        city: row.city,
        date: row.date,
        discounted: row.discounted,
        shopMatched: storeMatchesShop(row.store, shopId),
        image: row.image,
        score: sc,
      });
      if (matches.length >= 15) break;
    }
    if (matches.length) {
      const sorted = matches.map((m) => m.price).sort((a, b) => a - b);
      summary = {
        count: matches.length,
        medianPrice: sorted[Math.floor(sorted.length / 2)],
        minPrice: sorted[0],
        maxPrice: sorted[sorted.length - 1],
        bestMatch: matches[0],
      };
    }
  }

  return res.json({
    query: rawQuery,
    store: shopId,
    prices: pricesByCode,
    matches,
    summary,
  });
});

app.get("/off-product/:code", async (req, res) => {
  const code = String(req.params.code || "").replace(/\D/g, "");
  if (code.length < 6 || code.length > 14) {
    return res.status(400).json({ error: "Invalid barcode" });
  }
  const target = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,brands,quantity,categories_tags,image_front_small_url`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const upstream = await fetch(target, {
      signal: controller.signal,
      headers: {
        "User-Agent": OFF_UA,
        Accept: "application/json",
      },
    });
    if (!upstream.ok) {
      return res.status(502).json({ error: `Open Food Facts returned HTTP ${upstream.status}` });
    }
    const body = await upstream.text();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.send(body);
  } catch {
    return res.status(502).json({ error: "Barcode lookup temporarily unavailable" });
  } finally {
    clearTimeout(timeout);
  }
});

function isBlockedIpv4(ip) {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

const globalIpv6 = new net.BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");
const restrictedIpv6 = new net.BlockList();
restrictedIpv6.addSubnet("2001::", 23, "ipv6");
restrictedIpv6.addSubnet("2001:db8::", 32, "ipv6");
restrictedIpv6.addSubnet("2002::", 16, "ipv6");
restrictedIpv6.addSubnet("3fff::", 20, "ipv6");

function isBlockedIp(rawIp) {
  const ip = String(rawIp || "").trim().toLowerCase().split("%")[0];
  const ver = net.isIP(ip);
  if (ver === 4) return isBlockedIpv4(ip);
  if (ver !== 6) return true;
  // Only global unicast IPv6, excluding special-purpose and tunnelling ranges.
  return !globalIpv6.check(ip, "ipv6") || restrictedIpv6.check(ip, "ipv6");
}

function sanitizeHttpUrl(raw) {
  try {
    const parsed = new URL(String(raw || "").trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (parsed.username || parsed.password) return "";
    return parsed.href;
  } catch {
    return "";
  }
}

async function assertSafePublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid recipe URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are supported");
  }
  if (parsed.username || parsed.password) {
    throw new Error("URLs with credentials are not allowed");
  }
  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
    throw new Error("Custom ports are not allowed");
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!hostname || hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("Private hosts are not allowed");
  }
  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) throw new Error("Private IP addresses are not allowed");
    return { url: parsed, address: hostname, family: net.isIP(hostname) };
  }
  let resolved;
  try {
    resolved = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error("Could not resolve recipe website");
  }
  if (!resolved.length || resolved.some((entry) => isBlockedIp(entry.address))) {
    throw new Error("Target host resolves to a restricted address");
  }
  return { url: parsed, address: resolved[0].address, family: resolved[0].family };
}

function requestPinnedUrl({ url, address, family }, signal) {
  const transport = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const request = transport.request(url, {
      signal,
      agent: false,
      lookup(_hostname, options, callback) {
        if (options.all) callback(null, [{ address, family }]);
        else callback(null, address, family);
      },
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AisleAgent/1.4 RecipeParser",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Encoding": "identity",
      },
    }, resolve);
    request.on("error", reject);
    request.end();
  });
}

async function fetchPublicHtml(initialUrl, signal) {
  const MAX_REDIRECTS = 3;
  const MAX_BYTES = 2 * 1024 * 1024;
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const safe = await assertSafePublicUrl(currentUrl);
    const upstream = await requestPinnedUrl(safe, signal);
    if (upstream.statusCode >= 300 && upstream.statusCode < 400) {
      const location = upstream.headers.location;
      upstream.destroy();
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error("Too many redirects");
      }
      currentUrl = new URL(location, safe.url).href;
      continue;
    }
    if (upstream.statusCode < 200 || upstream.statusCode >= 300) {
      upstream.destroy();
      const err = new Error(`Website returned HTTP ${upstream.statusCode}`);
      err.publicStatus = 502;
      throw err;
    }
    const contentType = String(upstream.headers["content-type"] || "").toLowerCase();
    if (contentType && !contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      upstream.destroy();
      const err = new Error("Target URL is not a web page");
      err.publicStatus = 400;
      throw err;
    }
    const encoding = String(upstream.headers["content-encoding"] || "identity").toLowerCase().trim();
    const decoders = {
      gzip: zlib.createGunzip,
      deflate: zlib.createInflate,
      br: zlib.createBrotliDecompress,
    };
    if (encoding !== "identity" && !Object.hasOwn(decoders, encoding)) {
      upstream.destroy();
      throw new Error("Unsupported page compression");
    }
    let received = 0;
    const limiter = new Transform({
      transform(chunk, _encoding, callback) {
        received += chunk.length;
        if (received > MAX_BYTES) {
          const error = new Error("Page is too large to import");
          error.publicStatus = 413;
          callback(error);
        } else {
          callback(null, chunk);
        }
      },
    });
    const body = encoding === "identity" ? limiter : decoders[encoding]();
    if (body === limiter) pipeline(upstream, limiter, () => {});
    else pipeline(upstream, limiter, body, () => {});
    const chunks = [];
    let total = 0;
    for await (const chunk of body) {
      total += chunk.length;
      if (total > MAX_BYTES) {
        body.destroy();
        upstream.destroy();
        const err = new Error("Page is too large to import");
        err.publicStatus = 413;
        throw err;
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  throw new Error("Too many redirects");
}

app.get("/api/scrape-recipe", async (req, res) => {
  let targetUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
  if (targetUrl && !/^[a-z][a-z0-9+.-]*:\/\//i.test(targetUrl)) {
    targetUrl = "https://" + targetUrl;
  }
  if (!/^https?:\/\//i.test(targetUrl)) {
    return res.status(400).json({ error: "Invalid recipe URL" });
  }
  try {
    await assertSafePublicUrl(targetUrl);
  } catch (err) {
    return res.status(400).json({ error: err?.message || "Invalid recipe URL" });
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const html = await fetchPublicHtml(targetUrl, controller.signal);
    let recipeData = null;

    // Extract Schema.org JSON-LD
    const ldRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let match;
    while ((match = ldRegex.exec(html)) !== null) {
      try {
        const json = JSON.parse(match[1].trim());
        const list = Array.isArray(json) ? json : [json];
        for (const item of list) {
          if (!item) continue;
          const type = item["@type"];
          const isRecipe = Array.isArray(type) ? type.includes("Recipe") : type === "Recipe";
          if (isRecipe) {
            recipeData = item;
            break;
          }
          // Check graph
          if (Array.isArray(item["@graph"])) {
            const found = item["@graph"].find(g => {
              const gt = g["@type"];
              return Array.isArray(gt) ? gt.includes("Recipe") : gt === "Recipe";
            });
            if (found) {
              recipeData = found;
              break;
            }
          }
        }
      } catch {}
      if (recipeData) break;
    }

    let name = "";
    let cuisine = "";
    let ingredients = [];
    let instructions = "";
    let thumbnail = "";

    if (recipeData) {
      name = String(recipeData.name || "").trim();
      cuisine = String(recipeData.recipeCuisine || recipeData.cuisine || "").trim();
      if (Array.isArray(cuisine)) cuisine = cuisine.join(", ");
      
      const rawIngs = recipeData.recipeIngredient || recipeData.ingredients || [];
      const flatIngs = [];
      const processIngList = (list) => {
        for (const i of list) {
          if (!i) continue;
          if (typeof i === "string") flatIngs.push(i.trim());
          else if (Array.isArray(i)) processIngList(i);
          else if (typeof i === "object") {
            const val = i.text || i.name || i.description || "";
            if (val) flatIngs.push(val.trim());
          }
        }
      };
      processIngList(Array.isArray(rawIngs) ? rawIngs : [rawIngs]);
      ingredients = flatIngs.filter(Boolean);

      let rawInst = recipeData.recipeInstructions || recipeData.instructions;
      // If there are multiple sections and one is "FULL RECIPE", prefer that for full detailed steps
      if (Array.isArray(rawInst)) {
        const fullSec = rawInst.find(s => s && s["@type"] === "HowToSection" && /full recipe/i.test(s.name || ""));
        if (fullSec && Array.isArray(fullSec.itemListElement) && fullSec.itemListElement.length) {
          rawInst = fullSec.itemListElement;
        }
      }

      const instList = [];
      const processInst = (list) => {
        let stepCount = 1;
        for (const step of list) {
          if (!step) continue;
          if (typeof step === "string") {
            instList.push(`${stepCount++}. ${step.trim()}`);
          } else if (Array.isArray(step)) {
            processInst(step);
          } else if (step["@type"] === "HowToSection" && Array.isArray(step.itemListElement)) {
            if (step.name) instList.push(`\n[${step.name}]`);
            let subCount = 1;
            for (const sub of step.itemListElement) {
              const text = (sub && (sub.text || sub.name || sub.description)) || "";
              if (text) instList.push(`${subCount++}. ${text.trim()}`);
            }
          } else if (typeof step === "object") {
            const text = step.text || step.name || step.description || "";
            if (text) instList.push(`${stepCount++}. ${text.trim()}`);
            if (Array.isArray(step.itemListElement)) processInst(step.itemListElement);
          }
        }
      };
      if (Array.isArray(rawInst)) processInst(rawInst);
      else if (typeof rawInst === "string") instList.push(rawInst.trim());
      
      instructions = instList.join("\n").trim();

      const img = recipeData.image;
      if (typeof img === "string" && img.startsWith("http")) thumbnail = img;
      else if (Array.isArray(img) && img.length && typeof img[0] === "string") thumbnail = img[0];
      else if (img && typeof img === "object") {
        if (typeof img.url === "string") thumbnail = img.url;
        else if (Array.isArray(img.url) && img.url.length) thumbnail = img.url[0];
      }
    }

    // Decode HTML entities
    const decodeHtml = (str) => String(str || "")
      .replace(/&#8211;/g, "–")
      .replace(/&#8212;/g, "—")
      .replace(/&#8216;/g, "‘")
      .replace(/&#8217;/g, "’")
      .replace(/&#039;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");

    // Fallback to HTML parsing if JSON-LD missing or lacked ingredients
    if (!name) {
      const ogTitle = html.match(/<meta\b[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)
        || html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["']/i);
      if (ogTitle) name = decodeHtml(ogTitle[1].trim());
      else {
        const titleTag = html.match(/<title>([^<]+)<\/title>/i);
        if (titleTag) name = decodeHtml(titleTag[1].trim());
      }
      name = name.replace(/\s*[\-\|\–\—]\s*[^|\-–—]+(?:Delight|Blog|Recipe|Kitchen|Food|Cooking|WordPress).*$/i, "").trim();
    } else {
      name = decodeHtml(name);
    }

    if (!ingredients.length) {
      // Find Ingredients section in HTML
      const ingMatch = html.match(/<(?:h[1-6]|p|div)\b[^>]*>[\s\S]*?Ingredients:?[\s\S]*?<\/(?:h[1-6]|p|div)>[\s\S]*?<(ol|ul)\b[^>]*>([\s\S]*?)<\/\1>/i);
      if (ingMatch && ingMatch[2]) {
        const lis = [...ingMatch[2].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)];
        for (const m of lis) {
          const itemText = decodeHtml(m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ")).trim();
          if (itemText && itemText.length > 1) ingredients.push(itemText);
        }
      }
    }

    if (!instructions) {
      // Find Directions / Instructions / Method section in HTML
      const ingEnd = html.search(/<(?:ol|ul)\b[^>]*>[\s\S]*?<\/ol>/i);
      const searchScope = ingEnd !== -1 ? html.slice(ingEnd) : html;
      const endMarker = searchScope.search(/<div class=["']sharedaddy|<div id=["']comments|<footer/i);
      const cleanScope = endMarker !== -1 ? searchScope.slice(0, endMarker) : searchScope;

      const steps = [];
      const blocks = cleanScope.matchAll(/<(h[1-6]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi);
      for (const b of blocks) {
        const tag = b[1].toLowerCase();
        const text = decodeHtml(b[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ")).trim();
        if (!text) continue;
        if (tag.startsWith("h") && /(direction|instruction|method|step|preparation|making)/i.test(text)) {
          steps.push(`\n[${text}]`);
        } else if (tag === "p" || tag === "li") {
          if (text.length > 15 && !/^(Share this|Like this|Tweet|Pin|Related|Leave a Reply)/i.test(text)) {
            steps.push(text);
          }
        }
      }
      if (steps.length) instructions = steps.join("\n\n").trim();
    }

    if (!cuisine) {
      const catMatches = html.matchAll(/category-[a-z0-9\-]*?(nepali|tibetan|sherpa|indian|italian|mexican|chinese|thai|british|french|greek|spanish|japanese|korean|mediterranean)[a-z0-9\-]*?/gi);
      const foundCats = new Set();
      for (const c of catMatches) foundCats.add(c[1]);
      if (foundCats.size) {
        cuisine = [...foundCats].map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(" / ");
      }
    }

    if (!thumbnail) {
      const ogImg = html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)
        || html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
      if (ogImg && ogImg[1]) thumbnail = sanitizeHttpUrl(ogImg[1]);
    } else {
      thumbnail = sanitizeHttpUrl(thumbnail);
    }

    return res.json({
      success: true,
      recipe: {
        name: name || "Imported Recipe",
        cuisine: cuisine || "General",
        ingredients: ingredients.length ? ingredients : ["1 portion main ingredient"],
        instructions: instructions || "Follow standard cooking instructions.",
        thumbnail: thumbnail || "https://images.pexels.com/photos/1640777/pexels-food-photograph-1640777.jpeg?auto=compress&cs=tinysrgb&w=600",
      }
    });
  } catch (err) {
    const status = err && Number.isInteger(err.publicStatus) ? err.publicStatus : 502;
    const message = status === 400 || status === 413
      ? err.message
      : "Could not fetch recipe from that URL";
    return res.status(status).json({ error: message });
  } finally {
    clearTimeout(timeout);
  }
});

app.use("/assets", express.static(path.join(ROOT, "assets"), { dotfiles: "ignore" }));
app.use("/branding", express.static(path.join(ROOT, "branding"), { dotfiles: "ignore" }));
app.use("/ocr", express.static(path.join(ROOT, "ocr"), { dotfiles: "ignore" }));
app.use("/play-store-assets", express.static(path.join(ROOT, "play-store-assets"), {
  dotfiles: "ignore",
  setHeaders(res, filePath) {
    if (/\.(png|jpe?g|csv)$/i.test(filePath)) {
      res.setHeader("Content-Disposition", `attachment; filename="${path.basename(filePath)}"`);
    }
  },
}));

const sendAppFile = (res, filePath) => {
  if (/\.(html|js|css|json)$/i.test(filePath)) {
    res.setHeader("Cache-Control", "no-cache, must-revalidate");
  }
  return res.sendFile(filePath);
};

const DOWNLOADABLE_CHANGES = new Map([
  ["aisleagent-achievements-changes.zip", "downloads/aisleagent-achievements-changes.zip"],
  ["shopping-core.js", "shopping-core.js"],
  ["aislemate-features.js", "aislemate-features.js"],
  ["quick-wins-shop-cook.test.js", "tests/quick-wins-shop-cook.test.js"],
]);

app.get("/download/:name", (req, res) => {
  const rel = DOWNLOADABLE_CHANGES.get(req.params.name);
  if (!rel) return res.status(404).send("Not Found");
  res.setHeader("Cache-Control", "no-cache, must-revalidate");
  return res.download(path.join(ROOT, rel), req.params.name);
});

app.get("/", (_req, res) => {
  return sendAppFile(res, path.join(ROOT, "index.html"));
});

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  if (ALLOWED_FILES.has(req.path)) {
    return sendAppFile(res, path.join(ROOT, req.path.slice(1)));
  }
  return next();
});

app.use((req, res) => {
  if (req.method === "GET" && req.accepts("html") && !path.extname(req.path)) {
    return sendAppFile(res, path.join(ROOT, "index.html"));
  }
  return res.status(404).send("Not Found");
});

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`AisleAgent web app listening on http://${HOST}:${PORT}`);
  });
}

module.exports = { app, assertSafePublicUrl, fetchPublicHtml };
