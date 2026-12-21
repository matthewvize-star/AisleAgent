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
    pinch:{unit:"pinch",factor:1,dimension:"pinch"},pinches:{unit:"pinch",factor:1,dimension:"pinch"}
  };
  const AISLE_KEYWORDS=[
    {id:"frozen",pattern:/\b(frozen|ice cream|ice creams|ice lolly|ice lollies)\b/i},
    {id:"house",pattern:/\b(cleaner|cleaning|washing up|laundry|foil|toilet roll|bin bags|dishwasher|detergent|bleach)\b/i},
    {id:"drinks",pattern:/\b(juice|water|cola|lemonade|beer|wine|spirits|squash|tea|coffee|drink|beverage)\b/i},
    {id:"treats",pattern:/\b(chocolate|crisps|sweets|biscuits|cookies|snacks|candy|confectionery|cake)\b/i},
    {id:"meat",pattern:/\b(meat|chicken|fish|salmon|cod|beef|pork|lamb|sausages?|bacon|ham|prawns?)\b/i},
    {id:"fruit",pattern:/\b(fruit|vegetables?|potatoes|carrots|onions|apples|bananas|tomatoes|salad|herbs)\b/i},
    {id:"dairy",pattern:/\b(milk|cheese|yoghurt|yogurt|butter|cream|eggs?)\b/i},
    {id:"cupboard",pattern:/\b(pasta|rice|tinned|canned|sauce|condiment|cereal|flour|sugar|oil|bread)\b/i}
  ];
  const AISLE_CATEGORIES=[
    {id:"frozen",terms:["frozen","ice-creams","frozen-desserts"]},
    {id:"house",terms:["household","cleaning","laundry","paper-products","personal-care","home-care"]},
    {id:"drinks",terms:["beverages","drinks","juices","waters","alcoholic-beverages","non-alcoholic-beverages","hot-beverages"]},
    {id:"treats",terms:["snacks","chocolate","confectionery","biscuits","cookies","cakes","crisps","candy"]},
    {id:"meat",terms:["meats","seafood","fish","poultry","sausages","charcuterie"]},
    {id:"fruit",terms:["fruits","vegetables","fresh-fruits","fresh-vegetables","herbs"]},
    {id:"dairy",terms:["dairy","milks","cheeses","yogurts","eggs","butters","cream"]},
    {id:"cupboard",terms:["pasta","rice","canned-foods","sauces","condiments","spreads","cereals","groceries"]}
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
  function mergeIngredients(existing=[],additions=[]){
    const merged=existing.map(item=>({...item,sources:Array.isArray(item.sources)?item.sources.map(source=>({...source})):[]}));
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
    return items.flatMap(item=>{
      const sources=(item.sources||[]).filter(source=>!(source.type==="meal"&&source.mealId===mealId));
      if(!sources.length)return [];
      const merged=mergeIngredients([],sources.map(source=>({name:item.name,qty:source.qty,unit:source.unit,source})));
      const refreshed=merged[0];
      return [{...item,qty:refreshed.qty,unit:refreshed.unit,sources}]
    })
  }
  function assignAisle(name,categories=[]){
    const keyword=AISLE_KEYWORDS.find(rule=>rule.pattern.test(String(name||"")));
    if(keyword)return keyword.id;
    const normalized=(Array.isArray(categories)?categories:[]).map(category=>String(category).toLowerCase().replace(/^[a-z]{2}:/,""));
    for(const rule of AISLE_CATEGORIES){
      if(normalized.some(category=>rule.terms.some(term=>category.includes(term))))return rule.id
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
    return{...source,schemaVersion:2,activeId,lists,aisleOverrides:source.aisleOverrides&&typeof source.aisleOverrides==="object"?source.aisleOverrides:{}}
  }
  return{normalizeName,normalizeUnit,parseIngredient,mergeIngredients,removeMealSources,assignAisle,learnRoute,rankEasyMeals,mealSelectionOrder,migrateStore}
});
