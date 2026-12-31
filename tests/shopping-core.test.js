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
  const boneIn=core.parseIngredient("8 bone-in, skin-on chicken thighs (about 1.2kg)");
  assert.equal(boneIn.qty,8);
  assert.match(boneIn.name,/^bone-in,/i);
  assert.equal(/bone -in/.test(boneIn.name),false);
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
  assert.equal(completeStats.points,450);
  assert.deepEqual(completeStats.pointsBreakdown,[
    {id:"items",label:"20 items collected × 15 pts",points:300},
    {id:"complete",label:"Full list bonus",points:100},
    {id:"budget",label:"Under budget bonus",points:50}
  ]);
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

test("getDefaultStoreAisles gives all 12 UK supermarkets distinct real-world walking orders with store-specific names",()=>{
  const template=[
    {id:"health",title:"Health & beauty",tip:"Toiletries."},
    {id:"baby",title:"Baby & toddler",tip:"Nappies."},
    {id:"cupboard",title:"World foods, tins & pasta",tip:"Tins."},
    {id:"breakfast",title:"Jam, sugar & baking",tip:"Jam."},
    {id:"fruit",title:"Fruit & veg",tip:"Produce."},
    {id:"meat",title:"Meat & fish",tip:"Fresh."},
    {id:"dairy",title:"Cheese, milk & eggs",tip:"Chilled."},
    {id:"chilled",title:"Deli, ready meals & pizza",tip:"Deli."},
    {id:"bakery",title:"Bakery, bread & cakes",tip:"Bread."},
    {id:"hotdrinks",title:"Cereal, tea & coffee",tip:"Hot drinks."},
    {id:"treats",title:"Crisps, biscuits & chocolate",tip:"Snacks."},
    {id:"alcohol",title:"Beer, wine & spirits",tip:"ID needed."},
    {id:"drinks",title:"Soft drinks & juice",tip:"Juice."},
    {id:"frozen",title:"Frozen",tip:"Last stop."},
    {id:"house",title:"Household",tip:"Cleaning."},
    {id:"pets",title:"Pets",tip:"Pet food."},
    {id:"other",title:"Other",tip:"Other."}
  ];
  const ids=["tesco","asda","sainsburys","morrisons","aldi","lidl","waitrose","marks-and-spencer","coop","iceland","supervalu","centra"];
  const titleById=new Map(template.map(a=>[a.id,a.title]));
  const signatures=new Set();

  for(const sid of ids){
    const layout=core.getDefaultStoreAisles(sid,template);
    assert.ok(layout.length>=17,`${sid} should keep the 17 allocation aisles`);
    assert.equal(new Set(layout.map(a=>a.id)).size,layout.length,`${sid} should have no duplicate IDs`);
    for(const id of titleById.keys()){
      assert.ok(layout.some(a=>a.id===id),`${sid} must keep allocation aisle ${id}`);
    }
    for(const a of layout){
      assert.ok(String(a.title||"").trim(),`${sid} aisle ${a.id} needs a non-empty label`);
    }
    signatures.add(layout.map(a=>a.id).join(","));
    assert.ok(core.getStoreLayoutSummary(sid).length>10,`${sid} should expose a short layout summary`);
  }
  assert.equal(signatures.size,12,"All 12 built-in UK shops must have distinct default walking orders");

  const lidl=core.getDefaultStoreAisles("lidl",template);
  assert.equal(lidl[0].id,"bakery");
  assert.equal(lidl[1].id,"fruit");
  assert.ok(lidl.findIndex(a=>a.id==="frozen")<lidl.findIndex(a=>a.id==="house"));
  assert.equal(lidl.at(-1).id,"other");
  assert.match(lidl.find(a=>a.id==="other").tip,/Middle of Lidl/i);

  const aldi=core.getDefaultStoreAisles("aldi",template);
  assert.equal(aldi[0].id,"fruit");
  assert.ok(aldi.findIndex(a=>a.id==="frozen")<aldi.findIndex(a=>a.id==="house"));
  assert.equal(aldi.at(-1).id,"other");
  assert.match(aldi.find(a=>a.id==="other").tip,/Specialbuys/i);
  assert.ok(aldi.findIndex(a=>a.id==="other")>aldi.findIndex(a=>a.id==="alcohol"));

  const morrisons=core.getDefaultStoreAisles("morrisons",template);
  assert.deepEqual(morrisons.slice(0,4).map(a=>a.id),["fruit","meat","bakery","chilled"]);
  assert.match(morrisons.find(a=>a.id==="meat").tip,/Market Street/i);

  const waitrose=core.getDefaultStoreAisles("waitrose",template);
  assert.ok(waitrose.findIndex(a=>a.id==="alcohol")<waitrose.findIndex(a=>a.id==="drinks"));

  const custom=core.getDefaultStoreAisles("custom-farm-shop",template);
  assert.deepEqual(custom.map(a=>a.id),template.map(a=>a.id));
  assert.equal(core.getStoreLayoutSummary("custom-farm-shop"),"");
});

