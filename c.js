const AISLE_TEMPLATE=[
  {id:"fruit",title:"Fruit & veg",tip:"Near the entrance. Roots and brassicas first."},
  {id:"meat",title:"Meat & fish",tip:"Butcher / meat aisle after produce."},
  {id:"dairy",title:"Dairy & chilled",tip:"Chilled cabinets — milk, butter, desserts."},
  {id:"cupboard",title:"Food cupboard",tip:"Sauces, stuffing, tins, condiments."},
  {id:"treats",title:"Treats & snacks",tip:"Biscuits, chocolate, seasonal displays."},
  {id:"drinks",title:"Drinks & spirits",tip:"Soft drinks / juice, then alcohol."},
  {id:"house",title:"Household",tip:"Cleaning aisle — foil, washing-up liquid."},
  {id:"frozen",title:"Frozen",tip:"Last stop so nothing thaws."},
  {id:"other",title:"Other",tip:"Products that need an aisle correction."}
];
const CHRISTMAS_ITEMS={
  fruit:[{name:"Potatoes",qty:2},{name:"Carrots",qty:2},{name:"Swede",qty:2},{name:"Tenderstem broccoli",qty:2},{name:"Sprouts",qty:1}],
  meat:[{name:"Chicken",qty:2},{name:"Ham or beef",qty:1,note:"Lean, unsmoked gammon for the soft ham"},{name:"Sausages",qty:1},{name:"Pigs in blankets",qty:1}],
  dairy:[{name:"Butter",qty:1},{name:"Cheesecake",qty:2}],
  cupboard:[{name:"Stuffing, big",qty:2},{name:"Chicken gravy",qty:1},{name:"Beef gravy",qty:1},{name:"Mint sauce",qty:1},{name:"Honey",qty:1,note:"For the ham glaze"},{name:"Mustard",qty:1,note:"For the ham glaze"}],
  treats:[{name:"Quality Street",qty:1},{name:"Celebrations",qty:1}],
  drinks:[{name:"Pineapple juice (cartons)",qty:2},{name:"Spiced rum",qty:1}],
  house:[{name:"Tin foil",qty:1},{name:"Washing up liquid",qty:1}],
  frozen:[{name:"Roasters (goose fat)",qty:2},{name:"Yorkshire puds",qty:3},{name:"Strawberry gateau",qty:1},{name:"Black Forest gateau",qty:1}]
};
function emptySections(){return AISLE_TEMPLATE.map(a=>({id:a.id,title:a.title,tip:a.tip,items:[]}))}
function christmasSections(){return AISLE_TEMPLATE.map(a=>({id:a.id,title:a.title,tip:a.tip,items:structuredClone(CHRISTMAS_ITEMS[a.id]||[])}))}
const STORE_KEY="tesco-shop-store-v1";
function loadStore(){
  const defaultStoreId=localStorage.getItem("tesco-supermarket")||"tesco";
  try{
    const raw=JSON.parse(localStorage.getItem(STORE_KEY));
    if(raw&&Array.isArray(raw.lists)&&raw.lists.length){
      const migrated=ShoppingCore.migrateStore(raw,defaultStoreId,AISLE_TEMPLATE);
      if(raw.schemaVersion!==migrated.schemaVersion)localStorage.setItem(STORE_KEY,JSON.stringify(migrated));
      return migrated
    }
  }catch(error){console.warn("Saved shopping data could not be loaded",error)}
  return ShoppingCore.migrateStore({activeId:"christmas",lists:[{id:"christmas",name:"Christmas shop",sections:christmasSections(),done:[]}]},defaultStoreId,AISLE_TEMPLATE)
}
function saveStore(){try{localStorage.setItem(STORE_KEY,JSON.stringify(store));return true}catch(error){console.warn("Shopping data could not be saved",error);return false}}
let store=loadStore(),aisleIndex=-1,cameraStream=null;
store.preferences=store.preferences&&typeof store.preferences==="object"?store.preferences:{ingredients:{},cuisines:{},methods:{}};
store.preferences.ingredients=store.preferences.ingredients&&typeof store.preferences.ingredients==="object"?store.preferences.ingredients:{};
store.preferences.cuisines=store.preferences.cuisines&&typeof store.preferences.cuisines==="object"?store.preferences.cuisines:{};
store.preferences.methods=store.preferences.methods&&typeof store.preferences.methods==="object"?store.preferences.methods:{};
store.dietaryRequirements=Array.isArray(store.dietaryRequirements)?store.dietaryRequirements:[];
function activeList(){return store.lists.find(l=>l.id===store.activeId)||store.lists[0]}
function sections(){return activeList().sections}
function doneSet(){const list=activeList();if(!(list._done instanceof Set))list._done=new Set(list.done||[]);return list._done}
function persistDone(){const list=activeList();list.done=[...doneSet()];saveStore()}
const $=s=>document.querySelector(s);
const listNameEl=$("#listName"),countEl=$("#count"),progBar=$("#progBar"),guideEl=$("#guide"),guideText=$("#guideText"),avatar=$("#avatar"),shoutEl=$("#shout");
const secTitle=$("#secTitle"),secMeta=$("#secMeta"),secItems=$("#secItems"),btnNext=$("#btnNext"),btnPrev=$("#btnPrev");
const viewTour=$("#viewTour"),viewList=$("#viewList"),viewLists=$("#viewLists"),fullList=$("#fullList"),listsContainer=$("#listsContainer");
const pip=$("#pip"),camVideo=$("#camVideo"),hostTip=$("#hostTip");
const supermarketSelect=$("#supermarketSelect"),productSearch=$("#productSearch"),productQty=$("#productQty"),productResults=$("#productResults"),productStatus=$("#productStatus");
const productRetry=$("#productRetry"),mealSearch=$("#mealSearch"),mealRetry=$("#mealRetry"),mealStatus=$("#mealStatus"),mealResults=$("#mealResults"),plannedMeals=$("#plannedMeals"),mealPlan=$("#mealPlan");
const MEAL_CACHE_KEY="shoppinghelper-meal-search-v1";
const OFFLINE_PRODUCTS=OfflineData.fallbackProducts;
const RETAILERS={
  tesco:{name:"Tesco",tags:["tesco"]},
  sainsburys:{name:"Sainsbury’s",tags:["sainsbury-s","sainsburys","sainsbury"]},
  asda:{name:"Asda",tags:["asda"]},
  morrisons:{name:"Morrisons",tags:["morrisons"]},
  aldi:{name:"Aldi",tags:["aldi"]},
  lidl:{name:"Lidl",tags:["lidl"]},
  waitrose:{name:"Waitrose",tags:["waitrose"]}
};
let selectedSupermarket=localStorage.getItem("tesco-supermarket")||"tesco";
if(!RETAILERS[selectedSupermarket])selectedSupermarket="tesco";
supermarketSelect.value=selectedSupermarket;
let productSearchTimer,productSearchAbort,productSearchSequence=0,mealSearchTimer,mealSearchAbort,mealSearchSequence=0;
function readQueryCache(key,query){
  try{
    const cache=JSON.parse(localStorage.getItem(key)||"{}"),entry=cache[query];
    return entry&&Array.isArray(entry.items)?entry:null
  }catch(error){console.warn("Search cache could not be read",error);return null}
}
function writeQueryCache(key,query,items){
  try{
    const cache=JSON.parse(localStorage.getItem(key)||"{}");
    cache[query]={savedAt:Date.now(),items};
    const recent=Object.entries(cache).sort((a,b)=>b[1].savedAt-a[1].savedAt).slice(0,20);
    localStorage.setItem(key,JSON.stringify(Object.fromEntries(recent)));
    return true
  }catch(error){console.warn("Search results could not be cached",error);return false}
}
function itemKey(sid,name){return sid+"::"+name}
function totalItems(){return sections().reduce((n,sec)=>n+sec.items.length,0)}
function doneCount(){let n=0;const done=doneSet();for(const sec of sections())for(const it of sec.items)if(done.has(itemKey(sec.id,it.name)))n++;return n}
function remainingIn(sec){const done=doneSet();return sec.items.filter(it=>!done.has(itemKey(sec.id,it.name)))}
function updateHeader(){
  const list=activeList();listNameEl.textContent=list.name;
  const n=doneCount(),total=totalItems()||1;
  countEl.textContent=total===0?"Empty list — add items on the List tab":n===total?"All done":n+" of "+total+" in the trolley";
  progBar.style.width=(total?(n/total)*100:0)+"%"
}
let voiceOn=localStorage.getItem("tesco-voice")==="1";
let selectedVoiceURI=localStorage.getItem("tesco-voice-uri");
const voiceSelect=$("#voiceSelect"),voiceHelp=$("#voiceHelp");
function syncVoiceBtn(){
 const b=document.querySelector("#btnVoice");
 b.textContent=voiceOn?"🔊 Voice on":"🔇 Voice off";
 b.classList.toggle("active",voiceOn)
}
function refreshVoiceOptions(){
  const selected=selectedVoiceURI||voiceSelect.value;
  voiceSelect.replaceChildren(new Option("Automatic (best available)",""));
  const nativeGroup=document.createElement("optgroup");nativeGroup.label="Device voices";
  const voices=window.speechSynthesis?speechSynthesis.getVoices():[];
  const english=voices.filter(v=>/^en([_-]|$)/i.test(v.lang));
  for(const voice of english)nativeGroup.append(new Option(`${voice.lang} — ${voice.name}`,voice.voiceURI));
  if(english.length)voiceSelect.add(nativeGroup);
  voiceSelect.disabled=false;
  const optionExists=[...voiceSelect.options].some(option=>option.value===selected);
  voiceSelect.value=optionExists?selected:"";
  voiceHelp.textContent=!window.speechSynthesis
    ?"Speech is unavailable in this browser."
    :english.length
      ?"Uses voices installed on your device. Automatic prefers British English when available."
      :"No English device voices are currently available.";
}
function speak(text,{force=false}={}){
  if(!voiceOn&&!force)return;
  if(!window.speechSynthesis)return;
  speechSynthesis.cancel();
  const voices=speechSynthesis.getVoices(),english=voices.filter(v=>/^en([_-]|$)/i.test(v.lang));
  const voice=english.find(v=>v.voiceURI===selectedVoiceURI)
    ||english.find(v=>/^en[-_]GB/i.test(v.lang)&&/natural|neural|online|premium|enhanced/i.test(v.name))
    ||english.find(v=>/^en[-_]GB/i.test(v.lang))||english[0];
  const u=new SpeechSynthesisUtterance(text);u.rate=.92;u.pitch=1.02;
  if(voice)u.voice=voice;
  speechSynthesis.speak(u)
}
function setGuide(msg,{angry=false,face}={}){
  guideText.textContent=msg;if(face)avatar.textContent=face;guideEl.classList.toggle("angry",!!angry);
  if(angry){shoutEl.textContent=msg;shoutEl.classList.add("show");clearTimeout(shoutEl._t);shoutEl._t=setTimeout(()=>shoutEl.classList.remove("show"),3000)}
}
const LINES={
  start:["Fruit & veg first. Typical Tesco route — frozen last.","Let’s go. Tick things as you pick them up."],
  complete:["Done here. Next aisle.","Good. Keep moving.","All clear — onward."],
  almost:["Almost finished this aisle."],
  forget:[(i)=>`Hold on — still need ${i}.`,(i)=>`You left ${i} behind. Go back.`,(i)=>`Not yet. Missing: ${i}.`],
  allDone:["That’s the lot. Nice work.","List complete. Head to the tills."],
  cameraOn:["Camera’s floating — drag it, resize from the corner.","Live feed on. Move the window wherever it helps."],
  add:["Added."],switch:["Switched list.","New list ready."]
};
function random(a){return a[Math.floor(Math.random()*a.length)]}
function renderItemRow(sec,it,opts={}){
  const key=itemKey(sec.id,it.name),done=doneSet(),label=document.createElement("label");label.className="item";
  const cb=document.createElement("input");cb.type="checkbox";cb.checked=done.has(key);
  cb.addEventListener("change",()=>{if(cb.checked)done.add(key);else done.delete(key);persistDone();updateHeader();refreshCurrent();if(opts.onChange)opts.onChange()});
  const body=document.createElement("div");body.className="item-body";
  const nameEl=document.createElement("div");nameEl.className="item-name";nameEl.append(document.createTextNode(it.name));
  if(it.qty>1||it.unit&&it.unit!=="each"){const q=document.createElement("span");q.className="qty";q.textContent=it.unit&&it.unit!=="each"?`${it.qty}${it.unit}`:"×"+it.qty;nameEl.append(q)}
  body.append(nameEl);
  const itemNotes=[it.note,it.sourceSupermarket?`Catalog: ${RETAILERS[it.sourceSupermarket]?.name||it.sourceSupermarket}`:""].filter(Boolean);
  if(itemNotes.length){const note=document.createElement("small");note.className="item-note";note.textContent=itemNotes.join(" · ");body.append(note)}
  const actions=document.createElement("div");actions.className="item-actions";
  if(opts.allowQty){
    const minus=document.createElement("button");minus.type="button";minus.className="qty-btn";minus.textContent="−";minus.disabled=it.qty<=1;
    minus.addEventListener("click",e=>{e.preventDefault();if(it.qty>1){it.qty--;saveStore();refreshCurrent();if(opts.onChange)opts.onChange()}});
    const plus=document.createElement("button");plus.type="button";plus.className="qty-btn";plus.textContent="+";
    plus.addEventListener("click",e=>{e.preventDefault();it.qty++;saveStore();refreshCurrent();if(opts.onChange)opts.onChange()});
    actions.append(minus,plus)
  }
  label.append(cb,body,actions);return label
}
function refreshCurrent(){
  updateHeader();const secs=sections();
  if(aisleIndex<0){secTitle.textContent="Ready?";secMeta.textContent="Typical Tesco walk: produce → meat → dairy → cupboard → treats → drinks → household → frozen.";secItems.innerHTML="";btnPrev.disabled=true;btnNext.textContent="Start tour →";btnNext.disabled=secs.every(s=>s.items.length===0);return}
  if(aisleIndex>=secs.length){secTitle.textContent="All aisles done";secMeta.textContent="You’re finished with this list.";secItems.innerHTML="";btnNext.textContent="Finish";btnNext.disabled=true;btnPrev.disabled=false;setGuide(random(LINES.allDone),{face:"✅"});speak(random(LINES.allDone));return}
  const sec=secs[aisleIndex],left=remainingIn(sec);
  secTitle.textContent=sec.title;secMeta.textContent=`Aisle ${aisleIndex+1} of ${secs.length} · ${sec.tip}`;secItems.innerHTML="";
  if(!sec.items.length){const p=document.createElement("p");p.className="aisle-meta";p.textContent="Nothing in this aisle for this list — skip ahead.";secItems.append(p)}
  else for(const it of sec.items)secItems.append(renderItemRow(sec,it,{onChange:()=>{const still=remainingIn(sec);if(!still.length)setGuide(random(LINES.complete),{face:"🧭"});else if(still.length<=2)setGuide(random(LINES.almost)+" Still need: "+still.map(i=>i.name).join(", ")+".",{face:"🧭"})}}));
  btnPrev.disabled=aisleIndex<=0;btnNext.textContent=aisleIndex===secs.length-1?"Finish →":"Next aisle →";btnNext.disabled=false;
  if(sec.items.length&&!left.length)setGuide(random(LINES.complete),{face:"🧭"});
  else if(sec.items.length)setGuide(`You’re in ${sec.title}. Tick as you grab.`,{face:"🧭"});
  else setGuide("Empty aisle — move on when ready.",{face:"🧭"})
}
function renderFullList(){
  fullList.innerHTML="";
  for(const sec of sections()){
    const s=document.createElement("section");s.className="section-card";
    const h=document.createElement("h2");h.textContent=sec.title;s.append(h);
    if(!sec.items.length){const p=document.createElement("p");p.className="aisle-meta";p.textContent="No items yet.";s.append(p)}
    for(const it of sec.items)s.append(renderItemRow(sec,it,{allowQty:true,onChange:()=>renderFullList()}));
    fullList.append(s);
  }
  renderPlannedMeals()
}
function normalizeMealDbMeal(raw){
  if(!raw?.idMeal||!raw.strMeal)return null;
  const ingredients=[];
  for(let index=1;index<=20;index++){
    const name=String(raw[`strIngredient${index}`]||"").trim();
    if(!name)continue;
    const parsed=ShoppingCore.parseIngredient(name,String(raw[`strMeasure${index}`]||"").trim());
    ingredients.push({name:parsed.name,qty:parsed.qty,unit:parsed.unit})
  }
  return{id:String(raw.idMeal),name:String(raw.strMeal),thumbnail:String(raw.strMealThumb||""),emoji:"🍽️",ingredients,servings:4,cuisine:String(raw.strArea||""),method:String(raw.strCategory||""),attribution:{provider:"TheMealDB",url:`https://www.themealdb.com/meal/${raw.idMeal}`,license:"Public API",source:"TheMealDB"}}
}
function cachedMealSuggestions(){
  try{
    const cache=JSON.parse(localStorage.getItem(MEAL_CACHE_KEY)||"{}"),seen=new Set(),meals=[];
    for(const entry of Object.values(cache)){
      for(const meal of entry.items||[]){
        if(!seen.has(meal.id)){seen.add(meal.id);meals.push(meal)}
      }
    }
    return ShoppingCore.rankRecipes(ShoppingCore.deduplicateRecipes(meals),store.preferences,store.dietaryRequirements)
  }catch(error){console.warn("Saved recipes could not be loaded",error);return []}
}
function renderMealResults(meals){
  mealResults.replaceChildren();
  for(const meal of meals){
    const card=document.createElement("article");card.className="meal-card";
    card.dataset.recipeId=meal.id;
    if(meal.thumbnail&&meal.thumbnail.startsWith("https://")){
      const image=document.createElement("img");image.src=meal.thumbnail;image.alt="";image.loading="lazy";
      image.onerror=()=>{const placeholder=document.createElement("div");placeholder.className="meal-placeholder";placeholder.textContent=meal.emoji||"🍽️";image.replaceWith(placeholder)};
      card.append(image)
    }else{
      const placeholder=document.createElement("div");placeholder.className="meal-placeholder";placeholder.textContent=meal.emoji||"🍽️";card.append(placeholder)
    }
    const copy=document.createElement("div");copy.className="meal-card-copy";
    const name=document.createElement("div");name.className="meal-card-name";name.textContent=meal.name;copy.append(name);
    const meta=document.createElement("div");meta.className="meal-card-meta";
    meta.textContent=`${meal.ingredients.length} ingredients${meal.attribution?.provider?` · ${meal.attribution.provider}`:""}`;
    copy.append(meta);
    if(meal.preferenceExplanation?.length){
      const explanation=document.createElement("div");explanation.className="meal-card-meta";
      explanation.textContent=meal.preferenceExplanation.join(" · ");copy.append(explanation)
    }
    const add=document.createElement("button");add.type="button";add.className="add-btn";add.textContent="Add";
    add.setAttribute("aria-label",`Add meal ${meal.name}`);
    add.addEventListener("click",()=>addMealToList(meal));
    card.append(copy,add);mealResults.append(card)
  }
  updateMealSelectionIndicators()
}
function updateMealSelectionIndicators(){
  const order=ShoppingCore.mealSelectionOrder(activeList().meals||[]);
  for(const card of mealResults.querySelectorAll(".meal-card")){
    const name=card.querySelector(".meal-card-name");
    name.querySelector(".meal-selection")?.remove();
    const position=order.get(card.dataset.recipeId);
    if(position===undefined)continue;
    const pill=document.createElement("span");pill.className="meal-selection";
    pill.textContent=String(position);pill.setAttribute("aria-label",`Selection ${position}`);
    name.append(pill)
  }
}
function renderPlannedMeals(){
  const meals=activeList().meals||[];
  plannedMeals.hidden=!meals.length;mealPlan.replaceChildren();
  for(const meal of meals){
    const row=document.createElement("div");row.className="planned-meal";
    const name=document.createElement("span");name.textContent=`${meal.name} · ${meal.ingredientCount||meal.ingredients?.length||0} ingredients`;
    const remove=document.createElement("button");remove.type="button";remove.className="list-btn danger";remove.textContent="Remove";
    remove.setAttribute("aria-label",`Remove ${meal.name}`);
    remove.addEventListener("click",()=>removeMealFromList(meal.id));
    row.append(name,remove);mealPlan.append(row)
  }
  updateMealSelectionIndicators()
}
function mergeIntoList(list,additions){
  const existing=list.sections.flatMap(section=>section.items.map(item=>({...item,aisleId:item.aisleId||section.id})));
  const merged=ShoppingCore.mergeIngredients(existing,additions);
  for(const section of list.sections)section.items=merged.filter(item=>(item.aisleId||"other")===section.id);
  for(const item of merged){
    if(additions.some(entry=>ShoppingCore.normalizeName(entry.name)===ShoppingCore.normalizeName(item.name)))doneSet().delete(itemKey(item.aisleId,item.name))
  }
}
function addMealToList(meal){
  const list=activeList();list.meals ||= [];
  if(list.meals.some(existing=>existing.recipeId===meal.id)){
    mealStatus.textContent=`${meal.name} is already on this list.`;return
  }
  const mealId=`${meal.id}-${Date.now()}`;
  const ingredients=meal.ingredients.map(item=>({...item}));
  const record={id:mealId,recipeId:meal.id,name:meal.name,thumbnail:meal.thumbnail||"",servings:meal.servings||4,ingredientCount:ingredients.length,ingredients};
  const additions=ingredients.map((item,index)=>({
    ...item,aisleId:ShoppingCore.assignAisle(item.name),
    source:{id:`${mealId}:${index}`,type:"meal",mealId,mealName:meal.name,label:meal.name}
  }));
  list.meals.push(record);mergeIntoList(list,additions);saveStore();updateHeader();renderFullList();
  mealStatus.textContent=`Added ${meal.name}; ingredients merged into your aisle list.`;
  setGuide(`Added ${meal.name} to this list.`,{face:"🍽️"})
}
function removeMealFromList(mealId){
  const list=activeList(),meal=list.meals.find(item=>item.id===mealId);
  if(!meal)return;
  list.meals=list.meals.filter(item=>item.id!==mealId);
  for(const section of list.sections){
    const before=section.items;
    section.items=ShoppingCore.removeMealSources(before,mealId);
    for(const item of before){
      if(!section.items.some(remaining=>remaining.name===item.name))doneSet().delete(itemKey(section.id,item.name))
    }
  }
  saveStore();updateHeader();renderFullList();
  mealStatus.textContent=`Removed ${meal.name}; items still needed by other meals or manual adds remain.`
}
const recipeProviders={
  theMealDb:{
    name:"TheMealDB",
    enabled:true,
    async search(query,signal){
      const response=await fetch(`https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(query)}`,{signal,headers:{Accept:"application/json"}});
      if(!response.ok)throw new Error(`TheMealDB returned HTTP ${response.status}`);
      const data=await response.json();
      return(Array.isArray(data.meals)?data.meals:[]).map(normalizeMealDbMeal).filter(Boolean)
    }
  },
  edamam:{
    name:"Edamam",
    enabled:false,
    async search(){return[]}
  },
  spoonacular:{
    name:"Spoonacular",
    enabled:false,
    async search(){return[]}
  }
};
function configureOptionalProviders(){
  const config=window.SHOP_GUIDE_PROVIDERS&&typeof window.SHOP_GUIDE_PROVIDERS==="object"?window.SHOP_GUIDE_PROVIDERS:{};
  if(config.edamam?.proxyUrl){
    recipeProviders.edamam.enabled=true;
    recipeProviders.edamam.search=async function(query,signal){
      const url=new URL(config.edamam.proxyUrl);url.searchParams.set("q",query);
      const response=await fetch(url,{signal,headers:{Accept:"application/json"}});if(!response.ok)throw new Error(`Edamam returned HTTP ${response.status}`);
      const data=await response.json();
      return(Array.isArray(data.hits)?data.hits:[]).map(hit=>{const recipe=hit.recipe||{};return{id:String(recipe.uri||recipe.url||recipe.label),name:String(recipe.label||"Recipe"),thumbnail:String(recipe.image||""),emoji:"🍽️",ingredients:(recipe.ingredients||[]).map(item=>{const parsed=ShoppingCore.parseIngredient(String(item.text||item.food||""));return{name:parsed.name,qty:parsed.qty,unit:parsed.unit}}),servings:4,cuisine:String((recipe.cuisineType||[])[0]||""),method:String((recipe.dishType||[])[0]||""),attribution:{provider:"Edamam",url:String(recipe.url||recipe.uri||""),license:"Edamam API"}}}).filter(recipe=>recipe.name&&recipe.ingredients.length)
    }
  }
  if(config.spoonacular?.proxyUrl){
    recipeProviders.spoonacular.enabled=true;
    recipeProviders.spoonacular.search=async function(query,signal){
      const url=new URL(config.spoonacular.proxyUrl);url.searchParams.set("query",query);url.searchParams.set("number","20");
      const response=await fetch(url,{signal,headers:{Accept:"application/json"}});if(!response.ok)throw new Error(`Spoonacular returned HTTP ${response.status}`);
      const data=await response.json();
      return(Array.isArray(data.results)?data.results:[]).map(recipe=>({id:String(recipe.id),name:String(recipe.title||"Recipe"),thumbnail:String(recipe.image||""),emoji:"🍽️",ingredients:(recipe.nutrition?.ingredients||[]).map(item=>({name:item.name,qty:Number(item.amount)||1,unit:String(item.unit||"each")})),servings:Number(recipe.servings)||4,cuisine:String((recipe.cuisines||[])[0]||""),method:String(recipe.dishTypes?.[0]||""),attribution:{provider:"Spoonacular",url:String(recipe.sourceUrl||recipe.url||""),license:"Spoonacular API"}})).filter(recipe=>recipe.name)
    }
  }
}
configureOptionalProviders();
async function searchRecipeProviders(query,signal){
  const jobs=Object.values(recipeProviders).filter(provider=>provider.enabled).map(async provider=>{
    try{return{provider:provider.name,items:await provider.search(query,signal)}}
    catch(error){console.warn(`${provider.name} unavailable`,error);return{provider:provider.name,items:[]}}
  });
  const results=await Promise.allSettled(jobs);
  return results.flatMap(result=>result.status==="fulfilled"?result.value.items:[])
}
async function searchMeals(){
  const query=mealSearch.value.trim(),normalized=query.toLowerCase(),sequence=++mealSearchSequence;
  if(mealSearchAbort)mealSearchAbort.abort();
  if(query.length<2){
    const saved=cachedMealSuggestions();
    renderMealResults(saved);
    mealStatus.textContent=query?"Enter at least 2 characters to search.":saved.length
      ?"Saved TheMealDB recipes · sorted by ingredient count."
      :"Search TheMealDB for real recipes. Saved results are available offline.";
    mealRetry.hidden=true;return
  }
  const cached=readQueryCache(MEAL_CACHE_KEY,normalized);
  if(cached){
    renderMealResults(cached.items);
    mealStatus.textContent="Showing saved recipes while checking for updates…"
  }else{
    mealResults.replaceChildren();
    mealStatus.textContent="Searching TheMealDB…"
  }
  mealRetry.hidden=true;
  const controller=new AbortController();mealSearchAbort=controller;
  const timeout=setTimeout(()=>controller.abort(),10000);
  try{
    const providerMeals=await searchRecipeProviders(query,controller.signal);
    if(sequence!==mealSearchSequence)return;
    const deduplicated=ShoppingCore.deduplicateRecipes(providerMeals);
    const ranked=ShoppingCore.rankRecipes(deduplicated,store.preferences,store.dietaryRequirements);
    const queryWords=normalized.split(/\s+/).filter(Boolean);
    const meals=ranked.sort((a,b)=>{
      const aText=`${a.name} ${a.cuisine||""}`.toLowerCase(),bText=`${b.name} ${b.cuisine||""}`.toLowerCase();
      const aHits=queryWords.filter(word=>aText.includes(word)).length,bHits=queryWords.filter(word=>bText.includes(word)).length;
      return bHits-aHits||(b.rankScore||0)-(a.rankScore||0)||String(a.name).localeCompare(String(b.name))
    }).slice(0,20);
    const saved=writeQueryCache(MEAL_CACHE_KEY,normalized,meals);
    renderMealResults(meals);
    mealStatus.textContent=meals.length?`${meals.length} recipes from TheMealDB${saved?" · cached for offline use":" · could not save offline cache"}`:"No recipes found. Try a different search.";
  }catch(error){
    if(sequence!==mealSearchSequence)return;
    console.warn("Meal search failed",error);
    const fallback=cached?.items||[];
    renderMealResults(fallback);
    mealStatus.textContent=cached
      ?`Offline or unavailable · showing saved recipes from ${new Date(cached.savedAt).toLocaleDateString()}.`
      :"TheMealDB unavailable · no saved recipes for this search. Retry when online.";
    mealRetry.hidden=false
  }finally{clearTimeout(timeout)}
}
function scheduleMealSearch(){
  clearTimeout(mealSearchTimer);mealSearchSequence++;
  if(mealSearchAbort)mealSearchAbort.abort();
  mealSearchTimer=setTimeout(searchMeals,350)
}
mealSearch.addEventListener("input",scheduleMealSearch);
mealRetry.addEventListener("click",searchMeals);
function productAisleId(product){return product.manual&&AISLE_TEMPLATE.some(aisle=>aisle.id===product.aisleId)?product.aisleId:ShoppingCore.assignAisle(product.product_name||product.product_name_en,product.categories_tags)}
function aisleTitle(id){return activeList().sections.find(section=>section.id===id)?.title||"Other"}
function clearProductResults(message){
  productResults.replaceChildren();
  productStatus.textContent=message;productRetry.hidden=true
}
function productStoreMatches(product){
  const allowed=RETAILERS[selectedSupermarket].tags;
  return (Array.isArray(product.stores_tags)?product.stores_tags:[]).some(tag=>{
    const normalized=String(tag).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
    return allowed.some(value=>normalized===value||normalized.startsWith(value+"-"))
  })
}
function renderProductResults(products,query){
  productResults.replaceChildren();
  const matches=ProductCatalog.rank(products,query,productStoreMatches).slice(0,60);
  for(const product of matches){
    const name=String(product.product_name||product.product_name_en).trim();
    const aisleId=productAisleId(product),aisle=aisleTitle(aisleId);
    const card=document.createElement("article");card.className="catalog-result";
    const imageURL=String(product.image_front_small_url||"");
    if(imageURL.startsWith("https://")){
      const image=document.createElement("img");image.src=imageURL;image.alt="";image.loading="lazy";
      image.onerror=()=>{const placeholder=document.createElement("div");placeholder.className="catalog-image-placeholder";placeholder.textContent="🛒";image.replaceWith(placeholder)};
      card.append(image)
    }else{
      const placeholder=document.createElement("div");placeholder.className="catalog-image-placeholder";placeholder.textContent="🛒";card.append(placeholder)
    }
    const copy=document.createElement("div");copy.className="catalog-result-copy";
    const productName=document.createElement("div");productName.className="catalog-result-name";productName.textContent=name;copy.append(productName);
    const details=[aisle,product.brands,product.quantity,product.manual?"Saved by you":product.offlineExample?"Offline example":productStoreMatches(product)?`Tagged ${RETAILERS[selectedSupermarket].name}`:"Store not verified"].filter(Boolean).join(" · ");
    if(details){const meta=document.createElement("div");meta.className="catalog-result-meta";meta.textContent=details;copy.append(meta)}
    const add=document.createElement("button");add.type="button";add.className="add-btn";add.textContent="Add";
    add.setAttribute("aria-label",`Add ${name} to ${aisle}`);
    add.addEventListener("click",()=>addProductToList(product,name));
    card.append(copy,add);productResults.append(card)
  }
  return matches.length
}
async function searchProducts(){
  const query=productSearch.value.trim(),sequence=++productSearchSequence;
  if(productSearchAbort)productSearchAbort.abort();
  if(query.length<2){
    clearProductResults(query?"Enter at least 2 characters to search.":"Search products by name or brand.");
    return
  }
  productResults.replaceChildren();
  productRetry.hidden=true;
  const controller=new AbortController();productSearchAbort=controller;
  productStatus.textContent="Searching saved products and Open Food Facts…";
  let local=[],databaseError=false;
  try{
    local=await ProductCatalog.readAll()
  }catch(error){
    console.warn("Product database could not be read",error);databaseError=true
  }
  try{
    const legacy=localStorage.getItem("shoppinghelper-product-search-v1");
    if(legacy){
      const entries=JSON.parse(legacy);
      const products=Object.values(entries).flatMap(entry=>Array.isArray(entry?.items)?entry.items:[]);
      await ProductCatalog.save(products);
      local.push(...products);
      localStorage.removeItem("shoppinghelper-product-search-v1")
    }
  }catch(error){console.warn("Previous product cache could not be imported",error);databaseError=true}
  if(sequence!==productSearchSequence)return;
  let count=renderProductResults([...local,...OFFLINE_PRODUCTS],query);
  if(count)productStatus.textContent=`Showing ${count} saved or example matches while searching online…`;
  const timeout=setTimeout(()=>controller.abort(),15000);
  async function fetchProducts(terms){
    const params=new URLSearchParams({
      search_terms:terms,search_simple:"1",action:"process",json:"1",
      page_size:"100",fields:"code,product_name,product_name_en,brands,quantity,image_front_small_url,stores_tags,categories_tags"
    });
    const response=await fetch(`https://world.openfoodfacts.org/cgi/search.pl?${params}`,{signal:controller.signal,headers:{Accept:"application/json"}});
    if(!response.ok)throw new Error(`Product catalog returned HTTP ${response.status}`);
    const data=await response.json();
    if(!Array.isArray(data.products))throw new Error("Product catalog returned an unexpected response");
    return data.products
  }
  try{
    const normalized=ProductCatalog.normalize(query),remote=await fetchProducts(normalized);
    if(sequence!==productSearchSequence)return;
    const tokens=normalized.split(" ").filter(token=>token.length>=4).sort((a,b)=>b.length-a.length);
    const broader=tokens[0]&&tokens[0]!==normalized?(tokens[0].length>4?tokens[0].slice(0,-1):tokens[0]):normalized.length>=7&&!normalized.includes(" ")?normalized.slice(0,4):"";
    if(ProductCatalog.rank(remote,query).length<5&&broader){
      try{remote.push(...await fetchProducts(broader))}
      catch(error){console.warn("Broader product search failed",error)}
    }
    if(sequence!==productSearchSequence)return;
    try{await ProductCatalog.save(remote)}catch(error){console.warn("Product database could not be updated",error);databaseError=true}
    if(sequence!==productSearchSequence)return;
    count=renderProductResults([...remote,...local,...OFFLINE_PRODUCTS],query);
    productStatus.textContent=(count?`${count} matching products. Store availability is not verified.`:"No matches found. Try another spelling or add the product manually.")+(databaseError?" Product database unavailable; results may not be saved.":"")
  }catch(error){
    if(sequence!==productSearchSequence)return;
    console.warn("Product search failed",error);
    productStatus.textContent=(count?`${count} saved or example matches; Open Food Facts is unavailable.`:"Open Food Facts unavailable and no saved matches. Retry or add a product manually.")+(databaseError?" Product database unavailable.":"");
    productRetry.hidden=false
  }finally{clearTimeout(timeout)}
}
function scheduleProductSearch(){
  clearTimeout(productSearchTimer);productSearchSequence++;
  if(productSearchAbort)productSearchAbort.abort();
  productRetry.hidden=true;
  const sequence=productSearchSequence,query=productSearch.value.trim();
  if(query.length<2){clearProductResults(query?"Enter at least 2 characters to search.":"Search products by name or brand.");return}
  productSearchTimer=setTimeout(async()=>{
    try{
      const local=await ProductCatalog.readAll();
      if(sequence!==productSearchSequence)return;
      const count=renderProductResults([...local,...OFFLINE_PRODUCTS],query);
      productStatus.textContent=count?`${count} saved or example matches. Select Search online for more.`:"No saved matches. Select Search online or add a product manually."
    }catch(error){
      if(sequence!==productSearchSequence)return;
      console.warn("Product database could not be read",error);
      renderProductResults(OFFLINE_PRODUCTS,query);
      productStatus.textContent="Saved products are unavailable. Search online or check device storage."
    }
  },200)
}
function addProductToList(product,name){
  const sec=sections().find(section=>section.id===productAisleId(product));if(!sec)return false;
  if(sec.items.some(item=>item.name.trim().toLowerCase()===name.toLowerCase())){
    productStatus.textContent=`“${name}” is already in ${sec.title}.`;return false
  }
  const qty=Math.max(1,Math.min(99,parseInt(productQty.value,10)||1));
  sec.items.push({name,qty,productCode:String(product.code||""),sourceSupermarket:selectedSupermarket});
  if(!saveStore()){sec.items.pop();productStatus.textContent="Could not save the shopping list. Check device storage and try again.";return false}
  updateHeader();renderFullList();
  productStatus.textContent=`Added “${name}” ×${qty} to ${sec.title}.`;
  setGuide(random(LINES.add)+` “${name}”${qty>1?" ×"+qty:""}.`,{face:"🧭"});
  return true
}
$("#manualProductForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const input=$("#manualProductName"),status=$("#manualProductStatus"),button=event.currentTarget.querySelector("button");
  button.disabled=true;
  try{
    const product=ProductCatalog.manualProduct(input.value,$("#manualProductAisle").value);
    await ProductCatalog.save([product]);
    const added=addProductToList(product,product.product_name);
    status.textContent=added?`Saved “${product.product_name}” on this device and added it to the list.`:`Saved “${product.product_name}” on this device. ${productStatus.textContent}`;
    input.value="";
    if(productSearch.value.trim())scheduleProductSearch()
  }catch(error){console.warn("Manual product could not be saved",error);status.textContent=`Could not save product: ${error.message||"product database unavailable"}`}
  finally{button.disabled=false}
});
supermarketSelect.addEventListener("change",()=>{
  const next=supermarketSelect.value,previous=selectedSupermarket;
  if(next===previous)return;
  const warning=`Changing from ${RETAILERS[previous].name} to ${RETAILERS[next].name} only changes future product searches. Existing list items will stay as they are and may not be sold or available at ${RETAILERS[next].name}; they won’t be automatically replaced. Continue?`;
  if(!confirm(warning)){supermarketSelect.value=previous;return}
  selectedSupermarket=next;localStorage.setItem("tesco-supermarket",selectedSupermarket);
  clearTimeout(productSearchTimer);productSearchSequence++;if(productSearchAbort)productSearchAbort.abort();
  clearProductResults(`Supermarket changed to ${RETAILERS[next].name}. Search for products to add.`);
  if(productSearch.value.trim())scheduleProductSearch()
});
productSearch.addEventListener("input",scheduleProductSearch);
$("#productOnlineSearch").addEventListener("click",()=>{clearTimeout(productSearchTimer);searchProducts()});
productSearch.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();clearTimeout(productSearchTimer);searchProducts()}});
productRetry.addEventListener("click",searchProducts);
function renderListsManager(){
  listsContainer.innerHTML="";
  for(const list of store.lists){
    const row=document.createElement("div");row.className="list-item"+(list.id===store.activeId?" active":"");
    const info=document.createElement("div");info.style.flex="1";
    const name=document.createElement("div");name.className="name";name.textContent=list.name+(list.id===store.activeId?" · current":"");
    const meta=document.createElement("div");meta.className="meta";
    const total=list.sections.reduce((n,s)=>n+s.items.length,0),doneN=(list.done||[]).length;
    meta.textContent=total?`${doneN} / ${total} ticked`:"Empty";info.append(name,meta);row.append(info);
    if(list.id!==store.activeId){const open=document.createElement("button");open.type="button";open.className="list-btn";open.textContent="Open";open.addEventListener("click",()=>switchList(list.id));row.append(open)}
    if(store.lists.length>1){const del=document.createElement("button");del.type="button";del.className="list-btn danger";del.textContent="Delete";
      del.addEventListener("click",()=>{if(!confirm(`Delete “${list.name}”?`))return;store.lists=store.lists.filter(l=>l.id!==list.id);if(store.activeId===list.id)store.activeId=store.lists[0].id;saveStore();aisleIndex=-1;renderListsManager();updateHeader();refreshCurrent()});row.append(del)}
    listsContainer.append(row)
  }
}
function switchList(id){clearScan();store.activeId=id;saveStore();aisleIndex=-1;setGuide(random(LINES.switch)+` “${activeList().name}”.`,{face:"🧭"});renderListsManager();updateHeader();refreshCurrent();showTour()}
function tryNext(){
  const secs=sections();
  if(aisleIndex<0){aisleIndex=0;const line=random(LINES.start);setGuide(line,{face:"🧭"});speak(line);refreshCurrent();return}
  if(aisleIndex>=secs.length)return;
  const sec=secs[aisleIndex],left=remainingIn(sec);
  if(left.length){const names=left.map(i=>i.qty>1?`${i.name} ×${i.qty}`:i.name).join(", ");const msg=random(LINES.forget)(names);setGuide(msg,{angry:true,face:"⚠️"});speak(msg);guideEl.classList.remove("angry");void guideEl.offsetWidth;guideEl.classList.add("angry");return}
  aisleIndex++;if(aisleIndex<secs.length){const line=random(LINES.complete);setGuide(line,{face:"🧭"});speak(line)}refreshCurrent()
}
function goPrev(){if(aisleIndex>0){aisleIndex--;setGuide("Back one aisle.",{face:"🧭"});refreshCurrent()}}
btnNext.addEventListener("click",tryNext);btnPrev.addEventListener("click",goPrev);
function showView(which){viewTour.hidden=which!=="tour";viewList.hidden=which!=="list";viewLists.hidden=which!=="lists";$("#btnTour").classList.toggle("active",which==="tour");$("#btnList").classList.toggle("active",which==="list");$("#btnLists").classList.toggle("active",which==="lists");if(which==="tour")refreshCurrent();if(which==="list")renderFullList();if(which==="lists")renderListsManager()}
function showTour(){showView("tour")}function showList(){showView("list")}function showLists(){showView("lists")}
$("#btnTour").addEventListener("click",showTour);$("#btnList").addEventListener("click",showList);$("#btnLists").addEventListener("click",showLists);
function placePipDefault(){
 const pad=12,panelHeight=$("#scanPanel").hidden?0:$("#scanPanel").offsetHeight;
 pip.style.left=Math.max(pad,window.innerWidth-pip.offsetWidth-pad)+"px";
 pip.style.top=Math.max(pad,window.innerHeight-pip.offsetHeight-panelHeight-pad*2)+"px"
}
function stopCamera(){
 clearScan();$("#scanPanel").hidden=true;
 if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null}
 pip.classList.remove("active","scanning","hit","miss");$("#btnCam").classList.remove("active");
 $("#btnCam").innerHTML='<span aria-hidden="true">◉</span> Start camera';camVideo.srcObject=null
}
async function toggleCamera(){
  if(cameraStream){stopCamera();  setGuide("Camera off.",{face:"🧭"});return}
  if(location.protocol==="file:"){hostTip.hidden=false;setGuide("Camera needs a hosted page (see tip above).",{angry:true,face:"⚠️"});return}
  hostTip.hidden=true;
  try{
    cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:1600}},audio:false});
    camVideo.srcObject=cameraStream;$("#scanPanel").hidden=true;pip.classList.add("active","scanning");$("#btnCam").classList.add("active");$("#btnCam").innerHTML='<span aria-hidden="true">◉</span> Camera on';
    camVideo.play().catch(error=>console.warn("Camera preview could not start",error));
    detectLoop();
    requestAnimationFrame(()=>{if(!pip.style.left)placePipDefault()});
    const line="Live scan on. Hold a product name or package in the camera frame.";setGuide(line,{face:"📷"});speak(line)
  }catch(err){hostTip.hidden=false;setGuide("Couldn’t open the camera. Allow permission or host over HTTPS.",{angry:true,face:"⚠️"});console.warn(err)}
}
$("#btnCam").addEventListener("click",toggleCamera);$("#pipClose").addEventListener("click",e=>{e.stopPropagation();stopCamera()});
(function(){let dragging=false,sx,sy,ol,ot;pip.addEventListener("pointerdown",e=>{if(e.target.closest(".pip-close")||e.target.closest(".pip-resize"))return;pip.setPointerCapture(e.pointerId);dragging=true;sx=e.clientX;sy=e.clientY;const r=pip.getBoundingClientRect();ol=r.left;ot=r.top});pip.addEventListener("pointermove",e=>{if(!dragging)return;let nl=ol+(e.clientX-sx),nt=ot+(e.clientY-sy);nl=Math.max(0,Math.min(window.innerWidth-pip.offsetWidth,nl));nt=Math.max(0,Math.min(window.innerHeight-pip.offsetHeight,nt));pip.dataset.dragged="true";pip.style.left=nl+"px";pip.style.top=nt+"px"});pip.addEventListener("pointerup",()=>dragging=false);pip.addEventListener("pointercancel",()=>dragging=false)})();
(function(){const handle=$("#pipResize");let resizing=false,sx,sw;handle.addEventListener("pointerdown",e=>{e.stopPropagation();resizing=true;handle.setPointerCapture(e.pointerId);sx=e.clientX;sw=pip.offsetWidth});handle.addEventListener("pointermove",e=>{if(!resizing)return;let nw=Math.max(110,Math.min(280,sw+(e.clientX-sx))),nh=nw*(4/3);if(nh>window.innerHeight*.55){nh=window.innerHeight*.55;nw=nh*(3/4)}pip.style.width=nw+"px";pip.style.height=nh+"px"});handle.addEventListener("pointerup",()=>resizing=false);handle.addEventListener("pointercancel",()=>resizing=false)})();
$("#btnNewList").addEventListener("click",()=>{
  const name=$("#newListName").value.trim()||"New list",id="list-"+Date.now();
  store.lists.push({id,name,storeId:selectedSupermarket,meals:[],sections:emptySections(),done:[]});store.activeId=id;saveStore();$("#newListName").value="";aisleIndex=-1;
  setGuide(`Created “${name}”. Add items on the List tab.`,{face:"🧭"});renderListsManager();updateHeader();showList()
});
$("#newListName").addEventListener("keydown",e=>{if(e.key==="Enter")$("#btnNewList").click()});
function savePreferences(){saveStore();renderMealResults(cachedMealSuggestions())}
function renderPreferenceCategories(query=""){
  const container=$("#preferenceCategories");container.replaceChildren();
  const needle=String(query||"").trim().toLowerCase();
  for(const [parent,groups] of Object.entries(ShoppingCore.PREFERENCE_CATALOG)){
    for(const [child,ingredients] of Object.entries(groups)){
      const visible=ingredients.filter(name=>!needle||`${parent} ${child} ${name}`.toLowerCase().includes(needle));
      if(!visible.length)continue;
      const category=document.createElement("details");category.className="preference-category";category.open=Boolean(needle);
      const summary=document.createElement("summary");summary.textContent=parent+(child!==parent?` · ${child}`:"");category.append(summary);
      for(const name of visible){
        const id=ShoppingCore.canonicalIngredientId(name);
        const row=document.createElement("div");row.className="preference-ingredient";
        const label=document.createElement("label");label.textContent=name;row.append(label);
        for(const level of ["LOVE","LIKE","NEUTRAL","DISLIKE","EXCLUDE"]){
          const button=document.createElement("button");button.type="button";button.textContent=level[0]+level.slice(1).toLowerCase();
          const preferenceMap=parent==="Cuisines"?store.preferences.cuisines:parent==="Cooking methods"?store.preferences.methods:store.preferences.ingredients;
          button.classList.toggle("active",(preferenceMap[id]||"NEUTRAL")===level);
          button.setAttribute("aria-label",`${name}: ${level}`);
          button.addEventListener("click",()=>{
            if(level==="NEUTRAL")delete preferenceMap[id];else preferenceMap[id]=level;
            savePreferences();renderPreferenceCategories(query)
          });
          row.append(button)
        }
        category.append(row)
      }
      container.append(category)
    }
  }
  if(!container.children.length){const empty=document.createElement("p");empty.className="catalog-note";empty.textContent="No matching preferences.";container.append(empty)}
}
function renderDietaryRequirements(){
  const container=$("#dietaryRequirements");container.replaceChildren();
  for(const [id,rule] of Object.entries(ShoppingCore.DIETARY_REQUIREMENTS)){
    const label=document.createElement("label");
    const input=document.createElement("input");input.type="checkbox";
    input.checked=store.dietaryRequirements.includes(id);
    input.addEventListener("change",()=>{
      store.dietaryRequirements=store.dietaryRequirements.filter(value=>value!==id);
      if(input.checked)store.dietaryRequirements.push(id);
      saveStore();
    });
    label.append(input,document.createTextNode(rule.label));container.append(label)
  }
}
$("#preferenceSearch").addEventListener("input",event=>renderPreferenceCategories(event.target.value));
renderPreferenceCategories();renderDietaryRequirements();

