const path = require("path");
const express = require("express");
const { MsEdgeTTS, OUTPUT_FORMAT } = require("msedge-tts");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const ROOT = __dirname;

const ALLOWED_FILES = new Set([
  "/index.html",
  "/c.js",
  "/aislemate-features.js",
  "/shopping-core.js",
  "/offline-data.js",
  "/product-catalog.js",
  "/recipe-catalog.js",
  "/recipe-catalog.json",
  "/prices.js",
  "/photo-ocr.js",
  "/paddle-ocr.js",
  "/cloud-ocr.js",
  "/manifest.json",
  "/sw.js",
  "/logo.svg",
]);

const NEURAL_VOICES = [
  { id: "en-GB-LibbyNeural", name: "Libby", accent: "UK", gender: "Female", tag: "Warm & friendly", default: true },
  { id: "en-GB-SoniaNeural", name: "Sonia", accent: "UK", gender: "Female", tag: "Clear & calm" },
  { id: "en-GB-RyanNeural", name: "Ryan", accent: "UK", gender: "Male", tag: "Natural & upbeat" },
  { id: "en-GB-HollieNeural", name: "Hollie", accent: "UK", gender: "Female", tag: "Bright & natural" },
  { id: "en-GB-OliverNeural", name: "Oliver", accent: "UK", gender: "Male", tag: "Friendly & steady" },
  { id: "en-IE-EmilyNeural", name: "Emily", accent: "IE", gender: "Female", tag: "Warm Irish" },
  { id: "en-AU-NatashaNeural", name: "Natasha", accent: "AU", gender: "Female", tag: "Easy-going Aussie" },
  { id: "en-US-AvaNeural", name: "Ava", accent: "US", gender: "Female", tag: "Expressive & smooth" },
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
          audioStream.on("error", reject);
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
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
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
  console.error(`[TTS] Failed for ${voice}:`, lastErr && lastErr.message ? lastErr.message : lastErr);
  return res.status(502).json({ error: "Voice temporarily unavailable" });
});

app.get("/off-search", async (req, res) => {
  const rawQuery = typeof req.query.q === "string" ? req.query.q : "";
  const terms = rawQuery.replace(/[^\p{L}\p{N}' &-]/gu, " ").trim();
  if (!terms) {
    return res.status(400).json({ error: "Empty search" });
  }

  const target = new URL("https://search.openfoodfacts.org/search");
  target.searchParams.set("q", `${terms} countries_tags:"en:united-kingdom"`);
  target.searchParams.set("page_size", "50");
  target.searchParams.set(
    "fields",
    "code,product_name,brands,quantity,image_front_small_url,stores_tags,categories_tags"
  );

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const upstream = await fetch(target, {
      signal: controller.signal,
      headers: {
        "User-Agent": "AisleMate/1.1 (Web)",
        Accept: "application/json",
      },
    });
    if (!upstream.ok) {
      return res.status(502).json({ error: `Open Food Facts returned HTTP ${upstream.status}` });
    }
    const body = await upstream.text();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.send(body);
  } catch (error) {
    return res.status(502).json({ error: "Product search temporarily unavailable" });
  } finally {
    clearTimeout(timeout);
  }
});

app.get("/off-product/:code", async (req, res) => {
  const code = String(req.params.code || "").replace(/\D/g, "");
  if (code.length < 8 || code.length > 14) {
    return res.status(400).json({ error: "Invalid barcode" });
  }
  const target = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,brands,quantity,categories_tags,image_front_small_url`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const upstream = await fetch(target, {
      signal: controller.signal,
      headers: {
        "User-Agent": "AisleMate/1.2 (Web)",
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

app.use("/assets", express.static(path.join(ROOT, "assets"), { dotfiles: "ignore" }));
app.use("/branding", express.static(path.join(ROOT, "branding"), { dotfiles: "ignore" }));
app.use("/ocr", express.static(path.join(ROOT, "ocr"), { dotfiles: "ignore" }));

app.get("/", (_req, res) => {
  res.sendFile(path.join(ROOT, "index.html"));
});

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  if (ALLOWED_FILES.has(req.path)) {
    return res.sendFile(path.join(ROOT, req.path.slice(1)));
  }
  return next();
});

app.use((req, res) => {
  if (req.method === "GET" && req.accepts("html") && !path.extname(req.path)) {
    return res.sendFile(path.join(ROOT, "index.html"));
  }
  return res.status(404).send("Not Found");
});

app.listen(PORT, HOST, () => {
  console.log(`AisleMate web app listening on http://${HOST}:${PORT}`);
});
