const test=require("node:test");
const assert=require("node:assert/strict");
const core=require("../shopping-core.js");

test("parses quantities and converts compatible units to base units",()=>{
  assert.deepEqual(core.parseIngredient("2 onions"),{
    name:"onions",canonicalName:"onion",qty:2,unit:"each",dimension:"count"
  });
  assert.deepEqual(core.parseIngredient("500g mince"),{
    name:"mince",canonicalName:"mince",qty:500,unit:"g",dimension:"mass"
  });
  assert.deepEqual(core.parseIngredient("1 kg mince"),{
    name:"mince",canonicalName:"mince",qty:1000,unit:"g",dimension:"mass"
  });
  assert.deepEqual(core.parseIngredient("1 tbsp oil"),{
    name:"oil",canonicalName:"oil",qty:15,unit:"ml",dimension:"volume"
  });
});

test("merges equivalent ingredient names and keeps each source",()=>{
  const merged=core.mergeIngredients([],[
    {text:"2 onions",source:{type:"meal",mealId:"soup",label:"Soup"}},
    {text:"1 onion",source:{type:"meal",mealId:"curry",label:"Curry"}},
    {text:"500g mince",source:{type:"manual",label:"Quick add"}},
    {text:"1kg mince",source:{type:"meal",mealId:"chilli",label:"Chilli"}}
  ]);
  assert.equal(merged.length,2);
  assert.equal(merged.find(item=>item.canonicalName==="onion").qty,3);
  assert.equal(merged.find(item=>item.canonicalName==="onion").sources.length,2);
  assert.equal(merged.find(item=>item.canonicalName==="mince").qty,1500);
});

test("removing one meal preserves manual and other-meal quantities",()=>{
  const merged=core.mergeIngredients([],[
    {text:"2 onions",source:{type:"meal",mealId:"soup",label:"Soup"}},
    {text:"1 onion",source:{type:"meal",mealId:"curry",label:"Curry"}},
    {text:"1 onion",source:{type:"manual",label:"Manual add"}}
  ]);
  const remaining=core.removeMealSources(merged,"soup");
  assert.equal(remaining.length,1);
  assert.equal(remaining[0].qty,2);
  assert.deepEqual(remaining[0].sources.map(source=>source.type),["meal","manual"]);
  assert.deepEqual(core.removeMealSources(remaining,"curry")[0].sources.map(source=>source.type),["manual"]);
});

test("aisle assignment checks keywords before catalog categories and falls back to Other",()=>{
  assert.equal(core.assignAisle("frozen pizza",["en:vegetables"]),"frozen");
  assert.equal(core.assignAisle("plain product",["en:dairy-products"]),"dairy");
  assert.equal(core.assignAisle("mystery item",[]),"other");
});

test("route learning waits for three trips and ranks the observed order",()=>{
  assert.deepEqual(core.learnRoute([["fruit","dairy"],["fruit","meat"]]),{order:[],tripCount:2});
  assert.deepEqual(core.learnRoute([
    ["fruit","dairy","frozen"],
    ["fruit","meat","frozen"],
    ["fruit","dairy","frozen"]
  ]),{order:["fruit","dairy","meat","frozen"],tripCount:3});
});

test("easy meal ranking puts lower-ingredient recipes first and caps at twenty",()=>{
  const meals=Array.from({length:25},(_,index)=>({name:`Meal ${index}`,ingredients:Array(index%7+1).fill({})}));
  const ranked=core.rankEasyMeals(meals);
  assert.equal(ranked.length,20);
  assert.ok(ranked[0].ingredients.length<=ranked.at(-1).ingredients.length);
});

test("meal selection positions follow saved order after removal and reordering",()=>{
  const meals=[{recipeId:"a"},{recipeId:"b"},{recipeId:"c"}];
  assert.deepEqual([...core.mealSelectionOrder(meals)],[["a",1],["b",2],["c",3]]);
  meals.splice(1,1);
  assert.deepEqual([...core.mealSelectionOrder(meals)],[["a",1],["c",2]]);
  meals.reverse();
  assert.deepEqual([...core.mealSelectionOrder(meals)],[["c",1],["a",2]]);
  assert.equal(core.mealSelectionOrder(meals).get("b"),undefined);
});