test("buildStoreFsdPlan adapts perimeter floorplan slots for Lidl and Morrisons",()=>{
  const secs=[
    {id:"bakery",title:"Bakery",items:[{name:"Sourdough",qty:1}]},
    {id:"fruit",title:"Fruit & veg",items:[{name:"Apples",qty:1}]},
    {id:"meat",title:"Meat & fish",items:[{name:"Chicken",qty:1}]}
  ];
  const lidlPlan=core.buildStoreFsdPlan(secs,[],"lidl");
  const lidlBakery=lidlPlan.bays.find(b=>b.id==="bakery");
  const lidlFruit=lidlPlan.bays.find(b=>b.id==="fruit");
  assert.equal(lidlBakery.zoneLabel,"Bakery First");
  assert.ok(lidlBakery.y>lidlFruit.y,"Lidl bakery sits closer to the front entrance than veg");

  const morrisonsPlan=core.buildStoreFsdPlan(secs,[],"morrisons");
  assert.equal(morrisonsPlan.bays.find(b=>b.id==="meat").zoneLabel,"Market Street");
});

test("getRecipeSources extracts deduplicated active meal sources and skips manual-only items",()=>{
  const listMeals=[
    {id:"am-1-100",recipeId:"am-1",name:"Spaghetti bolognese"},
    {id:"am-5-200",recipeId:"am-5",name:"Chilli con carne"}
  ];
  const merged=core.mergeIngredients([],[
    {text:"400g chopped tomatoes",source:{type:"meal",mealId:"am-1-100",recipeId:"am-1",label:"Spaghetti bolognese"}},
    {text:"400g chopped tomatoes",source:{type:"meal",mealId:"am-5-200",label:"Chilli con carne"}},
    {text:"400g chopped tomatoes",source:{type:"manual",label:"Manual add"}}
  ]);
  const sources=core.getRecipeSources(merged[0],listMeals);
  assert.deepEqual(sources,[
    {mealId:"am-1-100",recipeId:"am-1",name:"Spaghetti bolognese"},
    {mealId:"am-5-200",recipeId:"am-5",name:"Chilli con carne"}
  ]);

  assert.deepEqual(core.getRecipeSources({name:"Milk",qty:1,sources:[{type:"manual",label:"Manual add",qty:1}]},listMeals),[]);
  assert.deepEqual(core.getRecipeSources({name:"Bread",qty:1},listMeals),[]);

  const pizzaMeals=[
    {id:"am-12-500",recipeId:"am-12",name:"Pizza night",ingredients:[
      {name:"pizza",qty:2,unit:"each",display:"2 pizza"},
      {name:"coleslaw",qty:1,unit:"each",display:"1 coleslaw"},
      {name:"salad",qty:1,unit:"each",display:"1 salad"}
    ]}
  ];
  assert.deepEqual(core.getRecipeSources({name:"pizza",qty:2},pizzaMeals),[
    {mealId:"am-12-500",recipeId:"am-12",name:"Pizza night"}
  ]);
  assert.deepEqual(core.getRecipeSources({name:"coleslaw",qty:1,sources:[{id:"legacy:1",type:"manual",label:"Legacy item",qty:1}]},pizzaMeals),[
    {mealId:"am-12-500",recipeId:"am-12",name:"Pizza night"}
  ]);
  assert.deepEqual(core.getRecipeSources({name:"coleslaw",qty:1,sources:[{type:"manual",label:"Manual add",qty:1}]},pizzaMeals),[]);
});
