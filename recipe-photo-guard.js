(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.RecipePhotoGuard = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ALLOWED_INPUT_TYPES = ["image/jpeg", "image/png", "image/webp"];
  const ALLOWED_DATA_MIME_RX = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;
  const MAX_INPUT_BYTES = 15 * 1024 * 1024;
  const MAX_THUMB_WIDTH = 640;
  const MAX_THUMB_HEIGHT = 480;
  const MAX_THUMB_DATA_URL_LEN = 56000;
  const MAX_SAFE_DATA_URL_LEN = 65000;
  const MIN_DIMENSION = 120;
  const PHOTO_REPORT_HIDE_THRESHOLD = 2;

  const TFJS_CDN_URL = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
  const NSFWJS_CDN_URL = "https://cdn.jsdelivr.net/npm/nsfwjs@4.4.0/dist/nsfwjs.min.js";
  const MOBILENET_CDN_URL = "https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js";

  const PHOTO_REPORT_REASONS = [
    { id: "inappropriate", label: "Inappropriate or nudity" },
    { id: "not-food", label: "Not a food or meal photo" },
    { id: "spam", label: "Spam, ad, or misleading image" },
    { id: "copyright", label: "Copied or copyrighted photo" },
  ];

  const FOOD_KEYWORDS = [
    "food", "dish", "meal", "plate", "platter", "bowl", "soup", "stew", "broth", "consomme",
    "curry", "masala", "chili", "chilli", "ragu", "bolognese", "sauce", "gravy", "salsa", "pesto",
    "guacamole", "hummus", "dip", "pasta", "spaghetti", "lasagna", "lasagne", "noodle", "ramen",
    "macaroni", "penne", "tagliatelle", "carbonara", "gnocchi", "ravioli", "pizza", "calzone",
    "flatbread", "focaccia", "naan", "pita", "pitta", "tortilla", "taco", "burrito", "fajita",
    "quesadilla", "nachos", "enchilada", "rice", "risotto", "paella", "pilaf", "biryani", "couscous",
    "quinoa", "grain", "porridge", "oatmeal", "cereal", "granola", "toast", "bread", "bagel", "loaf",
    "bun", "roll", "croissant", "baguette", "muffin", "scone", "pancake", "waffle", "crepe", "sandwich",
    "burger", "cheeseburger", "hotdog", "hot dog", "wrap", "panini", "meatball", "sausage", "bacon",
    "ham", "pork", "beef", "steak", "brisket", "lamb", "chicken", "turkey", "duck", "wing", "roast",
    "kebab", "skewer", "rib", "chop", "schnitzel", "pie", "tart", "quiche", "pastry", "dumpling",
    "gyoza", "samosa", "empanada", "fish", "salmon", "tuna", "cod", "prawn", "shrimp", "lobster",
    "crab", "mussel", "clam", "oyster", "scallop", "calamari", "sushi", "egg", "omelette", "omelet",
    "frittata", "scrambled", "poached", "tofu", "halloumi", "cheese", "mozzarella", "cheddar",
    "yogurt", "yoghurt", "butter", "cream", "milk", "salad", "coleslaw", "slaw", "lettuce", "spinach",
    "kale", "cabbage", "broccoli", "cauliflower", "carrot", "pea", "bean", "lentil", "chickpea",
    "corn", "sweetcorn", "tomato", "pepper", "chili", "onion", "garlic", "mushroom", "courgette",
    "zucchini", "aubergine", "eggplant", "cucumber", "celery", "leek", "asparagus", "squash", "pumpkin",
    "potato", "chips", "fries", "french loaf", "mash", "baked potato", "sweet potato", "avocado",
    "olive", "pickle", "apple", "banana", "orange", "lemon", "lime", "berry", "strawberry", "blueberry",
    "raspberry", "grape", "mango", "pineapple", "peach", "pear", "plum", "melon", "fig", "kiwi",
    "pomegranate", "coconut", "nut", "almond", "walnut", "peanut", "cashew", "seed", "herb", "basil",
    "cake", "cupcake", "brownie", "cookie", "biscuit", "chocolate", "pudding", "dessert", "custard",
    "ice cream", "sorbet", "gelato", "trifle", "cheesecake", "meringue", "jam", "honey", "syrup",
    "dough", "batters", "traybake", "casserole", "bake", "gratin", "wok", "stir fry", "skillet",
    "frying pan", "frying-pan", "saucepan", "pot", "dutch oven", "crock pot", "cauldron", "baking",
    "oven", "grill", "barbecue", "bbq", "rotisserie", "spatula", "ladle", "whisk", "colander",
    "measuring cup", "tray", "dishrag", "tablecloth", "dining table", "menu", "cup", "mug", "espresso",
    "coffee", "tea", "latte", "cappuccino", "smoothie", "juice", "milkshake", "cocktail", "wine",
    "beer", "pitcher", "teapot", "glass", "goblet", "wooden spoon", "fork", "knife", "chopstick",
    "butternut", "artichoke", "okra", "radish", "turnip", "beetroot", "chard", "watercress", "sprout",
    "pretzel", "pomegranate", "jackfruit", "durian", "starfruit", "guava", "egg nog", "eggnog",
    "carbonara", "bolognese", "meat loaf", "meatloaf", "potpie", "pot pie", "consomme", "dungeness",
    "spiny lobster", "king crab", "crayfish", "head cabbage", "bell pepper", "acorn squash",
    "spaghetti squash", "mashed potato", "buckeye", "fig", "cucumber", "cardoon", "zucchini",
  ];

  const NON_FOOD_BLOCKLIST = [
    "brassiere", "bra", "bikini", "maillot", "swimming trunks", "swimsuit", "lingerie", "miniskirt",
    "diaper", "nappy", "toilet seat", "toilet tissue", "plunger", "urinal", "bathtub", "shower curtain",
    "assault rifle", "rifle", "revolver", "pistol", "shotgun", "holster", "syringe", "pill bottle",
    "gasmask", "gas mask", "noose", "guillotine", "cleaver", "chainsaw", "coffin", "web site",
    "website", "menu", "comic book", "monitor", "laptop", "notebook", "television", "screen", "cellular telephone",
    "ipod", "desktop computer",
  ];

  // Note: "menu" is allowed only if food keywords dominate; remove from hard blocklist check carefully.
  const HARD_NON_FOOD_BLOCK = new Set(NON_FOOD_BLOCKLIST.filter((k) => k !== "menu"));

  function normalizeLabel(label) {
    return String(label || "").toLowerCase().trim();
  }

  function hasKeyword(label, list) {
    const clean = normalizeLabel(label);
    if (!clean) return false;
    const parts = clean.split(/[,/]+/).map((s) => s.trim()).filter(Boolean);
    return parts.some((part) => list.some((kw) => {
      if (part === kw) return true;
      if (kw.includes(" ")) return part.includes(kw);
      return new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(part);
    }));
  }

  function isSafeImageDataUrl(url) {
    if (typeof url !== "string") return false;
    const s = url.trim();
    if (!s || s.length > MAX_SAFE_DATA_URL_LEN) return false;
    return ALLOWED_DATA_MIME_RX.test(s);
  }

  function isValidMealImage(url) {
    if (typeof url !== "string") return false;
    const s = url.trim();
    if (!s) return false;
    if (s.startsWith("data:")) return isSafeImageDataUrl(s);
    if (s.startsWith("https://")) return s.length <= 1000;
    return s.startsWith("./") || s.startsWith("/");
  }

  function validatePhotoFile(file) {
    if (!file || typeof file !== "object") {
      return { ok: false, reason: "Please pick a valid photo file." };
    }
    const type = String(file.type || "").toLowerCase();
    if (!ALLOWED_INPUT_TYPES.includes(type)) {
      return { ok: false, reason: "Only JPG, PNG, or WebP meal photos are supported." };
    }
    const size = Number(file.size) || 0;
    if (size <= 0) {
      return { ok: false, reason: "That photo appears to be empty." };
    }
    if (size > MAX_INPUT_BYTES) {
      return { ok: false, reason: "Photo is over 15 MB. Please choose a smaller image." };
    }
    return { ok: true, type, size };
  }

  function evaluateNsfwPredictions(predictions) {
    if (!Array.isArray(predictions) || !predictions.length) {
      return {
        safe: false,
        uncertain: true,
        reason: "Could not complete the safety check on this image.",
        scores: { porn: 0, hentai: 0, sexy: 0, neutral: 0, drawing: 0 },
      };
    }
    const scores = { porn: 0, hentai: 0, sexy: 0, neutral: 0, drawing: 0 };
    for (const p of predictions) {
      if (!p || typeof p.className !== "string") continue;
      const key = p.className.toLowerCase();
      const prob = Math.max(0, Math.min(1, Number(p.probability) || 0));
      if (Object.prototype.hasOwnProperty.call(scores, key)) {
        scores[key] = prob;
      }
    }
    const adultSum = scores.porn + scores.hentai + scores.sexy;
    const isRejected =
      scores.porn >= 0.40 ||
      scores.hentai >= 0.40 ||
      scores.sexy >= 0.60 ||
      adultSum >= 0.65;

    if (isRejected) {
      return {
        safe: false,
        uncertain: false,
        reason: "This photo didn't pass our safety check. Please choose a clear meal photo.",
        scores,
      };
    }
    return {
      safe: true,
      uncertain: false,
      reason: "",
      scores,
    };
  }

  function evaluateFoodPredictions(predictions) {
    if (!Array.isArray(predictions) || !predictions.length) {
      return {
        looksLikeFood: false,
        uncertain: true,
        reason: "We couldn't inspect this image. Please try another photo of your dish.",
        topLabel: "",
        foodScore: 0,
      };
    }
    const top = predictions.slice(0, 5);
    const topLabel = String((top[0] && top[0].className) || "").split(",")[0].trim();

    for (const p of top.slice(0, 2)) {
      const prob = Number(p && p.probability) || 0;
      const label = normalizeLabel(p && p.className);
      const isBlocked = label.split(/[,/]+/).some((part) => HARD_NON_FOOD_BLOCK.has(part.trim()));
      if (isBlocked && prob >= 0.32) {
        return {
          looksLikeFood: false,
          uncertain: false,
          reason: "This doesn't look like a meal photo. Please upload a clear picture of the dish.",
          topLabel: topLabel || label,
          foodScore: 0,
        };
      }
    }

    let foodScore = 0;
    let maxFoodHit = 0;
    for (const p of top) {
      const prob = Math.max(0, Math.min(1, Number(p && p.probability) || 0));
      if (hasKeyword(p && p.className, FOOD_KEYWORDS)) {
        foodScore += prob;
        if (prob > maxFoodHit) maxFoodHit = prob;
      }
    }

    if (maxFoodHit >= 0.12 || foodScore >= 0.18) {
      return {
        looksLikeFood: true,
        uncertain: false,
        reason: "",
        topLabel,
        foodScore: Math.round(foodScore * 1000) / 1000,
      };
    }

    return {
      looksLikeFood: false,
      uncertain: false,
      reason: "We couldn't confirm this is a meal photo. Try a closer, well-lit shot of the dish.",
      topLabel,
      foodScore: Math.round(foodScore * 1000) / 1000,
    };
  }

  function combineModerationResults(nsfwResult, foodResult, nowMs) {
    const checkedAt = typeof nowMs === "number" ? nowMs : Date.now();
    if (!nsfwResult || nsfwResult.uncertain || !foodResult || foodResult.uncertain) {
      return {
        status: "unverified",
        communityEligible: false,
        message: "Safety check couldn't run right now — saved privately only until you reconnect.",
        checkedAt,
        model: "on-device-v1",
        nsfwScore: nsfwResult && nsfwResult.scores ? Math.round((nsfwResult.scores.porn + nsfwResult.scores.hentai + nsfwResult.scores.sexy) * 1000) / 1000 : null,
        topLabel: foodResult && foodResult.topLabel ? foodResult.topLabel : "",
      };
    }
    if (!nsfwResult.safe) {
      return {
        status: "rejected",
        communityEligible: false,
        message: nsfwResult.reason || "This photo didn't pass our safety check.",
        checkedAt,
        model: "on-device-v1",
        nsfwScore: Math.round((nsfwResult.scores.porn + nsfwResult.scores.hentai + nsfwResult.scores.sexy) * 1000) / 1000,
        topLabel: foodResult.topLabel || "",
      };
    }
    if (!foodResult.looksLikeFood) {
      return {
        status: "rejected",
        communityEligible: false,
        message: foodResult.reason || "Please choose a clear meal photo.",
        checkedAt,
        model: "on-device-v1",
        nsfwScore: Math.round((nsfwResult.scores.porn + nsfwResult.scores.hentai + nsfwResult.scores.sexy) * 1000) / 1000,
        topLabel: foodResult.topLabel || "",
      };
    }
    return {
      status: "approved",
      communityEligible: true,
      message: "Photo passed on-device safety & food check.",
      checkedAt,
      model: "on-device-v1",
      nsfwScore: Math.round((nsfwResult.scores.porn + nsfwResult.scores.hentai + nsfwResult.scores.sexy) * 1000) / 1000,
      topLabel: foodResult.topLabel || "",
    };
  }

  function canPublishPhotoToCommunity(recipe) {
    if (!recipe || typeof recipe !== "object") return false;
    const thumb = typeof recipe.thumbnail === "string" ? recipe.thumbnail.trim() : "";
    if (!thumb) return false;
    if (thumb.startsWith("https://")) {
      if (thumb.length > 1000) return false;
      const mod = recipe.photoModeration;
      if (mod && mod.status === "rejected") return false;
      return true;
    }
    if (isSafeImageDataUrl(thumb)) {
      return Boolean(
        recipe.photoModeration &&
        recipe.photoModeration.status === "approved" &&
        recipe.photoModeration.communityEligible === true
      );
    }
    return false;
  }

  function formatBytes(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n < 1024) return `${n} B`;
    return `${Math.round(n / 1024)} KB`;
  }

  function estimateDataUrlBytes(dataUrl) {
    if (typeof dataUrl !== "string") return 0;
    const comma = dataUrl.indexOf(",");
    if (comma < 0) return 0;
    const b64 = dataUrl.slice(comma + 1);
    const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
  }

  // ---- Browser-only lazy model loading & canvas processing ----

  const loadedScripts = new Map();
  let modelPromise = null;

  function loadScriptOnce(src) {
    if (typeof document === "undefined") {
      return Promise.reject(new Error("Browser DOM unavailable"));
    }
    if (loadedScripts.has(src)) return loadedScripts.get(src);
    const existing = Array.from(document.scripts || []).find((s) => s.src === src);
    if (existing) {
      const p = Promise.resolve();
      loadedScripts.set(src, p);
      return p;
    }
    const promise = new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = src;
      el.async = true;
      el.crossOrigin = "anonymous";
      const timer = setTimeout(() => {
        el.remove();
        loadedScripts.delete(src);
        reject(new Error("Safety check timed out while loading."));
      }, 25000);
      el.onload = () => {
        clearTimeout(timer);
        resolve();
      };
      el.onerror = () => {
        clearTimeout(timer);
        el.remove();
        loadedScripts.delete(src);
        reject(new Error("Could not load safety check model."));
      };
      document.head.appendChild(el);
    });
    loadedScripts.set(src, promise);
    return promise;
  }

  async function loadModerationModels(onProgress) {
    if (modelPromise) return modelPromise;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("Offline — safety model unavailable.");
    }
    modelPromise = (async () => {
      if (typeof onProgress === "function") onProgress("Preparing safety check…");
      await loadScriptOnce(TFJS_CDN_URL);
      await Promise.all([
        loadScriptOnce(NSFWJS_CDN_URL),
        loadScriptOnce(MOBILENET_CDN_URL),
      ]);
      if (typeof globalThis.nsfwjs?.load !== "function" || typeof globalThis.mobilenet?.load !== "function") {
        throw new Error("Safety models did not initialise.");
      }
      if (typeof onProgress === "function") onProgress("Loading on-device photo checks…");
      const [nsfwModel, foodModel] = await Promise.all([
        globalThis.nsfwjs.load(),
        globalThis.mobilenet.load({ version: 2, alpha: 0.5 }),
      ]);
      return { nsfwModel, foodModel };
    })().catch((err) => {
      modelPromise = null;
      throw err;
    });
    return modelPromise;
  }

  function decodeFileToImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        if (!img.naturalWidth || !img.naturalHeight) {
          reject(new Error("Could not read image dimensions."));
          return;
        }
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Could not decode that image file."));
      };
      img.src = url;
    });
  }

  function decodeDataUrlToImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not read processed image."));
      img.src = dataUrl;
    });
  }

  function computeFitDimensions(naturalWidth, naturalHeight, maxW, maxH) {
    const scale = Math.min(1, maxW / naturalWidth, maxH / naturalHeight);
    return {
      width: Math.max(1, Math.round(naturalWidth * scale)),
      height: Math.max(1, Math.round(naturalHeight * scale)),
    };
  }

  function compressImageElementToDataUrl(img) {
    if (typeof document === "undefined") {
      throw new Error("Canvas unavailable.");
    }
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (natW < MIN_DIMENSION || natH < MIN_DIMENSION) {
      throw new Error(`Photo is too small (minimum ${MIN_DIMENSION}×${MIN_DIMENSION}px).`);
    }
    const ratio = natW / natH;
    if (ratio < 0.35 || ratio > 3.0) {
      throw new Error("Please use a standard landscape or portrait meal photo.");
    }

    const attempts = [
      { maxW: MAX_THUMB_WIDTH, maxH: MAX_THUMB_HEIGHT, qualities: [0.8, 0.7, 0.6, 0.5, 0.42] },
      { maxW: 520, maxH: 390, qualities: [0.68, 0.56, 0.46, 0.38] },
      { maxW: 420, maxH: 315, qualities: [0.6, 0.48, 0.38] },
    ];

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not prepare image processor.");

    let lastDataUrl = "";
    let lastW = 0;
    let lastH = 0;
    for (const step of attempts) {
      const dims = computeFitDimensions(natW, natH, step.maxW, step.maxH);
      canvas.width = dims.width;
      canvas.height = dims.height;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, dims.width, dims.height);
      ctx.drawImage(img, 0, 0, dims.width, dims.height);
      lastW = dims.width;
      lastH = dims.height;
      for (const q of step.qualities) {
        const candidate = canvas.toDataURL("image/jpeg", q);
        lastDataUrl = candidate;
        if (candidate.length <= MAX_THUMB_DATA_URL_LEN && isSafeImageDataUrl(candidate)) {
          return {
            dataUrl: candidate,
            width: dims.width,
            height: dims.height,
            byteSize: estimateDataUrlBytes(candidate),
            mime: "image/jpeg",
          };
        }
      }
    }
    if (isSafeImageDataUrl(lastDataUrl)) {
      return {
        dataUrl: lastDataUrl,
        width: lastW,
        height: lastH,
        byteSize: estimateDataUrlBytes(lastDataUrl),
        mime: "image/jpeg",
      };
    }
    throw new Error("Photo could not be compressed small enough. Try cropping it closer.");
  }

  async function processAndCheckMealPhoto(file, onProgress) {
    const valid = validatePhotoFile(file);
    if (!valid.ok) {
      return { ok: false, error: valid.reason };
    }
    if (typeof onProgress === "function") onProgress("Optimising photo & stripping metadata…");
    let compressed;
    try {
      const rawImg = await decodeFileToImage(file);
      compressed = compressImageElementToDataUrl(rawImg);
    } catch (err) {
      return { ok: false, error: (err && err.message) || "Could not process that photo." };
    }

    try {
      const models = await loadModerationModels(onProgress);
      if (typeof onProgress === "function") onProgress("Checking photo safety & food match…");
      const checkImg = await decodeDataUrlToImage(compressed.dataUrl);
      const [nsfwPreds, foodPreds] = await Promise.all([
        models.nsfwModel.classify(checkImg),
        models.foodModel.classify(checkImg, 5),
      ]);
      const nsfwResult = evaluateNsfwPredictions(nsfwPreds);
      const foodResult = evaluateFoodPredictions(foodPreds);
      const moderation = combineModerationResults(nsfwResult, foodResult);
      if (moderation.status === "rejected") {
        return {
          ok: false,
          rejected: true,
          error: moderation.message,
          moderation,
        };
      }
      return {
        ok: true,
        dataUrl: compressed.dataUrl,
        width: compressed.width,
        height: compressed.height,
        byteSize: compressed.byteSize,
        moderation,
      };
    } catch {
      // Honest offline / model-load fallback: allow private save ONLY, block community publishing.
      return {
        ok: true,
        dataUrl: compressed.dataUrl,
        width: compressed.width,
        height: compressed.height,
        byteSize: compressed.byteSize,
        moderation: {
          status: "unverified",
          communityEligible: false,
          message: "Safety check unavailable offline — saved privately only until you reconnect.",
          checkedAt: Date.now(),
          model: "on-device-v1",
          nsfwScore: null,
          topLabel: "",
        },
      };
    }
  }

  return {
    ALLOWED_INPUT_TYPES,
    MAX_INPUT_BYTES,
    MAX_THUMB_WIDTH,
    MAX_THUMB_HEIGHT,
    MAX_THUMB_DATA_URL_LEN,
    MAX_SAFE_DATA_URL_LEN,
    PHOTO_REPORT_HIDE_THRESHOLD,
    PHOTO_REPORT_REASONS,
    TFJS_CDN_URL,
    NSFWJS_CDN_URL,
    MOBILENET_CDN_URL,
    validatePhotoFile,
    isSafeImageDataUrl,
    isValidMealImage,
    evaluateNsfwPredictions,
    evaluateFoodPredictions,
    combineModerationResults,
    canPublishPhotoToCommunity,
    formatBytes,
    estimateDataUrlBytes,
    computeFitDimensions,
    compressImageElementToDataUrl,
    loadModerationModels,
    processAndCheckMealPhoto,
  };
});
