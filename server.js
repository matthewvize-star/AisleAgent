const path = require("path");
const express = require("express");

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
