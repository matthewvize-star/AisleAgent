#!/usr/bin/env node
/**
 * Remove low-quality automated filler from reviewed recipes, then rewrite the
 * worst remaining methods by hand-authored replacements.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { loadCatalog, lintRecipe } from "./lint-recipes.mjs";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ShoppingCore = require(path.join(root, "shopping-core.js"));

const MANUAL = {
  "bc-ragu-napoletano": {
    ingredients: [
      "1.2kg ripe plum tomatoes, or 2 x 400g tins peeled plum tomatoes",
      "2 tbsp tomato paste, optional",
      "4 garlic cloves, sliced",
      "1 onion, finely chopped",
      "150ml red wine",
      "8 fresh basil leaves",
      "1 tsp dried oregano",
      "1/2 tsp chilli flakes",
      "400g pork shoulder, cut into chunks",
      "4 Italian sausages",
      "400g beef chuck, cut into chunks",
      "250g beef mince",
      "50g Pecorino Romano, finely grated",
      "40g breadcrumbs",
      "1 egg",
      "2 tbsp milk",
      "Small handful parsley, chopped",
      "1 tbsp olive oil",
      "Salt and black pepper",
    ],
    instructions: [
      "If using fresh tomatoes, peel them, chop roughly and simmer for 20 minutes until saucy. If using tinned tomatoes, crush them by hand. Stir in the tomato paste if you want a thicker sauce.",
      "Mix the beef mince, breadcrumbs, egg, milk, parsley, half the grated Pecorino, salt and pepper. Shape into 12 small meatballs.",
      "Heat the olive oil in a large heavy casserole. Brown the meatballs, pork, sausages and beef in batches, then lift them out. They do not need to be cooked through yet.",
      "Soften the onion in the same pan for 6–8 minutes, add the garlic for 1 minute, then pour in the wine and scrape up the browned bits.",
      "Return all the meat, add the tomato sauce, basil, oregano and chilli flakes. Season lightly.",
      "Simmer very gently, uncovered, for 3–4 hours, stirring now and then, until the meat is tender and the sauce is thick. Add a splash of water if it catches.",
      "Check the meat is piping hot throughout with no pink remaining. Serve with pasta and the remaining Pecorino.",
    ],
  },
  "bc-sardine-cakes": {
    ingredients: [
      "2 x 120g tins sardines in oil",
      "2 tbsp mayonnaise",
      "60g breadcrumbs",
      "1 tsp smoked paprika",
      "1 egg",
      "1 lemon",
      "125g plain yoghurt",
      "1 tsp sriracha, optional",
      "1 tsp Dijon mustard",
      "1 tsp Worcestershire sauce",
      "1 garlic clove, crushed, optional",
      "Salt and black pepper",
    ],
    instructions: [
      "Heat the grill to high. Drain the sardines, keeping 1 tbsp of the oil, and tip the fish into a bowl.",
      "Flake the sardines with a fork. Mix in the egg, breadcrumbs, paprika, Worcestershire sauce, reserved sardine oil, salt and pepper until just combined.",
      "Shape into 8 small patties and chill for 20 minutes so they hold together.",
      "Meanwhile stir the yoghurt, mayonnaise, mustard, lemon juice, optional sriracha and optional garlic into a dipping sauce.",
      "Grill the patties for 4–5 minutes on each side until golden and piping hot throughout.",
      "Serve hot with the yoghurt sauce and lemon wedges.",
    ],
  },
  "bc-easy-chicken-and-rice-casserole": {
    ingredients: [
      "1 onion, chopped",
      "2 celery sticks, chopped",
      "25g butter",
      "400g cooked chicken, chopped",
      "500ml hot chicken stock",
      "200g long-grain rice",
      "1 x 285g tin mushrooms, drained",
      "150g frozen peas and carrots",
      "1 tsp dried thyme",
      "Salt and black pepper",
    ],
    instructions: [
      "Heat the oven to 180°C (160°C fan / gas 4). Butter a 2 litre baking dish.",
      "Melt the butter in a frying pan and soften the onion and celery for 6–8 minutes.",
      "Stir in the rice, cooked chicken, mushrooms, frozen peas and carrots, thyme, salt and pepper.",
      "Tip into the dish, pour over the hot stock and cover tightly with a lid or foil.",
      "Bake for 35–40 minutes until the rice is tender and the centre is piping hot.",
      "Rest for 5 minutes, fluff with a fork and serve. Cool any leftover rice quickly, refrigerate within 1 hour and reheat only once.",
    ],
  },
  "bc-collard-greens-with-smoked-duck-and-parnips": {
    ingredients: [
      "200g smoked duck breast, sliced",
      "1 onion, sliced",
      "1 parsnip, cut into thin sticks",
      "1 large bunch collard greens or spring greens, shredded",
      "1/4 green cabbage, shredded, optional",
      "1 tbsp olive oil",
      "1 tsp ground coriander",
      "1/2 tsp ground cinnamon",
      "1/2 tsp garam masala",
      "Black pepper",
    ],
    instructions: [
      "Slice the smoked duck, onion and parsnip, and shred the greens.",
      "Warm the oil in a large lidded pan over a medium-low heat. Add the duck and cook for 3–4 minutes until the fat starts to render.",
      "Stir in the coriander, cinnamon and garam masala for 1 minute, then add the onion and cook for 5 minutes until soft.",
      "Add the parsnip and cook for 3 minutes more.",
      "Add the collard greens, optional cabbage, a splash of water and black pepper. Cover and cook for 8–10 minutes until the greens are tender.",
      "Taste and serve. The duck is already smoked and cooked; heat it through until piping hot.",
    ],
  },
  "bc-tiroler-groestl": {
    ingredients: [
      "800g potatoes",
      "2 red onions, sliced",
      "400g pork chops, diced",
      "150g smoked bacon, diced",
      "4 eggs",
      "2 garlic cloves, crushed",
      "Small handful parsley, chopped",
      "1 tsp dried marjoram",
      "1/2 tsp ground cumin",
      "2 tbsp oil",
      "Salt and black pepper",
    ],
    instructions: [
      "Boil the potatoes in their skins until tender, then cool slightly and cut into thick slices.",
      "Heat 1 tbsp oil in a large frying pan. Fry the potato slices for 8–10 minutes until golden, then lift them out.",
      "Add the remaining oil, bacon and pork. Fry for 8–10 minutes until the pork is browned, cooked through and no pink remains.",
      "Return the potatoes, then add the onion, garlic, marjoram, cumin, salt and pepper. Fry for 4–5 minutes until the onion is soft.",
      "Meanwhile fry the eggs in a separate pan to your liking.",
      "Scatter over the parsley and serve with a fried egg on top.",
    ],
  },
  "bc-yibin-burning-noodles": {
    ingredients: [
      "3 tbsp Sichuan chilli flakes",
      "150ml rapeseed oil",
      "2cm ginger, smashed",
      "1 small cinnamon stick",
      "2 star anise",
      "1 tsp Sichuan peppercorns",
      "2 tbsp walnuts, chopped",
      "1 tbsp lard or extra oil",
      "300g fresh wheat noodles",
      "1 tbsp light soy sauce",
      "1 tsp sesame oil",
      "2 tbsp toasted peanuts or sesame seeds",
      "2 spring onions, sliced",
    ],
    instructions: [
      "Put the chilli flakes in a heatproof bowl. This oil is very hot, so keep children away and use a pan with a lid nearby.",
      "Heat the rapeseed oil until it shimmers, about 180°C. Take it off the heat and let it cool for 2 minutes.",
      "Return the pan to a medium heat and add the ginger, cinnamon, star anise, Sichuan peppercorns and walnuts. Cook gently for 8 minutes.",
      "Strain the hot oil over the chilli flakes and stir. Leave to cool, then stir in the lard or extra oil.",
      "Boil the noodles for about 1–2 minutes until just tender, then drain well.",
      "Toss the noodles with soy sauce, sesame oil and 2 tbsp of the chilli oil.",
      "Top with peanuts or sesame seeds and spring onions. Store leftover chilli oil in a clean jar in the fridge.",
    ],
  },
  "bc-croque-monsieur": {
    ingredients: [
      "40g butter",
      "40g plain flour",
      "500ml milk",
      "A pinch of grated nutmeg",
      "8 slices bread",
      "2 tsp Dijon mustard",
      "4 slices ham",
      "80g Gruyère or cheddar, grated",
      "Salt and black pepper",
    ],
    instructions: [
      "Heat the oven to 200°C (180°C fan / gas 6). Line a baking tray.",
      "Melt the butter in a saucepan, stir in the flour and cook for 1 minute.",
      "Gradually whisk in the milk until smooth. Simmer for 4–5 minutes until thick, then season with salt, pepper and nutmeg.",
      "Spread mustard on 4 slices of bread. Top with ham, a spoonful of béchamel and a little cheese, then sandwich with the remaining bread.",
      "Spread more béchamel on top and scatter over the remaining cheese.",
      "Bake for 10–12 minutes until golden and bubbling. Rest for 2 minutes before cutting.",
    ],
  },
  "bc-meatloaf": {
    ingredients: [
      "700g beef mince",
      "1 onion, finely chopped",
      "2 slices bread, made into crumbs",
      "2 eggs",
      "60ml milk",
      "1 tsp garlic salt",
      "1 tsp onion powder",
      "1 tbsp Worcestershire sauce",
      "4 tbsp tomato ketchup",
      "1 tbsp brown sugar",
      "Salt and black pepper",
    ],
    instructions: [
      "Heat the oven to 180°C (160°C fan / gas 4). Lightly oil a 900g loaf tin.",
      "Mix the mince, onion, breadcrumbs, eggs, milk, garlic salt, onion powder, Worcestershire sauce, 1 tbsp ketchup, salt and pepper.",
      "Press the mixture into the tin and smooth the top.",
      "Bake for 50–55 minutes until the centre reaches 75°C and the juices run clear.",
      "Meanwhile warm the remaining ketchup with the brown sugar to make a glaze.",
      "Spread the glaze over the meatloaf and bake for 10 minutes more. Rest for 10 minutes before slicing.",
    ],
  },
  "bc-mexican-meat-loaf": {
    ingredients: [
      "450g beef mince",
      "200g tin black beans, rinsed and drained",
      "150ml salsa",
      "80g frozen sweetcorn",
      "50g breadcrumbs",
      "1 tsp oil",
      "Salt and black pepper",
    ],
    instructions: [
      "Heat the oven to 190°C (170°C fan / gas 5). Oil a 900g loaf tin.",
      "Mix the mince, beans, sweetcorn, breadcrumbs, 100ml salsa, salt and pepper.",
      "Press into the tin and bake for 45–50 minutes until the centre reaches 75°C with no pink remaining.",
      "Rest for 10 minutes, spoon over the remaining salsa and slice.",
    ],
  },
  "bc-red-sauce": {
    ingredients: [
      "100g pancetta or smoked bacon, chopped",
      "700g beef chuck, cut into chunks",
      "3 garlic cloves, crushed",
      "1/2 tsp chilli flakes",
      "1 onion, chopped",
      "1 carrot, chopped",
      "2 bay leaves",
      "1 tbsp olive oil",
      "2 tbsp tomato paste",
      "2 x 400g tins chopped tomatoes",
      "Salt and black pepper",
    ],
    instructions: [
      "Heat the oil in a large casserole. Fry the pancetta for 3–4 minutes, then brown the beef in batches and lift it out.",
      "Soften the onion and carrot for 8 minutes, then add the garlic, tomato paste and chilli flakes for 1 minute.",
      "Return the beef, add the tomatoes and bay leaves, and season lightly.",
      "Simmer very gently, uncovered, for 2–2½ hours until the beef is tender and the sauce is thick. Add a splash of water if it catches.",
      "Remove the bay leaves. Check the beef is piping hot and tender, then serve with pasta.",
    ],
  },
  "am-r-985": {
    ingredients: ["200g frozen berries", "1 banana", "150ml yogurt", "50ml milk", "30g granola", "1 tbsp seeds"],
    instructions: [
      "Put the frozen berries, banana, yoghurt and milk in a blender.",
      "Blend just until smooth and thick, adding a splash more milk only if needed.",
      "Spoon into two bowls and top with granola and seeds.",
      "Serve immediately. Avoid whole hard seeds for very young children.",
    ],
  },
  "am-r-983": {
    ingredients: ["100g oats", "200ml apple juice", "100g yogurt", "1 apple, grated", "2 tbsp raisins", "1 tsp cinnamon"],
    instructions: [
      "Stir the oats, apple juice, yoghurt, raisins and cinnamon together in a bowl.",
      "Grate the apple and fold it in with any juice.",
      "Cover and chill for at least 4 hours, or overnight, so the oats soften in the fridge.",
      "Stir before serving and loosen with a splash of water or milk if needed.",
    ],
  },
  "am-r-977": {
    ingredients: ["1 avocado", "2 slices sourdough", "50g feta", "1 lemon", "1 tsp chilli flakes", "1 tbsp olive oil", "Salt and black pepper"],
    instructions: [
      "Toast the sourdough until golden.",
      "Halve and stone the avocado, then mash it roughly with the lemon juice, olive oil and a pinch of salt.",
      "Spread the avocado over the warm toast and crumble the feta on top.",
      "Add a small pinch of chilli flakes if you like, plus black pepper, and serve at once.",
    ],
  },
  "bc-salsa": {
    ingredients: ["600g tomatoes", "400g tin chopped tomatoes", "1 spring onion", "1 red onion", "1 jalapeño", "1 handful fresh coriander", "1 garlic clove", "Juice of 1/2 lime", "1/4 tsp ground cumin", "Salt"],
    instructions: [
      "Roughly chop the tomatoes, onions, jalapeño, coriander and garlic.",
      "Pulse everything in a food processor with the lime juice, cumin and a pinch of salt until chunky, not smooth.",
      "Taste and add more salt or lime if needed.",
      "Chill until serving and eat within 1 week.",
    ],
  },
  "bc-fajita-seasoning": {
    ingredients: ["1/2 tsp garlic powder", "1/2 tsp onion powder", "1/2 tsp paprika", "1/2 tsp smoked paprika", "1/2 tsp ground cumin", "1/2 tsp ground coriander", "1/2 tsp dried oregano", "1/2 tsp cayenne pepper", "1 tsp salt", "1 tsp brown sugar", "1 1/2 tsp chilli powder"],
    instructions: [
      "Measure all the spices into a small bowl.",
      "Stir until evenly mixed.",
      "Taste a tiny pinch and add more salt, sugar or chilli if you like.",
      "Store in a clean jar and use within 3 months.",
    ],
  },
  "bc-bloody-mary-mix": {
    ingredients: ["1 litre tomato juice", "Juice of 1 lemon", "1 tsp brown sugar", "1 tbsp Worcestershire sauce", "1 tsp horseradish", "1 tsp hot sauce", "1/2 tsp celery salt"],
    instructions: [
      "Pour the tomato juice into a large jug.",
      "Stir in the lemon juice, brown sugar, Worcestershire sauce, horseradish, hot sauce and celery salt.",
      "Cover and chill for 8–12 hours so the flavours settle.",
      "Taste and adjust the seasoning before serving.",
    ],
  },
  "bc-chicken-biscuit-potpie": {
    ingredients: ["300g frozen mixed vegetables", "300g cooked chicken, chopped", "300g tin cream of chicken soup", "1/2 tsp dried thyme", "150g self-raising flour", "120ml milk", "1 egg"],
    instructions: [
      "Heat the oven to 200°C (180°C fan / gas 6). Lightly grease a 23cm pie dish.",
      "Mix the vegetables, cooked chicken, soup and thyme, then tip into the dish.",
      "Stir the flour, milk and egg to a thick batter and spoon it over the filling.",
      "Bake for 25–30 minutes until the topping is golden and the filling is piping hot.",
    ],
  },
  "bc-coconut-oil-coffee": {
    ingredients: ["250ml hot coffee", "1 tbsp coconut oil", "1 tbsp unsalted butter"],
    instructions: [
      "Pour the hot coffee into a blender.",
      "Add the coconut oil and butter.",
      "Blend for 20–30 seconds until frothy and the fats have melted.",
      "Pour into a mug and drink while hot.",
    ],
  },
  "bc-cooked-chickpeas": {
    ingredients: ["400g tin chickpeas, drained", "1 tbsp olive oil", "1 tsp garlic powder", "1 tsp cumin", "1 tsp paprika", "1/2 tsp cayenne pepper", "Salt and black pepper"],
    instructions: [
      "Drain and rinse the chickpeas and pat them dry.",
      "Heat the oil in a frying pan and add the chickpeas.",
      "Stir in the garlic powder, cumin, paprika and cayenne.",
      "Fry for 10–12 minutes until hot and lightly crisp, then season with salt and pepper.",
    ],
  },
  "bc-corn-salsa": {
    ingredients: ["300g frozen sweetcorn, defrosted", "1/2 red onion, finely chopped", "4 radishes, finely chopped", "1 tbsp fresh coriander, chopped", "1 jalapeño, finely chopped, optional", "Juice of 2 limes", "Salt and black pepper"],
    instructions: [
      "Finely chop the onion, radishes, coriander and optional jalapeño.",
      "Mix them with the sweetcorn, lime juice, salt and pepper.",
      "Cover and chill for at least 1 hour.",
      "Taste and serve cold.",
    ],
  },
  "bc-burger-dressing": {
    ingredients: ["3 tbsp mayonnaise", "2 tbsp ketchup", "1 tbsp sriracha", "1 garlic clove, crushed, optional"],
    instructions: [
      "Put the mayonnaise, ketchup and sriracha in a small bowl.",
      "Add the garlic if using.",
      "Stir until smooth.",
      "Chill until needed and use within 3 days.",
    ],
  },
  "bc-irish-coffee": {
    ingredients: ["25ml Irish cream liqueur", "25ml Irish whiskey", "200ml hot coffee", "1 tbsp whipped cream"],
    instructions: [
      "Warm a heatproof glass with hot water, then empty it.",
      "Pour in the Irish cream and whiskey.",
      "Top up with hot coffee and stir gently.",
      "Spoon the cream over the back of a spoon so it floats, and serve.",
    ],
  },
  "bc-orange-glorious": {
    ingredients: ["175ml frozen orange juice concentrate", "250ml milk", "250ml water", "2 tbsp sugar", "1 tsp vanilla extract", "A handful of ice cubes"],
    instructions: [
      "Put the orange concentrate, milk, water, sugar and vanilla in a blender.",
      "Add the ice cubes.",
      "Blend until smooth and frothy.",
      "Pour into glasses and serve immediately.",
    ],
  },
  "bc-party-mimosa": {
    ingredients: ["300ml apricot nectar", "300ml pineapple juice", "150ml orange juice", "1 x 750ml bottle chilled sparkling wine"],
    instructions: [
      "Stir the apricot nectar, pineapple juice and orange juice together in a large jug.",
      "Chill the jug until you are ready to serve.",
      "Just before serving, slowly pour in the sparkling wine.",
      "Stir once and serve in glasses.",
    ],
  },
  "bc-russian-1000-islands-sauce": {
    ingredients: ["3 tbsp ketchup", "3 tbsp mayonnaise", "1 tsp horseradish", "1 tsp Worcestershire sauce", "1/2 tsp paprika", "1 tsp Dijon mustard", "1/2 tsp onion powder", "1 tbsp pickle relish, optional"],
    instructions: [
      "Put the ketchup, mayonnaise, horseradish and Worcestershire sauce in a bowl.",
      "Add the paprika, mustard, onion powder and optional relish.",
      "Stir until smooth.",
      "Chill for 30 minutes so the flavours settle.",
    ],
  },
  "bc-wholemeal-wheat-flour-pizza-dough": {
    ingredients: ["500g wholemeal flour", "280ml lukewarm water", "7g dried yeast", "2 tbsp olive oil", "1 tsp salt"],
    instructions: [
      "Mix the flour, yeast and salt in a large bowl.",
      "Add the water and oil and mix to a soft dough.",
      "Knead for 8–10 minutes until smooth and elastic.",
      "Cover and leave in a warm place for about 1 hour until doubled in size.",
    ],
  },
  "bc-nashville-chicken": {
    ingredients: [
      "4 chicken breasts, butterflied",
      "250ml buttermilk",
      "80ml hot sauce",
      "150g plain flour",
      "1 tsp paprika",
      "1 tsp garlic powder",
      "1 tsp cayenne pepper",
      "500ml vegetable oil, for frying",
      "2 tbsp Nashville-style seasoning or extra cayenne and brown sugar",
      "4 burger buns",
      "4 tbsp mayonnaise",
      "A few lettuce leaves",
      "1 tomato, sliced",
    ],
    instructions: [
      "Stir the buttermilk and hot sauce together. Add the chicken, cover and chill for at least 30 minutes.",
      "Mix the flour, paprika, garlic powder and cayenne in a shallow bowl.",
      "Heat the oil in a deep heavy pan to 170°C. Do not leave hot oil unattended.",
      "Shake excess buttermilk off each piece of chicken, coat in the seasoned flour and fry for 5–6 minutes, turning once, until golden and the thickest part reaches 75°C.",
      "Drain on a rack. Carefully mix 3 tbsp of the hot frying oil with the Nashville seasoning and brush it over the chicken.",
      "Spread mayonnaise on the buns, add lettuce, tomato and the hot chicken, and serve immediately.",
    ],
  },
  "bc-bolo-do-caco": {
    ingredients: [
      "500g sweet potatoes",
      "500g plain flour, plus extra for dusting",
      "150ml warm water",
      "7g dried yeast",
      "1 tsp salt",
      "1 tbsp olive oil",
    ],
    instructions: [
      "Peel the sweet potatoes, cut into chunks and boil for 15–20 minutes until tender. Drain and mash until smooth, then cool until just warm.",
      "Mix the yeast with the warm water and leave for 5 minutes until frothy.",
      "Put the flour and salt in a large bowl. Add the mashed sweet potato, yeast mixture and oil, then mix to a soft dough.",
      "Knead for 8–10 minutes until smooth. Cover and leave in a warm place for 1 hour until doubled.",
      "Knock back, divide into 8 pieces and flatten into rounds about 1cm thick. Rest for 20 minutes.",
      "Heat a dry frying pan over a medium heat. Cook each round for 3–4 minutes on each side until puffed and browned.",
      "Serve warm with butter.",
    ],
  },
};

function stripFiller(instructions) {
  return String(instructions || "")
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => !/^Get everything ready first:/i.test(s))
    .filter((s) => !/^Taste and serve while it is at its best\.?$/i.test(s))
    .filter((s) => !/^Taste, then serve or store as the recipe describes\.?$/i.test(s))
    .filter((s) => !/^Measure out .+ and get a clean bowl or pan ready\.?$/i.test(s))
    .filter((s) => !/^Prepare .+ and wash your hands\.?$/i.test(s))
    .filter((s) => !/^Check the seasoning and serve\.?$/i.test(s))
    .map((s) => s.replace(/\s*Stir in or serve with .+$/i, "").trim())
    .map((s) => s.replace(/(\d+)\s*°\s*C\s*\(\d+\s*°\s*C fan \/ gas \d+\)/g, (full, n, offset, src) => {
      const window = src.slice(Math.max(0, offset - 30), offset + 10);
      if (/oil|fryer oil|deep[- ]fry/i.test(window)) return `${n}°C`;
      return full;
    }))
    .filter((s) => {
      if (/^Cook the chicken until no pink remains/i.test(s)) return false;
      if (/^Cook until the meat is browned with no pink remaining/i.test(s)) return false;
      return true;
    });
}

function applyManual(recipe) {
  const manual = MANUAL[recipe.id];
  if (!manual) return recipe;
  return {
    ...recipe,
    ingredients: manual.ingredients.map((display) => {
      const parsed = ShoppingCore.parseIngredient(display);
      return {
        name: parsed.name || display,
        qty: parsed.qty || 1,
        unit: parsed.unit || "each",
        display,
      };
    }),
    instructions: manual.instructions.join("\n"),
  };
}

function writeBack(catalog) {
  const byId = new Map(catalog.recipes.map((r) => [r.id, r]));
  const json = JSON.parse(fs.readFileSync(path.join(root, "recipe-catalog.json"), "utf8"));
  json.recipes = json.recipes.map((r) => byId.get(r.id) || r);
  fs.writeFileSync(path.join(root, "recipe-catalog.json"), JSON.stringify(json, null, 2));

  // Update CSVs for AisleAgent recipes
  const parseCSV = (text) => {
    const clean = text.replace(/^\uFEFF/, "");
    const rows = [];
    let row = [], val = "", inQ = false;
    for (let i = 0; i < clean.length; i++) {
      const c = clean[i];
      if (inQ) {
        if (c === '"' && clean[i + 1] === '"') { val += '"'; i++; }
        else if (c === '"') inQ = false;
        else val += c;
      } else if (c === '"') inQ = true;
      else if (c === ",") { row.push(val); val = ""; }
      else if (c === "\n") { row.push(val); rows.push(row); row = []; val = ""; }
      else if (c !== "\r") val += c;
    }
    if (val || row.length) { row.push(val); rows.push(row); }
    return rows;
  };
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const writeCSV = (file, rows) => fs.writeFileSync(file, rows.map((r) => r.map(esc).join(",")).join("\n") + "\n");

  const recipesPath = path.join(root, "data/aislemate_recipes_one_row_each.csv");
  const instPath = path.join(root, "data/aislemate_instructions.csv");
  const recipeRows = parseCSV(fs.readFileSync(recipesPath, "utf8"));
  const instRows = parseCSV(fs.readFileSync(instPath, "utf8"));
  const rIdx = Object.fromEntries(recipeRows[0].map((h, i) => [h, i]));
  const iIdx = Object.fromEntries(instRows[0].map((h, i) => [h, i]));
  for (let i = 1; i < recipeRows.length; i++) {
    const recipe = byId.get(`am-r-${String(recipeRows[i][rIdx.recipe_id] || "").trim()}`);
    if (!recipe) continue;
    recipeRows[i][rIdx.ingredient] = recipe.ingredients.map((ing) => ing.display).join(" | ");
  }
  for (let i = 1; i < instRows.length; i++) {
    const recipe = byId.get(`am-r-${String(instRows[i][iIdx.recipe_id] || "").trim()}`);
    if (!recipe) continue;
    instRows[i][iIdx.method] = recipe.instructions.split(/\n+/).filter(Boolean).map((s, n) => `${n + 1}. ${s}`).join("\n");
  }
  writeCSV(recipesPath, recipeRows);
  writeCSV(instPath, instRows);

  const built = spawnSync(process.execPath, [path.join(root, "scripts/build-recipe-db.mjs")], { cwd: root, encoding: "utf8" });
  if (built.status !== 0) {
    console.error(built.stderr || built.stdout);
    process.exit(built.status || 1);
  }
}

const catalog = loadCatalog("recipe-catalog.js");
const before = JSON.parse(fs.readFileSync(path.join(root, "data/recipe-review-before.json"), "utf8"));
const beforeById = new Map(before.recipes.map((r) => [r.id, r]));

catalog.recipes = catalog.recipes.map((recipe) => {
  let next = applyManual(recipe);
  if (!MANUAL[recipe.id]) {
    const cleaned = stripFiller(next.instructions);
    const original = beforeById.get(recipe.id);
    // If stripping filler restores a short but already complete original method, keep the original.
    if (original && cleaned.length < 3) {
      next = { ...next, instructions: original.instructions };
    } else {
      next = { ...next, instructions: cleaned.join("\n") };
    }
  }
  return next;
});

writeBack(catalog);
const rebuilt = loadCatalog("recipe-catalog.js");
let errors = 0;
for (const recipe of rebuilt.recipes) errors += lintRecipe(recipe).filter((i) => i.level === "error").length;
console.log("cleanup complete; remaining errors", errors);