test("dietary restrictions apply before preference ranking and exclusions filter recipes",()=>{
  const beef={id:"beef",name:"Beef curry",ingredients:[{name:"beef"},{name:"rice"}]};
  const veg={id:"veg",name:"Vegetable curry",ingredients:[{name:"chickpea"},{name:"rice"}]};
  const restrictions=core.applyDietaryRestrictions(beef,["vegetarian"]);
  assert.equal(restrictions.allowed,false);
  assert.deepEqual(restrictions.violations,["Vegetarian"]);
  assert.equal(core.applyDietaryRestrictions(veg,["vegan"]).allowed,true);
  const ranked=core.rankRecipes([beef,veg],{ingredients:{chickpea:"LOVE",beef:"EXCLUDE"},cuisines:{},methods:{}},["vegan"]);
  assert.deepEqual(ranked.map(recipe=>recipe.id),["veg"]);
});

test("catalog has UK hierarchy and canonical ingredient IDs",()=>{
  const catalog=core.flattenCatalog();
  assert.ok(catalog.some(entry=>entry.name==="Chicken breast"&&entry.parent==="Meat"));
  assert.ok(catalog.some(entry=>entry.name==="Courgette"));
  assert.equal(core.canonicalIngredientId("Aubergine"),"aubergine");
  assert.equal(core.canonicalIngredientId("Eggplant"),"eggplant");
});

test("schema migration preserves old items, completion and adds provenance",()=>{
  const old={
    activeId:"old-list",
    lists:[{
      id:"old-list",name:"Old shop",done:["fruit::onion"],
      sections:[{id:"fruit",title:"Fruit & veg",items:[{name:"onion",qty:2}]}]
    }]
  };
  const migrated=core.migrateStore(old,"tesco",[{id:"other",title:"Other",items:[]}]);
  assert.equal(migrated.schemaVersion,2);
  assert.equal(migrated.lists[0].storeId,"tesco");
  assert.equal(migrated.lists[0].sections.find(section=>section.id==="fruit").items[0].qty,2);
  assert.equal(migrated.lists[0].sections.find(section=>section.id==="fruit").items[0].sources[0].type,"manual");
  assert.deepEqual(migrated.lists[0].done,["fruit::onion"]);
  assert.ok(migrated.lists[0].sections.some(section=>section.id==="other"));
});

test("trolleyMilestone returns tiered progress milestones and unlocks completion",()=>{
  assert.equal(core.trolleyMilestone(0,10).percent,0);
  assert.equal(core.trolleyMilestone(0,10).milestone,null);

  const quarter=core.trolleyMilestone(3,10);
  assert.equal(quarter.percent,30);
  assert.equal(quarter.milestone.id,"quarter");

  const half=core.trolleyMilestone(5,10);
  assert.equal(half.percent,50);
  assert.equal(half.milestone.id,"halfway");

  const threeQuarters=core.trolleyMilestone(8,10);
  assert.equal(threeQuarters.percent,80);
  assert.equal(threeQuarters.milestone.id,"final_stretch");

  const finished=core.trolleyMilestone(10,10);
  assert.equal(finished.percent,100);
  assert.equal(finished.milestone.id,"complete");
  assert.equal(finished.milestone.confetti,true);
});

test("calculateShoppingRunStats awards badges and points based on completion and budget without any timing",()=>{
  const completeStats=core.calculateShoppingRunStats({
    doneCount:20,
    totalCount:20,
    budget:50,
    estimatedTotal:42.50
  });
  assert.equal(completeStats.percent,100);
  assert.equal(completeStats.underBudget,true);
  assert.equal(completeStats.savings,7.50);
  assert.equal(completeStats.badgeTitle,"Budget & Trolley Ace");
  assert.ok(completeStats.points > 200);
  assert.ok(completeStats.shareText.includes("20/20"));
});

