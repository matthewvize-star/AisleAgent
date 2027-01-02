(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.ShoppingCore=api
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";

  const UNIT_ALIASES={
    g:{unit:"g",factor:1,dimension:"mass"},gram:{unit:"g",factor:1,dimension:"mass"},grams:{unit:"g",factor:1,dimension:"mass"},
    kg:{unit:"g",factor:1000,dimension:"mass"},kilogram:{unit:"g",factor:1000,dimension:"mass"},kilograms:{unit:"g",factor:1000,dimension:"mass"},
    ml:{unit:"ml",factor:1,dimension:"volume"},milliliter:{unit:"ml",factor:1,dimension:"volume"},milliliters:{unit:"ml",factor:1,dimension:"volume"},millilitre:{unit:"ml",factor:1,dimension:"volume"},millilitres:{unit:"ml",factor:1,dimension:"volume"},
    l:{unit:"ml",factor:1000,dimension:"volume"},liter:{unit:"ml",factor:1000,dimension:"volume"},liters:{unit:"ml",factor:1000,dimension:"volume"},litre:{unit:"ml",factor:1000,dimension:"volume"},litres:{unit:"ml",factor:1000,dimension:"volume"},
    tbsp:{unit:"ml",factor:15,dimension:"volume"},tablespoon:{unit:"ml",factor:15,dimension:"volume"},tablespoons:{unit:"ml",factor:15,dimension:"volume"},
    tsp:{unit:"ml",factor:5,dimension:"volume"},teaspoon:{unit:"ml",factor:5,dimension:"volume"},teaspoons:{unit:"ml",factor:5,dimension:"volume"},
    cup:{unit:"ml",factor:250,dimension:"volume"},cups:{unit:"ml",factor:250,dimension:"volume"},
    each:{unit:"each",factor:1,dimension:"count"},item:{unit:"each",factor:1,dimension:"count"},items:{unit:"each",factor:1,dimension:"count"},piece:{unit:"each",factor:1,dimension:"count"},pieces:{unit:"each",factor:1,dimension:"count"},pc:{unit:"each",factor:1,dimension:"count"},pcs:{unit:"each",factor:1,dimension:"count"},
    clove:{unit:"each",factor:1,dimension:"count"},cloves:{unit:"each",factor:1,dimension:"count"},
    pack:{unit:"pack",factor:1,dimension:"pack"},packet:{unit:"pack",factor:1,dimension:"pack"},packets:{unit:"pack",factor:1,dimension:"pack"},
    tin:{unit:"tin",factor:1,dimension:"tin"},tins:{unit:"tin",factor:1,dimension:"tin"},can:{unit:"tin",factor:1,dimension:"tin"},cans:{unit:"tin",factor:1,dimension:"tin"},
    bunch:{unit:"bunch",factor:1,dimension:"bunch"},bunches:{unit:"bunch",factor:1,dimension:"bunch"},
    loaf:{unit:"loaf",factor:1,dimension:"loaf"},loaves:{unit:"loaf",factor:1,dimension:"loaf"},
    bottle:{unit:"bottle",factor:1,dimension:"bottle"},bottles:{unit:"bottle",factor:1,dimension:"bottle"},
    bag:{unit:"bag",factor:1,dimension:"bag"},bags:{unit:"bag",factor:1,dimension:"bag"},
    box:{unit:"box",factor:1,dimension:"box"},boxes:{unit:"box",factor:1,dimension:"box"},
    jar:{unit:"jar",factor:1,dimension:"jar"},jars:{unit:"jar",factor:1,dimension:"jar"},
    carton:{unit:"carton",factor:1,dimension:"carton"},cartons:{unit:"carton",factor:1,dimension:"carton"},
    pint:{unit:"pint",factor:1,dimension:"pint"},pints:{unit:"pint",factor:1,dimension:"pint"},
    tub:{unit:"tub",factor:1,dimension:"tub"},tubs:{unit:"tub",factor:1,dimension:"tub"},
    tray:{unit:"tray",factor:1,dimension:"tray"},trays:{unit:"tray",factor:1,dimension:"tray"},
    punnet:{unit:"punnet",factor:1,dimension:"punnet"},punnets:{unit:"punnet",factor:1,dimension:"punnet"},
    roll:{unit:"roll",factor:1,dimension:"roll"},rolls:{unit:"roll",factor:1,dimension:"roll"},
    bar:{unit:"bar",factor:1,dimension:"bar"},bars:{unit:"bar",factor:1,dimension:"bar"},
    head:{unit:"head",factor:1,dimension:"head"},heads:{unit:"head",factor:1,dimension:"head"},
    bulb:{unit:"bulb",factor:1,dimension:"bulb"},bulbs:{unit:"bulb",factor:1,dimension:"bulb"},
    slice:{unit:"slice",factor:1,dimension:"slice"},slices:{unit:"slice",factor:1,dimension:"slice"},
    sachet:{unit:"sachet",factor:1,dimension:"sachet"},sachets:{unit:"sachet",factor:1,dimension:"sachet"},
    dozen:{unit:"each",factor:12,dimension:"count"},doz:{unit:"each",factor:12,dimension:"count"},
    pinch:{unit:"pinch",factor:1,dimension:"pinch"},pinches:{unit:"pinch",factor:1,dimension:"pinch"}
  };
  const AISLE_KEYWORDS=[
    {id:"frozen",pattern:/\b(?:puff pastry|shortcrust pastry|frozen|ice cream|ice loll(?:y|ie)|oven chips|(?<!tortilla |chocolate )chips|yorkshire pud(?:ding)?|roasters?|gateaux?|gyoza|spring roll|fish finger|hash brown)(?:s|es)?\b/i},
    {id:"pets",pattern:/\b(?:cat food|dog food|cat litter|dog treat|cat treat|pet food)(?:s|es)?\b/i},
    {id:"baby",pattern:/\b(?:napp(?:y|ie)|baby wipe|baby food|baby milk|baby formula|formula milk|infant (?:milk|formula)|follow[- ]on milk|growing[- ]up milk|cow\s*(?:&|and)\s*gate|aptamil|sma (?:first|follow|growing)|hipp (?:organic )?(?:first|follow|growing))(?:s|es)?\b/i},
    {id:"house",pattern:/\b(?:sellotape|sticky tape|parcel tape|masking tape|duct tape|firelighter|kindling|charcoal|briquette|matches|lighter|tealight|candle|light ?bulb|paper towel|scourer|disinfectant|descaler|air freshener|superglue|clothes peg|coat hanger|rubber glove|washing up|washing liquid|washing powder|laundry|fabric conditioner|cleaner|cleaning|tin foil|aluminium foil|aluminum foil|foil|cling film|toilet roll|toilet paper|kitchen roll|kitchen towel|tissue|bin bag|bin liner|dishwasher|detergent|bleach|washing[- ]up sponges?|kitchen sponges?|scouring sponges?|bath sponges?|cleaning sponges?|fairy(?: liquid)?|andrex|tea towels?|batter(?:y|ies)|mop|broom|dustpan)(?:s|es)?\b/i},
    {id:"health",pattern:/\b(?:shampoo|conditioner|shower gel|soap|deodorant|toothpaste|toothbrush|razor|paracetamol|ibuprofen|calpol|antihistamine|plaster|tampon|sanitary|moisturiser|sun cream|suncream|sunscreen)(?:s|es)?\b/i},
    {id:"alcohol",pattern:/\b(?:sherry|brandy|beer|lager|cider|wine|prosecco|champagne|vodka|gin|rum|whisk(?:e)?y|spirit)(?:s|es)?\b/i},
    {id:"hotdrinks",pattern:/\b(?:tea(?!-)|tea bags?|coffee|hot chocolate|cereal|porridge|oats|oat bran|muesli|granola|weetabix|cornflakes)(?:s|es)?\b/i},
    {id:"drinks",pattern:/\b(?:(?:orange|apple|pineapple|cranberry|tomato|fruit|grape|mango|carrot|tropical|vegetable|pressed|smooth|cloudy|multivitamin)\s+juices?|(?<!\b(?:lemon|lime)\s)juices?(?!\s+of\b)|(?:sparkling|mineral|still|bottled|spring|coconut|tonic|soda|flavou?red|drinking)\s+waters?|waters?(?!\s+chestnuts?)|cola|coca[- ]cola|coke|pepsi|lemonade|squash drinks?|(?:(?:orange|blackcurrant|apple|lemon|lime|fruit|peach|mango|tropical|summer fruits|sugar[- ]free|no[- ]added[- ]sugar|high[- ]juice)\s+)?squash|fizzy drinks?|energy drinks?|smoothies?|tonic|cream soda)(?:s|es)?\b/i},
    {id:"treats",pattern:/\b(?:crisp|tortilla chip|chocolate|sweets|biscuit|cookie|cracker|popcorn|nut|snack|quality street|celebrations|poppadom crisp|prawn cracker|digestives?|jelly beans?|rich tea|cadbury dairy milk|dairy milk)(?:s|es)?\b/i},
    {id:"chilled",pattern:/\b(?:pizza|ready meal|coleslaw|hummus|houmous|dip|guacamole|sour cream|soured cream|quiche|cheesecake|trifle|dessert|cooked ham|sandwich|tofu|tzatziki|filo pastry|salami|pepperoni|paneer)(?:s|es)?\b/i},
    {id:"breakfast",pattern:/\b(?:peanut butter|jam|marmalade|marmite|honey|spread|flour|sugar|baking|yeast|icing|egg|egg white|egg yolk|suet|vegetable suet|cream of tartar)(?:s|es)?\b/i},
    {id:"cupboard",pattern:/\b(?:(?:tin|tins|can|cans)\s+(?:of\s+)?(?:[\w-]+\s+){0,2}(?:bean|beans|tomato(?:es)?|sweetcorn|corn|peas?|soup|tuna|salmon|mack(?:e|a)rel|sardines?|chickpeas?|lentils?|fruit|peaches?|pears?|pineapple|carrots?|potatoes?|spaghetti|pasta)|(?:baked|kidney|black|butter|cannellini|haricot|borlotti|pinto|refried|heinz)\s+beans?|cardamom|cardomom|cloves?(?= |$)|peanut|sweetcorn|coconut|hot ?sauce|bicarbonate|dried apricot|cocoa|star anise|marjoram|dulce de leche|cornflour|corn starch|cornstarch|vanilla|cinnamon|nutmeg|turmeric|oregano|thyme|basil|rosemary|bay lea(?:f|ves)|chilli flake|pepper flake|cayenne|garam masala|allspice|saffron|five spice|sesame seed|syrup|treacle|wine vinegar|cider vinegar|balsamic vinegar|rice wine|stock cube|bouillon|puree|paste|breadcrumb|couscous|macaroni|lasagne sheet|tagliatelle|fettuccine|linguine|raisin|sultana|almond|cashew|walnut|pecan|pistachio|desiccated coconut|fajita kit|fajita seasoning|taco kit|dumpling mix|chilli powder|gravy|stuffing|sauce|passata|soup|stock|tinned|canned|chopped tomato|tomato pur[eé]e|chickpea|lentil|pasta|spaghetti|penne|rice|noodle|oil|vinegar|ketchup|mayonnaise|mustard|chutney|pesto|salsa|spice|salt|black pepper|white pepper|curry powder|paprika|cumin|coconut milk|olive|poppadom|tuna(?!\s+steaks?)|tuna chunks|quinoa|gnocchi|water chestnuts?|mixed herbs?|dried herbs?|dried mint|dried sage|lime pickle|sun[- ]dried tomatoes|lemon juice|lime juice|sweet\s*(?:&|and)\s*sour)(?:s|es)?\b/i},
    {id:"bakery",pattern:/\b(?:bread|roll|bagel|naan|pitta|wrap|tortilla|croissant|crumpet|muffin|scone|bun|baguette|cake|doughnut|sourdough|warburtons|tea cakes?|teacakes?|sponge cakes?|jam sponges?)(?:s|es)?\b/i},
    {id:"meat",pattern:/\b(?:duck|veal|venison|chorizo|pancetta|prosciutto|brisket|oxtail|mussel|clam|squid|scallop|crab|lobster|mackerel|sardine|sea bass|seafood|meat|chicken|turkey|fish|salmon|cod|haddock|tuna steak|beef|pork|lamb|sausage|bacon|ham|gammon|mince|steak|prawn|shrimp|pigs in blankets)(?:s|es)?\b/i},
    {id:"dairy",pattern:/\b(?:creme fraiche|crème fraîche|mascarpone|ricotta|feta|pecorino|parmigiano|halloumi|brie|camembert|gruyere|gruyère|ghee|lard|custard|buttermilk|(?:oat|almond|rice|soya|soy|cashew|hazelnut)\s+milk|(?<!dairy\s)milk|cheese|cheddar|mozzarella|parmesan|yoghurt|yogurt|butter|(?:double|single|whipping|whipped|soured|sour|clotted|pouring|extra[- ]thick|aerosol|fresh)\s+cream|(?<!sun\s)(?<!ice\s)cream|margarine)(?:s|es)?\b/i},
    {id:"fruit",pattern:/\b(?:satsuma|clementine|mandarin|tangerine|easy peeler|grapefruit|nectarine|apricot|kiwi|melon|watermelon|cantaloupe|honeydew|pomegranate|passion ?fruit|fig|rhubarb|cherr(?:y|ies)|butternut squash|turnip|tenderstem|watercress|okra|plantain|yam|cilantro|scotch bonnet|challot|fennel|jalapeno|blackberr(?:y|ies)|rocket|shallot|scallion|spring onion|celery|parsnip|aubergine|zucchini|eggplant|squash|pumpkin|asparagus|cauliflower|kale|mint|dill|chive|chill?i|peach|pear|mango|pineapple|plum|raspberr(?:y|ies)|blueberr(?:y|ies)|beetroot|radish|bean ?sprout|fruit|mixed vegetables?|vegetables?|veg|potato(?:es)?|carrot|onion|apple|banana|tomato(?:es)?|salad|fresh herbs?|herbs?|lime|lemon|orange|grape|berr(?:y|ies)|strawberr(?:y|ies)|avocado|cucumber|lettuce|(?:red|green|yellow|orange|mixed|bell|romano|sweet|pointed)\s+peppers?|peppers?|mushroom|garlic|ginger|broccoli|sprout|swede|cabbage|spinach|leek|courgette|green beans?|runner beans?|french beans?|broad beans?|fine beans?|beans?|pea|corn|pak choi|parsley|coriander|sage|garlic cloves?)(?:s|es)?\b/i}
  ];
  const SPECIFIC_AISLE_RULES=[
    {id:"meat",pattern:/\btuna\s+steaks?\b/i},
    {id:"treats",pattern:/\b(?:cadbury\s+)?dairy\s+milk\b|\bjelly\s+beans?\b|\brich\s+tea(?:\s+biscuits?)?\b|\bdigestives?\b/i},
    {id:"health",pattern:/\b(?:sun\s*cream|suncream|sunscreen)\b/i},
    {id:"house",pattern:/\b(?:tea\s+towels?|fairy(?:\s+liquid)?|andrex)\b|^\s*sponges?\s*$/i},
    {id:"bakery",pattern:/\b(?:sponge\s+cakes?|jam\s+sponges?|victoria\s+sponges?(?:\s+cakes?)?|tea\s*cakes?|sourdough(?:\s+bread)?|warburtons)\b/i},
    {id:"dairy",pattern:/\bpetits?\s+filous?\b|\bfromage\s+frais\b|\b(?:oat|almond|rice|soya|soy|cashew|hazelnut)\s+milks?\b|\b(?:vanilla|coconut)\s+yoghurts?\b|\b(?:vanilla|coconut)\s+yogurts?\b|\bpaneer\b/i},
    {id:"chilled",pattern:/\b(?:soured\s+cream|tofu|tzatziki|filo\s+pastry|fresh\s+gnocchi|salami|pepperoni)\b/i},
    {id:"cupboard",pattern:/\b(?:wine|cider|balsamic)\s+vinegar\b|\bsweet\s*(?:&|and)\s*sour(?:\s+sauce)?\b|\b(?:tinned\s+)?tuna(?:\s+chunks?)?\b(?!\s+steaks?)|\b(?:heinz\s+)?baked\s+beans?\b|\bheinz\s+beans?\b|\bsun[- ]dried\s+tomatoes\b|\bmixed\s+herbs?\b|\bdried\s+(?:mint|herbs?|sage)\b|\blime\s+pickle\b|\bwater\s+chestnuts?\b|\b(?:lemon|lime)\s+juice\b|\bquinoa\b|\bfajita\s+seasoning\b|\bgnocchi\b/i},
    {id:"fruit",pattern:/\bgarlic\s+cloves?\b|\b(?:fresh\s+)?sage\b|\bjuice\s+of\s+(?:a\s+|1\s+)?(?:lemon|lime)s?\b/i},
    {id:"breakfast",pattern:/\b(?:vegetable\s+)?suet\b|\bcream\s+of\s+tartar\b/i},
    {id:"drinks",pattern:/\bcream\s+soda\b/i},
    {id:"frozen",pattern:/\b(?:frozen|ice cream|ice loll(?:y|ie)|sorbet|gelato|oven chips|french fries|sweet potato fries|curly fries|skin[- ]on fries|oven fries|waffle fries|loaded fries|crinkle[- ]cut(?!\s+crisps?)(?:\s+(?:chips?|fries|wedges|potatoes?))?|(?:potato|sweet\s+potato|spicy|seasoned|garlic|bbq|oven|frozen|crispy|loaded|mccain|homestyle|cajun|herby|roast)\s+wedges|potato waffles?|potato smiles?|smiley faces?|potato croquettes?|croquettes?|onion rings?|yorkshire pud(?:ding)?|fish finger|fish ?cakes?|scampi|prawn toast|chicken nuggets?|chicken dippers?|chicken goujons?|chicken kiev|spring rolls?|samosas?|gyoza|mozzarella sticks?|garlic dough balls?|hash brown)(?:s|es)?\b|^\s*wedges\s*$/i},
    {id:"house",pattern:/\b(?:baking\s+(?:paper|parchment|sheet|tray|tin|mat|bean)|parchment\s+paper|greaseproof\s+paper)(?:s|es)?\b/i},
    {id:"treats",pattern:/\b(?:chocolate|easter|creme|mini|kinder|cadbury)\s+eggs?\b|\b(?:banana|plantain|veggie|vegetable|pita|pitta|bagel|kale|kettle|tortilla|corn)\s+chips?\b|\bapple\s+crisps?\b/i},
    {id:"chilled",pattern:/\b(?:chilli\s+con\s+carne|chili\s+con\s+carne|scotch\s+eggs?|potato\s+salad|apple\s+crumble|rhubarb\s+crumble|berry\s+crumble|peach\s+crumble|fruit\s+crumble|egg\s+(?:mayo|mayonnaise|cress)\s+(?:sandwich|sub|baguette|roll|wrap)s?)\b/i},
    {id:"cupboard",pattern:/\b(?:egg\s+noodles?|dried\s+egg\s+noodles?|egg\s+pasta|egg\s+fried\s+rice|sweet\s+potato\s+glass\s+noodles?|oil\s+for\s+(?:frying\s+eggs?|baking(?:\s+\w+)?)|tuna\s+in\s+(?:spring\s+)?water|sweet\s+(?:paprika|chilli|chili|soy|and\s+sour|corn)(?:\s+(?:sauce|glaze|mayonnaise|mayo))?|honey\s+mustard|honey\s+bbq|dried\s+(?:mango|apricots?|cranberr(?:y|ies)|cherr(?:y|ies)|figs?|dates?|prunes?|raisins?|sultanas?|currants?|blueberr(?:y|ies)|strawberr(?:y|ies)|apples?|bananas?|pineapple|papaya|mixed\s+fruit|fruit|berr(?:y|ies)))\b/i},
    {id:"bakery",pattern:/\b(?:(?:wheat\s+|plain\s+|white\s+)?flour\s+tortillas?|jam\s+doughnuts?|jam\s+donuts?|sausage\s+rolls?|egg\s+custard(?:\s+tarts?)?|carrot\s+cakes?|banana\s+bread|apple\s+pies?|cherry\s+pies?|rhubarb\s+pies?|blueberry\s+pies?|mince\s+pies?|lemon\s+drizzle(?:\s+cake)?|lemon\s+cakes?|chocolate\s+cakes?|victoria\s+sponge|fruit\s+cakes?)\b/i},
    {id:"meat",pattern:/\b(?:honey\s+(?:roast\s+)?(?:ham|gammon|bacon|sausages?)|meatballs?)\b/i},
    {id:"dairy",pattern:/\b(?:baking\s+(?:camembert|brie|cheese)|cheese\s+spread|cream\s+cheese|garlic\s+butter|herb\s+butter)\b/i},
    {id:"breakfast",pattern:/\b(?:eggs?|egg\s+whites?|egg\s+yolks?|chocolate\s+chips?|lemon\s+curd|lime\s+curd|orange\s+curd|nutella|(?:chocolate|hazelnut)(?:\s+hazelnut)?\s+spread|cake\s+mix|brownie\s+mix|pancake\s+mix|muffin\s+mix|scone\s+mix|pastry\s+mix|baking\s+powder|baking\s+soda)\b/i},
    {id:"cupboard",pattern:/\b(?:scoby|kombucha\s+scoby|pickles?|gherkins?)\b/i},
    {id:"fruit",pattern:/\b(?:baking\s+potato(?:es)?|sweet\s+potato(?:es)?|sweet\s+pototo(?:es)?|sweet\s+peppers?|sweet\s+onions?|sugar\s+snap\s+peas?|butternut\s+squash|acorn\s+squash|kabocha\s+squash|delicata\s+squash|summer\s+squash|spaghetti\s+squash|crisp\s+(?:iceberg\s+)?lettuce)\b/i}
  ];
  const AUTHORITATIVE_CATEGORIES=[
    {id:"frozen",terms:["frozen","deep-frozen","ice-creams","sorbets","gelatos"]},
    {id:"pets",terms:["pet-food","cat-food","dog-food"]},
    {id:"baby",terms:["baby-food","infant-formula","baby-milk","nappies","diapers"]},
    {id:"house",terms:["household","cleaning-products","laundry","detergents","toilet-paper","paper-towels","firelighters"]},
    {id:"health",terms:["personal-care","hygiene","beauty","oral-hygiene","shampoos","deodorants"]},
    {id:"alcohol",terms:["alcoholic-beverages","beers","wines","spirits","ciders"]},
    {id:"cupboard",terms:["canned-foods","canned-veg","canned-fruit","canned-fish","canned-tuna","canned-meat","canned-soup","canned-bean","canned-legume","canned-tomato","canned-meal","canned-salmon","canned-mackerel","canned-sardine","tinned"]},
    {id:"breakfast",terms:["eggs","jams","marmalades","honeys","flours","sugars","baking-aids","baking-powders","yeasts"]},
    {id:"hotdrinks",terms:["breakfast-cereals","mueslis","granolas","porridges","teas","coffees","hot-beverages"]},
    {id:"treats",terms:["crisps","potato-chips","confectioner","candies","chocolates","chocolate-bars","biscuits","cookies","popcorn"]},
    {id:"drinks",terms:["sodas","energy-drinks","fruit-juices","soft-drinks","carbonated-drinks","sparkling-waters","mineral-waters","spring-waters","squash","cordials"]}
  ];
  const AISLE_CATEGORIES=[
    {id:"frozen",terms:["frozen","deep-frozen","ice-creams","sorbets","gelatos"]},
    {id:"pets",terms:["pet-food"]},
    {id:"baby",terms:["baby"]},
    {id:"house",terms:["household","cleaning","laundry","stationery","firelighters"]},
    {id:"health",terms:["personal-care","hygiene","beauty"]},
    {id:"alcohol",terms:["alcoholic-beverages","beers","wines","spirits","ciders"]},
    {id:"hotdrinks",terms:["breakfast-cereals","cereals","mueslis","granolas","porridges","teas","coffees","hot-beverages"]},
    {id:"drinks",terms:["beverages","drinks","juices","waters","sodas","energy-drinks","soft-drinks","squash","cordials"]},
    {id:"treats",terms:["snacks","chocolate","confectioner","biscuits","cookies","crisps","potato-chips","candy","popcorn"]},
    {id:"chilled",terms:["meals","pizzas","dips","desserts","sandwiches"]},
    {id:"breakfast",terms:["eggs","jams","marmalades","honeys","spreads","flours","sugars","baking"]},
    {id:"bakery",terms:["breads","cakes","pastries"]},
    {id:"meat",terms:["meats","seafood","fish","poultry","sausages","charcuterie"]},
    {id:"dairy",terms:["dairy","dairies","milks","cheeses","yogurts","butters","cream"]},
    {id:"fruit",terms:["fresh-fruits","fresh-vegetables","fruits","vegetables"]},
    {id:"cupboard",terms:["pasta","rice","canned-foods","canned-veg","canned-fruit","canned-fish","canned-tuna","canned-meat","canned-soup","canned-bean","canned-legume","canned-tomato","tinned","sauces","condiments","groceries"]}
  ];

  function normalizeName(value){
    let name=String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/&/g," and ").replace(/[^a-z0-9\s-]/g," ").replace(/\s+/g," ").trim();
    // Keep shop-bought tomato products distinct from fresh tomatoes.
    name=name
      .replace(/\b(?:tinned|canned)\s+chopped\s+tomatoes?\b/g," tinnedchoppedtomato ")
      .replace(/\bchopped\s+tomatoes?\b/g," choppedtomato ")
      .replace(/\b(?:tinned|canned)\s+tomatoes?\b/g," tinnedtomato ")
      .replace(/\s+/g," ").trim();
    name=name.replace(/\b(large|medium|small|fresh|chopped|diced|minced|sliced)\b/g," ").replace(/\s+/g," ").trim();
    name=name.replace(/\b(eggs|ribs|figs|buns|jars|tins|cans|bags)\b/g,w=>w.slice(0,-1));
    name=name.replace(/\b[a-z]{4,}s\b/g,word=>{
      if(word.endsWith("ies"))return word.slice(0,-3)+"y";
      if(word.endsWith("oes"))return word.slice(0,-2);
      if(/(ss|us|is)$/.test(word))return word;
      return word.slice(0,-1)
    });
    name=name
      .replace(/\btinnedchoppedtomato\b/g,"tinned chopped tomato")
      .replace(/\bchoppedtomato\b/g,"chopped tomato")
      .replace(/\btinnedtomato\b/g,"tinned tomato");
    return name
  }
  function normalizeUnit(value){
    const key=String(value||"each").toLowerCase().replace(/\./g,"").trim();
    return UNIT_ALIASES[key]||{unit:key||"each",factor:1,dimension:key?`other:${key}`:"count"}
  }
  const UNIT_STEP_CONFIG={
    g:{step:50,defaultQty:100,decimals:0,dimension:"mass",label:"g"},
    kg:{step:0.5,defaultQty:1,decimals:1,dimension:"mass",label:"kg"},
    ml:{step:50,defaultQty:250,decimals:0,dimension:"volume",label:"ml"},
    l:{step:0.5,defaultQty:1,decimals:1,dimension:"volume",label:"litres"},
    each:{step:1,defaultQty:1,decimals:0,dimension:"count",label:"each"},
    pack:{step:1,defaultQty:1,decimals:0,dimension:"pack",label:"pack"},
    tin:{step:1,defaultQty:1,decimals:0,dimension:"tin",label:"tin"},
    bottle:{step:1,defaultQty:1,decimals:0,dimension:"bottle",label:"bottle"},
    bag:{step:1,defaultQty:1,decimals:0,dimension:"bag",label:"bag"},
    box:{step:1,defaultQty:1,decimals:0,dimension:"box",label:"box"},
    jar:{step:1,defaultQty:1,decimals:0,dimension:"jar",label:"jar"},
    carton:{step:1,defaultQty:1,decimals:0,dimension:"carton",label:"carton"},
    pint:{step:1,defaultQty:1,decimals:0,dimension:"pint",label:"pint"},
    loaf:{step:1,defaultQty:1,decimals:0,dimension:"loaf",label:"loaf"},
    bunch:{step:1,defaultQty:1,decimals:0,dimension:"bunch",label:"bunch"},
    roll:{step:1,defaultQty:1,decimals:0,dimension:"roll",label:"roll"},
    tub:{step:1,defaultQty:1,decimals:0,dimension:"tub",label:"tub"},
    tray:{step:1,defaultQty:1,decimals:0,dimension:"tray",label:"tray"},
    punnet:{step:1,defaultQty:1,decimals:0,dimension:"punnet",label:"punnet"}
  };
  function roundQty(value,decimals=3){
    const factor=Math.pow(10,decimals);
    return Math.round((Number(value)||0)*factor)/factor
  }
  function getUnitStepConfig(rawUnit){
    const key=String(rawUnit||"each").toLowerCase().replace(/\./g,"").trim();
    if(UNIT_STEP_CONFIG[key])return{unit:key,...UNIT_STEP_CONFIG[key]};
    const norm=normalizeUnit(key);
    if(UNIT_STEP_CONFIG[norm.unit])return{unit:norm.unit,...UNIT_STEP_CONFIG[norm.unit]};
    return{unit:norm.unit||"each",step:1,defaultQty:1,decimals:0,dimension:norm.dimension||"count",label:norm.unit||"each"}
  }
  function stepItemQty(qty,rawUnit,direction){
    const cfg=getUnitStepConfig(rawUnit);
    const current=Number(qty);
    const safeCurrent=Number.isFinite(current)&&current>0?current:0;
    const dir=direction<0?-1:1;
    const next=roundQty(safeCurrent+dir*cfg.step,3);
    if(next<=0)return 0;
    return Math.min(99999,next)
  }
  function convertQtyForUnitChange(qty,fromRawUnit,toRawUnit){
    const fromKey=String(fromRawUnit||"each").toLowerCase().replace(/\./g,"").trim();
    const toKey=String(toRawUnit||"each").toLowerCase().replace(/\./g,"").trim();
    const fromCfg=getUnitStepConfig(fromKey);
    const toCfg=getUnitStepConfig(toKey);
    const current=Number(qty);
    if(!Number.isFinite(current)||current<=0)return toCfg.defaultQty;
    if(fromCfg.unit===toCfg.unit)return roundQty(current,3);
    if(fromCfg.unit==="g"&&toCfg.unit==="kg")return Math.max(0.05,roundQty(current/1000,3));
    if(fromCfg.unit==="kg"&&toCfg.unit==="g")return Math.max(1,Math.round(current*1000));
    if(fromCfg.unit==="ml"&&toCfg.unit==="l")return Math.max(0.05,roundQty(current/1000,3));
    if(fromCfg.unit==="l"&&toCfg.unit==="ml")return Math.max(1,Math.round(current*1000));
    const isMeasure=d=>d==="mass"||d==="volume";
    if(!isMeasure(fromCfg.dimension)&&!isMeasure(toCfg.dimension)){
      return Math.max(1,Math.round(current))
    }
    return toCfg.defaultQty
  }
  function formatQtyValue(qty){
    const n=roundQty(qty,3);
    if(n<=0)return"0";
    return Number.isInteger(n)?String(n):String(n)
  }
  function toNumber(value){
    if(typeof value==="number")return value;
    const text=String(value||"1").trim().replace("½","0.5").replace("¼","0.25").replace("¾","0.75");
    const mixed=text.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
    if(mixed)return Number(mixed[1])+Number(mixed[2])/Number(mixed[3]);
    const fraction=text.match(/^(\d+)\s*\/\s*(\d+)$/);
    if(fraction)return Number(fraction[1])/Number(fraction[2]);
    return Number(text)
  }
  const RANGE_QTY="(?:\\d+\\s+\\d+\\s*\\/\\s*\\d+|\\d+\\s*\\/\\s*\\d+|\\d+(?:[.,]\\d+)?)";
  const RANGE_UNIT="(?:kg|g|mg|ml|cl|l|tbsp|tbs|tsp|litres?|liters?)";
  function collapseLeadingRange(value){
    const rx=new RegExp(`^(\\s*)(${RANGE_QTY})(\\s*${RANGE_UNIT})?\\s*[-–—]\\s*${RANGE_QTY}(\\s*${RANGE_UNIT})?\\b`,"i");
    return String(value||"").replace(rx,(_,lead,qty,unit1,unit2)=>`${lead}${qty}${unit1||unit2||""}`);
  }
  function parseIngredient(text,measure=""){
    const combined=collapseLeadingRange([measure,text].filter(Boolean).join(" ").trim());
    const source=combined.replace(/½/g,"0.5").replace(/¼/g,"0.25").replace(/¾/g,"0.75");
    const trailingMatch=!measure?source.match(/^(.+?)\s*(?:x|×)\s*(\d+(?:[.,]\d+)?)\s*$/i):null;
    // Ranges such as 15–20 or 8-10 must be consumed whole, otherwise the name keeps "–20".
    const match=trailingMatch?null:source.match(/^\s*((?:\d+\s+\d+\s*\/\s*\d+)|(?:\d+\s*\/\s*\d+)|(?:\d+(?:[.,]\d+)?(?:\s*[-–—]\s*\d+(?:[.,]\d+)?)?))\s*(\p{L}+)?\s*(.*?)\s*$/u);
    let qty=1,unit="each",name=source;
    if(trailingMatch){
      name=String(trailingMatch[1]||"").trim();
      qty=toNumber(trailingMatch[2].replace(",","."));
    }else if(match){
      const qtyToken=String(match[1]||"").replace(",", ".");
      const range=qtyToken.match(/^(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)$/);
      qty=toNumber(range?range[1]:qtyToken);
      let candidate=String(match[2]||"").toLowerCase();
      const remainder=String(match[3]||"").trim();
      if(candidate&&!UNIT_ALIASES[candidate]){
        // Keep hyphenated names and comma clauses intact: "8 bone-in thighs", "6 mushrooms, sliced".
        name=remainder.startsWith("-")||remainder.startsWith(",")?`${candidate}${remainder}`:[candidate,remainder].filter(Boolean).join(" ")
      }else{
        if(candidate)unit=candidate;
        name=remainder
      }
    }
    name=name.replace(/^(?:of|a|an)\s+/i,"").replace(/^(?:to taste|as needed)\s+/i,"").replace(/^[x×]\s+/i,"").replace(/\s+,/g,",").replace(/\s{2,}/g," ").trim();
    if(!name)name=source.trim();
    if(!Number.isFinite(qty)||qty<=0)qty=1;
    const normalizedUnit=normalizeUnit(unit);
    return{name,canonicalName:normalizeName(name),qty:qty*normalizedUnit.factor,unit:normalizedUnit.unit,dimension:normalizedUnit.dimension}
  }
  function normalizedEntry(entry){
    const rawUnit=normalizeUnit(entry.unit);
    const parsed=entry.text?parseIngredient(entry.text):{
      name:String(entry.name||"").trim(),
      canonicalName:normalizeName(entry.name),
      qty:Number(entry.qty??entry.quantity??1)*rawUnit.factor,
      unit:rawUnit.unit,
      dimension:rawUnit.dimension
    };
    const unit=normalizeUnit(parsed.unit);
    let qty=Number(parsed.qty);
    if(parsed.dimension!==unit.dimension)qty*=unit.factor;
    if(!Number.isFinite(qty)||qty<=0)qty=1;
    const source=entry.source?{...entry.source}:{type:"manual",label:"Manual add"};
    source.qty=qty;
    source.unit=unit.unit;
    const canon=canonicalizeIngredient({name:parsed.name,qty,unit:unit.unit,prepNote:entry.prepNote});
    return{
      name:parsed.name,
      canonicalName:parsed.canonicalName||normalizeName(parsed.name),
      canonicalId:entry.canonicalId||canon.canonicalId,
      canonicalKey:canon.canonicalKey,
      prepNote:String(entry.prepNote||canon.prepNote||"").trim(),
      allergenProtected:Boolean(canon.allergenProtected),
      allergenUncertain:Boolean(canon.allergenUncertain),
      qty,
      unit:unit.unit,
      dimension:unit.dimension,
      source
    }
  }
  // Keep an item's sources adding up to its quantity (catalogue adds and +/- don't update them)
  function syncSources(item){
    const sources=Array.isArray(item.sources)?item.sources.map(source=>({...source})):[];
    let diff=(Number(item.qty)||1)-sources.reduce((sum,source)=>sum+Number(source.qty||0),0);
    if(diff>0.0005)sources.push({type:"manual",label:"Manual add",qty:diff,unit:item.unit||"each"});
    for(let i=sources.length-1;i>=0&&diff<-0.0005;i--){
      const take=Math.min(Number(sources[i].qty||0),-diff);
      sources[i].qty-=take;diff+=take
    }
    return{...item,sources:sources.filter(source=>source.qty>0)}
  }
  function mergeIngredients(existing=[],additions=[]){
    const merged=existing.map(syncSources);
    for(const entry of additions){
      const parsed=normalizedEntry(entry);
      if(!parsed.name)continue;
      const source=parsed.source;
      let item=merged.find(candidate=>{
        if(candidate.productCode&&entry.productCode&&candidate.productCode===entry.productCode)return true;
        const sameDim=normalizeUnit(candidate.unit).dimension===parsed.dimension;
        if(!sameDim)return false;
        if(normalizeName(candidate.name)===parsed.canonicalName)return true;
        if(parsed.canonicalId&&!parsed.allergenProtected&&!parsed.allergenUncertain){
          const candCanon=candidate.canonicalId?{canonicalId:candidate.canonicalId,allergenProtected:candidate.allergenProtected,allergenUncertain:candidate.allergenUncertain}:canonicalizeIngredient(candidate);
          if(candCanon.canonicalId&&candCanon.canonicalId===parsed.canonicalId&&!candCanon.allergenProtected&&!candCanon.allergenUncertain)return true;
        }
        return false;
      });
      if(!item){
        item={name:parsed.name,canonicalName:parsed.canonicalName,canonicalId:parsed.canonicalId,qty:0,unit:parsed.unit,sources:[]};
        if(parsed.prepNote)item.prepNote=parsed.prepNote;
        if(parsed.allergenProtected)item.allergenProtected=true;
        if(parsed.allergenUncertain)item.allergenUncertain=true;
        if(entry.aisleId)item.aisleId=entry.aisleId;
        if(entry.productCode)item.productCode=entry.productCode;
        if(entry.sourceSupermarket)item.sourceSupermarket=entry.sourceSupermarket;
        if(entry.note)item.note=String(entry.note).trim();
        merged.push(item)
      }
      if(entry.note){
        const incomingNote=String(entry.note).trim();
        if(!item.note)item.note=incomingNote;
        else if(!item.note.includes(incomingNote))item.note=`${item.note} · ${incomingNote}`;
      }
      item.sources.push(source);
      const total=item.sources.reduce((sum,current)=>sum+Number(current.qty||0),0);
      item.qty=Math.round(total*1000)/1000;
      item.unit=parsed.unit;
      item.canonicalName=parsed.canonicalName;
      if(parsed.canonicalId)item.canonicalId=parsed.canonicalId;
      if(parsed.prepNote&&!item.prepNote)item.prepNote=parsed.prepNote;
      if(entry.productCode)item.productCode=entry.productCode
    }
    return merged
  }
  function removeMealSources(items,mealId){
    return items.map(syncSources).flatMap(item=>{
      const sources=item.sources.filter(source=>!(source.type==="meal"&&source.mealId===mealId));
      if(!sources.length)return [];
      const merged=mergeIngredients([],sources.map(source=>({name:item.name,qty:source.qty,unit:source.unit,source})));
      const refreshed=merged[0];
      return [{...item,qty:refreshed.qty,unit:refreshed.unit,sources}]
    })
  }
  function getRecipeSources(item,listMeals=[]){
    if(!item)return[];
    const meals=Array.isArray(listMeals)?listMeals:[];
    const seen=new Set();
    const out=[];
    const rawSources=Array.isArray(item.sources)?item.sources:[];
    for(const src of rawSources){
      if(!src||src.type!=="meal")continue;
      if(src.qty!==undefined&&!(Number(src.qty)>0))continue;
      const rawName=String(src.mealName||src.label||"").trim();
      const matched=meals.find(m=>
        (src.mealId&&m.id===src.mealId)||
        (src.recipeId&&m.recipeId===src.recipeId)||
        (rawName&&normalizeName(m.name)===normalizeName(rawName))
      );
      const name=rawName||String(matched?.name||"").trim();
      if(!name)continue;
      const recipeId=src.recipeId||matched?.recipeId||"";
      const key=recipeId||src.mealId||normalizeName(name);
      if(seen.has(key))continue;
      seen.add(key);
      out.push({mealId:src.mealId||matched?.id||"",recipeId,name});
    }
    if(out.length)return out;
    const canInferFromMeals=meals.length>0&&(
      rawSources.length===0||
      rawSources.every(s=>!s||s.type==="legacy"||String(s.id||"").startsWith("legacy:"))
    );
    if(!canInferFromMeals)return out;
    const itemNorm=normalizeName(item.name);
    if(!itemNorm)return out;
    for(const m of meals){
      if(!m||!Array.isArray(m.ingredients))continue;
      const matchesMeal=m.ingredients.some(ing=>{
        const parsed=shoppingIngredient(ing);
        return normalizeName(parsed.name)===itemNorm;
      });
      if(!matchesMeal)continue;
      const name=String(m.name||"").trim();
      if(!name)continue;
      const recipeId=m.recipeId||m.id||"";
      const key=recipeId||m.id||normalizeName(name);
      if(seen.has(key))continue;
      seen.add(key);
      out.push({mealId:m.id||"",recipeId,name});
    }
    return out;
  }
  // Turn a recipe line ("2 tbs chopped parsley") into something you can buy
  const FRACTION_MAP={"\u00bc":"0.25","\u00bd":"0.5","\u00be":"0.75","\u2150":"0.14","\u2151":"0.11","\u2152":"0.1","\u2153":"0.33","\u2154":"0.67","\u2155":"0.2","\u2156":"0.4","\u2157":"0.6","\u2158":"0.8","\u2159":"0.17","\u215a":"0.83","\u215b":"0.125","\u215c":"0.375","\u215d":"0.625","\u215e":"0.875"};
  function replaceUnicodeFractions(str){
    return String(str||"").replace(/(\d+)\s*([\u00bc-\u00be\u2150-\u215e])/g,(_,whole,frac)=>{
      const dec=Number(FRACTION_MAP[frac]||0);
      return String(Math.round((Number(whole)+dec)*1000)/1000);
    }).replace(/([\u00bc-\u00be\u2150-\u215e])/g,(_,frac)=>FRACTION_MAP[frac]||"0.5");
  }
  const MEASURE=/^(?:tbsp?|tbs|tblsp|tablespoons?|tsp|teaspoons?|cups?|pinch(?:es)?|handful|dash|splash|drizzle|sprigs?|cloves?|bunch|cans?|tins?|packets?|pack|jars?|pots?|slices?|pieces?|parts?|knob|sticks?|leaves|lbs?|pounds?|oz|ounces?|pints?|quarts?|litres?|g|kg|ml|l)\b\.?\s*/i;
  const PREP=/^(?:finely|roughly|thinly|freshly\s+drawn|drawn|freshly|chopped|sliced|diced|minced|crushed|grated|beaten|peeled|shredded|large|medium|small|heaped|level|juice of|zest of|a |of |to serve|for frying|the )\s*/i;
  function extractPrepNoteFromRaw(rawText,cleanName){
    const s=String(rawText||"").trim();
    const notes=[];
    const parens=s.match(/\(([^)]+)\)/g);
    if(parens){
      parens.forEach(p=>{
        const inner=p.slice(1,-1).trim();
        if(inner&&!/^check|^about\s/i.test(inner))notes.push(inner);
      });
    }
    const noParen=s.replace(/\([^)]*\)/g,"").trim();
    if(!/\b(?:bone-in|skin-on|skin-off|boneless|skinless)\b/i.test(noParen)){
      const commaIdx=noParen.indexOf(",");
      if(commaIdx>=0){
        const after=noParen.slice(commaIdx+1).trim();
        if(after&&(!cleanName||after.toLowerCase()!==cleanName.toLowerCase()))notes.push(after);
      }
    }
    return notes.join(", ").replace(/\s+/g," ").trim();
  }
  function shoppingIngredient(item){
    const rawInput=String(item?.display||item?.name||"").trim();
    let text=collapseLeadingRange(replaceUnicodeFractions(rawInput)).replace(/\([^)]*\)/g,"").trim();
    const amount=text.match(/^([\d.,\/–— -]*\d)\s*/);
    if(amount)text=text.slice(amount[0].length);
    // "2 x 400g tins beans" and "1 x 300–350g pot sauce" should shop as the food, not keep the weight prefix.
    const multipack=text.match(/^[x×]\s*(?:\d+(?:[.,]\d+)?(?:\s*[-–—]\s*\d+(?:[.,]\d+)?)?\s*(?:kg|g|ml|l)\s*)?(?:tins?|cans?|tubs?|pots?|packs?|packets?|jars?|sheets?|bags?)?\s*/i);
    if(multipack)text=text.slice(multipack[0].length).trim();
    const weight=!multipack&&amount&&text.match(/^(kg|g|ml|l)\b/i);
    let innerAmount=null;
    let before;
    do{
      before=text;
      // Preserve whole spices like "Cloves, to decorate" instead of treating "Cloves" as a garlic unit.
      if(!/^(?:cloves?|sticks?|leaves?)(?:\s*,|\s+to\s+(?:decorate|garnish|serve)\b|\s+optional|\s*$)/i.test(text)){
        text=text.replace(MEASURE,"");
      }
      if(!/^chopped tomato/i.test(text))text=text.replace(PREP,"");
      if(!amount&&!innerAmount){
        const lead=text.match(/^([\d.,\/]+)\s+/);
        if(lead){innerAmount=lead;text=text.slice(lead[0].length);}
      }else if(/^[\d.,\/]+\s+/.test(text)&&/^(?:lemon|lime|orange|clove|garlic|onion|chilli|pepper|tomato|egg|apple|banana|potato|carrot|sprig|slice)/i.test(text.replace(/^[\d.,\/]+\s+/,""))){
        innerAmount=innerAmount||text.match(/^([\d.,\/]+)\s+/);
        text=text.replace(/^[\d.,\/]+\s+/,"");
      }
    }while(text!==before);
    text=text.replace(/\b(bone)\s*-\s*(in)\b/gi,"$1-$2").replace(/\b(skin)\s*-\s*(on|off)\b/gi,"$1-$2");
    text=text.replace(/\b((?:bone-in|boneless|skin-on|skin-off|skinless)(?:\s*,\s*(?:bone-in|boneless|skin-on|skin-off|skinless))*)\s*,\s*/gi,"$1 ");
    text=text.replace(/\b(cooked|chilled|cold|cooled|drained|rinsed|roasted|grilled|steamed)\s*,\s+(?=[a-z])/gi,"$1 ");
    text=text.replace(/,.*$/,"").replace(/\s+(?:to taste|to serve|to decorate|to garnish|for frying|chopped|sliced|diced)$/i,"").trim();
    text=text.replace(/^\d+(?:\.\d+)?\s+/,"").trim();
    const name=text||String(item?.name||"").replace(/^\d+(?:\.\d+)?\s+/,"").trim();
    const prepNote=item?.prepNote||extractPrepNoteFromRaw(rawInput,name);
    const rawDisp=replaceUnicodeFractions(String(item?.display||""));
    const spoon=/\d\s*(?:tbsp?|tbs|tblsp|tablespoon|tsp|teaspoon|cup|pinch|sprig|clove|slice)s?\b/i.test(rawDisp);
    if(weight){const unit=normalizeUnit(weight[1].toLowerCase());return{name,qty:(Number(item?.qty)||1)*(item?.unit===unit.unit?1:unit.factor),unit:unit.unit,prepNote}}
    const countToken=String((amount||innerAmount)?.[1]||"").trim();
    const rangeCount=countToken.match(/^(\d+)\s*[-–—]\s*\d+/);
    const count=Number(rangeCount?rangeCount[1]:countToken);
    return{name,qty:!spoon&&Number.isFinite(count)&&count>0&&count<=24?Math.round(count*100)/100:1,unit:"each",prepNote}
  }
  function isWaterIngredient(value){
    let s=String(typeof value==="string"?value:(value?.name||value?.display||"")).toLowerCase().replace(/\([^)]*\)/g,"").trim();
    if(!s)return false;
    s=s.replace(/^[\d.,\/–— -]*(?:ml|l|litres?|liters?|tbsp?|tsp|cups?|pints?|oz)?\s*/i,"").trim();
    if(!s)return false;
    if(/\b(?:coconut|rose|tonic|sparkling|mineral|soda|orange blossom)\s+water\b/.test(s))return false;
    return /^(?:(?:cold|warm|hot|boiling|chilled|iced|ice|tap|filtered|freshly\s+drawn|drawn|just[- ]boiled|splash of|dash of)\s+)*water\b/.test(s);
  }
  const ALLERGEN_PROTECTED_RE=/\b(?:gluten[- ]free|dairy[- ]free|milk[- ]free|egg[- ]free|nut[- ]free|lactose[- ]free|vegan|meat[- ]free|plant[- ]based|vegetarian|oat\s+milk|oat\s+drink|oat\s+cream|almond\s+milk|soya?\s+(?:milk|cream)|coconut\s+yog(?:hu|u)rt|rice\s+milk|cashew\s+milk|hazelnut\s+milk|tamari|quorn|seitan|tofu|tempeh)\b/i;
  const CANONICAL_ADJ_RE=/\b(?:extra\s+virgin|extra[- ]mature|extra\s+lean|skinless|boneless|skin[- ]on|bone[- ]in|skin[- ]off|free[- ]range|organic|british|uk|reduced[- ]salt|low[- ]salt|low[- ]fat|reduced[- ]fat|unsalted|salted|unsweetened|sweetened|unwaxed|waxed|washed|peeled|deseeded|seeded|pitted|stoned|halved|quartered|trimmed|rinsed|drained|crushed|grated|minced|chopped|diced|sliced|cubed|shredded|melted|beaten|whisked|toasted|roasted|steamed|mashed|cooked|uncooked|cold|chilled|frozen|thawed|defrosted|fresh|freshly|ripe|firm|floury|waxy|white|yellow|brown|golden|coarse|coarsely|fine|finely|roughly|thinly|thickly|large|medium|small|whole|baby|ready[- ]cooked|ready[- ]to[- ]eat|shelf[- ]stable|prepared|tinned|canned|dried)\b/gi;
  const CANONICAL_SYNONYM_PATTERNS=[
    [/^(?:sea|fine|table|kosher|rock|flaky|maldon)\s+salt$/,"salt"],
    [/^salt(?:\s+for\s+cooking)?$/,"salt"],
    [/^(?:(?:cracked|ground|freshly\s+ground|coarse(?:ly)?\s+ground)\s+)?black\s+pepper(?:corns?)?$/,"black pepper"],
    [/^(?:cracked|ground|freshly\s+ground)\s+pepper$/,"black pepper"],
    [/^white\s+pepper$/,"white pepper"],
    [/^salt\s+(?:and|&)\s+(?:black\s+)?pepper$/,"salt and pepper"],
    [/^(?:extra[- ]virgin\s+|virgin\s+|light\s+)?olive\s+oil$/,"olive oil"],
    [/^(?:veg(?:etable)?|sunflower|rapeseed|canola|neutral|cooking|corn)\s+oil$/,"vegetable oil"],
    [/^oil(?:\s+for\s+frying)?$/,"oil"],
    [/^chicken\s+breasts?(?:\s+fillets?)?(?:\s+mini\s+fillets?)?$/,"chicken breast"],
    [/^chicken\s+thighs?(?:\s+fillets?)?$/,"chicken thigh"],
    [/^chicken\s+drumsticks?$/,"chicken drumstick"],
    [/^chicken\s+wings?$/,"chicken wing"],
    [/^(?:whole\s+)?roasting\s+chicken$/,"whole chicken"],
    [/^(?:beef\s+steak\s+mince|ground\s+beef(?:\s+meat)?|minced\s+beef)$/,"beef mince"],
    [/^(?:ground\s+lamb|minced\s+lamb)$/,"lamb mince"],
    [/^(?:ground\s+pork|minced\s+pork)$/,"pork mince"],
    [/^(?:ground\s+turkey|minced\s+turkey)$/,"turkey mince"],
    [/^(?:garlic\s+cloves?|cloves?\s+(?:of\s+)?garlic)$/,"garlic clove"],
    [/^(?:red|spanish)\s+onions?$/,"red onion"],
    [/^(?:white|yellow|brown|bulb|salad)\s+onions?$|^onions?$/,"onion"],
    [/^(?:spring\s+onions?|scallions?|green\s+onions?)$/,"spring onion"],
    [/^(?:baby\s+new\s+|new\s+|jersey\s+royal\s+)potato(?:es)?$/,"new potato"],
    [/^(?:sweet\s+potato(?:es)?)$/,"sweet potato"],
    [/^(?:baking|jacket|maris\s+piper|king\s+edward|desiree|russet|floury|waxy|firm)\s+potato(?:es)?$|^potato(?:es)?$/,"potato"],
    [/^(?:carrots?)$/,"carrot"],
    [/^(?:red\s+|green\s+|yellow\s+|orange\s+|mixed\s+|sweet\s+|bell\s+|romano\s+)?peppers?$|^capsicum$/,"pepper"],
    [/^red\s+bell\s+peppers?$/,"red pepper"],
    [/^(?:tinned|canned)\s+chopped\s+tomato(?:es)?$|^chopped\s+tomato(?:es)?$/,"chopped tomato"],
    [/^(?:tinned|canned)\s+plum\s+tomato(?:es)?$|^plum\s+tomato(?:es)?$/,"plum tomato"],
    [/^cherry\s+tomato(?:es)?$/,"cherry tomato"],
    [/^vine\s+tomato(?:es)?$|^tomato(?:es)?$/,"tomato"],
    [/^tomato\s+(?:pur[eé]e|paste)$/,"tomato puree"],
    [/^(?:courgettes?|zucchini)$/,"courgette"],
    [/^(?:aubergines?|eggplant)$/,"aubergine"],
    [/^(?:coriander|cilantro)(?:\s+leaves?)?$/,"coriander"],
    [/^(?:rocket|arugula)$/,"rocket"],
    [/^(?:chestnut|button|cremini|portobello|closed\s+cup)\s+mushrooms?$|^mushrooms?$/,"mushroom"],
    [/^(?:eggs?|hen\s+eggs?)$/,"egg"],
    [/^(?:mature\s+|mild\s+|vintage\s+)?cheddar(?:\s+cheese)?$/,"cheddar"],
    [/^(?:parmesan(?:\s+cheese)?|parmigiano(?:\s+reggiano)?)$/,"parmesan"],
    [/^(?:double|heavy|whipping)\s+cream$/,"double cream"],
    [/^(?:single|light|pouring)\s+cream$/,"single cream"],
    [/^(?:soured|sour)\s+cream$/,"soured cream"],
    [/^(?:plain|greek)\s+yogh?urt$/,"yoghurt"],
    [/^(?:semi[- ]skimmed|whole|skimmed)\s+milk$/,"milk"],
    [/^(?:caster|granulated|white|golden\s+caster)\s+sugar$/,"sugar"],
    [/^(?:dark\s+|light\s+|soft\s+)?brown\s+sugar$/,"brown sugar"],
    [/^(?:icing|powdered|confectioners?)\s+sugar$/,"icing sugar"],
    [/^(?:cornflour|corn\s+flour|corn\s*starch)$/,"cornflour"],
    [/^(?:plain|all[- ]purpose)\s+flour$/,"plain flour"],
    [/^(?:self[- ]raising|self\s+raising)\s+flour$/,"self raising flour"],
    [/^(?:bicarbonate\s+of\s+soda|bicarb(?:onate)?\s+soda|baking\s+soda)$/,"bicarbonate of soda"],
    [/^(?:reduced[- ]salt|light|dark)?\s*soy\s+sauce$/,"soy sauce"],
    [/^(?:sweet\s+chilli|sweet\s+chili)\s+sauce$/,"sweet chilli sauce"],
    [/^(?:smoked\s+)?paprika$/,"paprika"],
    [/^(?:ground\s+)?cumin$/,"cumin"],
    [/^(?:ground\s+)?cinnamon$/,"cinnamon"],
    [/^(?:ground\s+)?turmeric$/,"turmeric"],
    [/^(?:ground\s+)?ginger$/,"ginger"],
    [/^(?:dried\s+)?oregano$/,"oregano"],
    [/^(?:dried\s+)?thyme$/,"thyme"],
    [/^(?:dried\s+|flat[- ]leaf\s+|curly\s+)?parsley$/,"parsley"],
    [/^(?:dried\s+|sweet\s+)?basil$/,"basil"],
    [/^(?:red\s+|chill?i\s+)flakes?$|^crushed\s+chill?i(?:\s+flakes)?$/,"chilli flakes"],
    [/^(?:basmati|jasmine|long[- ]grain|white)\s+rice$/,"rice"],
    [/^(?:pork\s+)?sausages?$/,"sausage"],
    [/^(?:streaky\s+|back\s+|smoked\s+)?bacon(?:\s+rashers?)?$/,"bacon"],
    [/^(?:salmon\s+fillets?)$/,"salmon"],
    [/^(?:white\s+)?fish\s+fillets?$/,"white fish fillet"],
    [/^(?:butter\s+beans?|butterbeans?)$/,"butter bean"],
    [/^(?:kidney\s+beans?|red\s+kidney\s+beans?)$/,"kidney bean"],
    [/^(?:black\s+beans?)$/,"black bean"],
    [/^(?:cannellini\s+beans?)$/,"cannellini bean"],
    [/^(?:chick\s*peas?|garbanzo\s+beans?)$/,"chickpea"]
  ];
  const CANONICAL_DISPLAY_OVERRIDES={
    egg:"Eggs",salt:"Salt","black pepper":"Black pepper","olive oil":"Olive oil","vegetable oil":"Vegetable oil",
    "chicken breast":"Chicken breast","chicken thigh":"Chicken thigh","beef mince":"Beef mince",
    "chopped tomato":"Chopped tomatoes","tomato puree":"Tomato purée","spring onion":"Spring onions",
    "red onion":"Red onion","bicarbonate of soda":"Bicarbonate of soda","chilli flakes":"Chilli flakes"
  };
  function canonicalBatchNorm(value){
    const raw=String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\([^)]*\)/g," ").replace(/\s+/g," ").trim();
    if(!raw)return "";
    if(ALLERGEN_PROTECTED_RE.test(raw))return normalizeName(raw);
    if(/\b(?:sea|fine|table|kosher|rock|flaky|maldon)\s+salt\b/.test(raw)||/^salt$/.test(raw))return "salt";
    if(/\b(?:cracked|ground|freshly ground|coarse(?:ly)? ground|black)\s+pepper\b/.test(raw)&&!/\b(?:bell|red|green|yellow|orange|sweet|chilli|chili|roast|roasted|stuffed)\s+pepper\b/.test(raw))return "black pepper";
    if(/^white pepper$/.test(raw))return "white pepper";
    if(/^salt\s+(?:and|&)\s+(?:black\s+)?pepper$/.test(raw))return "salt and pepper";
    if(/\b(?:extra[- ]virgin\s+)?olive oil\b/.test(raw))return "olive oil";
    if(/\b(?:veg(?:etable)?|sunflower|rapeseed|canola|neutral|cooking)\s+oil\b/.test(raw))return "vegetable oil";
    if(/^oil$/.test(raw))return "oil";
    const cleaned=raw
      .replace(/\b(potato|sweet potato|carrot|onion|chicken|tomato|pepper|garlic)s\b/g,"$1")
      .replace(CANONICAL_ADJ_RE," ")
      .replace(/[,.;:/]+/g," ")
      .replace(/\s+/g," ")
      .trim();
    for(const [rx,target] of CANONICAL_SYNONYM_PATTERNS){
      if(rx.test(cleaned)||rx.test(raw))return target;
    }
    return normalizeName(cleaned||raw);
  }
  function canonicalizeIngredient(raw){
    const isObj=raw&&typeof raw==="object";
    const rawName=String(isObj?(raw.name||raw.display||""):(raw||"")).trim();
    const parsed=isObj&&raw.qty&&raw.unit&&!raw.display
      ?{name:rawName,qty:Number(raw.qty)||1,unit:normalizeUnit(raw.unit).unit,prepNote:String(raw.prepNote||"").trim()}
      :shoppingIngredient(isObj?raw:{name:rawName,display:rawName});
    const prepNote=String((isObj&&raw.prepNote)||parsed.prepNote||extractPrepNoteFromRaw(rawName,parsed.name)||"").trim();
    const unitInfo=normalizeUnit(parsed.unit||(isObj?raw.unit:"each")||"each");
    const qty=Number.isFinite(Number(parsed.qty))&&Number(parsed.qty)>0?(Number(parsed.qty)*(unitInfo.factor&&isObj&&raw.unit&&normalizeUnit(raw.unit).unit!==unitInfo.unit?unitInfo.factor:1)):1;
    const isWater=isWaterIngredient(rawName)||isWaterIngredient(parsed.name);
    const allergenInfo=getIngredientAllergens(rawName||parsed.name);
    const allergenProtected=ALLERGEN_PROTECTED_RE.test(rawName)||ALLERGEN_PROTECTED_RE.test(parsed.name);
    const allergenUncertain=!isWater&&!allergenInfo.known;
    let canonicalKey="";
    if(isWater){
      canonicalKey="water";
    }else if(allergenProtected||allergenUncertain){
      canonicalKey=normalizeName(parsed.name||rawName);
    }else{
      canonicalKey=canonicalBatchNorm(parsed.name||rawName);
    }
    const canonicalId=canonicalKey.replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
    const cleanBase=(parsed.name||rawName).replace(/\s+/g," ").trim();
    const displayName=CANONICAL_DISPLAY_OVERRIDES[canonicalKey]||(cleanBase?cleanBase.charAt(0).toUpperCase()+cleanBase.slice(1):"");
    const isStaple=isWater||isPantryStapleForBatching(canonicalKey||cleanBase);
    const isMainIngredient=!isWater&&isMainBatchIngredient(canonicalKey||cleanBase);
    const aisleId=assignAisle(cleanBase,isObj?(raw.categories_tags||[]):[],unitInfo.unit);
    const packInfo=getPackInfo({name:canonicalKey||cleanBase,unit:unitInfo.unit});
    const mapped=Boolean(canonicalId)&&(isWater||allergenInfo.known||aisleId!=="other"||canonicalKey!==normalizeName(rawName));
    return{
      raw:rawName,
      name:cleanBase,
      canonicalId,
      canonicalKey,
      canonicalName:canonicalKey,
      displayName,
      prepNote,
      qty:Math.round(qty*1000)/1000,
      unit:unitInfo.unit,
      dimension:unitInfo.dimension,
      isWater,
      isStaple,
      isMainIngredient,
      aisleId,
      packInfo,
      allergenProtected,
      allergenUncertain,
      mapped
    };
  }
  function auditIngredientCatalog(recipes=[]){
    const rawSet=new Set();
    const canonicalSet=new Set();
    const unmappedFreq=new Map();
    const canonFreq=new Map();
    let totalRows=0,waterRows=0,mappedRows=0,stapleRows=0;
    for(const r of (recipes||[])){
      for(const ing of (r?.ingredients||[])){
        totalRows++;
        const raw=String(typeof ing==="string"?ing:(ing?.name||ing?.display||"")).trim().toLowerCase();
        if(raw)rawSet.add(raw);
        const c=canonicalizeIngredient(ing);
        if(c.isWater){waterRows++;continue;}
        if(c.isStaple)stapleRows++;
        if(c.canonicalId)canonicalSet.add(c.canonicalId);
        if(c.canonicalKey)canonFreq.set(c.canonicalKey,(canonFreq.get(c.canonicalKey)||0)+1);
        if(c.mapped)mappedRows++;
        else if(raw)unmappedFreq.set(raw,(unmappedFreq.get(raw)||0)+1);
      }
    }
    const nonWaterRows=Math.max(0,totalRows-waterRows);
    const mappedPercent=nonWaterRows?Math.round((mappedRows/nonWaterRows)*1000)/10:100;
    const topUnmapped=[...unmappedFreq.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,25).map(([name,count])=>({name,count}));
    const topCanonical=[...canonFreq.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,25).map(([name,count])=>({name,count}));
    return{
      totalRows,
      waterRows,
      nonWaterRows,
      stapleRows,
      uniqueRawNames:rawSet.size,
      uniqueCanonicalIds:canonicalSet.size,
      mappedRows,
      mappedPercent,
      unmappedRows:nonWaterRows-mappedRows,
      topUnmapped,
      topCanonical
    };
  }
  function isPantryStapleForBatching(value){
    const norm=canonicalBatchNorm(value);
    if(!norm)return false;
    if(isWaterIngredient(value))return true;
    return /^(?:salt|black pepper|white pepper|salt and pepper|peppercorns?|olive oil|vegetable oil|oil)$/.test(norm);
  }
  const MAIN_BATCH_PROTEIN_RE=/\b(?:chicken|beef|pork|lamb|turkey|duck|sausages?|bacon|ham|chorizo|mince|steaks?|gammon|salmon|cod|haddock|tuna|prawns?|fish|seabass|sea bass|trout|mackerel|tofu|tempeh|halloumi|paneer|lentils?|chickpeas?|kidney beans?|black beans?|butter beans?|cannellini|haricot|eggs?)\b/i;
  const MAIN_BATCH_VEG_CARB_RE=/\b(?:potato(?:es)?|sweet potato(?:es)?|carrots?|onions?|red onions?|spring onions?|shallots?|leeks?|broccoli|cauliflower|cabbage|spinach|kale|peppers?|courgettes?|aubergines?|mushrooms?|tomato(?:es)?|chopped tomato(?:es)?|plum tomato(?:es)?|cherry tomato(?:es)?|peas|sweetcorn|green beans?|runner beans?|french beans?|celery|parsnips?|swede|squash|butternut|cucumbers?|lettuce|rice|basmati|jasmine|pasta|spaghetti|penne|fusilli|macaroni|tagliatelle|noodles?|couscous|quinoa|bulgur|wraps?|tortillas?|pittas?|naan|gnocchi)\b/i;
  const SMALL_CONDIMENT_SPICE_RE=/\b(?:paprika|cumin|coriander seed|turmeric|oregano|thyme|rosemary|basil|cinnamon|nutmeg|ginger powder|garlic powder|onion powder|chilli powder|chili powder|curry powder|garam masala|mixed spice|italian seasoning|fajita seasoning|seasoning|bay leaf|bay leaves|cloves?|fennel seed|cardamom|star anise|five spice|vinegar|soy sauce|worcestershire|fish sauce|oyster sauce|tabasco|hot sauce|mustard|ketchup|mayo|mayonnaise|sugar|icing sugar|brown sugar|caster sugar|honey|syrup|vanilla|baking powder|bicarbonate|stock cubes?|bouillon|cornflour|plain flour|self raising flour|sesame oil|lemon juice|lime juice)\b/i;
  function isMainBatchIngredient(value){
    if(!value)return false;
    const raw=String(typeof value==="string"?value:(value?.name||value?.display||"")).trim();
    if(!raw)return false;
    if(isPantryStapleForBatching(raw))return false;
    const norm=canonicalBatchNorm(raw);
    if(SMALL_CONDIMENT_SPICE_RE.test(raw)&&!/\b(?:tomato(?:es)?|peppers?|potato(?:es)?|carrots?|onions?|chicken|beef|pork|lamb|salmon|rice|pasta)\b/i.test(raw))return false;
    if(/\b(?:dried|ground)\s+(?:herbs?|basil|oregano|thyme|rosemary|parsley|coriander|ginger|garlic|chilli)\b/i.test(raw))return false;
    return MAIN_BATCH_PROTEIN_RE.test(raw)||MAIN_BATCH_VEG_CARB_RE.test(raw)||MAIN_BATCH_PROTEIN_RE.test(norm)||MAIN_BATCH_VEG_CARB_RE.test(norm);
  }
  const BATCH_AISLE_TITLES={
    fruit:"Fruit & veg",
    meat:"Meat & fish",
    dairy:"Cheese, milk & dairy",
    chilled:"Deli, ready meals & pizza",
    bakery:"Bakery, bread & cakes",
    cupboard:"World foods, tins & pasta",
    breakfast:"Jam, sugar, baking & eggs",
    hotdrinks:"Cereal, tea & coffee",
    treats:"Crisps, biscuits & chocolate",
    drinks:"Soft drinks & juice",
    alcohol:"Beer, wine & spirits",
    frozen:"Frozen",
    house:"Household",
    health:"Health & beauty",
    baby:"Baby & toddler",
    pets:"Pets",
    other:"Other"
  };
  function getAisleLabel(aisleId){
    const key=String(aisleId||"other").toLowerCase();
    return BATCH_AISLE_TITLES[key]||"Other";
  }
  const NON_DINNER_CATS=/^(breakfast|breakfast & brunch|desserts|drinks & smoothies|baking & bread|sides|sides & extras|lunch|lunchbox|gluten-free baking)$/i;
  const NON_DINNER_NAME_RE=/^(greek\s+)?yogh?urt$|^bread$|\b(assam tea|indian tea|tea with milk|herbal tea|green tea|black tea|chai tea|iced tea|earl grey|oolong|kombucha|kvass|yogh?urt cake|cake|lavacake|cupcake|cookie|cookies|biscuit(?!\s+pot)|biscuits|brownie|brownies|blondie|muffin|muffins|scone|scones|shortbread|short bread|flapjack|donut|doughnut|churro|churros|macaron|meringue|pavlova|tiramisu|cheesecake|crumble|milkshake|smoothie|lemonade|cocktail|mocktail|irish coffee|coconut oil coffee|coffee|latte|matcha|espresso|cocoa|popcorn(?!\s+chicken)|kettle corn|caramel corn|toffee corn|corn ribs|orange jam|jam|marmalade|chutney|compote|syrup|frosting|icing|ketchup|spicy mayo|mayonnaise|aioli|salad dressing|hamburger dressing|fajita seasoning|seasoning|rub|brown sauce|b[eé]chamel|bone broth|chicken stock|bolognese sauce|guacamole|pickled red onions|pickled eggs|puff pastry|shortcrust pastry|granola|muesli|porridge|oatmeal|cereal|cereals|kettle chips|garlic toast|banana bread|sourdough loaf|sourdough table loaf|italian bread|naan bread|no-knead bread|keto coconut bread|potato sourdough bread|sourdough bread|garlic pizza bread|challah bread|caco bread|ice cream|sorbet|gelato|fudge|candy|apple pie|apple strudel|beijinho|brigadeiro|dulce de leche|limoncello|gl[uü]hwein|mulled wine|sand tarts|tarta de santiago|tarte merengada|tarte tatin|casio in pastelletto|torta frita criolla|black forest gateau|gateau|bread pudding|batter pudding|waffle|waffles|pancake(?!\s+kit)|oaty pancakes|swedish pancakes|two ingredient pancakes|spiced apple pancakes|danish pancake|kropsua|salad kit|caesar kit|bagged caesar|caesar salad|perfect potato salad|three bean salad|cannellini bean salad|fried potatoes|creamy mashed potatoes|pumpkin flatbread|turmeric flatbread|halloumi fries|mozzarella sticks & loaded wedges|loaded nacho fries|salt & pepper frozen chips|microwave rice & katsu sauce bowl|crispy duck pancake kit|supermarket fajita kit|supermarket stir-fry kit|basic sweet potato fries|croque-monsieur bites)\b|^(oats|salsa|salsa verde|corn salsa|hummus|curry sauce|pizza sauce|easy pizza sauce|pasta sauce|spaghetti sauce|mushroom sauce|pepper sauce|fume sauce|fumé sauce|red sauce.*|russian 1000 islands sauce|lemon pudding|orange pudding|plum pudding|gooseberry pudding|prawn cocktail|shrimp cocktail|truffle potato puree|dried tomato.*spread|plain crunchy wedges|chicken wings|ceviche)$/i;
  function isDinnerEligible(meal){
    if(!meal)return false;
    if(meal.mealType&&String(meal.mealType).toLowerCase()!=="dinner")return false;
    if(meal.category&&NON_DINNER_CATS.test(String(meal.category).trim()))return false;
    const nm=String(meal.name||"").trim();
    if(!nm)return false;
    if(/breakfast/i.test(nm))return false;
    if(/\btea\b/i.test(nm)&&!/\b(?:steak|steamed|tea[- ]smoked)\b/i.test(nm))return false;
    if(NON_DINNER_NAME_RE.test(nm))return false;
    if(Array.isArray(meal.ingredients)&&meal.ingredients.some(ing=>/\bpopcorn\s+kernels?\b/i.test(typeof ing==="string"?ing:String(ing?.name||""))))return false;
    if(meal.category==="Community Classics"&&Array.isArray(meal.ingredients)&&meal.ingredients.length<3)return false;
    return true;
  }
  const PACK_SIZE_HINTS={
    egg:6,eggs:6,"free range eggs":6,"egg white":6,
    banana:6,bananas:6,apple:6,apples:6,"braeburn apple":6,
    orange:5,oranges:5,satsuma:8,satsumas:8,clementine:8,clementines:8,mandarin:8,tangerine:8,
    lemon:4,lemons:4,lime:4,limes:4,onion:3,onions:3,"red onion":3,shallot:6,
    carrot:6,carrots:6,tomato:6,tomatoes:6,"plum tomato":6,"vine tomato":6,"cherry tomato":12,
    potato:8,potatoes:8,"baking potato":4,"new potato":10,"baby new potato":10,"sweet potato":3,
    pepper:3,peppers:3,avocado:2,garlic:3,"garlic clove":10,
    sausage:8,sausages:8,"pork sausage":8,bacon:8,"bacon rasher":8,
    "chicken breast":2,"chicken thigh":4,"chicken drumstick":6,"chicken wing":8,"chicken legs":4,
    "pork chop":2,"fish fillet":2,"white fish fillet":2,"breaded fish fillet":2,
    "bread roll":6,"burger buns":4,"burger bun":4,"english muffin":4,"naan bread":2,naan:2,
    pitta:6,wrap:8,wraps:8,tortilla:8,crumpet:6,bagel:5,falafel:8,
    "yorkshire pudding":12,"yorkshire puds":12,"fish finger":10,"fish fingers":10,
    "toilet roll":9,"toilet paper":9,"kitchen roll":2,"stock cube":12,"bouillon cube":12,
    "vegetable stock cube":12,"digestive biscuit":20
  };
  function getPackInfo(item,pricesMap={}){
    const name=typeof item==="string"?item:(item?.name||"");
    const norm=normalizeName(name);
    const low=String(name||"").trim().toLowerCase();
    const mapEntry=pricesMap?.[norm]||pricesMap?.[low]||(low.endsWith("s")?pricesMap?.[low.slice(0,-1)]:null);
    if(mapEntry&&Number(mapEntry.packSize)>1){
      return{packSize:Number(mapEntry.packSize),packUnit:String(mapEntry.packUnit||"each").toLowerCase()};
    }
    const hint=PACK_SIZE_HINTS[norm]||PACK_SIZE_HINTS[low]||(low.endsWith("s")?PACK_SIZE_HINTS[low.slice(0,-1)]:0)||0;
    if(hint>1)return{packSize:hint,packUnit:"each"};
    return{packSize:1,packUnit:"each"};
  }
  function calculatePackCount(item,pricesMap={}){
    const u=normalizeUnit(item?.unit||"each").unit;
    if(["g","ml","pinch"].includes(u))return 1;
    const qty=Math.max(0,Number(item?.qty)||1);
    if(u!=="each"){
      const info=getPackInfo(item,pricesMap);
      if(info.packSize>1&&info.packUnit===u){
        return Math.max(1,Math.ceil(qty/info.packSize));
      }
      return Math.max(1,Math.ceil(qty));
    }
    const info=getPackInfo(item,pricesMap);
    return Math.max(1,Math.ceil(qty/(info.packSize||1)));
  }

  const TYPO_LEXICON=[
    {name:"Bananas",aisleId:"fruit"},{name:"Apples",aisleId:"fruit"},{name:"Oranges",aisleId:"fruit"},
    {name:"Satsumas",aisleId:"fruit"},{name:"Clementines",aisleId:"fruit"},{name:"Lemons",aisleId:"fruit"},
    {name:"Limes",aisleId:"fruit"},{name:"Grapes",aisleId:"fruit"},{name:"Strawberries",aisleId:"fruit"},
    {name:"Blueberries",aisleId:"fruit"},{name:"Raspberries",aisleId:"fruit"},{name:"Avocados",aisleId:"fruit"},
    {name:"Pineapple",aisleId:"fruit"},{name:"Potatoes",aisleId:"fruit"},{name:"Carrots",aisleId:"fruit"},
    {name:"Onions",aisleId:"fruit"},{name:"Tomatoes",aisleId:"fruit"},{name:"Broccoli",aisleId:"fruit"},
    {name:"Cauliflower",aisleId:"fruit"},{name:"Cucumber",aisleId:"fruit"},{name:"Courgette",aisleId:"fruit"},
    {name:"Aubergine",aisleId:"fruit"},{name:"Lettuce",aisleId:"fruit"},{name:"Peppers",aisleId:"fruit"},
    {name:"Mushrooms",aisleId:"fruit"},{name:"Spinach",aisleId:"fruit"},{name:"Cabbage",aisleId:"fruit"},
    {name:"Sweetcorn",aisleId:"cupboard"},{name:"Chicken breast",aisleId:"meat"},{name:"Sausages",aisleId:"meat"},
    {name:"Beef mince",aisleId:"meat"},{name:"Salmon",aisleId:"meat"},{name:"Haddock",aisleId:"meat"},
    {name:"Prawns",aisleId:"meat"},{name:"Yoghurt",aisleId:"dairy"},{name:"Cheddar",aisleId:"dairy"},
    {name:"Mozzarella",aisleId:"dairy"},{name:"Parmesan",aisleId:"dairy"},{name:"Butter",aisleId:"dairy"},
    {name:"Margarine",aisleId:"dairy"},{name:"Bread",aisleId:"bakery"},{name:"Croissants",aisleId:"bakery"},
    {name:"Crumpets",aisleId:"bakery"},{name:"Bagels",aisleId:"bakery"},{name:"Tortillas",aisleId:"bakery"},
    {name:"Spaghetti",aisleId:"cupboard"},{name:"Macaroni",aisleId:"cupboard"},{name:"Basmati rice",aisleId:"cupboard"},
    {name:"Chopped tomatoes",aisleId:"cupboard"},{name:"Baked beans",aisleId:"cupboard"},{name:"Kidney beans",aisleId:"cupboard"},
    {name:"Chickpeas",aisleId:"cupboard"},{name:"Lentils",aisleId:"cupboard"},{name:"Mayonnaise",aisleId:"cupboard"},
    {name:"Ketchup",aisleId:"cupboard"},{name:"Olive oil",aisleId:"cupboard"},{name:"Peanut butter",aisleId:"breakfast"},
    {name:"Cereal",aisleId:"hotdrinks"},{name:"Porridge oats",aisleId:"hotdrinks"},{name:"Coffee",aisleId:"hotdrinks"},
    {name:"Biscuits",aisleId:"treats"},{name:"Chocolate",aisleId:"treats"},{name:"Crisps",aisleId:"treats"},
    {name:"Lemonade",aisleId:"drinks"},{name:"Prosecco",aisleId:"alcohol"},{name:"Toilet roll",aisleId:"house"},
    {name:"Kitchen roll",aisleId:"house"},{name:"Sellotape",aisleId:"house"},{name:"Firelighters",aisleId:"house"},
    {name:"Washing up liquid",aisleId:"house"},{name:"Dishwasher tablets",aisleId:"house"},{name:"Tissues",aisleId:"house"},
    {name:"Toothpaste",aisleId:"health"},{name:"Deodorant",aisleId:"health"},{name:"Shampoo",aisleId:"health"},
    {name:"Conditioner",aisleId:"health"},{name:"Nappies",aisleId:"baby"},{name:"Baby wipes",aisleId:"baby"}
  ];
  function damerauDistance(a,b){
    const m=a.length,n=b.length;
    if(!m)return n;
    if(!n)return m;
    const d=Array.from({length:m+1},()=>Array(n+1).fill(0));
    for(let i=0;i<=m;i++)d[i][0]=i;
    for(let j=0;j<=n;j++)d[0][j]=j;
    for(let i=1;i<=m;i++){
      for(let j=1;j<=n;j++){
        const cost=a[i-1]===b[j-1]?0:1;
        d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+cost);
        if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]){
          d[i][j]=Math.min(d[i][j],d[i-2][j-2]+cost);
        }
      }
    }
    return d[m][n];
  }
  function normalizeCategoryTags(categories){
    const raw=Array.isArray(categories)?categories:typeof categories==="string"?[categories]:[];
    const out=[];
    for(const entry of raw){
      if(!entry)continue;
      for(const part of String(entry).split(",")){
        const clean=part.trim().toLowerCase().replace(/^[a-z]{2}:/,"");
        if(clean)out.push(clean);
      }
    }
    return out;
  }
  function matchCategoryRules(normalized,rules){
    for(const rule of rules){
      if(normalized.some(category=>rule.terms.some(term=>category.includes(term)&&!(rule.id==="alcohol"&&category.includes("non-alcoholic"))&&!(rule.id==="drinks"&&category.includes("non-alcoholic")===false&&/canned-beer|canned-cider|canned-wine/.test(category)))))return rule.id
    }
    return""
  }
  function keywordAisleMatch(name,categories=[],unit=""){
    const rawName=String(name||"").trim();
    const u=normalizeUnit(unit||"each").unit;
    if(u==="tin"){
      const tinClean=rawName.toLowerCase();
      if(/\b(?:cat|dog|pet)\b/.test(tinClean))return"pets";
      if(/\b(?:paint|gloss|varnish)\b/.test(tinClean))return"house";
      return"cupboard";
    }
    const sanitized=rawName.replace(/\(\s*(?:check|may\s+contain|contains?|allergen|see\s+pack)[^)]*\)/gi," ").replace(/\b(?:ginger (?:beer|ale)|alcohol[- ]free \w+)\b/gi,"lemonade");
    const specific=SPECIFIC_AISLE_RULES.find(rule=>rule.pattern.test(sanitized));
    if(specific)return specific.id;
    const normalized=normalizeCategoryTags(categories);
    if(normalized.length){
      const authHit=matchCategoryRules(normalized,AUTHORITATIVE_CATEGORIES);
      if(authHit)return authHit;
    }
    const keyword=AISLE_KEYWORDS.find(rule=>rule.pattern.test(sanitized));
    if(keyword)return keyword.id;
    if(normalized.length){
      const catHit=matchCategoryRules(normalized,AISLE_CATEGORIES);
      if(catHit)return catHit;
    }
    return""
  }
  function suggestTypoCorrection(name){
    const raw=String(name||"").trim();
    if(!raw||raw.length<4)return null;
    if(keywordAisleMatch(raw))return null;
    const clean=raw.toLowerCase().replace(/[^a-z\s]/g," ").replace(/\s+/g," ").trim();
    if(!clean||clean.length<4)return null;
    let best=null;
    const candidates=TYPO_LEXICON;
    for(const cand of candidates){
      const target=cand.name.toLowerCase();
      const targetNorm=normalizeName(target);
      const maxDist=Math.max(clean.length,target.length)>=8?2:1;
      for(const cmp of new Set([target,targetNorm])){
        if(!cmp||Math.abs(clean.length-cmp.length)>maxDist)continue;
        if(clean===cmp)return null;
        const firstOk=clean[0]===cmp[0]||(clean[0]===cmp[1]&&clean[1]===cmp[0]);
        if(!firstOk)continue;
        const dist=damerauDistance(clean,cmp);
        if(dist>0&&dist<=maxDist){
          if(!best||dist<best.distance||(dist===best.distance&&cand.name.length<best.suggestion.length)){
            best={original:raw,suggestion:cand.name,aisleId:cand.aisleId,distance:dist};
          }
        }
      }
    }
    return best;
  }
  function assignAisle(name,categories=[],unit=""){
    const direct=keywordAisleMatch(name,categories,unit);
    if(direct)return direct;
    const typo=suggestTypoCorrection(name);
    if(typo?.aisleId)return typo.aisleId;
    return"other"
  }
  function learnRoute(trips=[],minimumTrips=3){
    const valid=trips.filter(trip=>Array.isArray(trip)&&trip.length);
    if(valid.length<minimumTrips)return{order:[],tripCount:valid.length};
    const scores=new Map();
    for(const trip of valid){
      const unique=[...new Set(trip)];
      unique.forEach((aisle,index)=>{
        const score=scores.get(aisle)||{position:0,seen:0};
        score.position+=index;score.seen++;scores.set(aisle,score)
      })
    }
    const order=[...scores.entries()].sort((a,b)=>a[1].position/a[1].seen-b[1].position/b[1].seen||b[1].seen-a[1].seen).map(([aisle])=>aisle);
    return{order,tripCount:valid.length}
  }
  function rankEasyMeals(meals=[],limit=20){
    return [...meals].sort((a,b)=>(a.ingredients?.length||0)-(b.ingredients?.length||0)||String(a.name).localeCompare(String(b.name))).slice(0,limit)
  }
  function mealSelectionOrder(meals=[]){
    const order=new Map();
    meals.forEach((meal,index)=>{
      if(meal.recipeId!=null&&!order.has(String(meal.recipeId)))order.set(String(meal.recipeId),index+1)
    });
    return order
  }
  const LIST_BACKUP_KEY="aislemate-list-migration-backup-v1";
  function createListMigrationBackup(rawStoreJson,storage){
    try{
      if(!storage||!rawStoreJson)return false;
      if(!storage.getItem(LIST_BACKUP_KEY)){
        storage.setItem(LIST_BACKUP_KEY,typeof rawStoreJson==="string"?rawStoreJson:JSON.stringify(rawStoreJson));
      }
      return true;
    }catch{return false;}
  }
  function rollbackListMigration(storage,storeKey="aislemate-store-v1"){
    try{
      if(!storage)return null;
      const backupStr=storage.getItem(LIST_BACKUP_KEY);
      if(!backupStr)return null;
      const parsed=JSON.parse(backupStr);
      storage.setItem(storeKey,backupStr);
      storage.removeItem(LIST_BACKUP_KEY);
      return parsed;
    }catch{return null;}
  }
  function migrateStore(raw,storeId="tesco",templates=[]){
    const source=raw&&typeof raw==="object"?raw:{};
    const oldLists=Array.isArray(source.lists)?source.lists:[];
    const lists=oldLists.map((oldList,listIndex)=>{
      const list={...oldList,id:oldList.id||`list-${listIndex+1}`,name:oldList.name||"Shopping list",storeId:oldList.storeId||storeId};
      list.meals=Array.isArray(oldList.meals)?oldList.meals:[];
      list.sections=(Array.isArray(oldList.sections)?oldList.sections:[]).map(section=>({
        ...section,
        items:(Array.isArray(section.items)?section.items:[]).map((oldItem,itemIndex)=>{
          const item={...oldItem};
          const legacyQty=Number(item.qty)||1,unit=normalizeUnit(item.unit||"each"),qty=legacyQty*unit.factor;
          item.qty=qty;item.unit=unit.unit;item.aisleId=item.aisleId||section.id;
          // Enrich with canonical metadata safely; never rewrite original item.name or drop done/shared/qty/sources.
          const canon=canonicalizeIngredient({name:item.name,qty:item.qty,unit:item.unit,prepNote:item.prepNote});
          if(!item.canonicalId&&canon.canonicalId&&!canon.allergenUncertain){
            item.canonicalId=canon.canonicalId;
          }
          if(!item.canonicalKey&&canon.canonicalKey)item.canonicalKey=canon.canonicalKey;
          if(canon.prepNote&&!item.prepNote)item.prepNote=canon.prepNote;
          if(canon.allergenProtected)item.allergenProtected=true;
          if(canon.allergenUncertain)item.allergenUncertain=true;
          item.canonicalMigrationStatus=(canon.allergenUncertain||canon.allergenProtected)?"preserved-allergen-safe":(canon.mapped?"mapped":"unmapped");
          item.sources=Array.isArray(item.sources)&&item.sources.length?item.sources:[{
            id:`legacy:${list.id}:${section.id}:${itemIndex}`,
            type:"manual",
            label:item.sourceSupermarket?`Catalog: ${item.sourceSupermarket}`:"Legacy item",
            qty,
            unit:unit.unit,
            storeId:list.storeId,
            sourceSupermarket:item.sourceSupermarket||list.storeId
          }];
          return item
        })
      }));
      if(!Array.isArray(list.done))list.done=[];
      list.changeLog=normalizeChangeLog(oldList.changeLog);
      return list
    });
    for(const list of lists){
      for(const template of templates){
        if(!list.sections.some(section=>section.id===template.id))list.sections.push({...template,items:[]})
      }
      syncPlannedMealsWithList(list);
    }
    const activeId=lists.some(list=>list.id===source.activeId)?source.activeId:(lists[0]?.id||"");
    return{
      ...source,
      schemaVersion:2,
      activeId,
      lists,
      preferences:source.preferences&&typeof source.preferences==="object"?source.preferences:{ingredients:{},cuisines:{},methods:{}},
      dietaryRequirements:Array.isArray(source.dietaryRequirements)?source.dietaryRequirements:[]
      ,aisleOverrides:source.aisleOverrides&&typeof source.aisleOverrides==="object"?source.aisleOverrides:{}
    }
  }
  const PREFERENCE_CATALOG={
    Meat:{Chicken:["Chicken breast","Chicken thigh","Chicken wings","Chicken drumstick","Whole chicken"],Beef:["Beef mince","Beef sirloin","Beef ribeye","Beef rump","Beef brisket","Beef chuck"],Pork:["Bacon","Sausage","Pork chops","Pork belly","Pork shoulder"],Lamb:["Lamb mince","Lamb chops","Lamb shoulder","Lamb leg","Lamb shank"]},
    "Fish and seafood":{Fish:["Salmon","Cod","Haddock","Tuna","Sea bass","Mackerel"],Shellfish:["Prawns","Crab","Mussels","Scallops","Squid"]},
    Cheese:{"British and continental":["Cheddar","Mozzarella","Parmesan","Feta","Halloumi","Brie","Camembert","Blue cheese","Goat's cheese","Ricotta","Cottage cheese","Cream cheese"]},
    Vegetables:{Vegetables:["Onion","Carrot","Potato","Tomato","Broccoli","Cauliflower","Peppers","Mushroom","Cabbage","Spinach","Leeks","Sweetcorn","Courgette","Aubergine","Turnip","Swede"]},
    Fruit:{Fruit:["Apple","Banana","Orange","Lemon","Lime","Grapes","Strawberries","Blueberries","Pear","Peach","Pineapple","Mango","Avocado"]},
    Grains:{Grains:["Rice","Oats","Bread","Barley","Quinoa","Couscous","Polenta"]},
    Pasta:{Pasta:["Spaghetti","Penne","Fusilli","Tagliatelle","Lasagne sheets","Macaroni","Orzo"]},
    Potatoes:{Potatoes:["Maris Piper","King Edward","Desiree","Jacket potato","Sweet potato","Baby potatoes","Roast potatoes"]},
    Legumes:{Legumes:["Chickpeas","Red lentils","Green lentils","Kidney beans","Black beans","Butter beans","Cannellini beans","Baked beans","Peas"]},
    Dairy:{Dairy:["Milk","Butter","Yoghurt","Cream","Eggs","Cheese"]},
    Herbs:{Herbs:["Basil","Parsley","Coriander","Mint","Rosemary","Thyme","Sage","Dill","Chives"]},
    Spices:{Spices:["Cumin","Paprika","Turmeric","Chilli","Cinnamon","Ginger","Curry powder","Black pepper","Nutmeg","Garlic"]},
    Sauces:{Sauces:["Tomato sauce","Soy sauce","Oyster sauce","Worcestershire sauce","Brown sauce","Ketchup","Mayonnaise","Mustard","Pesto","Curry sauce"]},
    Cuisines:{Cuisines:["British","Italian","Indian","Chinese","Japanese","Thai","Mexican","French","Greek","Spanish","Middle Eastern","Mediterranean","American","Korean","Vietnamese"]},
    "Cooking methods":{"Cooking methods":["Roast","Grill","Bake","Fry","Steam","Slow cook","Stir-fry","Barbecue","Poach","Air fry"]}
  };
  const INGREDIENT_SYNONYMS={
    courgette:"zucchini",capsicum:"bell pepper","broad beans":"fava beans",
    "spring onion":"scallion",cilantro:"coriander",prawns:"shrimp",rocket:"arugula",
    yoghurt:"yogurt",jacket:"baked potato",hob:"stovetop",mince:"ground meat"
  };
  function canonicalIngredientId(name){
    const canonical=normalizeName(name).replace(/\b(chicken|beef|pork|lamb)\s+(breast|thigh|wings?|drumstick|mince|sirloin|ribeye|rump|brisket|chuck|chops?|belly|shoulder|leg|shank)\b/g,"$1 $2");
    const synonym=INGREDIENT_SYNONYMS[canonical];
    return normalizeName(synonym||canonical)
  }
  function flattenCatalog(){
    const out=[];
    for(const [parent,groups] of Object.entries(PREFERENCE_CATALOG)){
      for(const [child,ingredients] of Object.entries(groups)){
        for(const ingredient of ingredients)out.push({id:canonicalIngredientId(ingredient),name:ingredient,parent,child})
      }
    }
    return out
  }
  const DIETARY_REQUIREMENTS={
    vegetarian:{label:"Vegetarian",forbidden:["meat","poultry","fish","shellfish","beef","pork","lamb","chicken","turkey","bacon","sausage","gelatin","anchovy","lard","suet"],forbiddenTags:["meat","poultry","fish","shellfish"]},
    vegan:{label:"Vegan",forbidden:["meat","poultry","fish","shellfish","beef","pork","lamb","chicken","turkey","bacon","sausage","gelatin","milk","cheese","yoghurt","cream","butter","egg","eggs","honey","lard","suet"],forbiddenTags:["meat","poultry","fish","shellfish","dairy","egg","honey"]},
    pescatarian:{label:"Pescatarian",forbidden:["meat","poultry","lamb","pork","beef","bacon","sausage","lard","suet"],forbiddenTags:["meat","poultry"]},
    halal:{label:"Halal",forbidden:["pork","bacon","ham","gelatin","lard","alcohol","wine","beer"],forbiddenTags:["pork","alcohol","gelatin"]},
    kosher:{label:"Kosher",forbidden:["pork","bacon","ham","shellfish","prawns","crab","lobster","mussels","scallops","squid"],forbiddenTags:["pork","shellfish"]},
    "gluten-free":{label:"Gluten-free",forbidden:["wheat","barley","rye","pasta","bread","breadcrumbs","flour","soy sauce","couscous","seitan"],forbiddenTags:["gluten"]},
    "dairy-free":{label:"Dairy-free",forbidden:["milk","cheese","butter","cream","yoghurt","yogurt","whey","casein"],forbiddenTags:["dairy"]},
    "lactose-free":{label:"Lactose-free",forbidden:["milk","cream","whey","lactose","custard","condensed milk"],forbiddenTags:["lactose"]},
    "nut-free":{label:"Nut-free",forbidden:["peanut","almond","hazelnut","walnut","cashew","pistachio","brazil nut","pecan","macadamia","nut"],forbiddenTags:["nut"]},
    "egg-free":{label:"Egg-free",forbidden:["egg","eggs","mayonnaise","meringue"],forbiddenTags:["egg"]},
    "low-carb":{label:"Low-carb",forbidden:["sugar","pasta","rice","bread","potato","potatoes","flour","couscous"],forbiddenTags:["carb"]},
    keto:{label:"Keto",forbidden:["sugar","pasta","rice","bread","potato","potatoes","cereal","flour","couscous","beans","lentils","honey"],forbiddenTags:["carb","legume"]},
    "high-protein":{label:"High-protein",preferred:["chicken","beef","fish","turkey","prawns","egg","yoghurt","cheese","lentils","beans"]},
    "low-fat":{label:"Low-fat",forbidden:["butter","cream","lard","suet","fatty"],forbiddenTags:["high_fat"]},
    "low-sugar":{label:"Low-sugar",forbidden:["sugar","honey","syrup","chocolate","cake","sweet","fizzy"],forbiddenTags:["sugar"]}
  };
  const INGREDIENT_ALLERGEN_EXACT={
    "carbonara":["pork","meat","gluten","dairy","egg","carb","high_fat"],
    "spaghetti":["gluten","carb"],
    "macaroni pasta":["gluten","carb"],
    "macaroni":["gluten","carb"],
    "pasta":["gluten","carb"],
    "penne":["gluten","carb"],
    "penne rigate":["gluten","carb"],
    "fusilli":["gluten","carb"],
    "tagliatelle":["gluten","egg","carb"],
    "fettuccine":["gluten","carb"],
    "linguine":["gluten","carb"],
    "rigatoni":["gluten","carb"],
    "farfalle":["gluten","carb"],
    "orzo":["gluten","carb"],
    "bucatini":["gluten","carb"],
    "tonnarelli":["gluten","carb"],
    "lasagne sheet":["gluten","carb"],
    "lasagne":["meat","gluten","dairy","carb","high_fat"],
    "couscous":["gluten","carb"],
    "seitan":["gluten"],
    "noodle cooking water":[],
    "straight-to-wok noodle":["gluten","carb"],
    "straight to wok noodle":["gluten","carb"],
    "noodle":["gluten","egg","carb"],
    "egg noodle":["gluten","egg","carb"],
    "wheat noodle":["gluten","carb"],
    "dried wheat noodle":["gluten","carb"],
    "udon noodle":["gluten","carb"],
    "soba noodle":["gluten","carb"],
    "rice noodle":["carb"],
    "rice vermicelli":["carb"],
    "rice vermicelli noodle":["carb"],
    "corn tortilla":["carb"],
    "gluten free bread":["carb"],
    "gluten free breadcrumbs":["carb"],
    "gluten free breadcrumb":["carb"],
    "gluten free roll":["carb"],
    "gluten free oats":["carb"],
    "gluten free flour":["carb"],
    "gluten free plain flour":["carb"],
    "gluten free bread flour":["carb"],
    "gluten free flour blend":["carb"],
    "gluten free bread or plain flour blend":["carb"],
    "bread":["gluten","carb"],
    "white bread":["gluten","carb"],
    "rye bread":["gluten","carb"],
    "crusty bread":["gluten","carb"],
    "garlic bread":["gluten","dairy","carb","high_fat"],
    "burger buns":["gluten","carb"],
    "burger bun":["gluten","carb"],
    "buns":["gluten","carb"],
    "bun":["gluten","carb"],
    "bread roll":["gluten","carb"],
    "roll":["gluten","carb"],
    "baguette":["gluten","carb"],
    "naan bread":["gluten","dairy","carb"],
    "naan":["gluten","dairy","carb"],
    "pitta":["gluten","carb"],
    "wrap":["gluten","carb"],
    "tortilla":["gluten","carb"],
    "english muffin":["gluten","carb"],
    "croissant":["gluten","dairy","egg","carb","high_fat"],
    "crumpet":["gluten","carb"],
    "bagel":["gluten","carb"],
    "flour":["gluten","carb"],
    "plain flour":["gluten","carb"],
    "self raising flour":["gluten","carb"],
    "self-raising flour":["gluten","carb"],
    "all purpose flour":["gluten","carb"],
    "bread flour":["gluten","carb"],
    "strong white bread flour":["gluten","carb"],
    "wheat flour":["gluten","carb"],
    "white flour":["gluten","carb"],
    "white wheat flour":["gluten","carb"],
    "cornflour":["carb"],
    "corn flour":["carb"],
    "cornstarch":["carb"],
    "corn starch":["carb"],
    "breadcrumb":["gluten","carb"],
    "puff pastry":["gluten","dairy","high_fat","carb"],
    "shortcrust pastry":["gluten","dairy","high_fat","carb"],
    "pastry":["gluten","dairy","high_fat","carb"],
    "stuffing":["gluten","carb"],
    "dumpling mix":["gluten","high_fat","carb"],
    "fajita kit":["gluten","carb"],
    "supermarket fajita dinner kit":["gluten","carb"],
    "taco kit":["gluten","carb"],
    "taco dinner kit":["gluten","carb"],
    "yorkshire pudding":["gluten","egg","dairy","lactose","carb"],
    "yorkshire puds":["gluten","egg","dairy","lactose","carb"],
    "white sauce":["dairy","lactose","gluten","high_fat"],
    "pasta bake sauce":["dairy","lactose"],
    "tikka masala sauce":["dairy","lactose"],
    "curry sauce":[],
    "stir fry sauce":["gluten","soya"],
    "enchilada sauce":[],
    "okonomiyaki sauce":["gluten","soya","egg","fish"],
    "nuoc cham":["fish"],
    "soy sauce":["gluten","soya"],
    "dark soy sauce":["gluten","soya"],
    "light soy sauce":["gluten","soya"],
    "hoisin sauce":["gluten","soya"],
    "oyster sauce":["shellfish","gluten"],
    "fish sauce":["fish"],
    "vegetarian worcestershire sauce":[],
    "worcestershire sauce":["fish"],
    "tartare sauce":["egg","dairy"],
    "coleslaw":["egg","dairy","high_fat"],
    "mayonnaise":["egg","high_fat"],
    "mayo":["egg","high_fat"],
    "pesto":["dairy","nut","high_fat"],
    "peanut butter":["nut","legume","high_fat"],
    "bacon":["meat","pork","high_fat"],
    "bacon lardon":["meat","pork","high_fat"],
    "bacon rasher":["meat","pork","high_fat"],
    "pigs in blankets":["meat","pork","gluten","high_fat"],
    "ham":["meat","pork"],
    "gammon":["meat","pork"],
    "chorizo":["meat","pork","high_fat"],
    "pepperoni":["meat","pork","high_fat"],
    "salami":["meat","pork","high_fat"],
    "pancetta":["meat","pork","high_fat"],
    "prosciutto":["meat","pork"],
    "sausage":["meat","pork","gluten","high_fat"],
    "pork sausage":["meat","pork","gluten","high_fat"],
    "veggie sausage":["gluten","soya"],
    "vegan sausage":["gluten","soya"],
    "veggie burger":["gluten","soya"],
    "veggie finger":["gluten","carb"],
    "meat free mince":["soya"],
    "meat-free mince":["soya"],
    "quorn mince":["egg"],
    "quorn":["egg"],
    "falafel":["legume"],
    "pork":["meat","pork"],
    "pork mince":["meat","pork"],
    "pork chop":["meat","pork"],
    "beef":["meat"],
    "beef mince":["meat"],
    "ground beef":["meat"],
    "ground beef meat":["meat"],
    "stewing beef":["meat"],
    "beef burger":["meat","gluten","high_fat"],
    "steak":["meat"],
    "veal":["meat"],
    "venison":["meat"],
    "rabbit":["meat"],
    "goat cheese":["dairy","high_fat"],
    "vegetarian goat cheese":["dairy","high_fat"],
    "goat":["meat"],
    "lamb":["meat"],
    "lamb mince":["meat"],
    "meatball":["meat","gluten"],
    "hot dog":["meat","pork","gluten","high_fat"],
    "chicken":["poultry"],
    "chicken breast":["poultry"],
    "chicken thigh":["poultry"],
    "chicken wing":["poultry"],
    "chicken drumstick":["poultry"],
    "chicken legs":["poultry"],
    "turkey":["poultry"],
    "duck":["poultry"],
    "beef stock":["meat"],
    "beef broth":["meat"],
    "lamb stock":["meat"],
    "chicken stock":["poultry"],
    "chicken broth":["poultry"],
    "pork stock":["meat","pork"],
    "fish stock":["fish"],
    "dashi stock":["fish"],
    "bonito flake":["fish"],
    "beef gravy":["meat","gluten"],
    "chicken gravy":["poultry","gluten"],
    "onion gravy":["gluten"],
    "gravy":["gluten"],
    "vegetable stock":[],
    "veg stock":[],
    "vegetable stock cube":[],
    "vegetable broth":[],
    "vegetable soup":[],
    "ready made soup":[],
    "stock":[],
    "hot stock":[],
    "stock cube":[],
    "broth":["meat"],
    "bouillon cube":["gluten"],
    "gelatin":["meat","pork"],
    "gelatine":["meat","pork"],
    "lard":["meat","pork","high_fat"],
    "vegetarian suet":["high_fat"],
    "vegetable suet":["high_fat"],
    "suet":["meat","high_fat"],
    "salmon":["fish"],
    "smoked salmon":["fish"],
    "cod":["fish"],
    "haddock":["fish"],
    "tuna":["fish"],
    "mackerel":["fish"],
    "sardine":["fish"],
    "anchovy":["fish"],
    "anchovy fillet":["fish"],
    "sole fillet":["fish"],
    "halibut fillet":["fish"],
    "sea bass":["fish"],
    "white fish":["fish"],
    "fish fillet":["fish"],
    "white fish fillet":["fish"],
    "mixed fish pie mix":["fish","shellfish","dairy"],
    "breaded fish fillet":["fish","gluten"],
    "battered cod":["fish","gluten"],
    "breaded cod":["fish","gluten"],
    "fish finger":["fish","gluten"],
    "prawn":["shellfish"],
    "prawns":["shellfish"],
    "prawn cracker":["shellfish","gluten"],
    "shrimp":["shellfish"],
    "crab":["shellfish"],
    "lobster":["shellfish"],
    "mussel":["shellfish"],
    "squid":["shellfish"],
    "scallop":["shellfish"],
    "oyster":["shellfish"],
    "octopus":["shellfish"],
    "scampi":["shellfish","gluten"],
    "oat milk":["carb"],
    "oat drink":["carb"],
    "vegan oat cream":["high_fat"],
    "oat cream":["high_fat"],
    "vegan cream":["high_fat"],
    "soya cream":["soya","high_fat"],
    "soy cream":["soya","high_fat"],
    "almond milk":["nut"],
    "soy milk":["soya","legume"],
    "soya milk":["soya","legume"],
    "rice milk":["carb"],
    "vegan cheese":["high_fat"],
    "vegan butter":["high_fat"],
    "dairy free butter":["high_fat"],
    "dairy free cheese":["high_fat"],
    "milk":["dairy","lactose"],
    "whole milk":["dairy","lactose"],
    "semi skimmed milk":["dairy","lactose"],
    "condensed milk":["dairy","lactose","sugar"],
    "evaporated milk":["dairy","lactose"],
    "buttermilk":["dairy","lactose"],
    "butter bean":["legume"],
    "butterbean":["legume"],
    "butter":["dairy","lactose","high_fat"],
    "salted butter":["dairy","lactose","high_fat"],
    "unsalted butter":["dairy","lactose","high_fat"],
    "buttercream":["dairy","lactose","sugar","high_fat"],
    "margarine":["high_fat"],
    "coconut cream":["high_fat"],
    "cream":["dairy","lactose","high_fat"],
    "double cream":["dairy","lactose","high_fat"],
    "single cream":["dairy","lactose","high_fat"],
    "heavy cream":["dairy","lactose","high_fat"],
    "sour cream":["dairy","lactose","high_fat"],
    "creme fraiche":["dairy","lactose","high_fat"],
    "tzatziki":["dairy","lactose"],
    "yoghurt":["dairy","lactose"],
    "yogurt":["dairy","lactose"],
    "greek yogurt":["dairy","lactose"],
    "plain yogurt":["dairy","lactose"],
    "cheese":["dairy","high_fat"],
    "cheddar":["dairy","high_fat"],
    "cheddar cheese":["dairy","high_fat"],
    "mature cheddar":["dairy","high_fat"],
    "mozzarella":["dairy","lactose","high_fat"],
    "burrata":["dairy","lactose","high_fat"],
    "parmesan":["dairy","high_fat"],
    "pecorino":["dairy","high_fat"],
    "pecorino romano":["dairy","high_fat"],
    "gruyere":["dairy","high_fat"],
    "feta":["dairy","high_fat"],
    "halloumi":["dairy","high_fat"],
    "brie":["dairy","high_fat"],
    "camembert":["dairy","high_fat"],
    "ricotta":["dairy","lactose"],
    "mascarpone":["dairy","lactose","high_fat"],
    "cream cheese":["dairy","lactose","high_fat"],
    "cottage cheese":["dairy","lactose"],
    "paneer":["dairy","high_fat"],
    "ghee":["dairy","high_fat"],
    "bechamel sauce":["dairy","lactose","gluten","high_fat"],
    "whey":["dairy","lactose"],
    "casein":["dairy"],
    "lactose":["dairy","lactose"],
    "caesar dressing":["dairy","egg","fish","high_fat"],
    "ranch":["dairy","egg","high_fat"],
    "custard powder":["cornflour"],
    "custard":["dairy","lactose","egg","sugar"],
    "ice cream":["dairy","lactose","sugar","high_fat"],
    "cheesecake":["dairy","lactose","gluten","sugar","high_fat"],
    "quiche":["gluten","egg","dairy","high_fat","carb"],
    "strawberry gateau":["dairy","lactose","egg","gluten","sugar"],
    "black forest gateau":["dairy","lactose","egg","gluten","sugar"],
    "gluten free pizza base":["carb"],
    "pizza":["gluten","dairy","carb","high_fat"],
    "eggplant":[],
    "egg":["egg"],
    "eggs":["egg"],
    "free range eggs":["egg"],
    "egg white":["egg"],
    "yolk":["egg"],
    "egg yolk":["egg"],
    "meringue":["egg","sugar"],
    "honey":["honey","sugar"],
    "sugar":["sugar","carb"],
    "caster sugar":["sugar","carb"],
    "brown sugar":["sugar","carb"],
    "dark brown sugar":["sugar","carb"],
    "icing sugar":["sugar","carb"],
    "powdered sugar":["sugar","carb"],
    "demerara sugar":["sugar","carb"],
    "granulated sugar":["sugar","carb"],
    "golden syrup":["sugar","carb"],
    "maple syrup":["sugar","carb"],
    "black treacle":["sugar","carb"],
    "molasse":["sugar","carb"],
    "molasses":["sugar","carb"],
    "marshmallow":["meat","sugar"],
    "caramel":["dairy","sugar","carb"],
    "chocolate":["dairy","sugar","high_fat"],
    "milk chocolate":["dairy","lactose","sugar","high_fat"],
    "white chocolate":["dairy","lactose","sugar","high_fat"],
    "dark chocolate":["sugar","high_fat"],
    "cocoa":[],
    "cocoa powder":[],
    "cranberry sauce":["sugar"],
    "sweet and sour sauce":["sugar"],
    "sweet sour sauce":["sugar"],
    "mango chutney":["sugar"],
    "chutney":["sugar"],
    "jam":["sugar"],
    "ketchup":["sugar"],
    "brown sauce":[],
    "barbecue sauce":["sugar"],
    "bbq sauce":["sugar"],
    "burger sauce":["egg","sugar","high_fat"],
    "buffalo sauce":["dairy","high_fat"],
    "salsa":[],
    "balsamic glaze":["sugar"],
    "balsamic":[],
    "horseradish":[],
    "dijon":[],
    "mustard":[],
    "tomato puree":[],
    "tomato paste":[],
    "chopped tomato":[],
    "plum tomato":[],
    "canned tomato":[],
    "tinned tomato":[],
    "passata":[],
    "tomato sauce":[],
    "garlic":[],
    "garlic clove":[],
    "garlic powder":[],
    "onion":[],
    "red onion":[],
    "spring onion":[],
    "scallion":[],
    "shallot":[],
    "leek":[],
    "carrot":[],
    "celery":[],
    "pepper":[],
    "red pepper":[],
    "chilli":[],
    "red chilli":[],
    "chilli powder":[],
    "chili powder":[],
    "chilly":[],
    "aubergine":[],
    "courgette":[],
    "zucchini":[],
    "butternut squash":[],
    "squash":[],
    "pumpkin puree":[],
    "pumpkin":[],
    "swede":[],
    "parsnip":[],
    "asparagus":[],
    "beetroot":[],
    "radish":[],
    "radishe":[],
    "pak choi":[],
    "kale":[],
    "cavolo nero":[],
    "rocket":[],
    "cress":[],
    "beansprout":[],
    "samphire":[],
    "pea shoot":[],
    "olive":[],
    "caper":[],
    "nori":[],
    "vegetarian kimchi":[],
    "kimchi":["fish"],
    "potato":["carb"],
    "baking potato":["carb"],
    "new potato":["carb"],
    "baby new potato":["carb"],
    "sweet potato":["carb"],
    "frozen chip":["carb"],
    "frozen chunky chip":["carb"],
    "frozen fry":["carb"],
    "frozen french fry":["carb"],
    "frozen skin on fry":["carb"],
    "fries":["carb"],
    "oven chips":["carb"],
    "potato wedge":["carb"],
    "hash brown":["carb"],
    "gnocchi":["gluten","carb"],
    "plantain":["carb"],
    "hominy":["carb"],
    "broccoli":[],
    "cauliflower":[],
    "cabbage":[],
    "sprout":[],
    "sprouts":[],
    "spinach":[],
    "lettuce":[],
    "side salad":[],
    "salad":[],
    "cucumber":[],
    "tomato":[],
    "mushroom":[],
    "stir fry veg":[],
    "stir fry vegetable":[],
    "frozen veg":[],
    "cooked vegetable":[],
    "mixed veg":[],
    "mixed vegetable":[],
    "roasting vegetable":[],
    "sweetcorn":["carb"],
    "corn":["carb"],
    "peas":["legume"],
    "frozen peas":["legume"],
    "green bean":["legume"],
    "baked bean":["legume","sugar"],
    "kidney bean":["legume"],
    "black bean":["legume"],
    "broad bean":["legume"],
    "haricot bean":["legume"],
    "mixed bean":["legume"],
    "cannellini bean":["legume"],
    "black eyed pea":["legume"],
    "chickpea pasta":["legume","carb"],
    "lentil pasta":["legume","carb"],
    "gluten free pasta":["carb"],
    "gluten free tamari":["soya"],
    "tamari":["soya"],
    "gluten free teriyaki sauce":["soya"],
    "teriyaki sauce":["gluten","soya"],
    "sweet soy glaze":["gluten","soya"],
    "kecap manis":["gluten","soya"],
    "gochujang":["gluten","soya"],
    "doubanjiang":["gluten","soya"],
    "miso paste":["legume","soya"],
    "miso":["legume","soya"],
    "edamame":["legume","soya"],
    "fermented red bean curd":["legume","soya"],
    "chickpea":["legume"],
    "lentil":["legume"],
    "green lentil":["legume"],
    "red lentil":["legume"],
    "tofu":["legume","soya"],
    "tempeh":["legume","soya"],
    "poppadom":["legume"],
    "tortilla chip":["carb","high_fat"],
    "taco shell":["carb"],
    "rice":["carb"],
    "basmati rice":["carb"],
    "jasmine rice":["carb"],
    "long grain rice":["carb"],
    "risotto rice":["carb"],
    "arborio rice":["carb"],
    "sushi rice":["carb"],
    "quinoa":["carb"],
    "mixed grain":["carb"],
    "rice flour":["carb"],
    "gram flour":["legume","carb"],
    "polenta":["carb"],
    "cornmeal":["carb"],
    "maize meal":["carb"],
    "semolina":["gluten","carb"],
    "bulgur wheat":["gluten","carb"],
    "pearl barley":["gluten","carb"],
    "rye":["gluten","carb"],
    "sourdough":["gluten","carb"],
    "flatbread":["gluten","carb"],
    "brioche":["gluten","dairy","egg","carb","high_fat"],
    "crouton":["gluten","carb"],
    "toast":["gluten","carb"],
    "muffin":["gluten","egg","dairy","carb"],
    "digestive":["gluten","sugar","carb"],
    "granola":["gluten","sugar","carb"],
    "pancake":["gluten","egg","dairy","carb"],
    "cracker":["gluten","carb"],
    "weetabix":["gluten","carb"],
    "cornflake":["gluten","carb"],
    "sub roll":["gluten","carb"],
    "soft roll":["gluten","carb"],
    "ciabatta roll":["gluten","carb"],
    "ciabatta loaf":["gluten","carb"],
    "ciabatta bread":["gluten","carb"],
    "ciabatta":["gluten","carb"],
    "crusty loaf":["gluten","carb"],
    "crusty loave":["gluten","carb"],
    "sponge finger":["gluten","egg","sugar","carb"],
    "sponge cake":["gluten","egg","dairy","sugar","carb"],
    "shortbread":["gluten","dairy","sugar","high_fat","carb"],
    "cannelloni":["gluten","carb"],
    "pappardelle":["gluten","egg","carb"],
    "ramen":["gluten","carb"],
    "dumpling wrapper":["gluten","carb"],
    "wonton wrapper":["gluten","carb"],
    "gyoza wrapper":["gluten","carb"],
    "dumpling":["gluten","carb"],
    "spring roll":["gluten","carb"],
    "marmite":["gluten","celery"],
    "oats":["gluten","carb"],
    "oat":["gluten","carb"],
    "porridge oats":["gluten","carb"],
    "rolled oats":["gluten","carb"],
    "apple":[],
    "banana":[],
    "orange":[],
    "satsuma":[],
    "lemon":[],
    "lemon juice":[],
    "lime":[],
    "lime juice":[],
    "pear":[],
    "peach":[],
    "peache":[],
    "plum":[],
    "mango":[],
    "pineapple":[],
    "rhubarb":[],
    "cherry":[],
    "grape":[],
    "lychee":[],
    "papaya":[],
    "berry":[],
    "berries":[],
    "blueberry":[],
    "raspberry":[],
    "strawberry":[],
    "blackberry":[],
    "pomegranate seed":[],
    "ackee":[],
    "dried fruit":["sugar"],
    "apricot":["sugar"],
    "date":["sugar"],
    "orange juice":["sugar"],
    "avocado":[],
    "basil":[],
    "parsley":[],
    "coriander":[],
    "cilantro":[],
    "mint":[],
    "thyme":[],
    "rosemary":[],
    "oregano":[],
    "sage":[],
    "dill":[],
    "chive":[],
    "tarragon":[],
    "marjoram":[],
    "italian herb":[],
    "mediterranean herb":[],
    "mixed herb":[],
    "cumin":[],
    "ground cumin":[],
    "paprika":[],
    "turmeric":[],
    "ginger":[],
    "ground ginger":[],
    "cinnamon":[],
    "ground cinnamon":[],
    "nutmeg":[],
    "cardamom":[],
    "clove":[],
    "allspice":[],
    "cayenne pepper":[],
    "cayenne":[],
    "curry powder":[],
    "curry leaf":[],
    "curry leaves":[],
    "lemongrass":[],
    "tamarind":[],
    "pul biber":[],
    "chana masala spice":[],
    "haleem spice":[],
    "ready made curry":[],
    "garam masala":[],
    "mace":[],
    "jalapeno":[],
    "jalapeno pepper":[],
    "citric acid":[],
    "hot sauce":[],
    "hotsauce":[],
    "hot pepper sauce":[],
    "ras el hanout":[],
    "chinese five spice":[],
    "mixed spice":[],
    "sumac":[],
    "saffron":[],
    "fennel seed":[],
    "star anise":[],
    "anise":[],
    "juniper berry":[],
    "berbere":[],
    "harissa":[],
    "chipotle paste":[],
    "achiote paste":[],
    "jerk seasoning":[],
    "fajita seasoning":[],
    "taco seasoning":[],
    "cajun seasoning":[],
    "shawarma spice":[],
    "mild curry paste":[],
    "mild tikka curry paste":[],
    "tikka paste":[],
    "rogan josh paste":[],
    "tandoori paste":[],
    "vindaloo curry paste":[],
    "biryani spice paste":[],
    "korma paste":["nut"],
    "red curry paste":["shellfish","fish"],
    "green curry paste":["shellfish","fish"],
    "massaman curry paste":["shellfish","fish"],
    "laksa paste":["shellfish","fish"],
    "mole paste":["nut","sesame"],
    "black pepper":[],
    "peppercorn":[],
    "salt":[],
    "sea salt":[],
    "kosher salt":[],
    "olive oil":["high_fat"],
    "extra virgin olive oil":["high_fat"],
    "vegetable oil":["high_fat"],
    "sunflower oil":["high_fat"],
    "rapeseed oil":["high_fat"],
    "coconut oil":["high_fat"],
    "neutral oil":["high_fat"],
    "cooking oil":["high_fat"],
    "truffle oil":["high_fat"],
    "palm oil":["high_fat"],
    "sesame seed oil":["sesame","high_fat"],
    "sesame oil":["sesame","high_fat"],
    "sesame seed":["sesame"],
    "tahini":["sesame","high_fat"],
    "oil":["high_fat"],
    "chia seed":[],
    "egusi seed":[],
    "seed":[],
    "coconut milk":["high_fat"],
    "vinegar":[],
    "water":[],
    "ice":[],
    "ice cube":[],
    "coffee":[],
    "espresso":[],
    "xanthan gum":[],
    "food colouring":[],
    "kitchen foil":[],
    "baking parchment":[],
    "almond":["nut"],
    "flaked almond":["nut"],
    "walnut":["nut"],
    "cashew":["nut"],
    "cashew nuts":["nut"],
    "peanut":["nut","legume"],
    "roasted peanut":["nut","legume"],
    "pistachio":["nut"],
    "hazelnut":["nut"],
    "pecan":["nut"],
    "pine nuts":["nut"],
    "nuts":["nut"],
    "wine":["alcohol"],
    "red wine":["alcohol"],
    "white wine":["alcohol"],
    "sweet vermouth":["alcohol"],
    "beer":["alcohol","gluten"],
    "lager":["alcohol","gluten"],
    "ale":["alcohol","gluten"],
    "cider":["alcohol"],
    "spiced rum":["alcohol"],
    "mirin":["alcohol"],
    "brandy":["alcohol"],
    "sherry":["alcohol"],
    "vodka":["alcohol"],
    "pernod":["alcohol"],
    "bicarbonate of soda":[],
    "bicarbonate soda":[],
    "bicarbonate":[],
    "baking soda":[],
    "baking powder":[],
    "yeast":[],
    "vanilla":[],
    "vanilla extract":[],
    "leaf":[],
    "leave":[],
    "bayleaf":[],
    "stick":[],
    "raisin":["sugar"],
    "sultana":["sugar"],
    "guacamole":["high_fat"],
    "hummus":["legume","sesame"],
    "curry paste":[],
    "tikka curry paste":[],
    "curry":[],
    "pot soup":[],
    "soup":[],
    "stir fry veg":[],
    "stir fry vegetable":[],
    "stir fry":[],
    "veg":[],
    "vegetable":[],
    "fruit":[],
    "chip":["carb"],
    "arugula":[],
    "collard green":[],
    "curcuma":[],
    "tumeric":[],
    "caraway":[],
    "sriracha":[],
    "chile":[],
    "chily":[],
    "sweet chili sauce":["sugar"],
    "black tea":[],
    "tea":[],
    "scoby":[],
    "kombucha scoby":[],
    "starter liquid":[],
    "pickle":[],
    "pickles":[],
    "gherkin":[],
    "gherkins":[],
    "popcorn kernel":["carb"],
    "shredded coconut":["high_fat"],
    "coconut":["high_fat"],
    "sesame":["sesame"],
    "bouillon":["gluten"],
    "parmigiano":["dairy","high_fat"],
    "oatmeal":["gluten","carb"],
    "bechamel":["dairy","lactose","gluten","high_fat"],
    "dough":["gluten","carb"],
    "biscuit":["gluten","dairy","sugar","carb"],
    "gingerbread":["gluten","sugar","carb"],
    "jelly":["meat","sugar"],
    "animal fat":["meat","high_fat"],
    "pig s ear":["meat","pork"],
    "rib rack":["meat","pork"],
    "rasher":["meat","pork","high_fat"],
    "taco meat":["meat"],
    "hotdog":["meat","pork","gluten","high_fat"],
    "breast":["poultry"],
    "thigh":["poultry"],
    "meat":["meat"],
    "seafood":["shellfish","fish"],
    "fish":["fish"],
    "trout":["fish"]
  };
  const ALLERGEN_SAFE_WORDS=/^(?:onion|garlic|tomato|carrot|potato|broccoli|cauliflower|cabbage|spinach|lettuce|cucumber|pepper|mushroom|courgette|aubergine|eggplant|leek|parsnip|swede|celery|beetroot|radish|apple|banana|orange|satsuma|clementine|lemon|lime|pear|peach|plum|mango|pineapple|rhubarb|cherry|grape|berry|berries|strawberry|blueberry|raspberry|blackberry|avocado|herb|basil|parsley|coriander|cilantro|mint|thyme|rosemary|oregano|sage|dill|tarragon|marjoram|cumin|paprika|turmeric|ginger|cinnamon|nutmeg|cardamom|clove|allspice|chilli|chillies|cayenne|sumac|saffron|salt|peppercorn|black pepper|water|ice|vinegar|olive oil|vegetable oil|sunflower oil|rapeseed oil|coconut oil|neutral oil|coconut milk|rice|quinoa|cornflour|cornstarch|polenta|chickpea|lentil|bean|pea|tofu|olive|caper|coffee|espresso|cocoa|xanthan gum|veg|vegetable|fruit)$/;
  const ALLERGEN_KEYS_SORTED=Object.entries(INGREDIENT_ALLERGEN_EXACT).sort((a,b)=>b[0].length-a[0].length);
  function getIngredientAllergens(raw){
    const text=typeof raw==="string"?raw:(raw?.name||raw?.display||"");
    const clean=String(text||"")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g,"")
      .toLowerCase()
      .replace(/[\u00bc-\u00be\u2150-\u215e]/g," ")
      .replace(/\([^)]*\)/g," ")
      .replace(/\bgluten[- ]free\b/g,"gluten free")
      .replace(/\bdairy[- ]free\b/g,"dairy free")
      .replace(/\bmeat[- ]free\b/g,"meat free")
      .replace(/\bplant[- ]based\b/g,"plant based")
      .replace(/\bstir[- ]fry\b/g,"stir fry")
      .replace(/\bhot[- ]dogs?\b/g,"hotdog")
      .replace(/\bready[- ]to[- ]eat\b/g,"")
      .replace(/\bready[- ]made\b/g,"")
      .replace(/\bready[- ]cooked\b/g,"")
      .replace(/\bshelf[- ]stable\b/g,"")
      .replace(/\bfive[- ]spice\b/g,"five spice")
      .replace(/\bself[- ]raising\b/g,"self raising")
      .replace(/\bhot pepper sauce\b/g,"hot pepper sauce")
      .replace(/\bhot sauce\b/g,"hotsauce")
      .replace(/^\s*(?:[x×]\s*)?\d+(?:[.,\/–-]\d+)?\s*(?:k?g|ml|l|tbsp?|tbs|tsp|cups?|pints?|cans?|tins?|pots?|jars?|bags?|packets?|pack|bunches?|cloves?|sprigs?|handful|pinch(?:es)?|to taste|for frying)\b\.?\s*/gi,"")
      .replace(/\b(?:freshly|finely|roughly|peeled|deseeded|stoned|pitted|halved|quartered|trimmed|washed|rinsed|drained|thawed|defrosted|crushed|grated|melted|chopped|diced|sliced|minced|ground|beaten|toasted|steamed|mashed|cubed|chunked|chunky|thinly|thickly|coarsely|torn|shelled|pin[- ]boned|skinless|boneless|skin[- ]on|bone[- ]in|free[- ]range|unsalted|salted|reduced[- ]salt|low[- ]salt|unsweetened|sweetened|certified|prepared|chilled|frozen|fresh|large|medium|small|tinned|canned|dried|smoked|cooked|uncooked|lean|ripe|firm|mild|hot|cold|warm|boiling|leftover|optional|divided|to taste|for frying|for glazing|for sealing|for dusting|to serve|for the pan|for the tray|into|thick|cubes?|slices?|pieces?|chunks?|wedges?|strips?|lengths?|cm|of|in|with)\b/gi," ")
      .replace(/[^a-z0-9\s-]/g," ")
      .replace(/\s+/g," ").trim();
    const norm=normalizeName(clean||text);
    const canon=canonicalIngredientId(clean||text);
    const candidates=[norm,canon,clean,norm.replace(/s$/,""),canon.replace(/s$/,"")].filter(Boolean);
    for(const cand of candidates){
      if(Object.prototype.hasOwnProperty.call(INGREDIENT_ALLERGEN_EXACT,cand)){
        return{known:true,tags:[...INGREDIENT_ALLERGEN_EXACT[cand]],key:cand};
      }
    }
    const inferredTags=new Set();
    let matchedKey="";
    let remNorm=norm;
    let remClean=clean;
    for(const [k,tags] of ALLERGEN_KEYS_SORTED){
      if(k.length>=3&&(remNorm.includes(k)||remClean.includes(k))){
        const rx=new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}(?:s|es)?\\b`,"i");
        if(rx.test(remNorm)||rx.test(remClean)){
          tags.forEach(t=>inferredTags.add(t));
          matchedKey=matchedKey||k;
          remNorm=remNorm.replace(rx," ").replace(/\s+/g," ").trim();
          remClean=remClean.replace(rx," ").replace(/\s+/g," ").trim();
        }
      }
    }
    if(matchedKey||inferredTags.size)return{known:true,tags:[...inferredTags],key:matchedKey||norm};
    if(ALLERGEN_SAFE_WORDS.test(norm)||ALLERGEN_SAFE_WORDS.test(canon))return{known:true,tags:[],key:norm};
    return{known:false,tags:[],key:norm||String(text||"").trim().toLowerCase()};
  }
  function applyDietaryRestrictions(recipe,requirements=[]){
    const reqs=Array.isArray(requirements)?requirements.filter(Boolean):[];
    const items=Array.isArray(recipe?.ingredients)?recipe.ingredients:[];
    const violations=[];
    const unknownIngredients=[];
    for(const item of items){
      const rawName=typeof item==="string"?item:(item?.name||item?.display||"");
      if(!rawName)continue;
      const info=getIngredientAllergens(rawName);
      if(!info.known){
        unknownIngredients.push(String(rawName).trim());
      }
      const normItem=normalizeName(rawName);
      for(const requirement of reqs){
        const rule=DIETARY_REQUIREMENTS[requirement];
        if(!rule)continue;
        if(rule.forbiddenTags&&info.tags.some(t=>rule.forbiddenTags.includes(t))){
          violations.push(rule.label);
        }else if(!info.known&&rule.forbidden?.length){
          for(const forbidden of rule.forbidden){
            const escaped=forbidden.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
            if(new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`,"i").test(normItem))violations.push(rule.label);
          }
        }
      }
    }
    if(recipe?.dietary&&typeof recipe.dietary==="object"){
      const flagMap={vegetarian:"vegetarian",vegan:"vegan","gluten-free":"glutenFree","dairy-free":"dairyFree"};
      for(const requirement of reqs){
        const prop=flagMap[requirement];
        if(prop&&recipe.dietary[prop]===false){
          const label=DIETARY_REQUIREMENTS[requirement]?.label;
          if(label)violations.push(label);
        }
      }
    }
    const uniqueViolations=[...new Set(violations)];
    const uniqueUnknown=[...new Set(unknownIngredients)];
    let status="suitable";
    if(reqs.length>0){
      if(uniqueViolations.length>0)status="unsafe";
      else if(uniqueUnknown.length>0)status="unknown";
    }
    const allowed=reqs.length===0||(uniqueViolations.length===0&&uniqueUnknown.length===0&&items.length>0);
    return{
      allowed,
      status,
      violations:uniqueViolations,
      unknownIngredients:uniqueUnknown,
      checkLabelNote:"Always check the label"
    }
  }
  function rankRecipes(recipes=[],preferences={},requirements=[]){
    const unique=deduplicateRecipes(recipes);
    return unique.map(recipe=>{
      const dietary=applyDietaryRestrictions(recipe,requirements);
      if(!dietary.allowed)return null;
      let score=0,matched=0;
      const explanations=[];
      const ingPrefs=preferences?.ingredients||{};
      const ingredients=[...new Map((recipe.ingredients||[]).map(item=>{
        const name=typeof item==="string"?item:(item.name||item.display||"");
        return[canonicalIngredientId(name),item]
      })).entries()];
      for(const [id,item] of ingredients){
        const name=typeof item==="string"?item:(item.name||item.display||"");
        const canonKey=canonicalBatchNorm(name);
        const normName=normalizeName(name);
        const baseProtein=(!/\b(?:stock|broth|bouillon|cube)\b/.test(canonKey)&&/^(chicken|beef|pork|lamb|turkey|duck|salmon|cod|haddock|tuna|prawns?|tofu|quorn)\b/.exec(canonKey)?.[1])||"";
        const level=ingPrefs[id]||ingPrefs[normName]||ingPrefs[canonKey]||(baseProtein?ingPrefs[baseProtein]:"")||"NEUTRAL";
        if(level==="EXCLUDE")return null;
        if(level==="LOVE"){score+=20;matched++;explanations.push(`Because you love ${name}`)}
        else if(level==="LIKE"){score+=10;matched++;explanations.push(`Because you like ${name}`)}
        else if(level==="DISLIKE"){score-=20;explanations.push(`You usually avoid ${name}`)}
      }
      const cuisine=normalizeName(recipe.cuisine||recipe.strArea||"");
      if(cuisine&&preferences.cuisines?.[cuisine]){
        const cLvl=preferences.cuisines[cuisine];
        if(cLvl==="EXCLUDE")return null;
        if(cLvl==="DISLIKE")score-=15;
        else if(cLvl==="LOVE"||cLvl==="LIKE"||cLvl===true){score+=(cLvl==="LOVE"?16:10);matched++;explanations.push(`A cuisine you like`);}
      }
      const method=normalizeName(recipe.method||recipe.cookingMethod||"");
      if(method&&preferences.methods?.[method]){
        const mLvl=preferences.methods[method];
        if(mLvl==="EXCLUDE")return null;
        if(mLvl==="DISLIKE")score-=10;
        else if(mLvl==="LOVE"||mLvl==="LIKE"||mLvl===true){score+=(mLvl==="LOVE"?8:5);matched++;explanations.push(`A cooking method you like`);}
      }
      const normalized=ingredients.length?score/ingredients.length:0;
      return{...recipe,rankScore:normalized,rankRawScore:score,preferenceExplanation:explanations.slice(0,3)}
    }).filter(Boolean).sort((a,b)=>
      (b.rankScore||0)-(a.rankScore||0)||
      (a.ingredients?.length||0)-(b.ingredients?.length||0)||
      String(a.name).localeCompare(String(b.name))
    )
  }
  function deduplicateRecipes(recipes=[]){
    const seen=new Map();
    for(const recipe of recipes||[]){
      const id=String(recipe.id||recipe.recipeId||"");
      const key=id||normalizeName(recipe.name);
      if(!seen.has(key))seen.set(key,recipe)
    }
    return[...seen.values()]
  }
  const NUMBER_WORDS={
    zero:0,a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
    eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,
    half:0.5,quarter:0.25,couple:2,dozen:12
  };
  const VOICE_COMPOUNDS=[
    "salt and vinegar crisps","cheese and onion crisps","sour cream and chive crisps",
    "sage and onion stuffing","sweet and sour sauce","sweet and sour chicken",
    "salt and vinegar","cheese and onion","sweet and sour","macaroni and cheese","mac and cheese",
    "fish and chips","pigs in blankets","bacon and egg","peaches and cream","strawberries and cream",
    "gin and tonic","bangers and mash","sage and onion","garlic and herb","tomato and basil",
    "sour cream and chive","sweet potato","sweet potatoes","jacket potato","jacket potatoes",
    "baby potatoes","new potatoes","roast potatoes","mashed potato","mashed potatoes",
    "baked beans","kidney beans","black beans","butter beans","cannellini beans","green beans",
    "broad beans","runner beans","spring onion","spring onions","red onion","red onions",
    "peanut butter","almond butter","olive oil","vegetable oil","sunflower oil","sesame oil","coconut oil",
    "coconut milk","oat milk","almond milk","soya milk","soy milk","semi skimmed milk","semi-skimmed milk",
    "whole milk","skimmed milk","condensed milk","evaporated milk","sour cream","double cream",
    "single cream","clotted cream","whipping cream","cream cheese","cottage cheese","goat cheese",
    "goats cheese","blue cheese","cheddar cheese","feta cheese","halloumi cheese","parmesan cheese",
    "ice cream","fish fingers","oven chips","yorkshire pudding","yorkshire puddings",
    "puff pastry","shortcrust pastry","toilet roll","toilet paper","kitchen roll","kitchen towel",
    "tin foil","aluminium foil","aluminum foil","cling film","bin bag","bin bags","bin liner","bin liners",
    "washing up liquid","washing powder","laundry detergent","fabric conditioner","dishwasher tablets",
    "cat food","dog food","pet food","cat litter","baby wipes","baby food","shower gel",
    "tomato puree","tomato paste","chopped tomatoes","plum tomatoes","cherry tomatoes","vine tomatoes",
    "hot sauce","soy sauce","oyster sauce","worcestershire sauce","brown sauce","tomato sauce",
    "pasta sauce","curry sauce","mint sauce","apple sauce","cranberry sauce","sweet chilli sauce",
    "chilli powder","curry powder","garam masala","five spice","black pepper","mixed herbs","bay leaves",
    "corned beef","smoked salmon","sea bass","king prawns","chicken breast","chicken breasts",
    "chicken thigh","chicken thighs","chicken wing","chicken wings","chicken drumstick","chicken drumsticks",
    "whole chicken","beef mince","turkey mince","lamb mince","pork mince","pork chop","pork chops",
    "lamb chop","lamb chops","lamb shank","pork belly","quality street","hot chocolate",
    "sparkling water","still water","tonic water","ginger beer","ginger ale",
    "orange juice","apple juice","pineapple juice","cranberry juice","grapefruit juice","grape juice",
    "garlic bread","banana bread","tiger bread","soda bread","sourdough bread","brown bread",
    "white bread","wholemeal bread","seeded bread","free range eggs","corn flakes","cornflakes",
    "bran flakes","porridge oats","rice krispies","french fries","hash browns","onion rings",
    "garlic butter","salted butter","unsalted butter","greek yoghurt","greek yogurt",
    "natural yoghurt","natural yogurt","chilli con carne","curry paste","stock cube","stock cubes",
    "tea bag","tea bags","coffee beans","instant coffee","peanut brittle","rice pudding",
    "sticky rice","basmati rice","jasmine rice","brown rice","long grain rice","sushi rice",
    "egg noodles","rice noodles","lasagne sheets","pasta bake","cottage pie","shepherds pie",
    "apple pie","apple crumble","mince pies","mince pie","hot cross buns","easter eggs"
  ].sort((a,b)=>b.length-a.length);
  const VOICE_MODIFIERS=new Set([
    "fresh","frozen","tinned","canned","smoked","unsmoked","salted","unsalted","sweet","sour",
    "hot","mild","mature","extra","double","single","whole","skimmed","semi","greek","natural",
    "plain","strong","brown","white","red","green","yellow","black","pink","golden","dark","light",
    "sparkling","still","diet","zero","decaf","instant","ground","wholemeal","multiseed","seeded",
    "sourdough","tiger","garlic","spicy","smoky","crispy","crunchy","smooth","creamy","organic",
    "british","scottish","irish","english","french","italian","spanish","indian","thai","chinese",
    "mexican","baby","cherry","plum","vine","jacket","new","roast","roasted","baked","fried",
    "grilled","steamed","mashed","crushed","chopped","diced","sliced","minced","grated","dried",
    "pickled","low","fat","free","range","large","medium","small","big","mini","raw","cooked",
    "ripe","crispy","lean","streaky","thick","thin","fine","coarse","self","raising","soft","hard",
    "vanilla","strawberry","lemon","lime","coconut","peanut","almond","oat","soy","soya","olive",
    "sunflower","vegetable","rapeseed","sesame","worcestershire","teriyaki","bbq","barbecue","caesar",
    "bolognese","carbonara","sage","rosemary","thyme","chilli","chili","ginger","pepper","herb","herbs"
  ]);
  const VOICE_HEAD_NOUNS=new Set([
    "bread","loaf","roll","rolls","bun","buns","cake","cakes","pie","pies","tart","crumble",
    "soup","sauce","sauces","gravy","paste","puree","juice","smoothie","smoothies","oil","vinegar",
    "milk","cream","butter","cheese","yoghurt","yogurt","jam","marmalade","chutney","curry","stew",
    "salad","leaves","rice","pasta","noodle","noodles","crisp","crisps","chip","chips","fries",
    "biscuit","biscuits","cookie","cookies","chocolate","sweets","water","tea","coffee","cider",
    "beer","wine","ale","soda","lemonade","squash","seasoning","powder","flakes","seed","seeds",
    "bean","beans","pea","peas","nut","nuts","breast","breasts","thigh","thighs","wing","wings",
    "drumstick","drumsticks","leg","legs","mince","steak","steaks","fillet","fillets","chop","chops",
    "cutlet","cutlets","sausage","sausages","burger","burgers","nugget","nuggets","goujon","goujons",
    "strip","strips","kiev","kievs","rasher","rashers","joint","slice","slices","dip","spread",
    "bar","bars","foil","film","bag","bags","liner","liners","liquid","gel","wash","cleaner",
    "spray","wipe","wipes","food","litter","treat","treats","battery","batteries","stock","cube",
    "cubes","mix","kit","pudding","puddings","muffin","muffins","scone","scones","bagel","bagels",
    "pitta","wrap","wraps","naan","tortilla","tortillas","flavour","style","rings","wedges"
  ]);
  const VOICE_STANDALONE_FOODS=new Set([
    "chicken","beef","pork","lamb","turkey","duck","bacon","ham","gammon","sausage","sausages",
    "salmon","cod","haddock","tuna","prawns","mackerel","fish","steak",
    "milk","cheese","cheddar","mozzarella","parmesan","feta","halloumi","brie","butter","yoghurt","yogurt","cream","egg","eggs",
    "bread","bagel","bagels","croissant","croissants","crumpet","crumpets","muffin","muffins","wraps","naan",
    "apple","apples","banana","bananas","orange","oranges","lemon","lemons","lime","limes","pear","pears",
    "peach","peaches","plum","plums","mango","mangoes","pineapple","grape","grapes","strawberry","strawberries",
    "blueberry","blueberries","raspberry","raspberries","blackberry","blackberries","avocado","avocados","melon",
    "potato","potatoes","carrot","carrots","onion","onions","tomato","tomatoes","broccoli","cauliflower",
    "cabbage","spinach","lettuce","cucumber","pepper","peppers","mushroom","mushrooms","garlic","ginger",
    "celery","courgette","courgettes","aubergine","aubergines","leek","leeks","parsnip","parsnips",
    "swede","beetroot","sweetcorn","sprouts","peas","beans","lentils","chickpeas",
    "pasta","spaghetti","penne","fusilli","macaroni","rice","noodles","couscous","oats","cereal","cornflakes","weetabix",
    "flour","sugar","salt","oil","vinegar","ketchup","mayonnaise","mustard","honey","jam","marmite","hummus",
    "coffee","tea","juice","water","cola","coke","pepsi","lemonade","beer","wine","prosecco","cider","gin","vodka","rum","whisky",
    "crisps","chocolate","biscuits","cookies","sweets","popcorn","nuts","almonds","cashews","peanuts",
    "pizza","pizzas","quiche","coleslaw","soup","gravy","stuffing","pesto","salsa","passata","olives",
    "shampoo","conditioner","soap","toothpaste","toothbrush","deodorant","bleach","detergent","foil","tissues"
  ]);
  // Pairings where a standalone food can legitimately modify a head noun (e.g. "chicken soup", "apple pie")
  const VOICE_FOOD_MODIFIER_PREFIX=new Set([
    "chicken","beef","pork","lamb","turkey","duck","fish","salmon","tuna","prawn","bacon","ham",
    "tomato","potato","onion","mushroom","garlic","broccoli","carrot","sweetcorn","spinach","pea","bean",
    "apple","banana","orange","lemon","lime","strawberry","blueberry","raspberry","mango","pineapple","peach","pear","plum","grape",
    "cheese","milk","butter","cream","egg","yoghurt","yogurt","chocolate","honey","jam","pasta","rice","curry","chilli"
  ]);

  function splitRunByFoodBoundaries(phrase,unitKeysRegex){
    const raw=String(phrase||"").trim();
    if(!raw)return[];
    // Protect known compounds with sentinel placeholders so they stay atomic
    const tokens=[];
    let work=raw;
    const compoundRe=new RegExp(`\\b(${VOICE_COMPOUNDS.map(c=>c.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")})\\b`,"gi");
    const held=[];
    work=work.replace(compoundRe,m=>{
      const id=`__vc${held.length}__`;
      held.push(m);
      return id;
    });

    // Insert splits before inline quantities (e.g. "chicken 2 pints of milk six eggs")
    // while keeping "half a dozen", "a couple of", "2 x 500g", and trailing "toilet roll x 9" / "bananas x6" intact
    const qtyPhrases=[];
    const qtyProtected=work
      .replace(/(?:^|\s)(.+?)\s*(?:x|×)\s*(\d+(?:[.,]\d+)?)(?=\s*$|\s*[,;\n])/gi,m=>m)
      .replace(/\b(?:half\s+(?:a\s+)?dozen|(?:a\s+)?couple\s+of|\d+(?:[.,]\d+)?\s*(?:x|×)\s*\d+(?:[.,]\d+)?)\b/gi,m=>{
        const id=`__vq${qtyPhrases.length}__`;
        qtyPhrases.push(m);
        return id;
      });
    const numWordAlternation="a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|half|quarter|dozen";
    const inlineQtySplit=new RegExp(`(?<!(?:x|×)\\s*)(?<!(?:x|×))\\s+(?=(?:__vq\\d+__|\\d+(?:[.,]\\d+)?\\s*(?:x\\b|${unitKeysRegex}|[a-z])|(?:${numWordAlternation})\\s+(?:(?:of\\s+)?(?:${unitKeysRegex})\\b|(?:${Array.from(VOICE_STANDALONE_FOODS).join("|")})\\b)))`,"gi");
    const qtyChunks=qtyProtected.split(inlineQtySplit).map(s=>s.replace(/__vq(\d+)__/g,(_,i)=>qtyPhrases[Number(i)]).trim()).filter(Boolean);

    for(const qChunk of qtyChunks){
      const restoredChunk=qChunk.replace(/__vc(\d+)__/g,(_,idx)=>held[Number(idx)]);
      // Check trailing multiplier ("toilet roll x 9" or "bananas x6") so it stays bound to its phrase
      let trailSuffix="";
      let chunkBody=qChunk;
      const trailMatch=restoredChunk.match(/^(.+?)\s*((?:x|×)\s*\d+(?:[.,]\d+)?)$/i);
      if(trailMatch&&trailMatch[1].trim()){
        trailSuffix=trailMatch[2].replace(/\s+/g," ").trim();
        chunkBody=qChunk.replace(/\s*(?:x|×)\s*\d+(?:[.,]\d+)?\s*$/i,"").trim();
      }
      const restoredBody=chunkBody.replace(/__vc(\d+)__/g,(_,idx)=>held[Number(idx)]);
      // If chunk starts with explicit quantity/unit or contains 'of', preserve leading qty+unit and split trailing noun run if needed
      const words=chunkBody.split(/\s+/).filter(Boolean);
      if(words.length<=1){
        tokens.push(trailSuffix?`${restoredBody} ${trailSuffix}`:restoredChunk);
        continue;
      }
      // Check if chunk starts with a qty/unit prefix
      const qtyLead=restoredBody.match(new RegExp(`^((?:half\\s+(?:a\\s+)?dozen|(?:a\\s+)?couple\\s+of|(?:\\d+(?:[.,]\\d+)?|\\d+\\s*\\/\\s*\\d+|${numWordAlternation})\\s*(?:x\\s*)?(?:${unitKeysRegex})?\\s*(?:of\\s+)?))(.+)$`,"i"));
      let prefix="";
      let bodyWork=chunkBody;
      if(qtyLead&&qtyLead[1].trim()&&qtyLead[2].trim()){
        // Don't split if this was only a leading count/unit wrapping a single phrase; re-encode bodyWork
        const leadPart=qtyLead[1].trim();
        let restPart=qtyLead[2].trim();
        restPart=restPart.replace(compoundRe,m=>{
          const id=`__vc${held.length}__`;
          held.push(m);
          return id;
        });
        prefix=leadPart;
        bodyWork=restPart;
      }

      const bodyWords=bodyWork.split(/\s+/).filter(Boolean);
      const splitPhrases=[];
      let cur=[];
      const wordText=w=>{
        const m=w.match(/^__vc(\d+)__$/);
        return m?held[Number(m[1])].toLowerCase():w.toLowerCase();
      };
      const isCompoundToken=w=>/^__vc\d+__$/.test(w);
      for(let i=0;i<bodyWords.length;i++){
        const tok=bodyWords[i];
        const low=wordText(tok);
        if(!cur.length){
          cur.push(tok);
          continue;
        }
        const prevTok=cur[cur.length-1];
        const prevLow=wordText(prevTok);
        const prevFirstLow=wordText(cur[0]);
        const curText=cur.map(wordText).join(" ");

        // Complete multi-word food compounds ("garlic bread", "oven chips") always end an item
        // except flavour-only prefixes like "salt and vinegar" or "cheese and onion"
        const FLAVOUR_PREFIXES=new Set(["salt and vinegar","cheese and onion","sour cream and chive","sweet and sour","garlic and herb","sage and onion","tomato and basil"]);
        if(isCompoundToken(prevTok)&&!(FLAVOUR_PREFIXES.has(prevLow)&&VOICE_HEAD_NOUNS.has(low))){
          splitPhrases.push(cur.join(" "));
          cur=[tok];
          continue;
        }
        // If previous word was a pure adjective/modifier (red, fresh, smoked, cherry, garlic...), attach current word
        if(VOICE_MODIFIERS.has(prevLow)&&!VOICE_STANDALONE_FOODS.has(prevLow)){
          cur.push(tok);
          continue;
        }
        // Can prevLow modify a compound head noun (e.g. "chicken" + "breast", "banana" + "bread", "salt and vinegar" + "crisps")?
        // Guard against "milk bread" when someone means "milk, bread": milk only modifies chocolate/shake/pudding/bottle/carton
        const milkBreadClash=prevLow==="milk"&&(low==="bread"||low==="loaf"||low==="rolls");
        if(VOICE_HEAD_NOUNS.has(low)&&!milkBreadClash&&((isCompoundToken(prevTok)&&FLAVOUR_PREFIXES.has(prevLow))||VOICE_MODIFIERS.has(prevLow)||VOICE_FOOD_MODIFIER_PREFIX.has(prevLow)||cur.some(w=>VOICE_MODIFIERS.has(wordText(w))))){
          cur.push(tok);
          continue;
        }
        // Otherwise if cur already forms a complete standalone food (or compound) and next token is a standalone food or modifier starting a new item -> split!
        const curIsCompleteFood=isCompoundToken(cur[cur.length-1])||VOICE_STANDALONE_FOODS.has(prevLow)||VOICE_STANDALONE_FOODS.has(curText)||VOICE_HEAD_NOUNS.has(prevLow);
        const nextStartsNewItem=isCompoundToken(tok)||VOICE_STANDALONE_FOODS.has(low)||(VOICE_MODIFIERS.has(low)&&VOICE_STANDALONE_FOODS.has(prevLow)&&cur.length>=1&&!VOICE_HEAD_NOUNS.has(low));
        if(curIsCompleteFood&&nextStartsNewItem&&!(VOICE_MODIFIERS.has(prevFirstLow)&&cur.length===1&&VOICE_MODIFIERS.has(prevLow))){
          splitPhrases.push(cur.join(" "));
          cur=[tok];
          continue;
        }
        cur.push(tok);
      }
      if(cur.length)splitPhrases.push(cur.join(" "));

      splitPhrases.forEach((sp,idx)=>{
        const restored=sp.replace(/__vc(\d+)__/g,(_,hi)=>held[Number(hi)]).trim();
        let line=idx===0&&prefix?`${prefix} ${restored}`:restored;
        if(trailSuffix&&idx===splitPhrases.length-1)line=`${line} ${trailSuffix}`;
        tokens.push(line);
      });
    }
    return tokens;
  }

  function parseVoiceInput(transcript){
    const compoundProtected=[];
    const compoundRegex=new RegExp(`\\b(${VOICE_COMPOUNDS.filter(c=>/\band\b/.test(c)).map(c=>c.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")})\\b`,"gi");
    const safeText=String(transcript||"").trim()
      .replace(/^(?:please\s+)?(?:can you\s+|could you\s+)?(?:add|put|buy|get|grab|i need|we need|remember to buy)\s+/i,"")
      .replace(/\s+(?:to (?:my|the) (?:shopping )?list|please)\s*[.!?]*$/i,"")
      .replace(/[.!?]+$/g,"").trim()
      .replace(compoundRegex,m=>{
        const id=`__va${compoundProtected.length}__`;
        compoundProtected.push(m);
        return id;
      });
    if(!safeText)return[];
    const unitKeys=Object.keys(UNIT_ALIASES).sort((a,b)=>b.length-a.length).join("|");
    const primarySegments=safeText.split(/\s*(?:,\s*(?:and\s+)?|;\s*|\band\b|\bplus\b|\balso\b|\bthen\b|\n+)\s*/i)
      .map(s=>s.replace(/__va(\d+)__/g,(_,i)=>compoundProtected[Number(i)]).trim())
      .filter(Boolean);
    const segments=[];
    for(const seg of primarySegments){
      const sub=splitRunByFoodBoundaries(seg,unitKeys);
      if(sub.length)segments.push(...sub);
    }
    const results=[];
    for(const raw of segments){
      let text=raw.replace(/^(?:and|plus|then|also|some|more)\s+/i,"").trim();
      if(!text)continue;
      let qty=1,unit="each",factor=1,rest=text;
      // Handle phrases like "a couple of apples", "half a dozen eggs", "2 x 500g pasta", "two bottles of milk"
      const halfDozen=rest.match(/^half\s+(?:a\s+)?dozen\s+(?:of\s+)?(.+)$/i);
      const coupleOf=rest.match(/^(?:a\s+)?couple\s+of\s+(.+)$/i);
      const numericUnit=rest.match(new RegExp(`^(\\d+(?:[.,]\\d+)?|\\d+\\s*\\/\\s*\\d+)\\s*(?:x\\s*)?(${unitKeys})?\\s*(?:of\\s+)?(.+)$`,"i"));
      const wordMatch=rest.match(new RegExp(`^(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|half|quarter|dozen)\\s+(?:of\\s+)?(${unitKeys})?\\s*(?:of\\s+)?(.+)$`,"i"));
      const trailingQty=rest.match(/^(.+?)\s*(?:x|×)\s*(\d+(?:[.,]\d+)?)$/i);
      if(halfDozen){
        qty=6;unit="each";rest=halfDozen[1].trim()
      }else if(coupleOf){
        qty=2;unit="each";rest=coupleOf[1].trim()
      }else if(trailingQty){
        rest=trailingQty[1].trim();
        qty=toNumber(trailingQty[2].replace(",","."))
      }else if(numericUnit){
        const rawQty=numericUnit[1].replace(",",".");
        qty=toNumber(rawQty);
        const rawUnit=(numericUnit[2]||"").toLowerCase();
        if(rawUnit&&UNIT_ALIASES[rawUnit]){
          const info=UNIT_ALIASES[rawUnit];unit=info.unit;factor=info.factor
        }
        rest=numericUnit[3].trim()
      }else if(wordMatch){
        const w=wordMatch[1].toLowerCase();
        qty=NUMBER_WORDS[w]??1;
        const rawUnit=(wordMatch[2]||"").toLowerCase();
        if(rawUnit&&UNIT_ALIASES[rawUnit]){
          const info=UNIT_ALIASES[rawUnit];unit=info.unit;factor=info.factor
        }
        rest=wordMatch[3].trim()
      }
      rest=rest.replace(/^(?:of|a|an)\s+/i,"").replace(/\s+/g," ").trim();
      if(!rest)continue;
      if(!Number.isFinite(qty)||qty<=0)qty=1;
      const finalQty=Math.round(qty*factor*1000)/1000;
      const name=rest.charAt(0).toUpperCase()+rest.slice(1);
      const canon=canonicalizeIngredient({name,qty:finalQty,unit});
      results.push({name,canonicalName:normalizeName(name),canonicalId:canon.canonicalId,qty:finalQty,unit,aisleId:assignAisle(name,[],unit),source:"voice"})
    }
    return results
  }
  function parseHandwritingLines(text){
    const unitKeys=Object.keys(UNIT_ALIASES).sort((a,b)=>b.length-a.length).join("|");
    return String(text||"").split(/\r?\n/)
      .map(line=>line.replace(/^\s*(?:[-*•–—]+|\[\s*\]|\d+[.)])\s*/,"").trim())
      .filter(Boolean)
      .map(line=>{
        const endQty=line.match(/^(.+?)\s*(?:x|×)\s*(\d+(?:[.,]\d+)?)$/i);
        const startQty=line.match(new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(?:x\\s*)?(${unitKeys})?\\s*(?:of\\s+)?(.+)$`,"i"));
        let name=line,qty=1,unit="each";
        if(endQty){
          name=endQty[1].trim();qty=Number(endQty[2].replace(",","."))||1
        }else if(startQty){
          qty=Number(startQty[1].replace(",","."))||1;
          const u=startQty[2]?normalizeUnit(startQty[2]):{unit:"each",factor:1};
          unit=u.unit;qty=Math.round(qty*u.factor*1000)/1000;
          name=startQty[3].trim()
        }
        const uncertain=/[?~_*]|^.{1,2}$|\d{3,}/.test(name)||!/[a-z]{3,}/i.test(name);
        const canon=canonicalizeIngredient({name,qty,unit});
        return{raw:line,name,canonicalId:canon.canonicalId,qty,unit,aisleId:assignAisle(name,[],unit),uncertain}
      })
  }
  function resolveAisleForStore(name,categories=[],storeId="",aisleOverrides={},unit=""){
    const norm=normalizeName(name);
    const storeMap=storeId&&aisleOverrides&&typeof aisleOverrides[storeId]==="object"?aisleOverrides[storeId]:null;
    if(storeMap&&storeMap[norm])return{aisleId:storeMap[norm],verified:true};
    return{aisleId:assignAisle(name,categories,unit),verified:false}
  }
  const MILESTONE_COPY={
    quarter:[
      "A quarter of the list is ticked.",
      "The shop is underway.",
      "A few items are in the trolley.",
      "Good progress so far."
    ],
    halfway:[
      "Halfway through the list.",
      "Half the items are in the trolley.",
      "You're halfway round the shop.",
      "Half the list is ticked off.",
      "Halfway. Carry on when you're ready."
    ],
    final_stretch:[
      "A few items left.",
      "Nearly finished. Check what's still on the list.",
      "Most of the shop is done.",
      "Just a handful left.",
      "Almost at the tills."
    ],
    complete:[
      "All items ticked off.",
      "The list is complete.",
      "Everything on the list is in the trolley.",
      "All done. Head to the tills.",
      "That's the lot."
    ],
    aisle_cleared:[
      "Aisle done. Pick the next one.",
      "That's this aisle finished.",
      "This aisle is clear.",
      "Nothing left in this aisle.",
      "Aisle complete. Choose the next one."
    ]
  };
  const lastMilestoneLine={};
  function pickRotatingLine(kind){
    const pool=MILESTONE_COPY[kind]||[];
    if(!pool.length)return"";
    const last=lastMilestoneLine[kind]||"";
    const choices=pool.filter(line=>line!==last);
    const bag=choices.length?choices:pool;
    const pick=bag[Math.floor(Math.random()*bag.length)];
    lastMilestoneLine[kind]=pick;
    return pick;
  }
  function trolleyMilestone(doneCount, totalCount){
    const done=Math.max(0,Number(doneCount)||0);
    const total=Math.max(0,Number(totalCount)||0);
    if(total===0)return{percent:0,milestone:null};
    const percent=Math.min(100,Math.round((done/total)*100));
    let milestone=null;
    if(percent===100){
      milestone={id:"complete",title:"All ticked",message:pickRotatingLine("complete"),confetti:true,level:4};
    }else if(percent>=75){
      milestone={id:"final_stretch",title:"Almost done",message:pickRotatingLine("final_stretch"),level:3};
    }else if(percent>=50){
      milestone={id:"halfway",title:"Halfway",message:pickRotatingLine("halfway"),level:2};
    }else if(percent>=25){
      milestone={id:"quarter",title:"Underway",message:pickRotatingLine("quarter"),level:1};
    }
    return{percent,milestone};
  }
  function parseCookDuration(text){
    const raw=String(text||"");
    const match=raw.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/i);
    if(!match)return null;
    const n=Number(match[1]);
    if(!Number.isFinite(n)||n<=0)return null;
    const unit=match[2].toLowerCase();
    if(unit.startsWith("h"))return Math.round(n*3600);
    if(unit.startsWith("s"))return Math.round(n);
    return Math.round(n*60);
  }
  function mealIngredientText(meal){
    return (meal?.ingredients||[]).map(item=>typeof item==="string"?item:`${item?.name||""} ${item?.display||""}`).join(" ");
  }
  function mealPerishableScore(meal){
    const blob=mealIngredientText(meal);
    const hits=blob.match(/\b(chicken|beef|pork|lamb|fish|salmon|cod|haddock|prawn|prawns|mince|sausage|bacon|milk|cream|yoghurt|yogurt|cheese|lettuce|spinach|berries|banana|bread|fresh|herb|herbs)\b/gi);
    return hits?hits.length:0;
  }
  function mealCookMinutes(meal){
    const total=Number(meal?.totalTimeMins);
    if(Number.isFinite(total)&&total>0)return total;
    const cook=Number(meal?.cookTimeMins)||0;
    const prep=Number(meal?.prepTimeMins)||0;
    const sum=cook+prep;
    return sum>0?sum:999;
  }
  function suggestTonightMeal(meals){
    const list=Array.isArray(meals)?meals.filter(Boolean):[];
    if(!list.length)return null;
    return list.slice().sort((a,b)=>{
      const perish=mealPerishableScore(b)-mealPerishableScore(a);
      if(perish)return perish;
      return mealCookMinutes(a)-mealCookMinutes(b);
    })[0];
  }
  function quickestMeal(meals){
    const list=Array.isArray(meals)?meals.filter(Boolean):[];
    if(!list.length)return null;
    return list.slice().sort((a,b)=>mealCookMinutes(a)-mealCookMinutes(b)||String(a.name||"").localeCompare(String(b.name||"")))[0];
  }
  function calculateShoppingRunStats(options={}){
    const doneCount=Math.max(0,Number(options.doneCount)||0);
    const totalCount=Math.max(0,Number(options.totalCount)||0);
    const estimatedTotal=Math.max(0,Number(options.estimatedTotal)||0);
    const budget=Math.max(0,Number(options.budget)||0);
    const isComplete=totalCount>0&&doneCount>=totalCount;
    const underBudget=budget>0&&estimatedTotal<=budget;
    const savings=budget>0?Math.max(0,budget-estimatedTotal):0;
    let badge="Aisle Explorer 🛒";
    let badgeTitle="Aisle Explorer";
    if(isComplete&&underBudget&&savings>0){
      badge="Budget Boss & Trolley Ace 🎯";
      badgeTitle="Budget & Trolley Ace";
    }else if(isComplete){
      badge="Trolley Master 🏆";
      badgeTitle="Trolley Master";
    }else if(doneCount>=totalCount*0.75){
      badge="Super Shopper ⭐";
      badgeTitle="Super Shopper";
    }
    const itemPoints=doneCount*15;
    const budgetBonus=underBudget?50:0;
    const completeBonus=isComplete?100:0;
    const basePoints=itemPoints+budgetBonus+completeBonus;
    const starterBonus=basePoints<10?10-basePoints:0;
    const points=basePoints+starterBonus;
    const pointsBreakdown=[
      ...(doneCount>0?[{id:"items",label:`${doneCount} item${doneCount===1?"":"s"} collected × 15 pts`,points:itemPoints}]:[]),
      ...(completeBonus>0?[{id:"complete",label:"Full list bonus",points:completeBonus}]:[]),
      ...(budgetBonus>0?[{id:"budget",label:"Under budget bonus",points:budgetBonus}]:[]),
      ...(starterBonus>0?[{id:"starter",label:"Trip starter bonus",points:starterBonus}]:[])
    ];
    return{
      doneCount,
      totalCount,
      percent:totalCount>0?Math.round((doneCount/totalCount)*100):0,
      estimatedTotal,
      budget,
      underBudget,
      savings,
      badge,
      badgeTitle,
      points,
      pointsBreakdown,
      shareText:`🛒 AisleAgent: ${doneCount}/${totalCount} items bagged · ${badge}! Ready for the tills.`
    };
  }
  const AISLE_BLUEPRINT_SLOTS={
    fruit:{zone:"perimeter",zoneLabel:"Fresh Front",x:11,y:69,w:16,h:28,side:"Left wall"},
    bakery:{zone:"perimeter",zoneLabel:"Bakery Wall",x:11,y:38,w:16,h:24,side:"Left wall"},
    meat:{zone:"perimeter",zoneLabel:"Back Chiller",x:34,y:12,w:23,h:12,side:"Back wall"},
    dairy:{zone:"perimeter",zoneLabel:"Back Chiller",x:60,y:12,w:23,h:12,side:"Back wall"},
    chilled:{zone:"perimeter",zoneLabel:"Chilled Side",x:86,y:12,w:23,h:12,side:"Back right"},
    frozen:{zone:"perimeter",zoneLabel:"Freezer Row",x:109,y:49,w:16,h:46,side:"Right wall"}
  };
  const STORE_BLUEPRINT_OVERRIDES={
    lidl:{
      bakery:{zone:"perimeter",zoneLabel:"Bakery First",x:11,y:69,w:16,h:28,side:"Entrance left"},
      fruit:{zone:"perimeter",zoneLabel:"Fresh Produce",x:11,y:38,w:16,h:24,side:"Left wall"}
    },
    morrisons:{
      fruit:{zone:"perimeter",zoneLabel:"Market Street",x:11,y:69,w:16,h:28,side:"Market Street"},
      meat:{zone:"perimeter",zoneLabel:"Market Street",x:11,y:38,w:16,h:24,side:"Butcher & fish"},
      bakery:{zone:"perimeter",zoneLabel:"Market Street",x:34,y:12,w:23,h:12,side:"In-store bakery"},
      chilled:{zone:"perimeter",zoneLabel:"Market Street",x:60,y:12,w:23,h:12,side:"Deli & pizza"},
      dairy:{zone:"perimeter",zoneLabel:"Chilled Wall",x:86,y:12,w:23,h:12,side:"Back right"}
    }
  };
  // Verified official department names from data/uk-supermarket-aisles.json.
  // Broader online buckets (Tesco "Fresh Food", Sainsbury's "Dairy, eggs & chilled",
  // Waitrose "Fresh & Chilled") stay off these slots so fruit, meat, dairy, chilled,
  // breakfast and hot drinks remain distinct walking aisles. Real non-food departments
  // stay walkable after the food aisles. Seasonal/promo categories and online-only
  // listings such as Marketplace are omitted.
  const STORE_DEFAULT_LAYOUTS={
    tesco:{
      summary:"Food aisles → household & non-food → tills",
      order:["cupboard","breakfast","chilled","fruit","meat","dairy","hotdrinks","bakery","treats","drinks","alcohol","frozen","health","baby","pets","house","home","garden","electronics","toys","clothing","sports","hobbies","kiosk","other"],
      extras:[
        {id:"home",title:"Home & Furniture",tip:"Homeware and furniture before the tills."},
        {id:"garden",title:"Garden, DIY & Car Care",tip:"Garden, DIY and car-care bay."},
        {id:"electronics",title:"Electronics & Gaming",tip:"Electricals and gaming."},
        {id:"toys",title:"Toys & Games",tip:"Toys and games."},
        {id:"clothing",title:"Clothing & Accessories",tip:"Clothing and accessories."},
        {id:"sports",title:"Sports & Leisure",tip:"Sports and leisure."},
        {id:"hobbies",title:"Hobbies & Stationery",tip:"Stationery, cards and hobbies."},
        {id:"kiosk",title:"Kiosk",tip:"Kiosk before the tills."}
      ],
      titles:{
        health:"Health & Beauty",
        baby:"Baby & Toddler",
        cupboard:"Food Cupboard",
        bakery:"Bakery",
        treats:"Treats & Snacks",
        drinks:"Drinks",
        pets:"Pets",
        house:"Household",
        frozen:"Frozen Food"
      },
      tips:{
        health:"Toiletries and medicines.",
        baby:"Nappies, wipes and baby food.",
        cupboard:"World foods, tins, rice and sauces.",
        breakfast:"Jam, spreads, sugar, flour and eggs.",
        chilled:"Meal deals, deli & ready meals.",
        fruit:"Fresh fruit, veg & salad.",
        meat:"Fresh and chilled counters.",
        dairy:"Usually along the back chiller wall.",
        bakery:"Fresh loaves & cakes.",
        frozen:"Near the rear before the tills."
      }
    },
    asda:{
      summary:"Fresh food → frozen → household & non-food",
      order:["fruit","bakery","chilled","meat","dairy","cupboard","breakfast","hotdrinks","treats","drinks","alcohol","frozen","pets","house","health","baby","wellness","home","other"],
      extras:[
        {id:"wellness",title:"Health & Wellness",tip:"Health and wellness bay."},
        {id:"home",title:"Home & Entertainment",tip:"Home and entertainment before the tills."}
      ],
      titles:{
        fruit:"Fruit, Veg & Flowers",
        meat:"Meat, Poultry & Fish",
        bakery:"Bakery",
        cupboard:"Food Cupboard",
        treats:"Sweets, Treats & Snacks",
        drinks:"Drinks",
        alcohol:"Beer, Wine & Alcoholic Spirits",
        house:"Laundry & Household",
        health:"Toiletries & Beauty Products",
        baby:"Kids, Toddler & Baby Products",
        pets:"Pet Food & Accessories",
        frozen:"Frozen Food"
      },
      tips:{
        fruit:"Wide front entrance produce aisle.",
        chilled:"Fresh pizza counter, deli & ready meals.",
        dairy:"Back chiller wall behind fresh meat.",
        health:"Often beside pharmacy & toiletries side.",
        frozen:"Last bank before checkouts."
      }
    },
    sainsburys:{
      summary:"Produce → chilled → frozen → household & home",
      order:["fruit","bakery","chilled","meat","dairy","cupboard","breakfast","hotdrinks","alcohol","drinks","treats","frozen","house","pets","health","baby","home","other"],
      extras:[
        {id:"home",title:"Home, Garden, Flowers & Toys",tip:"Home, garden, flowers and toys before the tills."}
      ],
      titles:{
        fruit:"Fruit & vegetables",
        meat:"Meat & fish",
        bakery:"Bakery",
        cupboard:"Food cupboard",
        treats:"Snacks, sweets and treats",
        drinks:"Drinks",
        house:"Household",
        health:"Toiletries & health",
        baby:"Baby and toddler",
        pets:"Pet",
        frozen:"Frozen"
      },
      tips:{
        fruit:"Fresh produce right at entry.",
        bakery:"In-store bakery near front perimeter.",
        dairy:"Back chiller wall.",
        alcohol:"Prominent wine & spirits aisle.",
        frozen:"Final bank before tills."
      }
    },
    morrisons:{
      summary:"Market Street → grocery → frozen → non-food",
      order:["fruit","meat","bakery","chilled","dairy","hotdrinks","breakfast","cupboard","treats","drinks","alcohol","frozen","house","pets","health","baby","wellness","home","toys","kiosk","other"],
      extras:[
        {id:"wellness",title:"Health, Wellbeing & Medicines",tip:"Medicines and wellbeing."},
        {id:"home",title:"Home & Garden",tip:"Home and garden before the tills."},
        {id:"toys",title:"Toys, Clothing & Entertainment",tip:"Toys, clothing and entertainment."},
        {id:"kiosk",title:"Kiosk",tip:"Kiosk before the tills."}
      ],
      titles:{
        fruit:"Fruit & Veg",
        meat:"Meat & Fish",
        bakery:"Bakery & Cakes",
        cupboard:"Food Cupboard",
        treats:"Treats & Snacks",
        drinks:"Drinks",
        alcohol:"Beer, Wines & Spirits",
        house:"Household",
        pets:"Pet Shop",
        health:"Toiletries & Beauty",
        baby:"Baby & Toddler",
        frozen:"Frozen Food"
      },
      tips:{
        fruit:"Start of Market Street fresh zone.",
        meat:"Market Street butcher & fishmonger.",
        bakery:"Market Street oven-fresh bakery.",
        chilled:"Market Street deli, pizza & ready meals.",
        frozen:"Rear aisle before the tills."
      }
    },
    aldi:{
      summary:"Super 6 veg → frozen → household → Specialbuys",
      order:["fruit","bakery","meat","chilled","dairy","cupboard","breakfast","hotdrinks","treats","drinks","alcohol","frozen","house","health","baby","pets","other"],
      titles:{
        fruit:"Fresh Fruit and Veg",
        meat:"Fresh Meat and Fish",
        alcohol:"Beers, Wines & Spirits"
      },
      tips:{
        fruit:"Super 6 produce right by the entrance.",
        bakery:"Packaged bread & baked goods next to veg.",
        other:"Specialbuys middle aisle or unmatched items.",
        frozen:"Final freezer run before the tills."
      }
    },
    lidl:{
      summary:"Bakery → food aisles → frozen → household",
      order:["bakery","fruit","meat","chilled","dairy","cupboard","breakfast","hotdrinks","treats","drinks","alcohol","frozen","house","health","baby","pets","garden","other"],
      extras:[
        {id:"garden",title:"Plants & Flowers",tip:"Plants and flowers before the tills."}
      ],
      titles:{
        bakery:"Bakery",
        fruit:"Fruit & Veg",
        cupboard:"Food Cupboard",
        treats:"Confectionery & Snacks",
        drinks:"Drinks",
        alcohol:"Wine, Beer & Spirits",
        house:"Cleaning & Household",
        health:"Health & Beauty",
        baby:"Baby",
        pets:"Pet",
        frozen:"Frozen"
      },
      tips:{
        bakery:"In-store bakery right at the entrance.",
        fruit:"Fresh veg directly after the bakery.",
        other:"Middle of Lidl aisle or unmatched items.",
        frozen:"Last bank of freezers before checkouts."
      }
    },
    waitrose:{
      summary:"Produce & deli → frozen → household & home",
      order:["fruit","bakery","chilled","meat","dairy","cupboard","breakfast","hotdrinks","alcohol","drinks","treats","frozen","health","baby","house","pets","home","other"],
      extras:[
        {id:"home",title:"Home",tip:"Homeware before the tills."}
      ],
      titles:{
        bakery:"Bakery",
        cupboard:"Food Cupboard",
        alcohol:"Beer, Wine & Spirits",
        health:"Toiletries, Health & Beauty",
        baby:"Baby & Toddler",
        house:"Household",
        pets:"Pet",
        frozen:"Frozen"
      },
      tips:{
        fruit:"Seasonal produce at the entrance.",
        bakery:"Artisan breads & patisserie counter.",
        chilled:"Deli, antipasti & chilled ready meals.",
        alcohol:"Dedicated wine & cellar aisle.",
        frozen:"Near the rear before checkouts."
      }
    },
    "marks-and-spencer":{
      summary:"Fruit & meat → frozen → household & baby",
      order:["fruit","meat","dairy","chilled","bakery","cupboard","breakfast","hotdrinks","treats","drinks","alcohol","frozen","health","baby","house","pets","other"],
      titles:{
        fruit:"Fruit & Vegetables",
        dairy:"Dairy",
        bakery:"Bakery & Cakes",
        cupboard:"Food Cupboard",
        treats:"Picky Bits",
        drinks:"Drinks",
        alcohol:"Wine",
        baby:"Kids, Toddler & Baby Products",
        house:"Household",
        pets:"Pet Supplies",
        frozen:"Frozen Food"
      },
      tips:{
        fruit:"Fruit and veg at the front of the food hall.",
        meat:"Meat, poultry and fish counters.",
        dairy:"Dairy cabinets, with eggs kept on the baking bay.",
        frozen:"Frozen food before household and the tills."
      }
    },
    coop:{
      summary:"Convenience food aisles → frozen → household",
      order:["fruit","bakery","meat","dairy","chilled","cupboard","breakfast","hotdrinks","treats","drinks","alcohol","frozen","house","health","baby","pets","other"],
      tips:{
        fruit:"Fresh fruit and veg near the entrance.",
        alcohol:"Wine, beer and spirits bay.",
        frozen:"Frozen before household and the tills."
      }
    },
    iceland:{
      summary:"Fruit & bakery → frozen → household",
      order:["fruit","bakery","meat","dairy","chilled","cupboard","breakfast","hotdrinks","treats","drinks","alcohol","frozen","health","house","baby","pets","other"],
      titles:{
        fruit:"Fruit, Veg & Salads",
        bakery:"Bakery",
        cupboard:"Food Cupboard",
        treats:"Treats & Snacks",
        drinks:"Drinks",
        health:"Toiletries & Health",
        house:"Home & Household",
        frozen:"Frozen"
      },
      tips:{
        fruit:"Fruit, veg and salads.",
        frozen:"Iceland’s main frozen run.",
        house:"Home and household before the tills."
      }
    },
    supervalu:{
      summary:"Fruit & butchery → frozen → household",
      order:["fruit","meat","chilled","bakery","dairy","cupboard","breakfast","hotdrinks","treats","drinks","alcohol","frozen","health","house","pets","baby","kiosk","other"],
      extras:[
        {id:"kiosk",title:"News and Mags",tip:"News and magazines before the tills."}
      ],
      titles:{
        fruit:"Fresh Fruit and Veg",
        meat:"Butchery",
        chilled:"Deli",
        alcohol:"Off Licence",
        health:"Health and Beauty",
        house:"Cleaning & Household",
        pets:"Pet Food"
      },
      tips:{
        fruit:"Fresh fruit and veg near the entrance.",
        meat:"In-store butchery counter.",
        chilled:"Deli and meal solutions.",
        alcohol:"Off licence beers, wines and spirits.",
        frozen:"Frozen before household and the tills."
      }
    },
    centra:{
      summary:"Bakery & deli → frozen → household",
      order:["bakery","chilled","fruit","meat","dairy","cupboard","breakfast","hotdrinks","treats","drinks","alcohol","frozen","house","health","baby","pets","other"],
      titles:{
        bakery:"Bakery",
        chilled:"Deli",
        alcohol:"Off Licence"
      },
      tips:{
        bakery:"In-store bakery near the entrance.",
        chilled:"Hot and cold deli and food to go.",
        alcohol:"Off licence beers, wines and spirits.",
        frozen:"Frozen before household and the tills."
      }
    }
  };
  function getDefaultStoreAisles(storeId="",template=[]){
    const src=Array.isArray(template)?template:[];
    if(!src.length)return[];
    const preset=STORE_DEFAULT_LAYOUTS[String(storeId||"").toLowerCase()];
    const byId=new Map(src.map(a=>[a.id,a]));
    if(!preset){
      return src.map(a=>({id:a.id,title:a.title,tip:a.tip||""}));
    }
    const extrasById=new Map((preset.extras||[]).map(a=>[a.id,a]));
    const ordered=[];
    const seen=new Set();
    for(const id of preset.order){
      const base=byId.get(id)||extrasById.get(id);
      if(!base||seen.has(id))continue;
      seen.add(id);
      ordered.push({
        id:base.id,
        title:(preset.titles&&preset.titles[id])||base.title,
        tip:(preset.tips&&preset.tips[id])||base.tip||""
      });
    }
    for(const base of src){
      if(!seen.has(base.id)){
        seen.add(base.id);
        ordered.push({
          id:base.id,
          title:(preset.titles&&preset.titles[base.id])||base.title,
          tip:base.tip||""
        });
      }
    }
    return ordered;
  }
  function getStoreLayoutSummary(storeId=""){
    const preset=STORE_DEFAULT_LAYOUTS[String(storeId||"").toLowerCase()];
    return preset?preset.summary:"";
  }
  const SHELF_HEURISTICS=[
    {rx:/\b(milk|cream|butter|yoghurt|yogurt|cheeses?|cheddar|mozzarella|bacon|ham|gammon|chicken|beef|mince|steak|pork|salmon|cod|pizzas?|hummus|dips?|ready meals?)\b/i,bay:"Chiller Bay",level:"Middle–Eye level",side:"Wall chiller",aisles:["meat","dairy","chilled","other"]},
    {rx:/\b(eggs?|egg\s+(?:whites?|yolks?)|flour|sugar|baking\s+(?:powder|soda)|yeast|icing)\b/i,bay:"Baking Bay",level:"Middle–Eye level",side:"Home baking (ambient)",aisles:["breakfast","other"]},
    {rx:/\b(ice cream|loll(?:y|ies)|sorbet|gelato|frozen|chips|wedges|fries|waffles?|smiles?|nuggets?|dippers?|goujons?|kiev|scampi|fish ?cakes?|onion rings?|croquettes?|samosas?|mozzarella sticks?|dough balls?|peas|pastry|roasters|yorkshires?|fish fingers?|gyozas?)\b/i,bay:"Freezer Door",level:"Chest / Glass door",side:"Freezer row",aisles:["frozen","other"]},
    {rx:/\b(potato(?:es)?|onions?|carrots?|cabbage|swede|squash|melons?|pineapples?|2l|3l|multipacks?|water|cola|lemonade|beers?|lager|cider|toilet rolls?|kitchen rolls?|washing|detergent|bleach|bin bags?|cat litter|dog food)\b/i,bay:"Lower Bay",level:"Bottom shelf · Heavy",side:"Lower tier"},
    {rx:/\b(cumin|paprika|turmeric|cinnamon|nutmeg|oregano|thyme|basil|rosemary|garam masala|spices?|curry powder|stock|gravy|vanilla|saffron|tea|coffee|hot chocolate|chocolates?|sweets?|biscuits?|crisps?|jams?|honey|peanut butter|marmite|pesto|mustard)\b/i,bay:"Mid–Upper Bay",level:"Eye–Top shelf",side:"Upper tier"},
    {rx:/\b(bread|rolls?|bagels?|naan|pitta|wraps?|tortillas?|croissants?|crumpets?|muffins?|cakes?)\b/i,bay:"Bakery Rack",level:"Eye–Middle rack",side:"Open rack"},
    {rx:/\b(shampoo|conditioner|shower|toothpaste|toothbrush|deodorant|razors?|paracetamol|ibuprofen)\b/i,bay:"Care Bay",level:"Eye–Middle shelf",side:"Health & Beauty"},
    {rx:/\b(wines?|prosecco|champagne|vodka|gin|rum|whisky|whiskey|brandy|sherry)\b/i,bay:"Spirit & Wine",level:"Eye–Top rack",side:"Protected bay"}
  ];
  function estimateItemShelfSpot(itemName,aisleId="other",storeId="",shelfSpots={}){
    const norm=normalizeName(itemName);
    const custom=storeId&&shelfSpots&&typeof shelfSpots[storeId]==="object"?shelfSpots[storeId][norm]:null;
    if(custom&&(custom.bay||custom.level||custom.side||custom.note)){
      const bay=String(custom.bay||"").trim();
      const side=String(custom.side||"").trim();
      const level=String(custom.level||"").trim();
      const parts=[bay,side,level].filter(Boolean);
      return{
        zone:AISLE_BLUEPRINT_SLOTS[aisleId]?.zone||"center",
        zoneLabel:AISLE_BLUEPRINT_SLOTS[aisleId]?.zoneLabel||"Centre Aisle",
        bayLabel:bay||"Saved bay",
        side:side||"",
        shelfLevel:level||"Saved shelf",
        note:String(custom.note||"").trim(),
        shortLabel:parts.join(" · ")||String(custom.note||"Saved spot"),
        verified:true
      };
    }
    const low=String(itemName||"").toLowerCase();
    const slot=AISLE_BLUEPRINT_SLOTS[aisleId];
    const hit=SHELF_HEURISTICS.find(rule=>(!rule.aisles||rule.aisles.includes(aisleId))&&rule.rx.test(low));
    let bayLabel="Centre Bay";
    let shelfLevel="Middle shelf";
    let side=slot?.side||"Main rack";
    if(hit){
      bayLabel=hit.bay;
      shelfLevel=hit.level;
      side=hit.side;
    }else if(aisleId==="fruit"){
      bayLabel="Fresh Bins";shelfLevel=/herb|berry|strawberr|blueberr|raspberr|tomato|grape|avocado/i.test(low)?"Top display":"Front produce stand";side="Entrance";
    }else if(aisleId==="frozen"){
      bayLabel="Freezer Row";shelfLevel="Cabinet aisle";side="Right wall";
    }else if(aisleId==="house"||aisleId==="drinks"||aisleId==="pets"){
      bayLabel="Mid–Low Bay";shelfLevel="Mid–Bottom shelf";side="Centre gondola";
    }else if(aisleId==="treats"||aisleId==="breakfast"||aisleId==="hotdrinks"){
      bayLabel="Mid–Top Bay";shelfLevel="Eye–Middle shelf";side="Centre gondola";
    }
    return{
      zone:slot?.zone||"center",
      zoneLabel:slot?.zoneLabel||"Centre Aisle",
      bayLabel,
      side,
      shelfLevel,
      note:"",
      shortLabel:`${shelfLevel} · ${side}`,
      verified:false
    };
  }

  function buildStoreFsdPlan(sections=[],doneKeys=[],storeId="",options={}){
    const doneSet=doneKeys instanceof Set?doneKeys:new Set(Array.isArray(doneKeys)?doneKeys:[]);
    const shelfSpots=options.shelfSpots||{};
    const activeAisleId=options.activeAisleId||"";
    const highlightQuery=normalizeName(options.highlightQuery||"");
    const list=Array.isArray(sections)?sections:[];
    const slotMap={...AISLE_BLUEPRINT_SLOTS,...(STORE_BLUEPRINT_OVERRIDES[String(storeId||"").toLowerCase()]||{})};
    const centerList=list.filter(s=>!slotMap[s.id]);
    const centerCols=Math.max(3,Math.min(4,Math.ceil(Math.max(1,centerList.length)/3)));
    const centerIdxMap=new Map(centerList.map((s,i)=>[s.id,i]));
    const bays=[];
    const itemDots=[];
    let totalRemaining=0;
    list.forEach((sec,index)=>{
      const slot=slotMap[sec.id];
      let x,y,w,h,zone,zoneLabel;
      if(slot){
        ({x,y,w,h,zone,zoneLabel}=slot);
      }else{
        const cIdx=centerIdxMap.get(sec.id)||0;
        const col=cIdx%centerCols;
        const row=Math.floor(cIdx/centerCols);
        const rows=Math.max(1,Math.ceil(centerList.length/centerCols));
        const spanX=72/centerCols;
        x=24+spanX*col+spanX/2;
        w=Math.max(13,spanX-2.8);
        const spanY=55/rows;
        y=24+spanY*row+spanY/2;
        h=Math.max(12,spanY-3.6);
        zone="center";
        zoneLabel=`Bay ${index+1}`;
      }
      const rawItems=Array.isArray(sec.items)?sec.items:[];
      let remainingCount=0;
      let hasHighlightMatch=false;
      const mappedItems=rawItems.map((it,itIdx)=>{
        const key=`${sec.id}::${String(it.name||"").trim().toLowerCase()}`;
        const isDone=doneSet.has(key);
        if(!isDone)remainingCount++;
        const spot=estimateItemShelfSpot(it.name,sec.id,storeId,shelfSpots);
        const matched=Boolean(highlightQuery&&normalizeName(it.name).includes(highlightQuery));
        if(matched)hasHighlightMatch=true;
        const cols=Math.min(4,Math.max(1,rawItems.length));
        const dx=((itIdx%cols)-((cols-1)/2))*(w*0.2);
        const dy=(Math.floor(itIdx/cols)-0.5)*(h*0.18);
        const dotX=Math.max(5,Math.min(115,x+dx));
        const dotY=Math.max(5,Math.min(95,y+dy));
        const dot={key,aisleId:sec.id,aisleTitle:sec.title,name:it.name,qty:it.qty||1,unit:it.unit||"each",done:isDone,matched,spot,x:dotX,y:dotY};
        itemDots.push(dot);
        return dot;
      });
      totalRemaining+=remainingCount;
      const status=rawItems.length===0?"empty":remainingCount===0?"done":(sec.id===activeAisleId?"active":"pending");
      bays.push({
        id:sec.id,
        title:sec.title,
        index,
        bayNumber:index+1,
        zone,
        zoneLabel,
        x,y,w,h,
        totalCount:rawItems.length,
        remainingCount,
        status,
        hasHighlightMatch,
        items:mappedItems
      });
    });
    const activeBays=bays.filter(b=>b.remainingCount>0);
    const routePoints=[
      {id:"entrance",label:"Entrance",x:12,y:91},
      ...activeBays.map(b=>({id:b.id,label:b.title,x:b.x,y:b.y})),
      {id:"tills",label:"Tills",x:106,y:91}
    ];
    return{
      storeId,
      blueprintWidth:120,
      blueprintHeight:100,
      entrance:{x:12,y:91,label:"IN"},
      tills:{x:106,y:91,label:"TILLS"},
      bays,
      itemDots,
      routePoints,
      activeBayId:activeAisleId||(activeBays[0]?.id||""),
      totalRemaining
    };
  }

  const AISLE_SIGN_PATTERNS=[
    {id:"fruit",rx:/\b(fruit|veg|vegetable|produce|salad|fresh herbs)\b/i},
    {id:"bakery",rx:/\b(bakery|bread|morning goods|cakes|pastries|rolls)\b/i},
    {id:"meat",rx:/\b(meat|poultry|fish|seafood|butcher|chicken|beef|pork)\b/i},
    {id:"dairy",rx:/\b(dairy|milk|cheese|butter|eggs|yoghurt|yogurt)\b/i},
    {id:"chilled",rx:/\b(chilled|ready meals|deli|pizza|sandwiches|food to go|dips)\b/i},
    {id:"cupboard",rx:/\b(cupboard|pasta|rice|tinned|canned|sauces|world foods|cooking sauces|herbs & spices|spices|oils|condiments)\b/i},
    {id:"breakfast",rx:/\b(breakfast|cereal|home baking|flour|sugar|jams|spreads)\b/i},
    {id:"hotdrinks",rx:/\b(tea|coffee|hot drinks|hot beverages)\b/i},
    {id:"treats",rx:/\b(biscuits|confectionery|chocolate|sweets|crisps|snacks|nuts)\b/i},
    {id:"drinks",rx:/\b(soft drinks|drinks|juices|water|squash|fizzy|mixers)\b/i},
    {id:"alcohol",rx:/\b(beers|wines|spirits|alcohol|bws|cider|lager)\b/i},
    {id:"frozen",rx:/\b(frozen|ice cream|frozen food|freezers)\b/i},
    {id:"house",rx:/\b(household|cleaning|laundry|toilet roll|paper|foil|kitchen roll)\b/i},
    {id:"health",rx:/\b(health & beauty|toiletries|pharmacy|haircare|skincare|dental)\b/i},
    {id:"baby",rx:/\b(baby|toddler|nappies)\b/i},
    {id:"pets",rx:/\b(pet|pets|pet food|cat & dog)\b/i}
  ];
  function detectAisleFromText(ocrText,storeAisles=[]){
    const text=String(ocrText||"").trim();
    if(text.length<3)return null;
    const normText=normalizeName(text);
    const list=Array.isArray(storeAisles)?storeAisles:[];
    for(const a of list){
      const cleanTitle=normalizeName(String(a.title||"").replace(/^aisle\s*\d+\s*[-:·]?\s*/i,""));
      if(cleanTitle.length>=4&&normText.includes(cleanTitle)){
        return{aisleId:a.id,title:a.title,confidence:0.95,matchedTerm:a.title};
      }
    }
    for(const rule of AISLE_SIGN_PATTERNS){
      const m=text.match(rule.rx);
      if(m){
        const matchedAisle=list.find(a=>a.id===rule.id);
        if(matchedAisle)return{aisleId:matchedAisle.id,title:matchedAisle.title,confidence:0.86,matchedTerm:m[0]};
      }
    }
    return null;
  }

  function extractPriceFromText(text){
    const rawText=String(text||"");
    const poundMatch=rawText.match(/£\s*(\d{1,3}(?:\.\d{1,2})?)/);
    if(poundMatch){
      const p=Number(poundMatch[1]);
      if(Number.isFinite(p)&&p>0&&p<500)return{price:Math.round(p*100)/100,raw:poundMatch[0].trim()};
    }
    const penceMatch=rawText.match(/\b(\d{2,3})\s*p\b/i);
    if(penceMatch){
      const p=Number(penceMatch[1])/100;
      if(Number.isFinite(p)&&p>0&&p<10)return{price:Math.round(p*100)/100,raw:penceMatch[0].trim()};
    }
    return null;
  }

  const VISION_NORM=t=>" "+String(t||"").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()+" ";
  function visionEditDistance(a,b){
    const row=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      let diag=row[0];row[0]=i;
      for(let j=1;j<=b.length;j++){
        const above=row[j];
        row[j]=Math.min(row[j]+1,row[j-1]+1,diag+(a[i-1]===b[j-1]?0:1));
        diag=above;
      }
    }
    return row[b.length];
  }
  function visionPhraseScore(text,candidate){
    const source=VISION_NORM(text),target=VISION_NORM(candidate),plain=target.trim();
    if(plain.length<3)return 0;
    if(source.includes(target))return 0.96;
    const words=plain.split(/\s+/),tokens=source.trim().split(/\s+/);
    if(!words.length||!tokens.length)return 0;
    for(let start=0;start<tokens.length;start++){
      const sample=tokens.slice(start,start+words.length);
      if(sample.length!==words.length)continue;
      let edits=0,valid=true;
      for(let i=0;i<words.length;i++){
        const d=visionEditDistance(words[i],sample[i]);
        if(d>(words[i].length>=6?1:0)){valid=false;break}
        edits+=d;
      }
      if(valid&&(!edits||words.length>1||plain.length>=6)){
        return edits?Math.max(0.75,0.89-(edits/plain.length)*0.35):0.91;
      }
    }
    return 0;
  }
  const COCO_SUPERMARKET_RULES={
    banana:{label:"Bananas",rx:/\b(banana|plantain)/i},
    apple:{label:"Apples",rx:/\b(apple|pink lady|gala|braeburn)/i},
    orange:{label:"Citrus / Oranges",rx:/\b(orange|satsuma|clementine|mandarin|tangerine|lemon|lime)/i},
    broccoli:{label:"Broccoli",rx:/\b(broccoli|tenderstem|cauliflower)/i},
    carrot:{label:"Carrots",rx:/\b(carrot|parsnip)/i},
    "hot dog":{label:"Sausages",rx:/\b(sausage|hot dog|frankfurter|pigs in blankets)/i},
    pizza:{label:"Pizza",rx:/\b(pizza|flatbread|garlic bread)/i},
    donut:{label:"Bakery sweet",rx:/\b(doughnut|donut|bagel|pastry|croissant)/i},
    cake:{label:"Cake / Dessert",rx:/\b(cake|gateau|cheesecake|trifle|muffin|brownie|torte)/i},
    sandwich:{label:"Bread / Wrap",rx:/\b(sandwich|bread|roll|wrap|baguette|toastie|panini)/i},
    bottle:{label:"Bottle / Liquid",rx:/\b(milk|juice|water|cola|coke|pepsi|lemonade|squash|wine|beer|cider|rum|gin|vodka|whisky|oil|vinegar|ketchup|sauce|washing up|detergent|bleach|shampoo|conditioner|honey)/i},
    "wine glass":{label:"Wine / Glass",rx:/\b(wine|prosecco|champagne|sherry)/i},
    cup:{label:"Drink / Yoghurt pot",rx:/\b(tea|coffee|yoghurt|yogurt|cream|noodle|pot)/i},
    bowl:{label:"Produce / Bowl",rx:/\b(salad|tomato|onion|potato|pepper|soup|cereal)/i},
    book:{label:"Boxed pack",rx:/\b(cereal|cornflakes|oat|porridge|biscuit|cracker|tea bag|pasta|lasagne|rice|stock|foil|cling film|tissue|pizza)/i},
    "cell phone":{label:"Bar / Flat pack",rx:/\b(chocolate|butter|cheese|soap|bacon|ham|batter)/i},
    vase:{label:"Jar / Carton",rx:/\b(jam|marmalade|honey|peanut butter|pasta sauce|pesto|salsa|passata|chutney|coffee|olive)/i},
    toothbrush:{label:"Dental / Toiletries",rx:/\b(toothbrush|toothpaste|mouthwash|floss)/i},
    scissors:{label:"Household / Care",rx:/\b(scissors|foil|sponge|razor)/i},
    "potted plant":{label:"Fresh herbs / Salad",rx:/\b(basil|coriander|mint|parsley|lettuce|spinach|rocket)/i}
  };
  function matchLiveVisionSignals({text="",objects=[],barcodes=[],items=[],aliases={}}={}){
    const unticked=Array.isArray(items)?items:[];
    const seen=new Map();
    const offListProducts=[];
    const ambientLabels=[];
    const detectedPrice=extractPriceFromText(text);

    for(const bc of Array.isArray(barcodes)?barcodes:[]){
      const code=String(bc.code||"").trim();
      const prodName=String(bc.name||"").trim();
      let matchedItem=null;
      if(code){
        matchedItem=unticked.find(it=>it.productCode&&String(it.productCode)===code)||null;
      }
      if(!matchedItem&&prodName){
        let bestScore=0;
        for(const it of unticked){
          const normItem=normalizeName(it.name);
          const normProd=normalizeName(prodName);
          if(!normItem||!normProd)continue;
          let sc=0;
          if(normProd.includes(normItem)||normItem.includes(normProd))sc=0.97;
          else{
            const itemTokens=normItem.split(/\s+/).filter(t=>t.length>=3);
            const hits=itemTokens.filter(t=>normProd.includes(t)).length;
            if(itemTokens.length&&hits===itemTokens.length)sc=0.92;
            else if(hits>0&&hits/itemTokens.length>=0.6)sc=0.82;
          }
          if(sc>bestScore){bestScore=sc;matchedItem=it;}
        }
      }
      if(matchedItem){
        const prev=seen.get(matchedItem.key);
        const conf=0.99;
        if(!prev||conf>prev.confidence){
          seen.set(matchedItem.key,{
            ...matchedItem,
            via:prodName?`Barcode lock: ${prodName}`:`Barcode #${code}`,
            engine:"barcode",
            confidence:conf,
            bbox:bc.bbox||null,
            detectedPrice:bc.price||detectedPrice?.price||null,
            spottedProduct:prodName||matchedItem.name,
            code
          });
        }
      }else if(code&&(prodName||bc.price)){
        offListProducts.push({
          code,
          name:prodName||`Scanned item (${code})`,
          price:typeof bc.price==="number"?bc.price:null,
          aisleId:assignAisle(prodName||"",bc.categories||[]),
          bbox:bc.bbox||null
        });
      }
    }

    if(String(text||"").trim().length>=3){
      for(const it of unticked){
        const extra=(aliases&&aliases[String(it.name||"").toLowerCase()])||[];
        const candidates=[it.name,...extra];
        for(const cand of candidates){
          const conf=visionPhraseScore(text,cand);
          if(conf>0){
            const prev=seen.get(it.key);
            if(!prev||conf>prev.confidence){
              seen.set(it.key,{
                ...it,
                via:conf>=0.9?"Label read cleanly":`Shelf text match · check pack`,
                engine:"ocr",
                confidence:conf,
                bbox:null,
                detectedPrice:detectedPrice?.price||null
              });
            }
          }
        }
      }
    }

    for(const obj of Array.isArray(objects)?objects:[]){
      const cls=String(obj.class||"").toLowerCase();
      const score=Number(obj.score)||0;
      if(score<0.35)continue;
      const rule=COCO_SUPERMARKET_RULES[cls];
      ambientLabels.push({class:cls,label:rule?.label||cls,score,bbox:obj.bbox||null});
      if(!rule)continue;
      for(const it of unticked){
        if(rule.rx.test(String(it.name||""))){
          const conf=Math.round(score*0.74*100)/100;
          const prev=seen.get(it.key);
          if(!prev||conf>prev.confidence){
            seen.set(it.key,{
              ...it,
              via:`Visual scan: ${rule.label} (${Math.round(score*100)}%)`,
              engine:"vision",
              confidence:conf,
              bbox:obj.bbox||null,
              detectedPrice:detectedPrice?.price||null
            });
          }
        }
      }
    }

    return{
      listMatches:[...seen.values()].sort((a,b)=>b.confidence-a.confidence),
      offListProducts,
      ambientLabels,
      detectedPrice
    };
  }

  function reorderAisles(aisles,fromIndex,toIndex){
    const list=Array.isArray(aisles)?aisles.slice():[];
    if(list.length<2)return list;
    const from=Math.max(0,Math.min(list.length-1,Number(fromIndex)));
    const to=Math.max(0,Math.min(list.length-1,Number(toIndex)));
    if(!Number.isInteger(from)||!Number.isInteger(to)||from===to)return list;
    const [moved]=list.splice(from,1);
    list.splice(to,0,moved);
    return list;
  }

  const BARCODE_BRAND_PATTERNS=[
    /\b(?:tesco|sainsbury'?s?|asda|morrisons?|aldi|lidl|waitrose|co-?op|iceland|ocado|m&s|marks\s*(?:&|and)\s*spencer)\b/gi,
    /\b(?:heinz|warburtons|hovis|kingsmill|lurpak|kerrygold|anchor|clover|flora|bertolli|cravendale|arlan?|arla|yazaki|muller|müller|danone|activia|alpro|oatly|yeo valley|onken|fage|kellogg'?s?|weetabix|quaker|pg tips|tetley|yorkshire tea|twinings|nescafe|kenco|douwe egberts|lavazza|tassimo|bisto|oxo|knorr|kallo|schwartz|colman'?s?|hellmann'?s?|branston|hp|marmite|mcvitie'?s?|cadbury|nestle|kit ?kat|galaxy|mars|walk(?:er|ers)|doritos|pringles|kettle|barilla|napolina|de cecco|dolmio|lloyd grossman|tilda|uncle ben'?s?|ben'?s original|john west|princes|baxters|ambrosia|bird'?s eye|mccain|quorn|cathedral city|philadelphia|babybel|president|dairylea|robinsons|innocent|tropicana|coca[- ]?cola|pepsi|fanta|sprite|schweppes|evian|buxton|volvic|andrex|cushelle|regina|fairy|persil|ariel|bold|comfort|lenor|finish|flash|cif|dettol|domestos|bacofoil|colgate|oral-?b|dove|nivea|pantene|head\s*(?:&|and)\s*shoulders|lynx)\b/gi,
    /\b(?:taste the difference|extra special|the best|finest\*?|simply|everyday value|just essentials|essentials|smart price|stockwell|hubbard'?s?|ms molly'?s?|grower'?s selection|woodside farms|redmere farms|newgate|dairyfine|brooklea|ballycastle|original|classic|selected|premium|british|scottish|irish|english|scottish|farmhouse|est\.?\s*\d{4})\b/gi
  ];
  const BARCODE_STOP_WORDS=new Set([
    "of","the","a","an","and","with","in","for","to","by","no","added","free","from","real","quality","pack","packs","multipack","family","share","size","value","big","mini","std","standard","pk","x"
  ]);
  const BARCODE_WORD_SYNONYMS={
    beanz:"bean",yoghurt:"yogurt",yoghurts:"yogurt",courgette:"zucchini",aubergine:"eggplant",
    coriander:"cilantro",prawn:"shrimp",prawns:"shrimp",rocket:"arugula",
    aluminium:"foil",aluminum:"foil",ketchup:"ketchup",tomatoes:"tomato",potatoes:"potato",
    loaves:"loaf",berries:"berry",strawberries:"strawberry",blueberries:"blueberry",
    raspberries:"raspberry",blackberries:"blackberry",cherries:"cherry",chilli:"chili",
    chillies:"chili",skimmed:"skimmed",semiskimmed:"semi skimmed",wholemeal:"wholemeal",
    tissue:"toilet roll",toiletpaper:"toilet roll",toilet:"toilet",
    tinned:"tin",canned:"tin",can:"tin",semi:"semi"
  };

  function singularizeBarcodeToken(word){
    let w=String(word||"").toLowerCase();
    if(w==="loaves")return"loaf";
    if(w==="leaves")return"leaf";
    if(w==="halves")return"half";
    if(w==="knives")return"knife";
    if(w==="oes"||w.length<4)return BARCODE_WORD_SYNONYMS[w]||w;
    if(w.endsWith("ies")&&w.length>=5)w=w.slice(0,-3)+"y";
    else if(/(?:tomato|potato|hero|mango|chilli|avocado)es$/.test(w))w=w.slice(0,-2);
    else if(/(?:ss|us|is|as|os)$/.test(w))w=w;
    else if(w.endsWith("es")&&/(?:sh|ch|x|z)es$/.test(w))w=w.slice(0,-2);
    else if(w.endsWith("s"))w=w.slice(0,-1);
    return BARCODE_WORD_SYNONYMS[w]||w;
  }

  function stripPackSizes(text){
    return String(text||"")
      // multipacks like 12 x 330ml, 6x400g, 4pk
      .replace(/\b\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:kg|g|gr|grams?|ml|cl|l|lt|ltr|litres?|liters?|oz|lb|lbs|pints?|pt|s)?\b/gi," ")
      .replace(/\b(?:pack|box|bag|tin|can|bottle|tray|tub|jar|roll|pouch|sachet|carton)s?\s+of\s+\d+\b/gi," ")
      .replace(/\b\d+\s*(?:pack|pk|packs|pcs?|pieces?|bags?|rolls?|tabs?|tablets?|pods?|teabags?|tea\s*bags?|sachets?|slices?|eggs?|wipes?|cans?|tins?|bottles?|bars?|biscuits?|servings?|portions?|wash(?:es)?|sheets?)\b/gi," ")
      .replace(/\b\d+(?:[.,]\d+)?\s*(?:kg|g|gr|grams?|mg|ml|cl|l|lt|ltr|litres?|liters?|oz|fl\.?\s*oz|lb|lbs|pints?|pts?|pt|cm|mm|m)\b/gi," ")
      .replace(/\b(?:e\s*)?\d+\s*e\b/gi," ")
      .replace(/\b[x×]\s*\d+\b/gi," ")
      .replace(/\b\d+\b/g," ");
  }

  function normalizeForBarcodeMatch(value,brandHint=""){
    let raw=String(value||"")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g,"")
      .replace(/&/g," and ")
      .replace(/['’`]/g,"")
      .replace(/[-_/.,:;()[\]{}!?"+]/g," ");
    if(brandHint){
      const brands=String(brandHint).split(/[,/]/).map(b=>b.trim()).filter(b=>b.length>=2);
      for(const b of brands){
        const escaped=b.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
        raw=raw.replace(new RegExp(`\\b${escaped}\\b`,"gi")," ");
      }
    }
    raw=stripPackSizes(raw);
    for(const rx of BARCODE_BRAND_PATTERNS)raw=raw.replace(rx," ");
    raw=raw.replace(/\s+/g," ").toLowerCase().trim();
    // Collapse "semi skimmed" hyphen/space forms consistently
    raw=raw.replace(/\bsemi\s+skimmed\b/g,"semiskimmed");
    const rawTokens=raw.split(/\s+/).filter(Boolean);
    const tokens=[];
    const seen=new Set();
    for(const tok of rawTokens){
      if(BARCODE_STOP_WORDS.has(tok)||tok.length<2)continue;
      const stem=tok==="semiskimmed"?"semi skimmed":singularizeBarcodeToken(tok);
      const parts=stem.split(/\s+/).filter(Boolean);
      for(const part of parts){
        if(!BARCODE_STOP_WORDS.has(part)&&part.length>=2&&!seen.has(part)){
          seen.add(part);
          tokens.push(part);
        }
      }
    }
    const sorted=[...tokens].sort();
    return{
      clean:tokens.join(" "),
      tokens,
      sortedKey:sorted.join(" ")
    };
  }

  function tokenSimilarity(a,b){
    if(a===b)return 1;
    if(a.length>=4&&b.length>=4&&(a.includes(b)||b.includes(a)))return 0.88;
    const maxLen=Math.max(a.length,b.length);
    if(maxLen<4)return 0;
    const dist=visionEditDistance(a,b);
    if(maxLen>=6&&dist<=1)return 0.85;
    if(maxLen>=9&&dist<=2)return 0.8;
    return 0;
  }

  const BARCODE_LIST_ALIASES={
    "ham or beef":["unsmoked gammon","gammon","roast beef","beef joint"],
    "stuffing, big":["stuffing","sage & onion stuffing"],
    sprouts:["brussels sprouts"],
    "pineapple juice (cartons)":["pineapple juice"],
    "tin foil":["aluminium foil","kitchen foil","foil","bacofoil"],
    "roasters (goose fat)":["goose fat","roast potatoes"],
    "yorkshire puds":["yorkshire pudding","yorkshire puddings"],
    "spiced rum":["spiced rum","captain morgan","kraken"],
    "quality street":["quality street","quality st"],
    celebrations:["mars celebrations","celebrations"],
    milk:["semi skimmed milk","whole milk","skimmed milk","british milk","cravendale"],
    eggs:["free range eggs","large eggs","medium eggs"],
    butter:["lurpak","kerrygold","salted butter","unsalted butter","anchor"],
    bread:["warburtons","hovis","kingsmill","sliced bread","sourdough"],
    pasta:["spaghetti","penne","fusilli","tagliatelle","barilla","de cecco"],
    rice:["basmati rice","jasmine rice","tilda","long grain rice"],
    cereal:["cornflakes","weetabix","bran flakes","cheerios","porridge oats"],
    coffee:["nescafe","kenco","douwe egberts","espresso","instant coffee"],
    tea:["pg tips","tetley","yorkshire tea","twinings"],
    "baked beans":["heinz beanz","baked beans","beans in tomato sauce","beanz"],
    baked_beans:["heinz beanz","baked beans","beans"],
    "toilet roll":["andrex","cushelle","toilet tissue","toilet paper"],
    "washing up liquid":["fairy","washing up"]
  };

  function barcodeAliasList(aliases,itemName){
    const extra=[];
    const push=(list)=>{if(Array.isArray(list))extra.push(...list)};
    const raw=String(itemName||"");
    const lower=raw.toLowerCase();
    const under=lower.replace(/\s+/g,"_");
    if(aliases&&typeof aliases==="object"){
      push(aliases[raw]);
      push(aliases[lower]);
      push(aliases[under]);
    }
    push(BARCODE_LIST_ALIASES[lower]);
    push(BARCODE_LIST_ALIASES[under]);
    return extra;
  }

  function barcodeNamesEqual(a,b,brandHint=""){
    const rawA=String(a||"").trim().toLowerCase().replace(/\s+/g," ");
    const rawB=String(b||"").trim().toLowerCase().replace(/\s+/g," ");
    if(rawA&&rawA===rawB)return true;
    const keys=new Set();
    for(const brand of [brandHint,""]){
      const left=normalizeForBarcodeMatch(a,brand).sortedKey;
      const right=normalizeForBarcodeMatch(b,brand).sortedKey;
      if(left)keys.add("L:"+left);
      if(right)keys.add("R:"+right);
      if(left&&right&&left===right)return true;
    }
    const leftPlain=normalizeForBarcodeMatch(a,"").sortedKey;
    const rightBrand=normalizeForBarcodeMatch(b,brandHint).sortedKey;
    const leftBrand=normalizeForBarcodeMatch(a,brandHint).sortedKey;
    const rightPlain=normalizeForBarcodeMatch(b,"").sortedKey;
    return Boolean((leftPlain&&leftPlain===rightBrand)||(leftBrand&&leftBrand===rightPlain));
  }

  function isGenericStapleBarcodeMatch(productName,itemName,brandHint=""){
    const item=normalizeForBarcodeMatch(itemName,"");
    const prodBrand=normalizeForBarcodeMatch(productName,brandHint);
    const prodPlain=normalizeForBarcodeMatch(productName,"");
    const prodTokens=new Set([...(prodBrand.tokens||[]),...(prodPlain.tokens||[])]);
    const itemKey=item.sortedKey;
    const productText=String(productName||"").toLowerCase();
    if(itemKey==="milk"){
      if(!prodTokens.has("milk")&&!/\bmilk\b/.test(productText))return false;
      if(/\b(?:oat|almond|soya|soy|coconut|rice|goat|lactose|condensed|evaporated|powdered?|chocolate)\b/.test(productText))return false;
      return true;
    }
    if(itemKey==="baked bean"){
      if(!prodTokens.has("bean")&&!/\bbeanz?\b/.test(productText))return false;
      if(/\b(?:kidney|black|butter|cannellini|green|runner|jelly|refried|borlotti)\b/.test(productText))return false;
      return prodTokens.has("tomato")||prodTokens.has("sauce")||prodTokens.has("baked")||/\bbeanz\b/.test(productText);
    }
    return false;
  }

  function scoreBarcodeProductMatchOnce(productName,itemName,brandHint=""){
    const prod=normalizeForBarcodeMatch(productName,brandHint);
    if(!prod.tokens.length)return 0;
    const it=normalizeForBarcodeMatch(itemName,brandHint);
    const itPlain=normalizeForBarcodeMatch(itemName,"");
    const itemForms=[it,itPlain].filter((form,idx,arr)=>form.tokens.length&&arr.findIndex(x=>x.sortedKey===form.sortedKey)===idx);
    let best=0;
    for(const form of itemForms){
      let score=0;
      if(prod.sortedKey===form.sortedKey){
        score=0.98;
      }else{
        let matchedItemWeight=0;
        let exactItemHits=0;
        for(const itTok of form.tokens){
          let bestTok=0;
          for(const pTok of prod.tokens){
            const s=tokenSimilarity(pTok,itTok);
            if(s>bestTok)bestTok=s;
          }
          if(bestTok>=0.8){
            matchedItemWeight+=bestTok;
            exactItemHits++;
          }
        }
        const itemCov=matchedItemWeight/form.tokens.length;
        let matchedProdWeight=0;
        for(const pTok of prod.tokens){
          let bestTok=0;
          for(const itTok of form.tokens){
            const s=tokenSimilarity(pTok,itTok);
            if(s>bestTok)bestTok=s;
          }
          if(bestTok>=0.8)matchedProdWeight+=bestTok;
        }
        const prodCov=matchedProdWeight/prod.tokens.length;
        if(exactItemHits===form.tokens.length){
          if(prodCov>=0.66)score=0.94;
          else if(prodCov>=0.45)score=0.89;
          else score=0.82;
        }else if(itemCov>=0.66){
          score=0.62+0.2*Math.min(itemCov,prodCov);
        }else if(itemCov>=0.5&&form.tokens.length>=2){
          score=0.52+0.12*prodCov;
        }else if(exactItemHits===1&&form.tokens.length===1&&prod.tokens.length<=3){
          score=0.72;
        }else if(exactItemHits>0){
          score=Math.min(0.49,0.28+0.2*itemCov);
        }
      }
      if(score>best)best=score;
    }
    return best;
  }

  function scoreBarcodeProductMatch(productName,itemName,options={}){
    const brandHint=options.brand||"";
    const aliases=Array.isArray(options.aliases)?options.aliases:[];
    if(barcodeNamesEqual(productName,itemName,brandHint))return 1;
    const candidates=[itemName,...aliases];
    let best=0;
    for(const cand of candidates){
      if(barcodeNamesEqual(productName,cand,brandHint)){
        best=Math.max(best,0.98);
        continue;
      }
      const score=Math.max(
        scoreBarcodeProductMatchOnce(productName,cand,brandHint),
        scoreBarcodeProductMatchOnce(productName,cand,"")
      );
      if(score>best)best=score;
    }
    if(isGenericStapleBarcodeMatch(productName,itemName,brandHint))best=Math.max(best,0.93);
    return Math.round(best*1000)/1000;
  }

  function matchBarcodeToList({code="",name="",brand="",quantity="",categories=[],items=[],barcodeLinks={},aliases={}}={}){
    const cleanCode=String(code||"").replace(/\s+/g,"");
    const productName=String(name||"").trim();
    const listItems=Array.isArray(items)?items:[];
    const links=barcodeLinks&&typeof barcodeLinks==="object"?barcodeLinks:{};

    // 1. Check remembered barcode -> item link or exact item productCode first
    const linkedNorm=cleanCode&&links[cleanCode]?normalizeForBarcodeMatch(links[cleanCode]).sortedKey:"";
    if(cleanCode){
      const byCode=listItems.filter(it=>it.productCode&&String(it.productCode).replace(/\s+/g,"")===cleanCode);
      if(byCode.length===1){
        const hit=byCode[0];
        return{
          status:"confident",
          match:{...hit,score:1,via:"remembered-code"},
          candidates:[{...hit,score:1,via:"remembered-code"}],
          alreadyDone:Boolean(hit.done),
          reason:"Matched saved barcode",
          product:{code:cleanCode,name:productName,brand,quantity,categories}
        };
      }
      if(linkedNorm){
        const byLink=listItems.filter(it=>{
          const k=normalizeForBarcodeMatch(it.name).sortedKey;
          return k&&k===linkedNorm;
        });
        const untickedLink=byLink.filter(it=>!it.done);
        const chosenPool=untickedLink.length?untickedLink:byLink;
        if(chosenPool.length===1){
          const hit=chosenPool[0];
          return{
            status:"confident",
            match:{...hit,score:1,via:"remembered-link"},
            candidates:[{...hit,score:1,via:"remembered-link"}],
            alreadyDone:Boolean(hit.done),
            reason:"Matched remembered product",
            product:{code:cleanCode,name:productName,brand,quantity,categories}
          };
        }
        if(chosenPool.length>1){
          return{
            status:"ambiguous",
            match:null,
            candidates:chosenPool.map(it=>({...it,score:0.95,via:"remembered-link"})),
            alreadyDone:false,
            reason:"Multiple matching items on list",
            product:{code:cleanCode,name:productName,brand,quantity,categories}
          };
        }
      }
    }

    if(!productName){
      return{
        status:"none",
        match:null,
        candidates:[],
        alreadyDone:false,
        reason:"Unknown barcode",
        product:{code:cleanCode,name:"",brand,quantity,categories}
      };
    }

    // 2. Fuzzy score unticked items first; also track ticked matches to avoid false "add new"
    const scoredAll=[];
    for(const it of listItems){
      const extra=barcodeAliasList(aliases,it.name);
      let sc=scoreBarcodeProductMatch(productName,it.name,{brand,aliases:extra});
      if(barcodeNamesEqual(productName,it.name,brand))sc=1;
      if(sc>=0.5)scoredAll.push({...it,score:sc,via:sc>=1?"exact":(isGenericStapleBarcodeMatch(productName,it.name,brand)?"staple":"fuzzy")});
    }
    scoredAll.sort((a,b)=>b.score-a.score||Number(Boolean(a.done))-Number(Boolean(b.done))||a.name.length-b.name.length);

    const unticked=scoredAll.filter(it=>!it.done);
    if(!unticked.length){
      const tickedTop=scoredAll[0];
      if(tickedTop&&tickedTop.score>=0.85){
        return{
          status:"confident",
          match:tickedTop,
          candidates:[tickedTop],
          alreadyDone:true,
          reason:"Already ticked off",
          product:{code:cleanCode,name:productName,brand,quantity,categories}
        };
      }
      return{
        status:"none",
        match:null,
        candidates:[],
        alreadyDone:false,
        reason:"Not on your current list",
        product:{code:cleanCode,name:productName,brand,quantity,categories}
      };
    }

    const top=unticked[0];
    const second=unticked[1];
    const gap=second?top.score-second.score:1;
    // Exact name matches always tick when they uniquely lead; otherwise keep the strong-gap rule
    if((top.score>=0.98&&(!second||second.score<0.98))||(top.score>=0.88&&(!second||gap>=0.14))){
      return{
        status:"confident",
        match:top,
        candidates:[top],
        alreadyDone:false,
        reason:"Confident match",
        product:{code:cleanCode,name:productName,brand,quantity,categories}
      };
    }
    return{
      status:"ambiguous",
      match:null,
      candidates:unticked.slice(0,5),
      alreadyDone:false,
      reason:unticked.length>1?"Several possible matches":"Please confirm this match",
      product:{code:cleanCode,name:productName,brand,quantity,categories}
    };
  }

  function createBarcodeFrameGate({rearmGapMs=1600,cooldownMs=4000}={}){
    let activeCode="";
    let lastSeenAt=0;
    let lastHandledCode="";
    let lastHandledAt=0;
    let busy=false;

    return{
      shouldProcess(rawCode,nowMs=Date.now()){
        const code=String(rawCode||"").replace(/\s+/g,"");
        if(!code||busy)return false;
        // Same barcode still sitting in consecutive frames
        if(code===activeCode&&(nowMs-lastSeenAt)<rearmGapMs){
          lastSeenAt=nowMs;
          return false;
        }
        // Same barcode recently handled within cooldown
        if(code===lastHandledCode&&(nowMs-lastHandledAt)<cooldownMs){
          activeCode=code;
          lastSeenAt=nowMs;
          return false;
        }
        activeCode=code;
        lastSeenAt=nowMs;
        lastHandledCode=code;
        lastHandledAt=nowMs;
        return true;
      },
      onNoBarcode(nowMs=Date.now()){
        if(activeCode&&(nowMs-lastSeenAt)>=rearmGapMs){
          activeCode="";
        }
      },
      setBusy(value){busy=Boolean(value);},
      release(rawCode,nowMs=Date.now()){
        const code=String(rawCode||"").replace(/\s+/g,"");
        if(!code||activeCode===code){
          lastSeenAt=nowMs;
        }
      },
      reset(){
        activeCode="";lastSeenAt=0;lastHandledCode="";lastHandledAt=0;busy=false;
      }
    };
  }

  function getPlannedMealsStats(list){
    const statsById=new Map();
    if(!list||list._isPlaceholder)return statsById;
    const meals=Array.isArray(list.meals)?list.meals:[];
    if(!meals.length)return statsById;
    const doneKeys=list._done instanceof Set
      ?list._done
      :new Set(Array.isArray(list.done)?list.done:[]);
    const entries=meals.map((meal,index)=>{
      const key=meal&&meal.id!=null?String(meal.id):`idx:${index}`;
      const stat={key,meal,total:0,remaining:0,ticked:0};
      statsById.set(key,stat);
      return{
        meal,
        stat,
        id:meal&&meal.id!=null?String(meal.id):"",
        recipeId:meal&&meal.recipeId!=null?String(meal.recipeId):"",
        normName:normalizeName(meal&&meal.name)
      };
    });
    for(const sec of (Array.isArray(list.sections)?list.sections:[])){
      for(const item of (Array.isArray(sec&&sec.items)?sec.items:[])){
        if(!item||(item.qty!==undefined&&!(Number(item.qty)>0)))continue;
        const linked=getRecipeSources(item,meals);
        if(!linked.length)continue;
        const ticked=doneKeys.has(`${sec.id}::${item.name}`);
        const matchedEntries=new Set();
        for(const src of linked){
          const srcMealId=src&&src.mealId?String(src.mealId):"";
          const srcRecipeId=src&&src.recipeId?String(src.recipeId):"";
          const srcNormName=normalizeName(src&&src.name);
          for(const entry of entries){
            if(
              (srcMealId&&entry.id&&srcMealId===entry.id)||
              (srcRecipeId&&entry.recipeId&&srcRecipeId===entry.recipeId)||
              (srcNormName&&entry.normName&&srcNormName===entry.normName)
            ){
              matchedEntries.add(entry);
            }
          }
        }
        for(const entry of matchedEntries){
          entry.stat.total+=1;
          if(ticked)entry.stat.ticked+=1;
          else entry.stat.remaining+=1;
        }
      }
    }
    return statsById;
  }

  function syncPlannedMealsWithList(list){
    if(!list||list._isPlaceholder||!Array.isArray(list.meals)){
      return{prunedCount:0,meals:[],statsById:new Map()};
    }
    const statsById=getPlannedMealsStats(list);
    const kept=[];
    for(let i=0;i<list.meals.length;i++){
      const meal=list.meals[i];
      const key=meal&&meal.id!=null?String(meal.id):`idx:${i}`;
      const stat=statsById.get(key);
      if(stat&&stat.total>0)kept.push(meal);
    }
    const prunedCount=list.meals.length-kept.length;
    if(prunedCount>0)list.meals=kept;
    return{prunedCount,meals:list.meals,statsById};
  }

  function qtyIncreased(prevQty,prevUnit,nextQty,nextUnit){
    const prev=normalizeUnit(prevUnit||"each"),next=normalizeUnit(nextUnit||"each");
    if(prev.dimension!==next.dimension)return false;
    const a=(Number(prevQty)||0)*prev.factor,b=(Number(nextQty)||0)*next.factor;
    return b>a+1e-9;
  }
  function removeDoneKey(list,aisleId,name){
    if(!list)return false;
    const norm=normalizeName(name);let removed=false;
    const keep=[];
    for(const key of (Array.isArray(list.done)?list.done:[])){
      const sep=String(key).indexOf("::");
      const kAisle=sep>=0?String(key).slice(0,sep):"";
      const kName=sep>=0?String(key).slice(sep+2):String(key);
      if(kAisle===String(aisleId||"")&&normalizeName(kName)===norm){removed=true;continue}
      keep.push(key);
    }
    if(removed){list.done=keep;if(list._done instanceof Set)list._done=new Set(keep)}
    return removed;
  }
  function untickIfQtyIncreased(list,aisleId,name,prevQty,prevUnit,nextQty,nextUnit){
    if(!qtyIncreased(prevQty,prevUnit,nextQty,nextUnit))return false;
    return removeDoneKey(list,aisleId,name);
  }
  function reconcileQtyIncreaseUnticks(prevList,nextList){
    const unticked=[];
    if(!prevList||!nextList||!Array.isArray(nextList.sections))return unticked;
    const prevDone=new Set(Array.isArray(prevList.done)?prevList.done:[]);
    const prevItems=new Map();
    for(const sec of (prevList.sections||[]))for(const it of (sec.items||[])){
      if(it&&it.name)prevItems.set(`${sec.id}::${normalizeName(it.name)}`,{sec,it});
    }
    for(const sec of nextList.sections)for(const it of (sec.items||[])){
      if(!it||!it.name)continue;
      const prev=prevItems.get(`${sec.id}::${normalizeName(it.name)}`);
      if(!prev)continue;
      const wasTicked=[...prevDone].some(key=>{
        const sep=String(key).indexOf("::");
        return sep>=0&&String(key).slice(0,sep)===String(sec.id)&&normalizeName(String(key).slice(sep+2))===normalizeName(it.name);
      });
      if(wasTicked&&qtyIncreased(prev.it.qty,prev.it.unit,it.qty,it.unit)){
        removeDoneKey(nextList,sec.id,it.name);
        unticked.push(it.name);
      }
    }
    return unticked;
  }

  function mergeRecipeIntoList(list,meal,additions=[]){
    if(!list||!meal)return{addedCount:0,mergedCount:0,duplicateMeal:false};
    list.meals=Array.isArray(list.meals)?list.meals:[];
    list.sections=Array.isArray(list.sections)?list.sections:[];
    list.done=Array.isArray(list.done)?list.done:[];
    syncPlannedMealsWithList(list);
    const mealAlreadyPlanned=list.meals.some(existing=>existing.recipeId===meal.id);
    const mealId=`${meal.id}-${Date.now()}`;
    const existingFlat=list.sections.flatMap(sec=>(sec.items||[]).map(item=>({...item,aisleId:item.aisleId||sec.id})));
    const beforeKeys=new Set(existingFlat.map(it=>normalizeName(it.name)));
    const merged=mergeIngredients(existingFlat,additions);
    const validIds=new Set(list.sections.map(s=>s.id));
    const fallbackId=validIds.has("other")?"other":list.sections[list.sections.length-1]?.id;
    let addedCount=0;
    let mergedCount=0;
    const touchedNorms=new Set(additions.map(a=>normalizeName(a.name)));
    for(const item of merged){
      if(!item.aisleId||!validIds.has(item.aisleId))item.aisleId=fallbackId;
      if(touchedNorms.has(normalizeName(item.name))){
        if(beforeKeys.has(normalizeName(item.name)))mergedCount++;
        else addedCount++;
      }
    }
    for(const sec of list.sections){
      sec.items=merged.filter(item=>item.aisleId===sectionIdOrSec(sec));
    }
    function sectionIdOrSec(sec){return sec&&sec.id}
    // Untick any item that just received new quantity from this recipe
    const doneSetLocal=new Set(list.done);
    for(const item of merged){
      if(touchedNorms.has(normalizeName(item.name))){
        doneSetLocal.delete(`${item.aisleId}::${String(item.name||"").trim().toLowerCase()}`);
      }
    }
    list.done=[...doneSetLocal];
    if(list._done instanceof Set)list._done=new Set(list.done);
    if(!mealAlreadyPlanned){
      const ingredients=Array.isArray(meal.ingredients)?meal.ingredients.map(i=>({...i})):[];
      list.meals.push({
        id:mealId,
        recipeId:meal.id,
        name:meal.name,
        thumbnail:meal.thumbnail||"",
        servings:meal.servings||4,
        ingredientCount:ingredients.length,
        ingredients,
        cuisine:meal.cuisine||"",
        method:meal.method||"",
        instructions:meal.instructions||"",
        video:meal.video||"",
        sourceUrl:meal.sourceUrl||meal.attribution?.url||""
      });
    }
    return{addedCount,mergedCount,duplicateMeal:mealAlreadyPlanned,mealId};
  }

  function unitDimension(rawUnit){
    const info=normalizeUnit(rawUnit||"each");
    const u=info.unit;
    const f=Number.isFinite(Number(info.factor))&&Number(info.factor)>0?Number(info.factor):1;
    if(u==="g")return{dim:"mass",factor:f,base:"g",display:String(rawUnit||"g").toLowerCase()};
    if(u==="ml")return{dim:"volume",factor:f,base:"ml",display:String(rawUnit||"ml").toLowerCase()};
    return{dim:`unit:${u}`,factor:f,base:u,display:u};
  }

  function formatBatchQty(baseQty,baseUnit){
    const n=Math.round(Number(baseQty||0)*100)/100;
    if(baseUnit==="g"&&n>=1000){
      const kg=Math.round((n/1000)*100)/100;
      return `${kg} kg`;
    }
    if(baseUnit==="ml"&&n>=1000){
      const l=Math.round((n/1000)*100)/100;
      return `${l} l`;
    }
    if(!baseUnit||baseUnit==="each")return `${n}`;
    return `${n} ${baseUnit}`;
  }

  function computePlannerBatching(meals=[],options={}){
    const mealList=Array.isArray(meals)?meals.filter(Boolean):[];
    const excludedSet=new Set();
    if(options.excludedNorms){
      for(const k of options.excludedNorms){
        const clean=normalizeName(k);
        if(clean)excludedSet.add(clean);
        else if(typeof k==="string"&&k.trim())excludedSet.add(k.trim().toLowerCase());
      }
    }
    const pricesMap=options.pricesMap||{};
    const estimatePriceFn=typeof options.estimatePriceFn==="function"?options.estimatePriceFn:null;

    const groups=new Map();
    let waterDroppedCount=0;
    for(const meal of mealList){
      const mealName=String(meal.name||"Dinner").trim();
      const mealDay=String(meal.day||"").trim();
      const ings=Array.isArray(meal.ingredients)?meal.ingredients:[];
      for(const ing of ings){
        if(!ing||ing.include===false||ing.inCupboard===true)continue;
        if(isWaterIngredient(ing)){waterDroppedCount++;continue;}
        const hasStructured=ing&&typeof ing==="object"&&!ing.display&&Number.isFinite(Number(ing.qty))&&Number(ing.qty)>0&&typeof ing.unit==="string"&&ing.unit.trim().length>0;
        const parsed=hasStructured
          ?{name:String(ing.name||"").replace(/^\d+(?:\.\d+)?\s+/,"").trim(),qty:Number(ing.qty),unit:ing.unit.trim(),aisleId:ing.aisleId,prepNote:ing.prepNote||""}
          :shoppingIngredient(ing);
        if(!parsed||!parsed.name)continue;
        if(isWaterIngredient(parsed.name)){waterDroppedCount++;continue;}
        const canon=canonicalizeIngredient({...parsed,name:parsed.name,prepNote:parsed.prepNote});
        const norm=canon.canonicalKey||canonicalBatchNorm(parsed.name);
        if(!norm)continue;
        const qty=Number.isFinite(Number(parsed.qty))&&Number(parsed.qty)>0?Number(parsed.qty):1;
        const rawUnit=parsed.unit||"each";
        const dimInfo=unitDimension(rawUnit);
        const baseQty=qty*dimInfo.factor;
        const displayName=norm==="salt"?"salt":norm==="black pepper"?"black pepper":norm==="olive oil"?"olive oil":norm==="vegetable oil"?"vegetable oil":parsed.name;

        if(!groups.has(norm)){
          groups.set(norm,{
            norm,
            canonicalId:canon.canonicalId,
            name:displayName,
            prepNotes:new Set(canon.prepNote?[canon.prepNote]:[]),
            isStaple:isPantryStapleForBatching(norm),
            isMainIngredient:isMainBatchIngredient(norm),
            aisleId:parsed.aisleId||canon.aisleId||assignAisle(displayName),
            meals:[],
            days:[],
            dims:new Map(),
            occurrences:[]
          });
        }
        const entry=groups.get(norm);
        if(canon.prepNote)entry.prepNotes.add(canon.prepNote);
        if(!entry.meals.includes(mealName))entry.meals.push(mealName);
        if(mealDay&&!entry.days.includes(mealDay))entry.days.push(mealDay);
        if(!entry.dims.has(dimInfo.dim)){
          entry.dims.set(dimInfo.dim,{dim:dimInfo.dim,base:dimInfo.base,qty:0});
        }
        entry.dims.get(dimInfo.dim).qty+=baseQty;
        entry.occurrences.push({mealName,mealDay,qty,unit:normalizeUnit(rawUnit).unit,baseQty,base:dimInfo.base,dim:dimInfo.dim});
      }
    }

    const resolveUnitPrice=(itemObj)=>{
      if(!estimatePriceFn)return null;
      const raw=estimatePriceFn(itemObj);
      const val=typeof raw==="number"?raw:(raw&&typeof raw==="object"?Number(raw.unit):NaN);
      return Number.isFinite(val)&&val>0?val:null;
    };

    const consolidatedItems=[];
    const sharedItems=[];
    const stapleSharedItems=[];
    let excludedCount=0;
    let totalCost=0;
    let hasAllPrices=true;
    let sharedSaving=0;
    let hasAllSharedPrices=true;

    for(const entry of groups.values()){
      const isExcluded=excludedSet.has(entry.norm)||excludedSet.has(entry.canonicalId);
      const parts=[...entry.dims.values()].map(d=>{
        let outQty=d.qty;
        let outUnit=d.base;
        if(d.base==="g"&&d.qty>=1000){outQty=Math.round((d.qty/1000)*100)/100;outUnit="kg";}
        else if(d.base==="ml"&&d.qty>=1000){outQty=Math.round((d.qty/1000)*100)/100;outUnit="l";}
        else{outQty=Math.round(d.qty*100)/100;}
        return{qty:outQty,unit:outUnit,baseQty:Math.round(d.qty*100)/100,baseUnit:d.base,label:formatBatchQty(d.qty,d.base)};
      });
      const primary=parts[0]||{qty:1,unit:"each",baseQty:1,baseUnit:"each",label:"1"};
      const displayQty=parts.map(p=>p.label).join(" + ");

      if(isExcluded){
        excludedCount++;
        continue;
      }

      const coversText=entry.days.length>=2?entry.days.join(" + "):entry.meals.join(" + ");
      const coversNote=entry.meals.length>=2&&!entry.isStaple
        ?(entry.days.length>=2?`Covers ${entry.days.join(", ")}`:`Covers ${entry.meals.length} dinners`)
        :"";
      const itemSummary={
        norm:entry.norm,
        canonicalId:entry.canonicalId,
        name:entry.name,
        prepNote:[...entry.prepNotes].slice(0,2).join(", "),
        isStaple:entry.isStaple,
        isMainIngredient:entry.isMainIngredient,
        aisleId:entry.aisleId,
        aisleLabel:getAisleLabel(entry.aisleId),
        qty:primary.qty,
        unit:primary.unit,
        baseQty:primary.baseQty,
        baseUnit:primary.baseUnit,
        displayQty,
        parts,
        meals:entry.meals.slice(),
        days:entry.days.slice(),
        coversNote,
        mealCount:entry.meals.length
      };
      consolidatedItems.push(itemSummary);

      const unitPrice=resolveUnitPrice(itemSummary);
      const combinedPacks=parts.reduce((sum,p)=>sum+calculatePackCount({name:entry.name,qty:p.baseQty,unit:p.baseUnit},pricesMap),0);
      itemSummary.combinedPacks=combinedPacks;
      if(unitPrice===null){
        hasAllPrices=false;
      }else{
        totalCost+=unitPrice*combinedPacks;
      }

      if(entry.meals.length>=2){
        if(entry.isStaple){
          stapleSharedItems.push({
            ...itemSummary,
            packsSaved:0,
            separatePacks:combinedPacks,
            bulkLabel:"",
            estimatedSaving:null,
            reason:`Staple used in ${entry.meals.length} dinners: ${entry.meals.join(", ")}`
          });
        }else{
          let separatePacks=0;
          for(const occ of entry.occurrences){
            separatePacks+=calculatePackCount({name:entry.name,qty:occ.baseQty,unit:occ.base},pricesMap);
          }
          const packsSaved=Math.max(0,separatePacks-combinedPacks);
          const bulkLabel=combinedPacks===1
            ?`1 big pack covers ${coversText}`
            :`${combinedPacks} combined pack${combinedPacks===1?"":"s"} cover ${coversText}`;
          let itemSaving=null;
          if(unitPrice===null){
            hasAllSharedPrices=false;
          }else if(packsSaved>0){
            itemSaving=Math.round(unitPrice*packsSaved*100)/100;
            sharedSaving+=itemSaving;
          }
          sharedItems.push({
            ...itemSummary,
            combinedPacks,
            separatePacks,
            packsSaved,
            bulkLabel,
            estimatedSaving:itemSaving,
            reason:`Used in ${entry.meals.length} dinners: ${entry.meals.join(", ")}`
          });
        }
      }
    }

    sharedItems.sort((a,b)=>(b.isMainIngredient?1:0)-(a.isMainIngredient?1:0)||b.mealCount-a.mealCount||a.name.localeCompare(b.name));
    const roundedTotal=hasAllPrices&&consolidatedItems.length>0?Math.round(totalCost*100)/100:null;
    const roundedSaving=hasAllSharedPrices&&sharedItems.length>0&&sharedSaving>0?Math.round(sharedSaving*100)/100:null;

    return{
      mealCount:mealList.length,
      consolidatedItems,
      sharedItems,
      sharedCount:sharedItems.length,
      mainSharedCount:sharedItems.filter(i=>i.isMainIngredient).length,
      stapleSharedItems,
      stapleSharedCount:stapleSharedItems.length,
      waterDroppedCount,
      excludedCount,
      hasAllPrices:hasAllPrices&&consolidatedItems.length>0,
      hasAllSharedPrices:hasAllSharedPrices&&sharedItems.length>0,
      estimatedTotal:roundedTotal,
      estimatedSaving:roundedSaving
    };
  }

  const CHANGE_LOG_LIMIT = 100;
  function sanitizeLogText(value, maxLen = 140) {
    return String(value ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);
  }
  function sanitizeLogActor(actor) {
    const clean = sanitizeLogText(actor, 60);
    if (!clean) return "Someone";
    if (clean.includes("@")) return clean.split("@")[0].slice(0, 40) || "Someone";
    return clean;
  }
  function normalizeChangeLog(raw, limit = CHANGE_LOG_LIMIT) {
    if (!Array.isArray(raw)) return [];
    const maxN = Math.max(1, Number(limit) || CHANGE_LOG_LIMIT);
    const seen = new Set();
    const out = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== "object") continue;
      const id = sanitizeLogText(entry.id, 80);
      const text = sanitizeLogText(String(entry.text || "").replace(/\s*\[object Object\]/g, ""), 180);
      const at = Number(entry.at) || 0;
      if (!id || !text || !Number.isFinite(at) || at <= 0) continue;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        type: sanitizeLogText(entry.type || "edit", 30) || "edit",
        text,
        actor: sanitizeLogActor(entry.actor || "You"),
        at,
      });
    }
    out.sort((a, b) => (b.at - a.at) || String(b.id).localeCompare(String(a.id)));
    return out.slice(0, maxN);
  }
  function mergeChangeLogs(a, b, limit = CHANGE_LOG_LIMIT) {
    const combined = [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])];
    return normalizeChangeLog(combined, limit);
  }
  function snapshotListForChangeLog(list) {
    if (!list || typeof list !== "object") return null;
    const done = new Set(Array.isArray(list.done) ? list.done : []);
    const missing = new Set(Array.isArray(list.missing) ? list.missing : []);
    const items = new Map();
    for (const sec of Array.isArray(list.sections) ? list.sections : []) {
      const aisleId = String(sec?.id || "other");
      const aisleTitle = sanitizeLogText(sec?.title || aisleId, 50);
      for (const it of Array.isArray(sec?.items) ? sec.items : []) {
        if (!it || !it.name) continue;
        const norm = normalizeName(it.name);
        const key = `${aisleId}|${norm}`;
        const qty = Number(it.qty) > 0 ? Number(it.qty) : 1;
        const unitInfo = normalizeUnit(it.unit || "each");
        const unit = typeof unitInfo === "string" ? unitInfo : String(unitInfo?.unit || "each");
        const ticked = done.has(`${aisleId}::${it.name}`) || done.has(`${aisleId}|${it.name}`) || done.has(key);
        items.set(norm, {
          name: sanitizeLogText(it.name, 80),
          norm,
          aisleId,
          aisleTitle,
          qty,
          unit,
          ticked,
          missing: missing.has(`${aisleId}::${it.name}`),
          note: String(it.note || ""),
          price: typeof it.price === "number" && Number.isFinite(it.price) ? it.price : null,
          productCode: String(it.productCode || "").trim(),
        });
      }
    }
    return {
      id: String(list.id || ""),
      name: sanitizeLogText(list.name || "Shopping list", 80),
      items,
    };
  }
  function createAddItemsSession(list) {
    if (!list || !list.id) throw new Error("An active list is required for an Add Items session");
    const listId = list.id;
    const reviewed = new Set();
    const capture = (current) => {
      const done = new Set(Array.isArray(current.done) ? current.done : []);
      const missing = new Set(Array.isArray(current.missing) ? current.missing : []);
      const items = new Map();
      for (const section of current.sections || []) {
        for (const item of section.items || []) {
          if (!item || !item.name) continue;
          const key = JSON.stringify([section.id, normalizeName(item.name)]);
          items.set(key, {
            section,
            item,
            value: JSON.stringify([
              item.name,
              Number(item.qty) || 1,
              item.unit || "each",
              item.note || "",
              typeof item.price === "number" && Number.isFinite(item.price) ? item.price : null,
              item.productCode || "",
              done.has(`${section.id}::${item.name}`),
              missing.has(`${section.id}::${item.name}`),
            ]),
          });
        }
      }
      return items;
    };
    let previous = capture(list);
    return {
      listId,
      sync(current) {
        if (!current || current.id !== listId) throw new Error("Add Items session belongs to another list");
        const next = capture(current);
        for (const key of reviewed) if (!next.has(key)) reviewed.delete(key);
        for (const [key, entry] of next) {
          if (!previous.has(key) || previous.get(key).value !== entry.value) reviewed.add(key);
        }
        previous = next;
        return [...next].filter(([key]) => reviewed.has(key)).map(([, entry]) => ({
          section: entry.section,
          item: entry.item,
        }));
      },
    };
  }
  function makeLogId(now, seed) {
    return `${now.toString(36)}-${String(seed).replace(/[^a-z0-9]/gi, "").slice(0, 12)}-${Math.random().toString(36).slice(2, 6)}`;
  }
  function fmtLogQty(qty, unit) {
    const q = formatQtyValue(qty);
    const u = typeof unit === "object" && unit ? String(unit.unit || "") : String(unit || "");
    return u && u !== "each" ? `${q} ${u}` : q;
  }
  function diffListForChangeLog(prevSnap, nextList, options = {}) {
    if (!nextList || typeof nextList !== "object") return [];
    const now = Number(options.now) || Date.now();
    const actor = sanitizeLogActor(options.actor || "You");
    const nextSnap = snapshotListForChangeLog(nextList);
    if (!nextSnap) return [];
    if (!prevSnap) {
      return [{
        id: makeLogId(now, "create"),
        type: "list_created",
        text: `Created “${nextSnap.name}”`,
        actor,
        at: now,
      }];
    }
    const entries = [];
    if (prevSnap.name && nextSnap.name && prevSnap.name !== nextSnap.name) {
      entries.push({
        id: makeLogId(now, "rename-list"),
        type: "list_renamed",
        text: `Renamed list from “${prevSnap.name}” to “${nextSnap.name}”`,
        actor,
        at: now,
      });
    }
    const removedNorms = [];
    const addedNorms = [];
    for (const norm of prevSnap.items.keys()) {
      if (!nextSnap.items.has(norm)) removedNorms.push(norm);
    }
    for (const norm of nextSnap.items.keys()) {
      if (!prevSnap.items.has(norm)) addedNorms.push(norm);
    }
    // Pair single rename (same productCode or 1 removed + 1 added in same aisle)
    const renamedPairs = new Set();
    const addedMatched = new Set();
    const renamedFrom = new Map();
    for (const rn of removedNorms) {
      const prevIt = prevSnap.items.get(rn);
      if (!prevIt.productCode) continue;
      const matchNorm = addedNorms.find((an) => !addedMatched.has(an) && nextSnap.items.get(an)?.productCode === prevIt.productCode);
      if (matchNorm) {
        const nextIt = nextSnap.items.get(matchNorm);
        renamedPairs.add(rn);
        addedMatched.add(matchNorm);
        renamedFrom.set(matchNorm, rn);
        entries.push({
          id: makeLogId(now, `ren-${entries.length}`),
          type: "item_renamed",
          text: `Renamed “${prevIt.name}” to “${nextIt.name}”`,
          actor,
          at: now,
        });
      }
    }
    if (removedNorms.length === 1 && addedNorms.length === 1 && !renamedPairs.size) {
      const prevIt = prevSnap.items.get(removedNorms[0]);
      const nextIt = nextSnap.items.get(addedNorms[0]);
      if (prevIt.aisleId === nextIt.aisleId && prevIt.name !== nextIt.name) {
        renamedPairs.add(removedNorms[0]);
        addedMatched.add(addedNorms[0]);
        renamedFrom.set(addedNorms[0], removedNorms[0]);
        entries.push({
          id: makeLogId(now, "ren-single"),
          type: "item_renamed",
          text: `Renamed “${prevIt.name}” to “${nextIt.name}”`,
          actor,
          at: now,
        });
      }
    }
    const itemChanges = [];
    for (const an of addedNorms) {
      if (addedMatched.has(an)) continue;
      const it = nextSnap.items.get(an);
      itemChanges.push({ type: "added", text: `Added ${it.name}` });
    }
    for (const rn of removedNorms) {
      if (renamedPairs.has(rn)) continue;
      const it = prevSnap.items.get(rn);
      itemChanges.push({ type: "removed", text: `Removed ${it.name}` });
    }
    for (const [norm, nextIt] of nextSnap.items.entries()) {
      const prevIt = prevSnap.items.get(renamedFrom.get(norm) || norm);
      if (!prevIt) continue;
      if (!renamedFrom.has(norm) && prevIt.name !== nextIt.name) {
        itemChanges.push({ type: "item_renamed", text: `Renamed “${prevIt.name}” to “${nextIt.name}”` });
      }
      if (prevIt.aisleId !== nextIt.aisleId) {
        itemChanges.push({
          type: "moved",
          text: `Moved ${nextIt.name} to ${nextIt.aisleTitle}`,
        });
      }
      const qtyChanged = prevIt.qty !== nextIt.qty || prevIt.unit !== nextIt.unit;
      const qtyIncreased = nextIt.qty > prevIt.qty && prevIt.unit === nextIt.unit;
      if (qtyChanged) {
        itemChanges.push({
          type: "qty",
          text: `Changed ${nextIt.name} from ${fmtLogQty(prevIt.qty, prevIt.unit)} to ${fmtLogQty(nextIt.qty, nextIt.unit)}`,
        });
      }
      if (prevIt.note !== nextIt.note) {
        itemChanges.push({ type: "note", text: `Updated note for ${nextIt.name}` });
      }
      if (prevIt.price !== nextIt.price) {
        itemChanges.push({ type: "price", text: `Updated price for ${nextIt.name}` });
      }
      if (prevIt.missing !== nextIt.missing) {
        itemChanges.push({
          type: nextIt.missing ? "missing" : "returned",
          text: nextIt.missing ? `Didn't have ${nextIt.name}` : `Put ${nextIt.name} back on the list`,
        });
      }
      if (prevIt.ticked !== nextIt.ticked) {
        // When quantity increased on a ticked item, the qty line explains the untick.
        if (!(qtyIncreased && prevIt.ticked && !nextIt.ticked)) {
          itemChanges.push({
            type: nextIt.ticked ? "ticked" : "unticked",
            text: `${nextIt.ticked ? "Ticked" : "Unticked"} ${nextIt.name}`,
          });
        }
      }
    }
    if (itemChanges.length > 8) {
      const counts = {};
      for (const ch of itemChanges) counts[ch.type] = (counts[ch.type] || 0) + 1;
      const summary = Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ");
      entries.push({
        id: makeLogId(now, "bulk"),
        type: "bulk",
        text: `Updated ${itemChanges.length} items (${summary})`,
        actor,
        at: now,
      });
    } else {
      itemChanges.forEach((ch, idx) => {
        entries.push({
          id: makeLogId(now, `${ch.type}-${idx}`),
          type: ch.type,
          text: ch.text,
          actor,
          at: now,
        });
      });
    }
    return entries;
  }

  return{normalizeName,normalizeUnit,getUnitStepConfig,stepItemQty,convertQtyForUnitChange,formatQtyValue,parseIngredient,mergeIngredients,syncSources,removeMealSources,getRecipeSources,getPlannedMealsStats,syncPlannedMealsWithList,assignAisle,resolveAisleForStore,suggestTypoCorrection,getPackInfo,calculatePackCount,estimateItemShelfSpot,buildStoreFsdPlan,detectAisleFromText,extractPriceFromText,matchLiveVisionSignals,trolleyMilestone,pickRotatingLine,parseCookDuration,mealPerishableScore,suggestTonightMeal,quickestMeal,calculateShoppingRunStats,parseVoiceInput,parseHandwritingLines,shoppingIngredient,isWaterIngredient,canonicalBatchNorm,canonicalizeIngredient,auditIngredientCatalog,isPantryStapleForBatching,isMainBatchIngredient,getAisleLabel,isDinnerEligible,learnRoute,rankEasyMeals,mealSelectionOrder,migrateStore,createListMigrationBackup,rollbackListMigration,PREFERENCE_CATALOG,DIETARY_REQUIREMENTS,getIngredientAllergens,canonicalIngredientId,flattenCatalog,applyDietaryRestrictions,rankRecipes,deduplicateRecipes,STORE_DEFAULT_LAYOUTS,getDefaultStoreAisles,getStoreLayoutSummary,reorderAisles,normalizeForBarcodeMatch,scoreBarcodeProductMatch,matchBarcodeToList,barcodeNamesEqual,isGenericStapleBarcodeMatch,createBarcodeFrameGate,mergeRecipeIntoList,computePlannerBatching,qtyIncreased,untickIfQtyIncreased,reconcileQtyIncreaseUnticks,CHANGE_LOG_LIMIT,normalizeChangeLog,mergeChangeLogs,snapshotListForChangeLog,diffListForChangeLog,createAddItemsSession}
});

