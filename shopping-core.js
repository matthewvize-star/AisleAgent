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
  function parseVoiceInput(transcript){
    const clean=String(transcript||"").trim()
      .replace(/^(?:please\s+)?(?:can you\s+|could you\s+)?(?:add|put|buy|get|grab|i need|we need|remember to buy)\s+/i,"")
      .replace(/\s+(?:to (?:my|the) (?:shopping )?list|please)\s*[.!?]*$/i,"")
      .replace(/[.!?]+$/g,"").trim();
    if(!clean)return[];
    const segments=clean.split(/\s*(?:,\s*(?:and\s+)?|;\s*|\band\b|\bplus\b|\balso\b|\n+)\s*/i)
      .map(s=>s.trim()).filter(Boolean);
    const unitKeys=Object.keys(UNIT_ALIASES).sort((a,b)=>b.length-a.length).join("|");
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
      shareText:`🛒 AisleMate: ${doneCount}/${totalCount} items bagged · ${badge}! Ready for the tills.`
    };
  }
  return{normalizeName,normalizeUnit,parseIngredient,mergeIngredients,removeMealSources,assignAisle,resolveAisleForStore,trolleyMilestone,calculateShoppingRunStats,parseVoiceInput,parseHandwritingLines,shoppingIngredient,learnRoute,rankEasyMeals,mealSelectionOrder,migrateStore,PREFERENCE_CATALOG,DIETARY_REQUIREMENTS,canonicalIngredientId,flattenCatalog,applyDietaryRestrictions,rankRecipes,deduplicateRecipes}
});