test("estimateItemShelfSpot respects custom overrides and UK shelf heuristics",()=>{
  const heavy=core.estimateItemShelfSpot("Maris Piper potatoes","fruit","tesco",{});
  assert.equal(heavy.verified,false);
  assert.match(heavy.shortLabel,/Bottom shelf/i);

  const spice=core.estimateItemShelfSpot("Ground cumin","cupboard","tesco",{});
  assert.match(spice.shortLabel,/Eye–Top shelf/i);

  const custom=core.estimateItemShelfSpot("Ground cumin","cupboard","tesco",{
    tesco:{"ground cumin":{bay:"Bay 7",side:"Right",level:"Eye level"}}
  });
  assert.equal(custom.verified,true);
  assert.equal(custom.shortLabel,"Bay 7 · Right · Eye level");
});

test("buildStoreFsdPlan builds normalized store coordinates, item dots, and autopilot route",()=>{
  const sections=[
    {id:"fruit",title:"Fruit & veg",items:[{name:"Bananas",qty:1}]},
    {id:"dairy",title:"Dairy",items:[{name:"Semi-skimmed milk",qty:2}]},
    {id:"cupboard",title:"Cupboard",items:[{name:"Cumin",qty:1}]},
    {id:"frozen",title:"Frozen",items:[]}
  ];
  const plan=core.buildStoreFsdPlan(sections,["fruit::bananas"],"tesco",{highlightQuery:"cumin"});
  assert.equal(plan.bays.length,4);
  assert.equal(plan.totalRemaining,2);
  assert.equal(plan.routePoints[0].id,"entrance");
  assert.equal(plan.routePoints.at(-1).id,"tills");
  assert.equal(plan.routePoints.length,4);
  const cuminDot=plan.itemDots.find(d=>d.name==="Cumin");
  assert.equal(cuminDot.matched,true);
  assert.ok(cuminDot.x>0&&cuminDot.x<100&&cuminDot.y>0&&cuminDot.y<100);
});

test("detectAisleFromText and extractPriceFromText parse supermarket aisle signs and UK shelf prices",()=>{
  const aisles=[
    {id:"fruit",title:"Fruit & veg"},
    {id:"cupboard",title:"Cupboard & spices"},
    {id:"dairy",title:"Dairy & eggs"}
  ];
  const sign=core.detectAisleFromText("AISLE 6 · PASTA SAUCES & HERBS & SPICES",aisles);
  assert.equal(sign.aisleId,"cupboard");

  assert.equal(core.extractPriceFromText("CLUBCARD PRICE £2.45 EACH").price,2.45);
  assert.equal(core.extractPriceFromText("NOW 85p").price,0.85);
});

test("matchLiveVisionSignals fuses barcodes, off-list discovery, OCR text, and COCO visual objects",()=>{
  const items=[
    {key:"fruit::bananas",name:"Bananas",qty:1,aisleId:"fruit",aisleTitle:"Fruit & veg"},
    {key:"dairy::semi-skimmed milk",name:"Semi-skimmed milk",qty:1,aisleId:"dairy",aisleTitle:"Dairy",productCode:"5000128000111"},
    {key:"cupboard::ground cumin",name:"Ground cumin",qty:1,aisleId:"cupboard",aisleTitle:"Cupboard"}
  ];
  const res=core.matchLiveVisionSignals({
    text:"SCHWARTZ GROUND CUMIN 43g £1.35",
    objects:[{class:"banana",score:0.88,bbox:[10,20,120,90]}],
    barcodes:[
      {code:"5000128000111",name:"Tesco British Semi Skimmed Milk 2L",price:1.65,bbox:[40,50,80,80]},
      {code:"5010029000016",name:"Weetabix 24 pack",price:3.25,categories:["en:cereals"]}
    ],
    items
  });
  assert.equal(res.listMatches.length,3);
  assert.equal(res.listMatches[0].engine,"barcode");
  assert.equal(res.listMatches[0].key,"dairy::semi-skimmed milk");
  assert.equal(res.listMatches.find(m=>m.key==="cupboard::ground cumin").engine,"ocr");
  assert.equal(res.listMatches.find(m=>m.key==="cupboard::ground cumin").detectedPrice,1.35);
  assert.equal(res.listMatches.find(m=>m.key==="fruit::bananas").engine,"vision");
  assert.equal(res.offListProducts.length,1);
  assert.equal(res.offListProducts[0].code,"5010029000016");
});