function photoLinesToEntries(text){
  const noise=/^(?:shopping list|items?|qty|quantity|grocery|groceries|tesco|basket|total|subtotal|grand total)\b.*$/i;
  const entries=[];
  for(const rawLine of String(text||"").split(/\r?\n/)){
    let line=rawLine.replace(/^\s*(?:[-*•▪◦]+\s*|\d+[.)]\s*|[A-Za-z][.)]\s*)/, "").replace(/^[\[\](){}\s]+|[\[\](){}\s]+$/g,"").trim();
    if(!line||noise.test(line)||/^\d+(?:[.]\d+)?\s*(?:£|\$|€)/.test(line)||line.length>80)continue;
    line=line.replace(/\b(?:add|buy|need|get)\b\s*/i,"").replace(/\s{2,}/g," ").trim();
    if(!line)continue;
    const startsWithBrandNumber=/^\d+[a-z]/i.test(line)&&!/^\d+(?:kg|g|ml|l)\b/i.test(line);
    const parsed=startsWithBrandNumber?{name:line,qty:1,unit:"each"}:ShoppingCore.parseIngredient(line);
    const countedMatch=line.match(/^\s*(\d+(?:[./]\d+)?)\s*(?:x|×)\s*(.+)$/i);
    const quantityMatch=countedMatch||startsWithBrandNumber?null:line.match(/^\s*(\d+(?:[./]\d+)?)\s*(kg|g|ml|loaf|loaves|litres?|liters?|l|tsp|tbsp|pack|packs|bunch|bunches|tin|tins|can|cans|item|items)?\s*(.+)$/i);
    let qty=parsed.qty,unit=parsed.unit,name=parsed.name;
    if(countedMatch&&countedMatch[2]){
      qty=countedMatch[1].includes("/")?(()=>{const [n,d]=countedMatch[1].split("/");return Number(n)/Number(d)})():Number(countedMatch[1]);
      unit="each";name=countedMatch[2].trim()
    }else if(quantityMatch&&quantityMatch[3]){
      qty=ShoppingCore.normalizeUnit(quantityMatch[2]||"each").factor*(quantityMatch[1].includes("/")?(()=>{const [n,d]=quantityMatch[1].split("/");return Number(n)/Number(d)})():Number(quantityMatch[1]));
      unit=ShoppingCore.normalizeUnit(quantityMatch[2]||"each").unit;
      name=quantityMatch[3].trim()
    }
    if(name)entries.push({name,qty:qty||1,unit:unit||"each"})
  }
  const seen=new Map();
  for(const entry of entries){
    const key=ShoppingCore.normalizeName(entry.name)+"::"+ShoppingCore.normalizeUnit(entry.unit).dimension;
    if(seen.has(key)){const existing=seen.get(key);existing.qty+=entry.qty}
    else seen.set(key,{...entry})
  }
  return[...seen.values()]
}
window.photoLinesToEntries=photoLinesToEntries;
let photoWorker=null,photoCancelVersion=0;
let photoCatalog=OFFLINE_PRODUCTS;
function photoProductName(product){
  const name=String(product.product_name||product.product_name_en||"").trim(),quantity=String(product.quantity||"").trim();
  return quantity&&!ProductCatalog.normalize(name).includes(ProductCatalog.normalize(quantity))?`${name} ${quantity}`:name
}
function renderPhotoSuggestions(){
  const container=$("#photoSuggestions"),text=$("#photoText"),lines=text.value.split(/\r?\n/);
  container.replaceChildren();
  for(const [index,line] of lines.entries()){
    const entry=photoLinesToEntries(line)[0];if(!entry)continue;
    if(photoCatalog.some(product=>[product.product_name,product.product_name_en,photoProductName(product)].some(name=>name&&ProductCatalog.normalize(name)===ProductCatalog.normalize(entry.name))))continue;
    const section=document.createElement("section");section.className="photo-suggestion";
    const label=document.createElement("label");label.textContent=`Possible matches for “${entry.name}”`;
    const search=document.createElement("input");search.type="search";search.value=entry.name;
    search.setAttribute("aria-label",`Search saved products for ${entry.name}`);
    const choices=document.createElement("div");
    function renderChoices(){
      choices.replaceChildren();
      const candidates=ProductCatalog.rank(photoCatalog,search.value,productStoreMatches).slice(0,5);
      if(!candidates.length){choices.textContent="No close saved matches. Search by another spelling or edit the line above.";return}
      for(const product of candidates){
        const name=photoProductName(product);
        const button=document.createElement("button");button.type="button";button.className="list-btn";button.textContent=[name,product.brands,product.offlineExample?"Example":""].filter(Boolean).join(" · ");
        button.addEventListener("click",()=>{
          const current=text.value.split(/\r?\n/),position=current[index]?.toLowerCase().lastIndexOf(entry.name.toLowerCase())??-1;
          if(position>=0)current[index]=current[index].slice(0,position)+name+current[index].slice(position+entry.name.length);
          else current[index]=`${entry.qty===1&&entry.unit==="each"?"":`${entry.qty} ${entry.unit==="each"?"":entry.unit+" "}`}${name}`;
          text.value=current.join("\n");renderPhotoSuggestions()
        });
        choices.append(button)
      }
    }
    search.addEventListener("input",renderChoices);label.append(search);section.append(label,choices);container.append(section);renderChoices()
  }
}
$("#photoText").addEventListener("input",renderPhotoSuggestions);
function stopPhotoWorker(){
  const worker=photoWorker;photoWorker=null;
  if(worker)worker.terminate().catch(error=>console.warn("Photo reader could not be stopped",error))
}
$("#btnPhotoList").addEventListener("click",()=>$("#photoInput").click());
$("#photoCancel").addEventListener("click",()=>{
  photoCancelVersion++;
  stopPhotoWorker();
  $("#photoDialog").hidden=true;$("#photoInput").value="";
});
$("#photoInput").addEventListener("change",async event=>{
  const file=event.target.files?.[0];if(!file)return;
  photoCancelVersion++;const version=photoCancelVersion;
  const dialog=$("#photoDialog"),progress=$("#photoProgress"),text=$("#photoText"),create=$("#photoCreate");
  dialog.hidden=false;text.value="";$("#photoSuggestions").replaceChildren();text.disabled=true;create.disabled=true;progress.textContent="Preparing photo…";
  let worker=null,workerAssigned=false;
  try{
    let lines="";
    if($("#photoMode").value==="handwritten"){
      lines=await PhotoOCR.recognize(file,{
        cancelled:()=>version!==photoCancelVersion,
        progress:message=>{if(version===photoCancelVersion)progress.textContent=message}
      })
    }else{
      await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js");
      if(version!==photoCancelVersion)return;
      worker=await Tesseract.createWorker("eng",1,{logger:event=>{
        if(version===photoCancelVersion&&event.status==="recognizing text")progress.textContent=`Recognising text… ${Math.round((event.progress||0)*100)}%`
      }});
      if(version!==photoCancelVersion)return;
      photoWorker=worker;workerAssigned=true;
      await worker.setParameters({tessedit_pageseg_mode:"4"});
      const result=await worker.recognize(file);
      lines=String(result.data?.text||"").trim()
    }
    if(version!==photoCancelVersion)return;
    text.value=lines||"";
    progress.textContent=text.value?"Review and edit one item per line.":"No text found. Cancel or edit the text.";
    try{photoCatalog=[...await ProductCatalog.readAll(),...OFFLINE_PRODUCTS]}
    catch(error){if(version!==photoCancelVersion)return;console.warn("Saved products unavailable for photo suggestions",error);photoCatalog=OFFLINE_PRODUCTS;progress.textContent+=" Saved product suggestions are unavailable."}
    if(version===photoCancelVersion)renderPhotoSuggestions()
  }catch(error){
    if(version!==photoCancelVersion)return;
    console.warn("Photo OCR failed",error);
    progress.textContent=`Photo could not be read: ${error.message||"reader unavailable"}. Check your connection or enter items below.`;
  }finally{
    if(worker&&photoWorker===worker)stopPhotoWorker();
    else if(worker&&!workerAssigned)worker.terminate().catch(error=>console.warn("Photo reader could not be stopped",error));
    if(version===photoCancelVersion){text.disabled=false;create.disabled=false}
  }
});
$("#photoCreate").addEventListener("click",()=>{
  const entries=photoLinesToEntries($("#photoText").value);
  if(!entries.length){$("#photoProgress").textContent="Add at least one item before creating the list.";return}
  const previousId=store.activeId,name=$("#newListName").value.trim()||"Photo list";
  const id=`photo-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
  const list={id,name,storeId:selectedSupermarket,meals:[],sections:emptySections(),done:[]};
  store.lists.push(list);store.activeId=id;
  const additions=entries.map((entry,index)=>({...entry,aisleId:ShoppingCore.assignAisle(entry.name),source:{id:`photo:${Date.now()}:${index}`,type:"photo",label:"Photo import",qty:entry.qty,unit:entry.unit}}));
  mergeIntoList(list,additions);
  if(!saveStore()){
    store.lists.pop();store.activeId=previousId;
    $("#photoProgress").textContent="Could not save the list. Check device storage and try again.";return
  }
  $("#newListName").value="";aisleIndex=-1;renderListsManager();updateHeader();showList();
  photoCancelVersion++;
  stopPhotoWorker();
  $("#photoDialog").hidden=true;$("#photoInput").value="";
});
let armed=0;
$("#reset").addEventListener("click",()=>{
  if(!armed){$("#reset").textContent="Tap again to confirm";armed=setTimeout(()=>{armed=0;$("#reset").textContent="Untick everything"},2800);return}
  clearTimeout(armed);armed=0;$("#reset").textContent="Untick everything";doneSet().clear();persistDone();updateHeader();renderFullList();refreshCurrent();setGuide("Ticks cleared.",{face:"🧭"})
});


const scanStatus=$('#scanStatus'),scanMatches=$('#scanMatches'),scanPanel=$('#scanPanel');
const scanCaption=$('#scanCaption'),scanConfidence=$('#scanConfidence');
let scanVersion=0,libsP=null,cocoModel=null,ocrW=null,lastSig='',textCandidates=[],visualCandidates=[];
const candidateMemory=new Map();
const COCO_MAP={
 carrot:['carrots'],
 broccoli:['tenderstem broccoli'],
 'hot dog':['sausages','pigs in blankets'],
 cake:['cheesecake','strawberry gateau','black forest gateau'],
 bottle:['pineapple juice (cartons)','spiced rum','washing up liquid','honey','mustard']
};
const labelAliases={
 'ham or beef':['unsmoked gammon','gammon','roast beef','beef joint'],
 'stuffing, big':['stuffing'],
 sprouts:['brussels sprouts'],
 'pineapple juice (cartons)':['pineapple juice'],
 'tin foil':['aluminium foil','kitchen foil','foil'],
 'roasters (goose fat)':['goose fat','roast potatoes'],
 'yorkshire puds':['yorkshire pudding','yorkshire puddings'],
 'chicken gravy':['chicken gravy'],
 'beef gravy':['beef gravy'],
 'spiced rum':['spiced rum','spiced'],
 'quality street':['quality st','qualitystreet','quality street chocolates','quality street sweets'],
 celebrations:['mars celebrations','celebrations chocolates']
};
function norm(t){return ' '+t.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' '}
function editDistance(a,b){
 const row=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){
  let diagonal=row[0];row[0]=i;
  for(let j=1;j<=b.length;j++){
   const above=row[j];
   row[j]=Math.min(row[j]+1,row[j-1]+1,diagonal+(a[i-1]===b[j-1]?0:1));
   diagonal=above
  }
 }
 return row[b.length]
}
function phraseConfidence(text,candidate){
 const source=norm(text),target=norm(candidate),plain=target.trim();
 if(plain.length<4)return 0;
 if(source.includes(target))return .98;
 const words=plain.split(/\s+/),tokens=source.trim().split(/\s+/);
 if(!words.length||!tokens.length)return 0;
 for(let start=0;start<tokens.length;start++){
  for(const size of [words.length]){
   const sample=tokens.slice(start,start+size);
   if(sample.length!==size)continue;
   const compared=sample.slice(0,words.length);
   let edits=0,valid=true;
   for(let i=0;i<words.length;i++){
    const distance=editDistance(words[i],compared[i]);
    if(distance>(words[i].length>=6?1:0)){valid=false;break}
    edits+=distance
   }
   if(valid&&(!edits||words.length>1||plain.length>=7))return edits?Math.max(.76,.88-edits/plain.length*.35):.92
  }
 }
 return 0
}
function setBadge(state,text){
 scanCaption.textContent=text;
 scanConfidence.textContent=state==='hit'?'MATCH':state==='err'?'CHECK':state==='idle'?'OFF':'LIVE';
 scanStatus.textContent=state==='hit'?'Possible items are ready below':state==='err'?text:state==='load'?'Loading recognition…':state==='idle'?'Camera off':'Matching your list';
 pip.classList.toggle('hit',state==='hit');pip.classList.toggle('miss',state==='miss');
 pip.classList.toggle('scanning',Boolean(cameraStream))
}
function clearScan(){
 scanVersion++;lastSig='';textCandidates=[];visualCandidates=[];candidateMemory.clear();
 scanMatches.replaceChildren();scanPanel.hidden=true;setBadge('idle','Camera off')
}
function loadScript(src){return new Promise((res,rej)=>{const e=document.createElement('script');e.src=src;e.onload=res;e.onerror=()=>rej(new Error(src));document.head.append(e)})}
function loadLibs(){
 if(libsP)return libsP;
 libsP=(async()=>{
  scanStatus.textContent='Starting live vision and label reading…';
  const jobs=[
   (async()=>{await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.17.0/dist/tf.min.js');await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js');cocoModel=await cocoSsd.load()})(),
   (async()=>{await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');ocrW=await Tesseract.createWorker('eng');await ocrW.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1'})})()
  ];
  await Promise.allSettled(jobs);
  if(!cocoModel&&!ocrW){libsP=null;throw new Error('No vision readers loaded')}
 })();
 return libsP;
}
function unticked(list){const out=[];for(const sec of list.sections)for(const it of sec.items){const key=itemKey(sec.id,it.name);if(!(list.done||[]).includes(key))out.push({sec,it,key})}return out}
function findMatches(text,objects,list){
 const found=new Map();
 for(const r of unticked(list)){
  const aliases=[r.it.name,...(labelAliases[r.it.name.toLowerCase()]||[])];
  for(const alias of aliases){
   const confidence=phraseConfidence(text,alias);
   if(confidence&&(!found.has(r.key)||confidence>found.get(r.key).confidence)){
    found.set(r.key,{...r,via:confidence>.9?'Name read in camera':'Text looks close — check the label',confidence})
   }
  }
  for(const object of objects){
   const possible=(COCO_MAP[object.class]||[]).includes(r.it.name.toLowerCase());
   if(possible&&(!found.has(r.key)||object.score*.72>found.get(r.key).confidence)){
    found.set(r.key,{...r,via:`Looks like ${object.class} — confirm the item`,confidence:object.score*.72})
   }
  }
 }
 return [...found.values()]
}
function showMatches(matches,version,list){
 const sig=matches.map(m=>m.key+':'+m.via).join('|');
 if(sig===lastSig)return;
 lastSig=sig;scanMatches.replaceChildren();
 for(const {sec,it,key,via} of matches.slice(0,4)){
  const row=document.createElement('div');row.className='scan-match';
  const copy=document.createElement('div');copy.className='scan-match-copy';
  const name=document.createElement('div');name.className='scan-match-name';name.textContent=it.name+(it.qty>1?' ×'+it.qty:'');
  const reason=document.createElement('div');reason.className='scan-match-reason';reason.textContent=via;copy.append(name,reason);
  const b=document.createElement('button');b.type='button';b.className='list-btn';b.textContent='Got it';
  b.onclick=()=>{if(version!==scanVersion||activeList()!==list||!sec.items.includes(it)||doneSet().has(key))return;
   if(it.qty>1&&!confirm(`Picked up all ${it.qty} of “${it.name}”?`))return;
   doneSet().add(key);persistDone();candidateMemory.delete(key);refreshCurrent();if(!viewList.hidden)renderFullList();if(!viewLists.hidden)renderListsManager();lastSig='';publishCandidates(version,list)};
  row.append(copy,b);scanMatches.append(row)
 }
}
function publishCandidates(version,list){
 const now=Date.now();
 for(const match of [...textCandidates,...visualCandidates])candidateMemory.set(match.key,{...match,seenAt:now});
 for(const [key,match] of candidateMemory)if(now-match.seenAt>7000||doneSet().has(key))candidateMemory.delete(key);
 const matches=[...candidateMemory.values()].sort((a,b)=>b.confidence-a.confidence);
 scanPanel.hidden=matches.length===0;
 showMatches(matches,version,list);
 if(matches.length&&pip.dataset.dragged!=='true'&&pip.classList.contains('active'))placePipDefault();
 if(matches.length){setBadge('hit',matches.length===1?'Possible match':'Possible matches');scanStatus.textContent='Check the item name, then tap “Got it” to mark it collected.'}
 else{setBadge('scan','Analyzing live view');scanStatus.textContent='Looking for items on your list and similar-looking products.'}
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function runVisionLoop(version,list){
 while(version===scanVersion&&cameraStream&&activeList()===list){
  try{
   if(cocoModel&&camVideo.videoWidth){
    const predictions=await cocoModel.detect(camVideo,10,.45);
    if(version!==scanVersion)return;
    const objects=predictions.filter(x=>x.score>=.4).map(x=>({class:x.class,score:x.score}));
    visualCandidates=findMatches('',objects,list);
    publishCandidates(version,list)
   }
  }catch(error){if(version===scanVersion)console.warn('Live object detection failed',error)}
  await sleep(450)
 }
}
async function runLabelLoop(version,list){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 while(version===scanVersion&&cameraStream&&activeList()===list){
  try{
   if(ocrW&&camVideo.videoWidth){
    const w=camVideo.videoWidth,h=camVideo.videoHeight,scale=Math.min(1,1600/Math.max(w,h));
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    ctx.filter='grayscale(1) contrast(1.35)';ctx.drawImage(camVideo,0,0,canvas.width,canvas.height);ctx.filter='none';
    const result=await ocrW.recognize(canvas);
    if(version!==scanVersion)return;
    textCandidates=findMatches(result.data.text||'',[],list);
    publishCandidates(version,list)
   }
  }catch(error){if(version===scanVersion)console.warn('Live label reading failed',error)}
  await sleep(1300)
 }
}
async function detectLoop(){
 const version=++scanVersion,list=activeList();
 setBadge('load','Warming up camera scan');
 try{await loadLibs()}catch(error){if(version===scanVersion){setBadge('err','Scanner unavailable');scanStatus.textContent='Could not load live recognition. Check your connection and try the camera again.'}return}
 if(version!==scanVersion)return;
 scanStatus.textContent='Looking for list items and similar-looking products.';
 if(cocoModel)runVisionLoop(version,list);
 if(ocrW)runLabelLoop(version,list);
}

document.querySelector("#btnVoice").addEventListener("click",()=>{voiceOn=!voiceOn;localStorage.setItem("tesco-voice",voiceOn?"1":"0");if(!voiceOn&&window.speechSynthesis)speechSynthesis.cancel();syncVoiceBtn();if(voiceOn)speak("Voice on.")});
voiceSelect.addEventListener("change",()=>{if(window.speechSynthesis)speechSynthesis.cancel();selectedVoiceURI=voiceSelect.value;localStorage.setItem("tesco-voice-uri",selectedVoiceURI);refreshVoiceOptions();syncVoiceBtn();if(voiceOn)speak("This is your selected voice.")});
$("#voicePreview").addEventListener("click",()=>speak("Hello! I’ll guide you through your shopping list, one aisle at a time.",{force:true}));
if(window.speechSynthesis)speechSynthesis.addEventListener("voiceschanged",refreshVoiceOptions);
function init(){syncVoiceBtn();refreshVoiceOptions();updateHeader();refreshCurrent();if(window.speechSynthesis)speechSynthesis.getVoices();if(location.protocol==="file:")hostTip.hidden=false;setGuide(`Current list: “${activeList().name}”. Use Lists to create another. Camera floats so you can still see the checklist.`,{face:"🧭"})}
init();
window.addEventListener("pagehide",stopCamera);
window.addEventListener("orientationchange",()=>{if(cameraStream)setTimeout(placePipDefault,300)});
if("serviceWorker" in navigator && location.protocol !== "file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
}
