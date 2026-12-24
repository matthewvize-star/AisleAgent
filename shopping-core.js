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
    {id:"frozen",pattern:/\b(?:puff pastry|shortcrust pastry|frozen|ice cream|ice loll(?:y|ie)|oven chips|(?<!tortilla |chocolate )chips|yorkshire pud(?:ding)?|roasters?|gateaux?|gyoza|spring roll|fish finger)(?:s|es)?\b/i},
    {id:"pets",pattern:/\b(?:cat food|dog food|cat litter|dog treat|cat treat|pet food)(?:s|es)?\b/i},
    {id:"baby",pattern:/\b(?:napp(?:y|ie)|baby wipe|baby food|baby milk|formula milk)(?:s|es)?\b/i},
    {id:"house",pattern:/\b(?:washing up|washing liquid|washing powder|laundry|fabric conditioner|cleaner|cleaning|foil|cling film|toilet roll|kitchen roll|bin bag|bin liner|dishwasher|detergent|bleach|sponge|batter(?:y|ies))(?:s|es)?\b/i},
    {id:"health",pattern:/\b(?:shampoo|conditioner|shower gel|soap|deodorant|toothpaste|toothbrush|razor|paracetamol|ibuprofen|plaster|tampon|sanitary|moisturiser)(?:s|es)?\b/i},
    {id:"alcohol",pattern:/\b(?:sherry|brandy|beer|lager|cider|wine|prosecco|champagne|vodka|gin|rum|whisk(?:e)?y|spirit)(?:s|es)?\b/i},
    {id:"hotdrinks",pattern:/\b(?:tea|tea bag|coffee|hot chocolate|cereal|porridge|oat|muesli|granola)(?:s|es)?\b/i},
    {id:"drinks",pattern:/\b(?:juice|water|cola|coca[- ]cola|coke|pepsi|lemonade|squash drink|squash|fizzy drink|energy drink|smoothie|tonic)(?:s|es)?\b/i},
    {id:"treats",pattern:/\b(?:crisp|tortilla chip|chocolate|sweet|biscuit|cookie|cracker|popcorn|nut|snack|quality street|celebrations|poppadom crisp)(?:s|es)?\b/i},
    {id:"chilled",pattern:/\b(?:pizza|ready meal|coleslaw|hummus|houmous|dip|guacamole|sour cream|quiche|cheesecake|trifle|dessert|cooked ham|sandwich)(?:s|es)?\b/i},
    {id:"breakfast",pattern:/\b(?:peanut butter|jam|marmalade|marmite|honey|spread|flour|sugar|baking|yeast|icing)(?:s|es)?\b/i},
    {id:"cupboard",pattern:/\b(?:cardamom|cardomom|cloves?(?= |$)|peanut|sweetcorn|coconut|hot ?sauce|bicarbonate|dried apricot|cocoa|star anise|marjoram|dulce de leche|cornflour|corn starch|cornstarch|vanilla|cinnamon|nutmeg|turmeric|oregano|thyme|basil|rosemary|bay lea(?:f|ves)|chilli flake|pepper flake|cayenne|garam masala|allspice|saffron|five spice|sesame seed|syrup|treacle|wine vinegar|rice wine|stock cube|bouillon|puree|paste|breadcrumb|couscous|macaroni|lasagne sheet|tagliatelle|fettuccine|linguine|raisin|sultana|almond|cashew|walnut|pecan|pistachio|desiccated coconut|fajita kit|chilli powder|gravy|stuffing|sauce|passata|soup|stock|tinned|canned|chopped tomato|tomato pur[eé]e|baked bean|kidney bean|chickpea|lentil|pasta|spaghetti|penne|rice|noodle|oil|vinegar|ketchup|mayonnaise|mustard|chutney|pesto|salsa|spice|salt|black pepper|curry powder|paprika|cumin|coconut milk|olive|poppadom)(?:s|es)?\b/i},
    {id:"bakery",pattern:/\b(?:bread|roll|bagel|naan|pitta|wrap|tortilla|croissant|crumpet|muffin|scone|bun|baguette|cake|doughnut)(?:s|es)?\b/i},
    {id:"meat",pattern:/\b(?:duck|veal|venison|chorizo|pancetta|prosciutto|brisket|oxtail|mussel|clam|squid|scallop|crab|lobster|mackerel|sardine|sea bass|seafood|meat|chicken|turkey|fish|salmon|cod|haddock|tuna steak|beef|pork|lamb|sausage|bacon|ham|gammon|mince|steak|prawn|pigs in blankets)(?:s|es)?\b/i},
    {id:"dairy",pattern:/\b(?:creme fraiche|crème fraîche|mascarpone|ricotta|feta|gruyere|gruyère|ghee|lard|custard|buttermilk|milk|cheese|cheddar|mozzarella|parmesan|yoghurt|yogurt|butter|cream|egg|margarine)(?:s|es)?\b/i},
    {id:"fruit",pattern:/\b(?:cilantro|scotch bonnet|challot|fennel|jalapeno|blackberr(?:y|ies)|rocket|shallot|scallion|spring onion|celery|parsnip|aubergine|zucchini|eggplant|squash|pumpkin|asparagus|cauliflower|kale|mint|dill|chive|chill?i|peach|pear|mango|pineapple|plum|raspberr(?:y|ies)|blueberr(?:y|ies)|beetroot|radish|bean ?sprout|fruit|vegetable|veg|potato(?:es)?|carrot|onion|apple|banana|tomato(?:es)?|salad|herb|lime|lemon|orange|grape|berr(?:y|ies)|strawberr(?:y|ies)|avocado|cucumber|lettuce|pepper|mushroom|garlic|ginger|broccoli|sprout|swede|cabbage|spinach|leek|courgette|bean|pea|corn|pak choi|parsley|coriander)(?:s|es)?\b/i}
  ];
  const AISLE_CATEGORIES=[
    {id:"frozen",terms:["frozen","ice-creams"]},
    {id:"pets",terms:["pet-food"]},
    {id:"baby",terms:["baby"]},
    {id:"house",terms:["household","cleaning","laundry"]},
    {id:"health",terms:["personal-care","hygiene","beauty"]},
    {id:"alcohol",terms:["alcoholic-beverages","beers","wines","spirits"]},
    {id:"hotdrinks",terms:["teas","coffees","hot-beverages"]},
    {id:"drinks",terms:["beverages","drinks","juices","waters","sodas"]},
    {id:"treats",terms:["snacks","chocolate","confectioner","biscuits","cookies","crisps","candy"]},
    {id:"chilled",terms:["meals","pizzas","dips","desserts","sandwiches"]},
    {id:"breakfast",terms:["cereals","spreads","flours","sugars","baking"]},
    {id:"bakery",terms:["breads","cakes","pastries"]},
    {id:"meat",terms:["meats","seafood","fish","poultry","sausages","charcuterie"]},
    {id:"dairy",terms:["dairy","dairies","milks","cheeses","yogurts","eggs","butters","cream"]},
    {id:"fruit",terms:["fresh-fruits","fresh-vegetables","fruits","vegetables"]},
    {id:"cupboard",terms:["pasta","rice","canned-foods","sauces","condiments","groceries"]}
  ];

  function normalizeName(value){
    let name=String(value||"").toLowerCase().replace(/&/g," and ").replace(/[^a-z0-9\s-]/g," ").replace(/\b(large|medium|small|fresh|chopped|diced|minced|sliced)\b/g," ").replace(/\s+/g," ").trim();
    name=name.replace(/\b[a-z]{4,}s\b/g,word=>{
      if(word.endsWith("ies"))return word.slice(0,-3)+"y";
      if(word.endsWith("oes"))return word.slice(0,-2);
      if(/(ss|us|is)$/.test(word))return word;
      return word.slice(0,-1)
    });
    return name
  }
  function normalizeUnit(value){
    const key=String(value||"each").toLowerCase().replace(/\./g,"").trim();
    return UNIT_ALIASES[key]||{unit:key||"each",factor:1,dimension:key?`other:${key}`:"count"}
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
  function parseIngredient(text,measure=""){
    const combined=[measure,text].filter(Boolean).join(" ").trim();
    const source=combined.replace(/½/g,"0.5").replace(/¼/g,"0.25").replace(/¾/g,"0.75");
    const match=source.match(/^\s*((?:\d+\s+\d+\s*\/\s*\d+)|(?:\d+\s*\/\s*\d+)|(?:\d+(?:[.,]\d+)?))\s*([a-zA-Z]+)?\s*(.*?)\s*$/);
    let qty=1,unit="each",name=source;
    if(match){
      qty=toNumber(match[1].replace(",","."));
      let candidate=String(match[2]||"").toLowerCase();
      const remainder=String(match[3]||"").trim();
      if(candidate&&!UNIT_ALIASES[candidate]){
        name=[candidate,remainder].filter(Boolean).join(" ")
      }else{
        if(candidate)unit=candidate;
        name=remainder
      }
    }
    name=name.replace(/^(?:of|a|an)\s+/i,"").replace(/^(?:to taste|as needed)\s+/i,"").trim();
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
    return{name:parsed.name,canonicalName:parsed.canonicalName||normalizeName(parsed.name),qty,unit:unit.unit,dimension:unit.dimension,source}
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
      let item=merged.find(candidate=>
        (candidate.productCode&&entry.productCode&&candidate.productCode===entry.productCode)||
        (normalizeName(candidate.name)===parsed.canonicalName&&normalizeUnit(candidate.unit).dimension===parsed.dimension)
      );
      if(!item){
        item={name:parsed.name,canonicalName:parsed.canonicalName,qty:0,unit:parsed.unit,sources:[]};
        if(entry.aisleId)item.aisleId=entry.aisleId;
        if(entry.productCode)item.productCode=entry.productCode;
        if(entry.sourceSupermarket)item.sourceSupermarket=entry.sourceSupermarket;
        merged.push(item)
      }
      item.sources.push(source);
      const total=item.sources.reduce((sum,current)=>sum+Number(current.qty||0),0);
      item.qty=Math.round(total*1000)/1000;
      item.unit=parsed.unit;
      item.canonicalName=parsed.canonicalName;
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
  // Turn a recipe line ("2 tbs chopped parsley") into something you can buy
  const MEASURE=/^(?:tbsp?|tbs|tblsp|tablespoons?|tsp|teaspoons?|cups?|pinch(?:es)?|handful|dash|splash|drizzle|sprigs?|cloves?|bunch|cans?|tins?|packets?|pack|jars?|slices?|pieces?|parts?|knob|sticks?|leaves|lbs?|pounds?|oz|ounces?|pints?|quarts?|litres?|g|kg|ml|l)\b\.?\s*/i;
  const PREP=/^(?:finely|roughly|thinly|freshly|chopped|sliced|diced|minced|crushed|grated|beaten|peeled|shredded|large|medium|small|heaped|level|juice of|zest of|a |of |to serve|for frying|the )\s*/i;
  function shoppingIngredient(item){
    let text=String(item.display||item.name||"").replace(/[\u00bc-\u00be\u2150-\u215e]/g,"1 ").replace(/\([^)]*\)/g,"").trim();
    const amount=text.match(/^([\d.,\/ -]*\d)\s*/);
    if(amount)text=text.slice(amount[0].length);
    const weight=amount&&text.match(/^(kg|g|ml|l)\b/i);
    let before;
    do{before=text;text=text.replace(MEASURE,"");if(!/^chopped tomato/i.test(text))text=text.replace(PREP,"")}while(text!==before);
    text=text.replace(/,.*$/,"").replace(/\s+(?:to taste|to serve|for frying|chopped|sliced|diced)$/i,"").trim();
    const name=text||String(item.name);
    const spoon=/\d\s*(?:tbsp?|tbs|tblsp|tablespoon|tsp|teaspoon|cup|pinch|sprig|clove|slice)s?\b/i.test(item.display||"");
    if(weight){const unit=normalizeUnit(weight[1].toLowerCase());return{name,qty:(Number(item.qty)||1)*(item.unit===unit.unit?1:unit.factor),unit:unit.unit}}
    const count=Number(amount?.[1]);
    return{name,qty:!spoon&&Number.isInteger(count)&&count>0&&count<=24?count:1,unit:"each"}
  }
  function assignAisle(name,categories=[]){
    const keyword=AISLE_KEYWORDS.find(rule=>rule.pattern.test(String(name||"").replace(/\b(?:ginger (?:beer|ale)|alcohol[- ]free \w+)\b/gi,"lemonade")));
    if(keyword)return keyword.id;
    const normalized=(Array.isArray(categories)?categories:[]).map(category=>String(category).toLowerCase().replace(/^[a-z]{2}:/,""));
    for(const rule of AISLE_CATEGORIES){
      if(normalized.some(category=>rule.terms.some(term=>category.includes(term)&&!(rule.id==="alcohol"&&category.includes("non-alcoholic")))))return rule.id
    }
    return "other"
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
      return list
    });
    for(const list of lists){
      for(const template of templates){
        if(!list.sections.some(section=>section.id===template.id))list.sections.push({...template,items:[]})
      }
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
    vegetarian:{label:"Vegetarian",forbidden:["meat","poultry","fish","seafood","beef","pork","lamb","chicken","turkey","bacon","sausage","gelatin","anchovy","lard","suet"]},
    vegan:{label:"Vegan",forbidden:["meat","poultry","fish","seafood","beef","pork","lamb","chicken","turkey","bacon","sausage","gelatin","milk","cheese","yoghurt","cream","butter","egg","honey","lard","suet"]},
    pescatarian:{label:"Pescatarian",forbidden:["meat","poultry","lamb","pork","beef","bacon","sausage","lard","suet"]},
    halal:{label:"Halal",forbidden:["pork","bacon","ham","gelatin","lard","alcohol","wine","beer"]},
    kosher:{label:"Kosher",forbidden:["pork","bacon","ham","shellfish","prawns","crab","lobster","mussels","scallops","squid"]},
    "gluten-free":{label:"Gluten-free",forbidden:["wheat","barley","rye","pasta","bread","breadcrumbs","flour","soy sauce","couscous","seitan"]},
    "dairy-free":{label:"Dairy-free",forbidden:["milk","cheese","butter","cream","yoghurt","yogurt","whey","casein"]},
    "lactose-free":{label:"Lactose-free",forbidden:["milk","cream","whey","lactose","custard","condensed milk"]},
    "nut-free":{label:"Nut-free",forbidden:["peanut","almond","hazelnut","walnut","cashew","pistachio","brazil nut","pecan","macadamia","nut"]},
    "egg-free":{label:"Egg-free",forbidden:["egg","mayonnaise","meringue"]},
    "low-carb":{label:"Low-carb",forbidden:["sugar","pasta","rice","bread","potato","potatoes","flour","couscous"]},
    keto:{label:"Keto",forbidden:["sugar","pasta","rice","bread","potato","potatoes","cereal","flour","couscous","beans","lentils","honey"]},
    "high-protein":{label:"High-protein",preferred:["chicken","beef","fish","turkey","prawns","egg","yoghurt","cheese","lentils","beans"]},
    "low-fat":{label:"Low-fat",forbidden:["butter","cream","lard","suet","fatty"]},
    "low-sugar":{label:"Low-sugar",forbidden:["sugar","honey","syrup","chocolate","cake","sweet","fizzy"]}
  };
  function applyDietaryRestrictions(recipe,requirements=[]){
    const text=(recipe.ingredients||[]).map(item=>normalizeName(typeof item==="string"?item:item.name||"")).join(" ");
    const violations=[];
    for(const requirement of Array.isArray(requirements)?requirements:[]){
      const rule=DIETARY_REQUIREMENTS[requirement];
      if(!rule)continue;
      for(const forbidden of rule.forbidden||[]){
        const escaped=forbidden.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
        if(new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`,"i").test(text))violations.push(rule.label)
      }
    }
    return{allowed:violations.length===0,violations:[...new Set(violations)]}
  }
  function rankRecipes(recipes=[],preferences={},requirements=[]){
    const unique=deduplicateRecipes(recipes);
    return unique.map(recipe=>{
      const dietary=applyDietaryRestrictions(recipe,requirements);
      if(!dietary.allowed)return null;
      let score=0,matched=0;
      const explanations=[];
      const ingredients=[...new Map((recipe.ingredients||[]).map(item=>{
        const name=typeof item==="string"?item:item.name||"";
        return[canonicalIngredientId(name),name]
      })).entries()];
      for(const [id,name] of ingredients){
        const level=preferences.ingredients?.[id]||preferences.ingredients?.[normalizeName(name)]||"NEUTRAL";
        if(level==="EXCLUDE")return null;
        if(level==="LOVE"){score+=20;matched++;explanations.push(`${name}: LOVE +20`)}
        else if(level==="LIKE"){score+=10;matched++;explanations.push(`${name}: LIKE +10`)}
        else if(level==="DISLIKE"){score-=20;explanations.push(`${name}: DISLIKE -20`)}
      }
      const cuisine=normalizeName(recipe.cuisine||recipe.strArea||"");
      if(cuisine&&preferences.cuisines?.[cuisine]){
        score+=10;matched++;explanations.push(`Preferred cuisine +10`)
      }
      const method=normalizeName(recipe.method||recipe.cookingMethod||"");
      if(method&&preferences.methods?.[method]){
        score+=5;matched++;explanations.push(`Preferred method +5`)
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
    // while keeping "half a dozen", "a couple of", and "2 x 500g" intact
    const qtyPhrases=[];
    const qtyProtected=work.replace(/\b(?:half\s+(?:a\s+)?dozen|(?:a\s+)?couple\s+of|\d+(?:[.,]\d+)?\s*(?:x|×)\s*\d+(?:[.,]\d+)?)\b/gi,m=>{
      const id=`__vq${qtyPhrases.length}__`;
      qtyPhrases.push(m);
      return id;
    });
    const numWordAlternation="a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|half|quarter|dozen";
    const inlineQtySplit=new RegExp(`\\s+(?=(?:__vq\\d+__|\\d+(?:[.,]\\d+)?\\s*(?:x\\b|${unitKeysRegex}|[a-z])|(?:${numWordAlternation})\\s+(?:(?:of\\s+)?(?:${unitKeysRegex})\\b|(?:${Array.from(VOICE_STANDALONE_FOODS).join("|")})\\b)))`,"gi");
    const qtyChunks=qtyProtected.split(inlineQtySplit).map(s=>s.replace(/__vq(\d+)__/g,(_,i)=>qtyPhrases[Number(i)]).trim()).filter(Boolean);

    for(const qChunk of qtyChunks){
      const restoredChunk=qChunk.replace(/__vc(\d+)__/g,(_,idx)=>held[Number(idx)]);
      // If chunk starts with explicit quantity/unit or contains 'of', preserve leading qty+unit and split trailing noun run if needed
      const words=qChunk.split(/\s+/).filter(Boolean);
      if(words.length<=1){
        tokens.push(restoredChunk);
        continue;
      }
      // Check if chunk starts with a qty/unit prefix
      const qtyLead=restoredChunk.match(new RegExp(`^((?:half\\s+(?:a\\s+)?dozen|(?:a\\s+)?couple\\s+of|(?:\\d+(?:[.,]\\d+)?|\\d+\\s*\\/\\s*\\d+|${numWordAlternation})\\s*(?:x\\s*)?(?:${unitKeysRegex})?\\s*(?:of\\s+)?))(.+)$`,"i"));
      let prefix="";
      let bodyWork=qChunk;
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
        tokens.push(idx===0&&prefix?`${prefix} ${restored}`:restored);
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
      }else if(trailingQty){
        rest=trailingQty[1].trim();
        qty=toNumber(trailingQty[2].replace(",","."))
      }
      rest=rest.replace(/^(?:of|a|an)\s+/i,"").replace(/\s+/g," ").trim();
      if(!rest)continue;
      if(!Number.isFinite(qty)||qty<=0)qty=1;
      const finalQty=Math.round(qty*factor*1000)/1000;
      const name=rest.charAt(0).toUpperCase()+rest.slice(1);
      results.push({name,canonicalName:normalizeName(name),qty:finalQty,unit,aisleId:assignAisle(name),source:"voice"})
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
        return{raw:line,name,qty,unit,aisleId:assignAisle(name),uncertain}
      })
  }
  function resolveAisleForStore(name,categories=[],storeId="",aisleOverrides={}){
    const norm=normalizeName(name);
    const storeMap=storeId&&aisleOverrides&&typeof aisleOverrides[storeId]==="object"?aisleOverrides[storeId]:null;
    if(storeMap&&storeMap[norm])return{aisleId:storeMap[norm],verified:true};
    return{aisleId:assignAisle(name,categories),verified:false}
  }
  function trolleyMilestone(doneCount, totalCount){
    const done=Math.max(0,Number(doneCount)||0);
    const total=Math.max(0,Number(totalCount)||0);
    if(total===0)return{percent:0,milestone:null};
    const percent=Math.min(100,Math.round((done/total)*100));
    let milestone=null;
    if(percent===100){
      milestone={id:"complete",title:"Trolley Master!",message:"All items collected! Ready for the tills 🏆",confetti:true,level:4};
    }else if(percent>=75){
      milestone={id:"final_stretch",title:"Final Stretch!",message:"Almost done! Just a few items to go 🚀",level:3};
    }else if(percent>=50){
      milestone={id:"halfway",title:"Halfway Hero!",message:"Half the shop bagged! Keep rolling 🛒",level:2};
    }else if(percent>=25){
      milestone={id:"quarter",title:"Rolling Strong!",message:"Great start! 25% collected ✨",level:1};
    }
    return{percent,milestone};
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
    const points=Math.max(10,doneCount*15+(underBudget?50:0)+(isComplete?100:0));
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
  const STORE_DEFAULT_LAYOUTS={
    tesco:{
      summary:"Fresh & bakery → dairy → frozen",
      order:["fruit","bakery","chilled","meat","dairy","hotdrinks","breakfast","cupboard","treats","drinks","alcohol","house","pets","health","baby","frozen","other"],
      tips:{
        fruit:"First section inside the entrance.",
        bakery:"Fresh loaves & cakes near the front.",
        chilled:"Meal deals, deli & ready meals.",
        dairy:"Usually along the back chiller wall.",
        frozen:"Near the rear before the tills."
      }
    },
    asda:{
      summary:"Fresh & pizza → pharmacy → frozen",
      order:["fruit","bakery","chilled","meat","dairy","cupboard","breakfast","hotdrinks","treats","drinks","alcohol","pets","house","health","baby","frozen","other"],
      tips:{
        fruit:"Wide front entrance produce aisle.",
        chilled:"Fresh pizza counter, deli & ready meals.",
        dairy:"Back chiller wall behind fresh meat.",
        health:"Often beside pharmacy & toiletries side.",
        frozen:"Last bank before checkouts."
      }
    },
    sainsburys:{
      summary:"Produce → chilled → wine → frozen",
      order:["fruit","bakery","chilled","meat","dairy","cupboard","breakfast","hotdrinks","alcohol","drinks","treats","house","pets","health","baby","frozen","other"],
      tips:{
        fruit:"Fresh produce right at entry.",
        bakery:"In-store bakery near front perimeter.",
        dairy:"Back chiller wall.",
        alcohol:"Prominent wine & spirits aisle.",
        frozen:"Final bank before tills."
      }
    },
    morrisons:{
      summary:"Market Street → grocery → frozen",
      order:["fruit","meat","bakery","chilled","dairy","hotdrinks","breakfast","cupboard","treats","drinks","alcohol","house","pets","health","baby","frozen","other"],
      tips:{
        fruit:"Start of Market Street fresh zone.",
        meat:"Market Street butcher & fishmonger.",
        bakery:"Market Street oven-fresh bakery.",
        chilled:"Market Street deli, pizza & ready meals.",
        frozen:"Rear aisle before the tills."
      }
    },
    aldi:{
      summary:"Super 6 veg → Specialbuys → frozen",
      order:["fruit","bakery","meat","chilled","dairy","cupboard","breakfast","hotdrinks","treats","drinks","alcohol","other","house","health","baby","pets","frozen"],
      tips:{
        fruit:"Super 6 produce right by the entrance.",
        bakery:"Packaged bread & baked goods next to veg.",
        other:"Specialbuys middle aisle or unmatched items.",
        frozen:"Final freezer run before the tills."
      }
    },
    lidl:{
      summary:"Bakery → Middle of Lidl → frozen",
      order:["bakery","fruit","meat","chilled","dairy","cupboard","breakfast","hotdrinks","other","treats","drinks","alcohol","house","health","baby","pets","frozen"],
      tips:{
        bakery:"In-store bakery right at the entrance.",
        fruit:"Fresh veg directly after the bakery.",
        other:"Middle of Lidl aisle or unmatched items.",
        frozen:"Last bank of freezers before checkouts."
      }
    },
    waitrose:{
      summary:"Produce & deli → wine → frozen",
      order:["fruit","bakery","chilled","meat","dairy","cupboard","breakfast","hotdrinks","alcohol","drinks","treats","health","baby","house","pets","frozen","other"],
      tips:{
        fruit:"Seasonal produce at the entrance.",
        bakery:"Artisan breads & patisserie counter.",
        chilled:"Deli, antipasti & chilled ready meals.",
        alcohol:"Dedicated wine & cellar aisle.",
        frozen:"Near the rear before checkouts."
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
    const ordered=[];
    const seen=new Set();
    for(const id of preset.order){
      const base=byId.get(id);
      if(!base||seen.has(id))continue;
      seen.add(id);
      ordered.push({
        id:base.id,
        title:base.title,
        tip:(preset.tips&&preset.tips[id])||base.tip||""
      });
    }
    for(const base of src){
      if(!seen.has(base.id)){
        seen.add(base.id);
        ordered.push({id:base.id,title:base.title,tip:base.tip||""});
      }
    }
    return ordered;
  }
  function getStoreLayoutSummary(storeId=""){
    const preset=STORE_DEFAULT_LAYOUTS[String(storeId||"").toLowerCase()];
    return preset?preset.summary:"";
  }
  const SHELF_HEURISTICS=[
    {rx:/\b(milk|cream|butter|yoghurt|yogurt|cheeses?|cheddar|mozzarella|eggs?|bacon|ham|gammon|chicken|beef|mince|steak|pork|salmon|cod|pizzas?|hummus|dips?|ready meals?)\b/i,bay:"Chiller Bay",level:"Middle–Eye level",side:"Wall chiller",aisles:["meat","dairy","chilled","other"]},
    {rx:/\b(ice cream|loll(?:y|ies)|frozen|chips|peas|pastry|roasters|yorkshires?|fish fingers?|gyozas?)\b/i,bay:"Freezer Door",level:"Chest / Glass door",side:"Freezer row",aisles:["frozen","other"]},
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

  function scoreBarcodeProductMatch(productName,itemName,options={}){
    const brandHint=options.brand||"";
    const aliases=Array.isArray(options.aliases)?options.aliases:[];
    const prod=normalizeForBarcodeMatch(productName,brandHint);
    if(!prod.tokens.length)return 0;

    const candidates=[itemName,...aliases];
    let best=0;
    for(const cand of candidates){
      const it=normalizeForBarcodeMatch(cand,"");
      if(!it.tokens.length)continue;

      let score=0;
      if(prod.sortedKey===it.sortedKey){
        score=0.98;
      }else{
        // Order-independent coverage of item tokens inside product tokens
        let matchedItemWeight=0;
        let exactItemHits=0;
        for(const itTok of it.tokens){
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
        const itemCov=matchedItemWeight/it.tokens.length;

        let matchedProdWeight=0;
        for(const pTok of prod.tokens){
          let bestTok=0;
          for(const itTok of it.tokens){
            const s=tokenSimilarity(pTok,itTok);
            if(s>bestTok)bestTok=s;
          }
          if(bestTok>=0.8)matchedProdWeight+=bestTok;
        }
        const prodCov=matchedProdWeight/prod.tokens.length;

        if(exactItemHits===it.tokens.length){
          // All item words present (extra descriptors on product like "British" / "Fresh" tolerated)
          if(prodCov>=0.66)score=0.94;
          else if(prodCov>=0.45)score=0.89;
          else score=0.82;
        }else if(itemCov>=0.66){
          score=0.62+0.2*Math.min(itemCov,prodCov);
        }else if(itemCov>=0.5&&it.tokens.length>=2){
          score=0.52+0.12*prodCov;
        }else if(exactItemHits===1&&it.tokens.length===1&&prod.tokens.length<=3){
          score=0.72;
        }else if(exactItemHits>0){
          score=Math.min(0.49,0.28+0.2*itemCov);
        }
      }
      if(score>best)best=score;
    }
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
      const extra=(aliases&&aliases[String(it.name||"").toLowerCase()])||[];
      const sc=scoreBarcodeProductMatch(productName,it.name,{brand,aliases:extra});
      if(sc>=0.5)scoredAll.push({...it,score:sc,via:"fuzzy"});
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
    // Confident ONLY when single strong match clearly beats runner-up
    if(top.score>=0.88&&(!second||gap>=0.14)){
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

  function mergeRecipeIntoList(list,meal,additions=[]){
    if(!list||!meal)return{addedCount:0,mergedCount:0,duplicateMeal:false};
    list.meals=Array.isArray(list.meals)?list.meals:[];
    list.sections=Array.isArray(list.sections)?list.sections:[];
    list.done=Array.isArray(list.done)?list.done:[];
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
      sec.items=merged.filter(item=>item.aisleId===sec.id);
    }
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

  return{normalizeName,normalizeUnit,parseIngredient,mergeIngredients,removeMealSources,assignAisle,resolveAisleForStore,estimateItemShelfSpot,buildStoreFsdPlan,detectAisleFromText,extractPriceFromText,matchLiveVisionSignals,trolleyMilestone,calculateShoppingRunStats,parseVoiceInput,parseHandwritingLines,shoppingIngredient,learnRoute,rankEasyMeals,mealSelectionOrder,migrateStore,PREFERENCE_CATALOG,DIETARY_REQUIREMENTS,canonicalIngredientId,flattenCatalog,applyDietaryRestrictions,rankRecipes,deduplicateRecipes,STORE_DEFAULT_LAYOUTS,getDefaultStoreAisles,getStoreLayoutSummary,reorderAisles,normalizeForBarcodeMatch,scoreBarcodeProductMatch,matchBarcodeToList,createBarcodeFrameGate,mergeRecipeIntoList}
});

