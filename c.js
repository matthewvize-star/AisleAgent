const AISLE_TEMPLATE=[
  {id:"fruit",title:"Fruit & veg",tip:"Usually by the entrance."},
  {id:"bakery",title:"Bakery",tip:"Bread, rolls, wraps and cakes."},
  {id:"meat",title:"Meat & fish",tip:"Fresh and chilled counters."},
  {id:"chilled",title:"Deli, ready meals & pizza",tip:"Dips, coleslaw, ready meals and desserts."},
  {id:"dairy",title:"Milk, eggs, cheese & yoghurt",tip:"Chilled dairy cabinets."},
  {id:"breakfast",title:"Cereal, spreads & baking",tip:"Cereal, jam, sugar and flour."},
  {id:"hotdrinks",title:"Tea & coffee",tip:"Hot drinks aisle."},
  {id:"cupboard",title:"Tins, pasta & sauces",tip:"Tins, rice, pasta, sauces and spices."},
  {id:"treats",title:"Crisps, biscuits & chocolate",tip:"Snacks and sweets."},
  {id:"drinks",title:"Soft drinks & juice",tip:"Fizzy drinks, squash, water and juice."},
  {id:"alcohol",title:"Beer, wine & spirits",tip:"ID may be needed."},
  {id:"health",title:"Health & beauty",tip:"Toiletries and medicines."},
  {id:"baby",title:"Baby & toddler",tip:"Nappies, wipes and baby food."},
  {id:"pets",title:"Pets",tip:"Pet food and litter."},
  {id:"house",title:"Household",tip:"Cleaning, laundry, foil and toilet roll."},
  {id:"frozen",title:"Frozen",tip:"Last stop so nothing thaws."},
  {id:"other",title:"Other",tip:"Products that need an aisle correction."}
];
const AISLE_VERSION=2;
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
// One-time move of saved items into the current aisles, in walking order
function resortAisles(data){
  for(const list of data.lists){
    if(list.aisleVersion===AISLE_VERSION)continue;
    const sections=AISLE_TEMPLATE.map(a=>({...a,items:[]})),done=new Set(list.done||[]);
    for(const section of list.sections)for(const item of section.items){
      const guess=ShoppingCore.assignAisle(item.name);
      let id=guess==="other"?section.id:guess;
      if(!sections.some(a=>a.id===id))id="other";
      if(done.delete(`${section.id}::${item.name}`))done.add(`${id}::${item.name}`);
      sections.find(a=>a.id===id).items.push({...item,aisleId:id})
    }
    list.sections=sections;list.done=[...done];list.aisleVersion=AISLE_VERSION
  }
  return data
}
function loadStore(){
  const defaultStoreId=localStorage.getItem("tesco-supermarket")||"tesco";
  try{
    const raw=JSON.parse(localStorage.getItem(STORE_KEY));
    if(raw&&Array.isArray(raw.lists)&&raw.lists.length){
      const migrated=ShoppingCore.migrateStore(raw,defaultStoreId,AISLE_TEMPLATE);
      resortAisles(migrated);
      localStorage.setItem(STORE_KEY,JSON.stringify(migrated));
      return migrated
    }
  }catch(error){console.warn("Saved shopping data could not be loaded",error)}
  return resortAisles(ShoppingCore.migrateStore({activeId:"christmas",lists:[{id:"christmas",name:"Christmas shop",sections:christmasSections(),done:[]}]},defaultStoreId,AISLE_TEMPLATE))
}
function saveStore(){try{localStorage.setItem(STORE_KEY,JSON.stringify(store))}catch(e){}}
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
const MEAL_CACHE_KEY="shoppinghelper-meal-search-v1",PRODUCT_CACHE_KEY="shoppinghelper-product-search-v1";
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
  if(aisleIndex<0){secTitle.textContent="Ready?";secMeta.textContent="Typical Tesco walk: fruit & veg first, frozen last.";secItems.innerHTML="";btnPrev.disabled=true;btnNext.textContent="Start tour →";btnNext.disabled=secs.every(s=>s.items.length===0);return}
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
    ingredients.push({name:parsed.name,qty:parsed.qty,unit:parsed.unit,display:`${String(raw[`strMeasure${index}`]||"").trim()} ${name}`.trim()})
  }
  return{id:String(raw.idMeal),name:String(raw.strMeal),thumbnail:String(raw.strMealThumb||""),emoji:"🍽️",ingredients,servings:4,cuisine:String(raw.strArea||""),method:String(raw.strCategory||""),instructions:String(raw.strInstructions||""),video:String(raw.strYoutube||""),sourceUrl:String(raw.strSource||""),attribution:{provider:"TheMealDB",url:`https://www.themealdb.com/meal/${raw.idMeal}`,license:"Public API",source:"TheMealDB"}}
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
    const view=document.createElement("button");view.type="button";view.className="list-btn";view.textContent="View";
    view.setAttribute("aria-label",`View recipe ${meal.name}`);
    view.addEventListener("click",()=>openRecipe(meal));
    card.append(copy,view,add);mealResults.append(card)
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
    const view=document.createElement("button");view.type="button";view.className="list-btn";view.textContent="View";
    view
