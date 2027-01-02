const make=(tag,props)=>Object.assign(document.createElement(tag),props);
const button=(text,onclick,className="list-btn")=>make("button",{type:"button",textContent:text,onclick,className});

function toast(text, undo) {
  if (typeof window !== "undefined" && typeof window._amShowToast === "function") {
    return window._amShowToast(text, undo);
  }
  let toastBox = document.getElementById("toast");
  if (!toastBox) {
    toastBox = make("div", { id: "toast", hidden: true, role: "status" });
    document.body.append(toastBox);
  }
  const hasPopover = typeof toastBox.showPopover === "function";
  const openDlg = document.querySelector("dialog[open]");
  if (hasPopover) {
    if (toastBox.parentElement !== document.body) document.body.append(toastBox);
    toastBox.setAttribute("popover", "manual");
  } else {
    const targetParent = openDlg || document.body;
    if (toastBox.parentElement !== targetParent) targetParent.append(toastBox);
  }
  const hideToast = () => {
    if (hasPopover) { try { toastBox.hidePopover(); } catch {} }
    toastBox.hidden = true;
    if (toastBox.parentElement !== document.body) document.body.append(toastBox);
  };
  toastBox.replaceChildren(
    make("span", { textContent: text }),
    ...(undo ? [button("Undo", () => { undo(); hideToast(); }, "")] : [])
  );
  toastBox.hidden = false;
  if (hasPopover) {
    try { toastBox.hidePopover(); } catch {}
    try { toastBox.showPopover(); } catch {}
  }
  clearTimeout(toastBox._timer);
  toastBox._timer = setTimeout(hideToast, 5000);
}
if (typeof window !== "undefined") window.toast = toast;

const AISLE_TEMPLATE=[
  {id:"health",title:"Health & beauty",tip:"Toiletries and medicines."},
  {id:"baby",title:"Baby & toddler",tip:"Nappies, wipes and baby food."},
  {id:"cupboard",title:"World foods, tins & pasta",tip:"World foods, tins, rice and sauces."},
  {id:"breakfast",title:"Jam, sugar, baking & eggs",tip:"Jam, spreads, sugar, flour and eggs."},
  {id:"fruit",title:"Fruit & veg",tip:"Fresh fruit, veg & salad."},
  {id:"meat",title:"Meat & fish",tip:"Fresh and chilled counters."},
  {id:"dairy",title:"Cheese, milk & dairy",tip:"Chilled cabinets."},
  {id:"chilled",title:"Deli, ready meals & pizza",tip:"Dips, coleslaw, ready meals and desserts."},
  {id:"bakery",title:"Bakery, bread & cakes",tip:"Back wall, bread and cake aisles."},
  {id:"hotdrinks",title:"Cereal, tea & coffee",tip:"Next to the chocolate aisle."},
  {id:"treats",title:"Crisps, biscuits & chocolate",tip:"Snacks and sweets."},
  {id:"alcohol",title:"Beer, wine & spirits",tip:"ID may be needed."},
  {id:"drinks",title:"Soft drinks & juice",tip:"Fizzy drinks, squash, water and juice."},
  {id:"frozen",title:"Frozen",tip:"Last stop so nothing thaws."},
  {id:"house",title:"Household",tip:"Cleaning, laundry, foil and toilet roll."},
  {id:"pets",title:"Pets",tip:"Pet food and litter."},
  {id:"other",title:"Other",tip:"Products that need an aisle correction."}
];
const AISLE_VERSION=6;
const CHRISTMAS_ITEMS={
  fruit:[{name:"Potatoes",qty:2},{name:"Carrots",qty:2},{name:"Swede",qty:2},{name:"Tenderstem broccoli",qty:2},{name:"Sprouts",qty:1}],
  meat:[{name:"Chicken",qty:2},{name:"Ham or beef",qty:1,note:"Lean, unsmoked gammon for the soft ham"},{name:"Sausages",qty:1},{name:"Pigs in blankets",qty:1}],
  dairy:[{name:"Butter",qty:1}],
  chilled:[{name:"Cheesecake",qty:2}],
  cupboard:[{name:"Stuffing, big",qty:2},{name:"Chicken gravy",qty:1},{name:"Beef gravy",qty:1},{name:"Mint sauce",qty:1},{name:"Mustard",qty:1,note:"For the ham glaze"}],
  breakfast:[{name:"Honey",qty:1,note:"For the ham glaze"}],
  treats:[{name:"Quality Street",qty:1},{name:"Celebrations",qty:1}],
  drinks:[{name:"Pineapple juice (cartons)",qty:2}],
  alcohol:[{name:"Spiced rum",qty:1}],
  house:[{name:"Tin foil",qty:1},{name:"Washing up liquid",qty:1}],
  frozen:[{name:"Roasters (goose fat)",qty:2},{name:"Yorkshire puds",qty:3},{name:"Strawberry gateau",qty:1},{name:"Black Forest gateau",qty:1}]
};
const LIST_TEMPLATES=[
  {
    id:"weekly-essentials",
    name:"Weekly essentials",
    description:"Everyday UK staples: milk, eggs, bread, veg, pasta & loo roll",
    items:{
      fruit:[{name:"Bananas",qty:6},{name:"Potatoes",qty:1},{name:"Onions",qty:3},{name:"Carrots",qty:6},{name:"Apples",qty:6}],
      meat:[{name:"Chicken breast",qty:1}],
      breakfast:[{name:"Eggs",qty:6}],
      dairy:[{name:"Milk",qty:1},{name:"Butter",qty:1},{name:"Cheddar cheese",qty:1}],
      bakery:[{name:"Wholemeal bread",qty:1}],
      cupboard:[{name:"Baked beans",qty:2},{name:"Chopped tomatoes",qty:2},{name:"Pasta",qty:1}],
      house:[{name:"Toilet roll",qty:1,unit:"pack",note:"9-roll pack"}]
    }
  },
  {
    id:"sunday-roast",
    name:"Sunday roast",
    description:"Whole chicken, spuds, veg, stuffing, Yorkshires & gravy",
    items:{
      fruit:[{name:"Potatoes",qty:1},{name:"Carrots",qty:6},{name:"Broccoli",qty:1},{name:"Parsnips",qty:1},{name:"Onions",qty:3}],
      meat:[{name:"Whole chicken",qty:1}],
      dairy:[{name:"Butter",qty:1}],
      cupboard:[{name:"Stuffing",qty:1},{name:"Chicken gravy",qty:1},{name:"Mint sauce",qty:1}],
      frozen:[{name:"Yorkshire puddings",qty:1}]
    }
  },
  {
    id:"bbq-weekend",
    name:"BBQ & weekend",
    description:"Burgers, sausages, rolls, salad, dips, crisps & firelighters",
    items:{
      meat:[{name:"Beef burgers",qty:1},{name:"Pork sausages",qty:1}],
      bakery:[{name:"Burger buns",qty:1}],
      fruit:[{name:"Lettuce",qty:1},{name:"Tomatoes",qty:6},{name:"Onions",qty:3}],
      chilled:[{name:"Coleslaw",qty:1}],
      dairy:[{name:"Cheese slices",qty:1}],
      cupboard:[{name:"Ketchup",qty:1}],
      treats:[{name:"Crisps",qty:1}],
      drinks:[{name:"Lemonade",qty:1}],
      house:[{name:"Firelighters",qty:1}]
    }
  },
  {
    id:"christmas",
    name:"Christmas shop",
    description:"Festive roast dinner, trimmings, snacks & treats",
    items:CHRISTMAS_ITEMS
  }
];
function cloneData(val){return typeof structuredClone==="function"?structuredClone(val):JSON.parse(JSON.stringify(val))}
function emptySections(){return AISLE_TEMPLATE.map(a=>({id:a.id,title:a.title,tip:a.tip,items:[]}))}
function templateSections(tmpl){const map=(tmpl&&tmpl.items)||{};return AISLE_TEMPLATE.map(a=>({id:a.id,title:a.title,tip:a.tip,items:cloneData(map[a.id]||[])}))}
function getTemplateItemCount(tmpl){return Object.values((tmpl&&tmpl.items)||{}).reduce((sum,list)=>sum+(Array.isArray(list)?list.length:0),0)}
function christmasSections(){return templateSections(LIST_TEMPLATES.find(t=>t.id==="christmas"))}
const STORE_KEY="aislemate-store-v1";
const LEGACY_STORE_KEY="tesco-shop-store-v1";
const SHOP_KEY="aislemate-store-id";
const LEGACY_SHOP_KEY="tesco-supermarket";
const VOICE_ON_KEY="aislemate-voice-on";
const LEGACY_VOICE_ON_KEY="tesco-voice";
const VOICE_URI_KEY="aislemate-voice-uri";
const LEGACY_VOICE_URI_KEY="tesco-voice-uri";
const AISLE_POS_KEY="aislemate-aisle-pos";
function readMigratedKey(nextKey,legacyKey,fallback=""){
  try{
    const cur=localStorage.getItem(nextKey);
    if(cur!==null)return cur;
    const old=localStorage.getItem(legacyKey);
    if(old!==null){localStorage.setItem(nextKey,old);return old}
  }catch{}
  return fallback;
}
window.AisleMateKeys={STORE_KEY,SHOP_KEY,VOICE_ON_KEY,VOICE_URI_KEY,AISLE_POS_KEY};
// One-time move of saved items into the current aisles, in walking order
function resortAisles(data){
  for(const list of data.lists){
    if(list.aisleVersion===AISLE_VERSION)continue;
    const sections=AISLE_TEMPLATE.map(a=>({...a,items:[]})),done=new Set(list.done||[]);
    for(const section of list.sections)for(const item of section.items){
      const guess=ShoppingCore.assignAisle(item.name,item.categories_tags||[],item.unit);
      let id=(item.aisleVerified&&sections.some(a=>a.id===section.id))
        ?section.id
        :(guess==="other"||(list.aisleVersion===2&&!(section.id==="breakfast"&&guess==="hotdrinks"))?section.id:guess);
      if(!sections.some(a=>a.id===id))id="other";
      if(done.delete(`${section.id}::${item.name}`))done.add(`${id}::${item.name}`);
      sections.find(a=>a.id===id).items.push({...item,aisleId:id})
    }
    list.sections=sections;list.done=[...done];list.aisleVersion=AISLE_VERSION
  }
  return data
}
function loadStore(){
  const defaultStoreId=readMigratedKey(SHOP_KEY,LEGACY_SHOP_KEY,"tesco")||"tesco";
  try{
    const rawStr=readMigratedKey(STORE_KEY,LEGACY_STORE_KEY,"");
    const raw=rawStr?JSON.parse(rawStr):null;
    if(raw&&Array.isArray(raw.lists)&&(raw.lists.length||raw.noListSelected===true)){
      const needsCanonicalBackup=raw.lists.some(l=>Array.isArray(l?.sections)&&l.sections.some(sec=>Array.isArray(sec?.items)&&sec.items.some(it=>it&&!it.canonicalId)));
      if(needsCanonicalBackup&&typeof ShoppingCore.createListMigrationBackup==="function"){
        ShoppingCore.createListMigrationBackup(rawStr,localStorage);
      }
      const migrated=ShoppingCore.migrateStore(raw,defaultStoreId,AISLE_TEMPLATE);
      if(raw.noListSelected===true)migrated.noListSelected=true;
      if(!migrated.lists.length)migrated.activeId="";
      resortAisles(migrated);
      localStorage.setItem(STORE_KEY,JSON.stringify(migrated));
      return migrated
    }
  }catch(error){console.warn("Saved shopping data could not be loaded",error)}
  const fresh=ShoppingCore.migrateStore({activeId:"",lists:[],noListSelected:true},defaultStoreId,AISLE_TEMPLATE);
  fresh.noListSelected=true;
  fresh.activeId="";
  return fresh
}
if(typeof window!=="undefined"){
  window._amRollbackListMigration=function(){
    if(typeof ShoppingCore?.rollbackListMigration!=="function")return false;
    const restored=ShoppingCore.rollbackListMigration(localStorage,STORE_KEY);
    if(!restored)return false;
    store=loadStore();
    if(typeof saveStore==="function")saveStore();
    if(typeof updateHeader==="function")updateHeader();
    if(typeof renderListsManager==="function")renderListsManager();
    if(typeof renderFullList==="function")renderFullList();
    if(typeof toast==="function")toast("Restored your previous shopping list backup.");
    return true;
  };
}
function canSaveAndShare(){
  const sync=typeof window!=="undefined"?window.AisleHouseholdSync:null;
  if(!sync||typeof sync.canSaveAndShare!=="function")return true;
  return Boolean(sync.canSaveAndShare());
}
function requireSignInForFeature(title,desc){
  const sync=typeof window!=="undefined"?window.AisleHouseholdSync:null;
  if(sync&&typeof sync.promptSignInForFeature==="function"){
    sync.promptSignInForFeature(title,desc);
  }else if(typeof toast==="function"){
    toast(desc||"Sign in with Google to use saving and sharing features.");
  }
}

const COMMUNITY_SHARE_TERMS_HTML = `
  <p style="margin:.45rem 0;">An anonymised copy of this recipe will be published straight to the AisleAgent community. Your name and account details will not be attached.</p>
  <p style="margin:.45rem 0;">Recipes with a website link publish the ingredients and a link to the original site only — any imported method stays private to you.</p>
  <p style="margin:.45rem 0;">Community recipes are self-moderated by user upvotes, downvotes, and photo reports, and include a notice asking cooks to check ingredients and safety. Recipes with enough downvotes or flagged photos are automatically hidden.</p>
  <p style="margin:.45rem 0;"><strong>Only share a recipe and meal photo you created or have permission to share.</strong> Do not include personal information, people, nudity, or copy text or photos from cookbooks, websites or other apps. Uploaded photos are stripped of location metadata and checked on-device before publishing.</p>
  <p style="margin:.45rem 0;">Sharing grants AisleAgent the licence described in our Terms of Service, including use in the app and its paid ad-free tier, until you withdraw it.</p>
  <p style="margin:.45rem 0;">You can withdraw it later. Withdrawal removes it from the community feed, but copies already added to other users' lists may remain there.</p>
`;

function sanitizeRecipeSourceUrl(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000 || !/^https?:\/\//i.test(trimmed)) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    const href = parsed.toString();
    return href.length >= 8 && href.length <= 1000 ? href : "";
  } catch {
    return "";
  }
}

function openCommunityRecipeShareInfoDialog() {
  let dialog = document.getElementById("communityRecipeShareInfoDialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "communityRecipeShareInfoDialog";
    dialog.className = "am-dialog";
    document.body.append(dialog);
  }
  dialog.style.cssText = "position:fixed; inset:auto 0 0 0; width:100%; max-width:34rem; max-height:88dvh; overflow-y:auto; margin:0 auto; padding:0; border-radius:24px 24px 0 0; border:1px solid var(--line); border-bottom:none; background:var(--card); color:var(--ink); box-shadow:0 -10px 40px rgba(0,0,0,.3); z-index:95;";
  dialog.replaceChildren(document.createRange().createContextualFragment(`
    <div style="padding:1rem 1.1rem 1.25rem;">
      <h3 style="margin:.15rem 0 .75rem;font-size:1.12rem;">Share with AisleAgent community</h3>
      ${COMMUNITY_SHARE_TERMS_HTML}
      <div style="display:flex;margin-top:1rem;">
        <button type="button" id="communityShareInfoClose" class="list-btn primary" style="flex:1;min-height:48px;">Got it</button>
      </div>
    </div>
  `));
  const close = () => { if (dialog.open) dialog.close(); };
  dialog.querySelector("#communityShareInfoClose").addEventListener("click", close);
  dialog.oncancel = e => { e.preventDefault(); close(); };
  dialog.onclick = e => { if (e.target === dialog) close(); };
  dialog.showModal();
}

function openCommunityRecipeShareDialog(recipe, refresh) {
  if(!recipe) return;
  if(typeof window==="undefined" || !window.AisleHouseholdSync) {
    toast("Sign in with Google to share recipes.");
    return;
  }
  if(!window.AisleHouseholdSync.isSignedIn()) {
    requireSignInForFeature("Sign in to share recipes", "Sharing a recipe requires Google Sign-In. Your private recipe will stay unchanged.");
    return;
  }
  if(typeof navigator!== "undefined" && navigator.onLine===false) {
    toast("You are offline. Reconnect, then share again. Your private recipe is unchanged.");
    return;
  }

  const existing = recipe.communityShare && recipe.communityShare.status;
  if(existing && existing !== "withdrawn") {
    const labels={pending:"Published",approved:"Published",hidden:"Hidden by community votes",rejected:"Hidden by community votes",withdrawn:"Withdrawn"};
    toast(labels[existing] || "This recipe is already shared.");
    return;
  }
  if(!String(recipe.instructions || recipe.method || "").trim() && !sanitizeRecipeSourceUrl(recipe.sourceUrl)) {
    toast("Add cooking instructions or a source recipe link (Edit) before sharing with the community.");
    return;
  }

  let dialog=document.getElementById("communityRecipeShareDialog");
  if(!dialog) {
    dialog=document.createElement("dialog");
    dialog.id="communityRecipeShareDialog";
    dialog.className="am-dialog";
    document.body.append(dialog);
  }
  dialog.style.cssText="position:fixed; inset:auto 0 0 0; width:100%; max-width:34rem; max-height:88dvh; overflow-y:auto; margin:0 auto; padding:0; border-radius:24px 24px 0 0; border:1px solid var(--line); border-bottom:none; background:var(--card); color:var(--ink); box-shadow:0 -10px 40px rgba(0,0,0,.3); z-index:90;";
  dialog.replaceChildren(document.createRange().createContextualFragment(`
    <div style="padding:1rem 1.1rem 1.25rem;">
      <h3 style="margin:.15rem 0 .75rem;font-size:1.12rem;">Share with AisleAgent community</h3>
      ${COMMUNITY_SHARE_TERMS_HTML}
      <p id="communityShareErr" hidden style="margin:.75rem 0 0;padding:.65rem .8rem;border-radius:12px;border:1px solid color-mix(in srgb,var(--danger,#c62828) 45%,transparent);background:color-mix(in srgb,var(--danger,#c62828) 12%,transparent);color:var(--ink);font-size:.88rem;line-height:1.35;"></p>
      <div style="display:flex;gap:.55rem;margin-top:1rem;">
        <button type="button" id="communityShareCancel" class="list-btn" style="flex:1;min-height:48px;">Not now</button>
        <button type="button" id="communityShareConfirm" class="list-btn primary" style="flex:1;min-height:48px;">Share anonymously</button>
      </div>
    </div>
  `));
  const close=()=>{if(dialog.open)dialog.close();};
  dialog.querySelector("#communityShareCancel").addEventListener("click",close);
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.onclick=e=>{if(e.target===dialog)close();};
  dialog.querySelector("#communityShareConfirm").addEventListener("click",async()=>{
    const btn=dialog.querySelector("#communityShareConfirm");
    const errEl=dialog.querySelector("#communityShareErr");
    if(errEl){errEl.hidden=true;errEl.textContent="";}
    btn.disabled=true;
    btn.textContent="Publishing…";
    try {
      const result=await window.AisleHouseholdSync.shareCommunityRecipe(recipe.id,recipe);
      if(!result || !result.submissionId) throw new Error("The recipe was not published.");
      recipe.communityShare={submissionId:result.submissionId,status:result.status||"approved",consentVersion:"community-share-v1",sharedAt:Date.now()};
      saveStore();
      close();
      refreshCommunityRecipes().then(()=>{
        if(typeof mealSearch!=="undefined")searchMeals().catch(()=>{});
        if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();
      }).catch(()=>{});
      refresh();
      const labels={pending:"Published to community",approved:"Published to community",hidden:"Hidden by community votes",rejected:"Hidden by community votes",withdrawn:"Withdrawn"};
      toast(labels[result.status] || "Published to community");
    } catch(err) {
      btn.disabled=false;
      btn.textContent="Share anonymously";
      const msg=err && err.message && err.message.toLowerCase() !== "internal"
        ? err.message
        : "Could not publish to the community right now. Your private recipe is still saved.";
      if(errEl){errEl.textContent=msg;errEl.hidden=false;}
      else toast(msg);
    }
  });
  dialog.showModal();
}

async function withdrawCommunityRecipeAction(recipe, refresh) {
  if(!recipe) return;
  const performWithdrawal = async () => {
    try {
      const result=await window.AisleHouseholdSync.withdrawCommunityRecipe(recipe.id);
      if(!result || result.status!=="withdrawn") throw new Error("Withdrawal did not complete.");
      const prevSid = recipe.communityShare?.submissionId;
      recipe.communityShare={...(recipe.communityShare||{}),status:"withdrawn",withdrawnAt:Date.now()};
      saveStore();
      communityRefreshSequence++;
      communityRefreshPromise=null;
      communityRecipes=prevSid ? communityRecipes.filter(c=>c.submissionId!==prevSid&&c.id!==`community-${prevSid}`) : [];
      refreshCommunityRecipes().then(()=>{
        if(typeof mealSearch!=="undefined")searchMeals().catch(()=>{});
        if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();
      }).catch(()=>{});
      if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();
      refresh();
      toast("Recipe withdrawn");
    } catch(err) {
      toast(err && err.message ? err.message : "Could not withdraw the recipe. Please retry.");
    }
  };
  const msg = "Withdraw this shared recipe? It will be removed from future publication. Copies already added to other users' lists may remain.";
  if(typeof window._amConfirm === "function") {
    window._amConfirm("Withdraw community recipe", msg, "Withdraw", performWithdrawal, true, "Cancel");
    return;
  }
  let dlg=document.getElementById("communityWithdrawConfirmDialog");
  if(!dlg) {
    dlg=document.createElement("dialog");
    dlg.id="communityWithdrawConfirmDialog";
    dlg.className="am-dialog";
    document.body.append(dlg);
  }
  const msgEl=document.createElement("p");
  msgEl.className="catalog-status";
  msgEl.textContent=msg;
  const h3=document.createElement("h3");
  h3.textContent="Withdraw community recipe";
  const cancelBtn=document.createElement("button");
  cancelBtn.type="button"; cancelBtn.className="list-btn"; cancelBtn.textContent="Cancel";
  cancelBtn.onclick=()=>{if(dlg.open)dlg.close();};
  const okBtn=document.createElement("button");
  okBtn.type="button"; okBtn.className="list-btn danger-solid"; okBtn.textContent="Withdraw";
  okBtn.onclick=()=>{if(dlg.open)dlg.close(); performWithdrawal();};
  const actions=document.createElement("div");
  actions.className="am-exit-actions";
  actions.append(cancelBtn, okBtn);
  dlg.replaceChildren(h3, msgEl, actions);
  dlg.showModal();
}
function syncListMealsWithSections(targetList){
  if(!targetList||targetList._isPlaceholder||typeof ShoppingCore?.syncPlannedMealsWithList!=="function")return null;
  return ShoppingCore.syncPlannedMealsWithList(targetList);
}
const _amChangeLogBaselines = new Map();
function _amResyncChangeLogBaseline(targetList) {
  if (!targetList || !targetList.id || typeof ShoppingCore?.snapshotListForChangeLog !== "function") return;
  _amChangeLogBaselines.set(targetList.id, ShoppingCore.snapshotListForChangeLog(targetList));
}
function _amResyncAllChangeLogBaselines() {
  _amChangeLogBaselines.clear();
  if (!Array.isArray(store?.lists)) return;
  for (const l of store.lists) _amResyncChangeLogBaseline(l);
}
window._amResyncChangeLogBaseline = _amResyncChangeLogBaseline;
window._amResyncAllChangeLogBaselines = _amResyncAllChangeLogBaselines;
function _amActorLabel() {
  try {
    const nm = window.AisleHouseholdSync?.getMyDisplayName?.();
    if (nm && String(nm).trim()) return String(nm).trim();
  } catch {}
  return "You";
}
function saveStore(){
  if(Array.isArray(store?.lists)){
    for(const l of store.lists)syncListMealsWithSections(l);
    if(!window._amApplyingRemote&&typeof ShoppingCore?.diffListForChangeLog==="function"&&typeof ShoppingCore?.mergeChangeLogs==="function"){
      for(const l of store.lists){
        if(!l||!l.id||l._isPlaceholder)continue;
        if(!_amChangeLogBaselines.has(l.id)){
          _amResyncChangeLogBaseline(l);
          continue;
        }
        const prevSnap=_amChangeLogBaselines.get(l.id);
        const diffs=ShoppingCore.diffListForChangeLog(prevSnap,l,{actor:_amActorLabel(),now:Date.now()});
        if(diffs.length){
          l.changeLog=ShoppingCore.mergeChangeLogs(l.changeLog,diffs,ShoppingCore.CHANGE_LOG_LIMIT||100);
        }
        _amResyncChangeLogBaseline(l);
      }
    }
  }
  try{localStorage.setItem(STORE_KEY,JSON.stringify(store,(k,v)=>(k&&k.charAt(0)==="_"?undefined:v)))}catch(e){}
  if(!canSaveAndShare()){
    try{localStorage.setItem("aislemate-guest-recipes-v1",JSON.stringify({bookmarkedRecipes:store.bookmarkedRecipes||[],customRecipes:store.customRecipes||[],preferences:store.preferences||{},dietaryRequirements:store.dietaryRequirements||[],favourites:store.favourites||[]}));}catch{}
  }
  window._amOnStoreSaved?.();
}
window.ensureRecipeCatalog=function(){
  if(window.RECIPE_CATALOG&&Array.isArray(window.RECIPE_CATALOG.recipes))return Promise.resolve(window.RECIPE_CATALOG);
  if(window._amCatalogPromise)return window._amCatalogPromise;
  window._amCatalogPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="./recipe-catalog.js";
    script.async=true;
    script.onload=()=>resolve(window.RECIPE_CATALOG||{recipes:[]});
    script.onerror=()=>{window._amCatalogPromise=null;reject(new Error("Recipe catalogue could not be loaded"));};
    document.head.append(script);
  });
  return window._amCatalogPromise;
};
let store=loadStore(),aisleIndex=-1,cameraStream=null;
_amResyncAllChangeLogBaselines();
store.preferences=store.preferences&&typeof store.preferences==="object"?store.preferences:{ingredients:{},cuisines:{},methods:{}};
store.preferences.ingredients=store.preferences.ingredients&&typeof store.preferences.ingredients==="object"?store.preferences.ingredients:{};
store.preferences.cuisines=store.preferences.cuisines&&typeof store.preferences.cuisines==="object"?store.preferences.cuisines:{};
store.preferences.methods=store.preferences.methods&&typeof store.preferences.methods==="object"?store.preferences.methods:{};
store.dietaryRequirements=Array.isArray(store.dietaryRequirements)?store.dietaryRequirements:[];
try{
  if(!canSaveAndShare()){
    const guest=JSON.parse(localStorage.getItem("aislemate-guest-recipes-v1")||"null");
    if(guest){
      if(Array.isArray(guest.bookmarkedRecipes))store.bookmarkedRecipes=guest.bookmarkedRecipes;
      if(Array.isArray(guest.customRecipes))store.customRecipes=guest.customRecipes;
      if(guest.preferences)store.preferences=guest.preferences;
      if(Array.isArray(guest.dietaryRequirements))store.dietaryRequirements=guest.dietaryRequirements;
      if(Array.isArray(guest.favourites))store.favourites=guest.favourites;
    }
  }
}catch{}
if(typeof store.showCelebrations!=="boolean")store.showCelebrations=true;
store.templateOverrides=store.templateOverrides&&typeof store.templateOverrides==="object"?store.templateOverrides:{};
store.customTemplates=Array.isArray(store.customTemplates)?store.customTemplates:[];
function normalizeTemplateItemsMap(raw){
  const out={};
  for(const [aid,arr] of Object.entries(raw&&typeof raw==="object"?raw:{})){
    if(!Array.isArray(arr)||!arr.length)continue;
    const cleaned=arr.map(it=>({
      name:String(it?.name||"").trim(),
      qty:Math.max(0.1,Number(it?.qty)||1),
      ...(it?.unit&&it.unit!=="each"?{unit:String(it.unit).trim()}:{}),
      ...(it?.note?{note:String(it.note).trim()}:{})
    })).filter(it=>it.name);
    if(cleaned.length)out[aid]=cleaned;
  }
  return out
}
function getListTemplates(){
  const ov=store.templateOverrides||{};
  const builtIn=LIST_TEMPLATES.map(t=>{
    const custom=ov[t.id];
    if(!custom)return{...t,items:cloneData(t.items),builtIn:true,customized:false};
    return{
      id:t.id,
      name:String(custom.name||t.name).trim()||t.name,
      description:custom.description!==undefined?String(custom.description):t.description,
      items:normalizeTemplateItemsMap(custom.items||t.items),
      builtIn:true,
      customized:true
    }
  });
  const customList=(store.customTemplates||[]).filter(t=>t&&t.id).map(t=>({
    id:String(t.id),
    name:String(t.name||"Custom template").trim()||"Custom template",
    description:String(t.description||""),
    items:normalizeTemplateItemsMap(t.items),
    builtIn:false,
    customized:false
  }));
  return[...builtIn,...customList]
}
function saveListTemplate(draft){
  if(typeof window!=="undefined"&&window.AisleHouseholdSync&&typeof window.AisleHouseholdSync.canSaveAndShare==="function"&&!window.AisleHouseholdSync.canSaveAndShare()){
    window.AisleHouseholdSync.promptSignInForFeature?.("Sign in to save templates","Saving or editing templates requires Google Sign-In.");
    return null;
  }
  const rawId=String(draft?.id||"").trim();
  const isBuiltIn=LIST_TEMPLATES.some(t=>t.id===rawId);
  const id=rawId||`tmpl-${Date.now()}`;
  const baseBuiltIn=isBuiltIn?LIST_TEMPLATES.find(t=>t.id===id):null;
  const cleanName=String(draft?.name||baseBuiltIn?.name||"Custom template").trim()||(baseBuiltIn?.name||"Custom template");
  const cleanDesc=String(draft?.description??baseBuiltIn?.description??"").trim();
  const cleanItems=normalizeTemplateItemsMap(draft?.items);
  if(isBuiltIn){
    store.templateOverrides=store.templateOverrides||{};
    store.templateOverrides[id]={name:cleanName,description:cleanDesc,items:cleanItems};
  }else{
    store.customTemplates=Array.isArray(store.customTemplates)?store.customTemplates:[];
    const idx=store.customTemplates.findIndex(t=>t.id===id);
    const entry={id,name:cleanName,description:cleanDesc,items:cleanItems};
    if(idx>=0)store.customTemplates[idx]=entry;
    else store.customTemplates.push(entry);
  }
  saveStore();
  const saved=getListTemplates().find(t=>t.id===id);
  window.dispatchEvent(new CustomEvent("aislemate-templates-updated",{detail:{template:saved}}));
  return saved
}
function resetOrDeleteTemplate(id){
  if(typeof window!=="undefined"&&window.AisleHouseholdSync&&typeof window.AisleHouseholdSync.canSaveAndShare==="function"&&!window.AisleHouseholdSync.canSaveAndShare()){
    window.AisleHouseholdSync.promptSignInForFeature?.("Sign in to manage templates","Editing or deleting saved templates requires Google Sign-In.");
    return;
  }
  const isBuiltIn=LIST_TEMPLATES.some(t=>t.id===id);
  if(isBuiltIn){
    if(store.templateOverrides)delete store.templateOverrides[id];
  }else if(Array.isArray(store.customTemplates)){
    store.customTemplates=store.customTemplates.filter(t=>t.id!==id);
  }
  saveStore();
  window.dispatchEvent(new CustomEvent("aislemate-templates-updated",{detail:{id,deleted:!isBuiltIn,reset:isBuiltIn}}));
}
function saveListAsTemplate(sourceList=activeList(),customName=""){
  const list=sourceList||activeList();
  const items={};
  for(const sec of (list?.sections||[])){
    if(Array.isArray(sec.items)&&sec.items.length){
      items[sec.id]=sec.items.map(it=>({
        name:it.name,
        qty:Number(it.qty)||1,
        ...(it.unit&&it.unit!=="each"?{unit:it.unit}:{}),
        ...(it.note?{note:it.note}:{})
      }));
    }
  }
  const nm=String(customName||list?.name||"Saved shop template").trim()||"Saved shop template";
  return saveListTemplate({name:nm,description:`Saved from “${list?.name||nm}”`,items})
}
let _noListPlaceholder=null;
function noListPlaceholder(){
  if(!_noListPlaceholder){
    _noListPlaceholder={id:"",name:"No list selected",storeId:typeof selectedSupermarket!=="undefined"?selectedSupermarket:"tesco",meals:[],sections:emptySections(),done:[],_done:new Set(),_isPlaceholder:true,aisleVersion:AISLE_VERSION};
  }
  _noListPlaceholder.sections=emptySections();
  _noListPlaceholder.done=[];
  _noListPlaceholder._done=new Set();
  _noListPlaceholder.meals=[];
  return _noListPlaceholder
}
function activeList(){
  if(store.noListSelected||!store.lists.length)return noListPlaceholder();
  return store.lists.find(l=>l.id===store.activeId)||store.lists[0]
}
function sections(){return activeList().sections}
function doneSet(){const list=activeList();if(!(list._done instanceof Set))list._done=new Set(list.done||[]);return list._done}
function persistDone(){const list=activeList();if(!list._isPlaceholder)list.done=[...doneSet()];saveStore()}
const $=s=>document.querySelector(s);
const listNameEl=$("#listName"),countEl=$("#count"),progBar=$("#progBar"),guideEl=$("#guide"),guideText=$("#guideText"),avatar=$("#avatar"),shoutEl=$("#shout");
const secTitle=$("#secTitle"),secMeta=$("#secMeta"),secItems=$("#secItems"),btnNext=$("#btnNext"),btnPrev=$("#btnPrev");
const viewTour=$("#viewTour"),viewList=$("#viewList"),viewLists=$("#viewLists"),fullList=$("#fullList"),listsContainer=$("#listsContainer");
const pip=$("#pip"),camVideo=$("#camVideo"),hostTip=$("#hostTip");
const supermarketSelect=$("#supermarketSelect"),productSearch=$("#productSearch"),productQty=$("#productQty"),productResults=$("#productResults"),productStatus=$("#productStatus");
function browseAddQty(){return Math.max(1,Math.min(99,parseInt(productQty?.value,10)||1));}
const productRetry=$("#productRetry"),mealSearch=$("#mealSearch"),mealRetry=$("#mealRetry"),mealStatus=$("#mealStatus"),mealResults=$("#mealResults"),plannedMeals=$("#plannedMeals"),mealPlan=$("#mealPlan");
const MEAL_CACHE_KEY="aislemate-meal-search-v1",PRODUCT_CACHE_KEY="aislemate-product-search-v1";
const OFFLINE_PRODUCTS=OfflineData.fallbackProducts;
const RETAILERS={
  tesco:{name:"Tesco",tags:["tesco"]},
  sainsburys:{name:"Sainsbury’s",tags:["sainsbury-s","sainsburys","sainsbury"]},
  asda:{name:"Asda",tags:["asda"]},
  morrisons:{name:"Morrisons",tags:["morrisons"]},
  aldi:{name:"Aldi",tags:["aldi"]},
  lidl:{name:"Lidl",tags:["lidl"]},
  waitrose:{name:"Waitrose",tags:["waitrose"]},
  "marks-and-spencer":{name:"M&S Food",tags:["marks-and-spencer","marks-spencer","m-s"]},
  coop:{name:"Co-op",tags:["co-op","coop"]},
  iceland:{name:"Iceland",tags:["iceland"]},
  supervalu:{name:"SuperValu",tags:["supervalu","super-valu"]},
  centra:{name:"Centra",tags:["centra"]}
};
let selectedSupermarket=readMigratedKey(SHOP_KEY,LEGACY_SHOP_KEY,"tesco")||"tesco";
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
function remainingIn(sec){const done=doneSet();const miss=new Set(Array.isArray(activeList()?.missing)?activeList().missing:[]);return sec.items.filter(it=>!done.has(itemKey(sec.id,it.name))&&!miss.has(itemKey(sec.id,it.name)))}
function getSharedOwnerInfo(listId) {
  if (window.AisleHouseholdSync && typeof window.AisleHouseholdSync.getListOwnerInfo === "function") {
    return window.AisleHouseholdSync.getListOwnerInfo(listId);
  }
  return { isShared: String(listId || "").indexOf("s~") === 0, ownerUid: "", ownerName: "Household" };
}

function updateHeader(){
  const headerLabelEl = document.querySelector(".header-list-label");
  const progRowEl = document.getElementById("progRow");
  if(store.noListSelected||!store.lists.length){
    listNameEl.textContent="No list selected";
    listNameEl.classList.remove("shared");
    listNameEl.setAttribute("aria-label","No list selected. Choose or create a list");
    if(headerLabelEl){headerLabelEl.textContent="Current shopping list";headerLabelEl.classList.remove("shared")}
    countEl.textContent="Pick or create a list to get started";
    progBar.style.width="0%";
    if(progRowEl)progRowEl.hidden=true;
    syncHeaderShareBtn();
    window._amSyncListLogBtn?.(null);
    return;
  }
  const list=activeList();
  syncListMealsWithSections(list);
  window._amSyncPlannerBadge?.();
  const ownerInfo=getSharedOwnerInfo(list.id);
  listNameEl.textContent=list.name;
  listNameEl.classList.toggle("shared",Boolean(ownerInfo.isShared));
  if(headerLabelEl){
    headerLabelEl.textContent=ownerInfo.isShared?`${ownerInfo.ownerName}’s list`:"Current shopping list";
    headerLabelEl.classList.toggle("shared",Boolean(ownerInfo.isShared));
  }
  listNameEl.setAttribute("aria-label",ownerInfo.isShared?`Current shared list from ${ownerInfo.ownerName}: ${list.name}. Switch or add a list`:`Current list: ${list.name}. Switch or add a list`);
  const n=doneCount(),total=totalItems();
  const pct=total?Math.round((n/total)*100):0;
  countEl.textContent=total===0?"Empty list":n===total?"All done · "+total:n+" of "+total+" in trolley";
  progBar.style.width=pct+"%";
  if(progRowEl)progRowEl.hidden=total===0;
  syncHeaderShareBtn();
  if(window._amSyncListLogBtn)window._amSyncListLogBtn(list,ownerInfo);
  // Single source of truth: header, sticky bar and budget card all
  // derive from totalItems()/doneCount()/basketTotal() on the same
  // active list; refresh sticky on every header update so counts
  // can never go stale relative to each other.
  if(window._amUpdateStickyTotalBar)window._amUpdateStickyTotalBar();
}

function syncHeaderShareBtn() {
  if (window.AisleHouseholdSync && typeof window.AisleHouseholdSync.syncHeaderBtn === "function") {
    window.AisleHouseholdSync.syncHeaderBtn();
  }
}

let voiceOn=readMigratedKey(VOICE_ON_KEY,LEGACY_VOICE_ON_KEY,"0")==="1";
let selectedVoiceURI=readMigratedKey(VOICE_URI_KEY,LEGACY_VOICE_URI_KEY,"");
const voiceSelect=$("#voiceSelect"),voiceHelp=$("#voiceHelp");
let neuralVoices=[
  {id:"en-GB-LibbyNeural",name:"Libby",accent:"UK",gender:"Female",tag:"Warm & friendly",default:true},
  {id:"en-GB-SoniaNeural",name:"Sonia",accent:"UK",gender:"Female",tag:"Clear & calm"},
  {id:"en-GB-RyanNeural",name:"Ryan",accent:"UK",gender:"Male",tag:"Natural & upbeat"},
  {id:"en-GB-HollieNeural",name:"Hollie",accent:"UK",gender:"Female",tag:"Bright & natural"},
  {id:"en-GB-OliverNeural",name:"Oliver",accent:"UK",gender:"Male",tag:"Friendly & steady"},
  {id:"en-IE-EmilyNeural",name:"Emily",accent:"IE",gender:"Female",tag:"Warm Irish"},
  {id:"en-AU-NatashaNeural",name:"Natasha",accent:"AU",gender:"Female",tag:"Easy-going Aussie"},
  {id:"en-US-AvaNeural",name:"Ava",accent:"US",gender:"Female",tag:"Expressive & smooth"},
];
let neuralAvailable=location.protocol!=="file:";
let ttsAudioCtx=null,ttsSource=null,ttsBlobAudio=null,ttsBlobUrl="",ttsAbort=null,ttsReqSeq=0;
let ttsVoiceStatus={kind:"idle",message:"",voice:""};
const ttsBufCache=new Map(),TTS_BUF_LIMIT=40;
function emitVoiceStatus(kind,message="",voice=""){
  ttsVoiceStatus={kind,message,voice};
  window.dispatchEvent(new CustomEvent("aislemate-voice-status",{detail:ttsVoiceStatus}));
}
function ensureAudioCtx(){
  const Ctx=window.AudioContext||window.webkitAudioContext;
  if(!Ctx)return null;
  if(!ttsAudioCtx)try{ttsAudioCtx=new Ctx()}catch{return null}
  if(ttsAudioCtx.state==="suspended")try{ttsAudioCtx.resume()}catch{}
  return ttsAudioCtx;
}
function stopSpeech(){
  ttsReqSeq++;
  if(ttsAbort){try{ttsAbort.abort()}catch{}ttsAbort=null}
  if(ttsSource){try{ttsSource.onended=null;ttsSource.stop()}catch{}ttsSource=null}
  if(ttsBlobAudio){try{ttsBlobAudio.onended=null;ttsBlobAudio.onerror=null;ttsBlobAudio.pause()}catch{}ttsBlobAudio=null}
  if(ttsBlobUrl){try{URL.revokeObjectURL(ttsBlobUrl)}catch{}ttsBlobUrl=""}
  if(window.speechSynthesis)try{speechSynthesis.cancel()}catch{}
  if(window.NativeTts?.stop)try{window.NativeTts.stop()}catch{}
}
function prettyVoiceLabel(voice){
  const raw=String(voice.name||"").trim(),lang=String(voice.lang||"");
  const accent=/^en[-_]GB/i.test(lang)?"British":/^en[-_]IE/i.test(lang)?"Irish":/^en[-_]AU/i.test(lang)?"Australian":/^en[-_]NZ/i.test(lang)?"New Zealand":/^en[-_]US/i.test(lang)?"US":"English";
  const online=/network|online|natural|neural/i.test(raw)||voice.localService===false;
  const mode=online?"HD":"Offline";
  // Map Google/Android engine codes to clear, friendly human labels (never raw letter codes)
  const androidMatch=raw.match(/^en-[a-z]{2}-x-([a-z0-9]+)-(local|network)$/i);
  if(androidMatch){
    const code=androidMatch[1].toLowerCase();
    const isHd=androidMatch[2].toLowerCase()==="network";
    const quality=isHd?"HD":"Offline";
    const friendly={
      gba:"British Female — Warm",
      gbb:"British Male — Calm",
      gbc:"British Female — Soft",
      gbd:"British Male — Deep",
      gbe:"British Female — Clear",
      gbf:"British Female — Bright",
      gbg:"British Female — Steady",
      gbh:"British Male — Friendly",
      rjs:"British Male — Natural",
      fis:"British Female — Gentle",
      iol:"Irish Female — Warm",
      iob:"Irish Male — Calm",
      aua:"Australian Female",
      aub:"Australian Male",
      auc:"Australian Female — Bright",
      aud:"Australian Male — Warm",
      sfg:"US Female — Clear",
      tpd:"US Male — Calm",
      tpf:"US Female — Bright",
      tpc:"US Female — Soft",
    };
    if(friendly[code])return `${friendly[code]} (${quality})`;
    const isMale=/\b(male|man|boy)\b/i.test(raw);
    return `${accent}${isMale?" Male":""} (${quality})`;
  }
  const googleUk=/^Google\s+UK\s+English\s+(Female|Male)$/i.exec(raw);
  if(googleUk)return `British ${googleUk[1]} (${mode})`;
  const googleUs=/^Google\s+US\s+English$/i.exec(raw);
  if(googleUs)return `US English (${mode})`;
  const clean=raw
    .replace(/^Microsoft\s+/i,"")
    .replace(/\s+Online\s*\(Natural\)\s*-\s*English.*$/i,"")
    .replace(/\s*-\s*English.*$/i,"")
    .replace(/\s*\((?:United Kingdom|United States|Ireland|Australia|New Zealand|Enhanced|Premium|Compact)\)/gi,"")
    .replace(/\b(en[-_][a-z]{2})\b/gi,"")
    .replace(/\s+/g," ")
    .trim();
  const isGenericCode=/^(voice\s*[a-z0-9]{1,4}|x-[a-z0-9]+|local|network|default|phone\s*voice)$/i.test(clean);
  if(!clean||isGenericCode){
    return `${accent} (${mode})`;
  }
  return `${clean} · ${accent} (${mode})`;
}
function scoreDeviceVoice(v){
  const lang=String(v.lang||""),name=String(v.name||"");
  let s=0;
  if(/^en[-_]GB/i.test(lang))s+=200;
  else if(/^en[-_]IE/i.test(lang))s+=90;
  else if(/^en[-_](AU|NZ)/i.test(lang))s+=75;
  else if(/^en([_-]|$)/i.test(lang))s+=30;
  if(/natural|neural/i.test(name))s+=55;
  if(/network|online|premium|enhanced/i.test(name))s+=35;
  if(/libby|sonia|ryan|hollie|oliver|serena|kate|daniel|martha|arthur|gba|gbb|rjs|gbe/i.test(name))s+=24;
  if(v.localService===false)s+=10;
  if(/compact|espeak|robot/i.test(name))s-=40;
  return s;
}
function getNativeAndroidVoices(){
  if(!window.NativeTts?.getVoicesJson)return[];
  try{
    const parsed=JSON.parse(window.NativeTts.getVoicesJson()||"[]");
    return Array.isArray(parsed)?parsed:[];
  }catch{return[]}
}
function getRankedEnglishVoices(){
  const webVoices=window.speechSynthesis?.getVoices?speechSynthesis.getVoices():[];
  const voices=webVoices.length?webVoices:getNativeAndroidVoices();
  return voices.filter(v=>/^en([_-]|$)/i.test(v.lang)).sort((a,b)=>scoreDeviceVoice(b)-scoreDeviceVoice(a));
}
function syncVoiceBtn(){
 const b=document.querySelector("#btnVoice");
 if(!b)return;
 b.textContent=voiceOn?"Voice on":"Voice off";
 b.classList.toggle("active",voiceOn);
 b.setAttribute("aria-pressed",String(voiceOn));
}
function refreshVoiceOptions(){
  const selected=selectedVoiceURI||voiceSelect.value;
  voiceSelect.replaceChildren(new Option("Automatic (best British voice)",""));
  if(neuralAvailable&&neuralVoices.length){
    const hdGroup=document.createElement("optgroup");hdGroup.label="Natural British & English voices (Free · HD)";
    for(const v of neuralVoices)hdGroup.append(new Option(`${v.name} — ${v.tag}`,`neural:${v.id}`));
    voiceSelect.add(hdGroup);
  }
  const english=getRankedEnglishVoices();
  if(english.length){
    const nativeGroup=document.createElement("optgroup");nativeGroup.label="Phone & offline voices";
    for(const voice of english)nativeGroup.append(new Option(prettyVoiceLabel(voice),voice.voiceURI));
    voiceSelect.add(nativeGroup);
  }
  voiceSelect.disabled=false;
  const optionExists=[...voiceSelect.options].some(option=>option.value===selected);
  voiceSelect.value=optionExists?selected:"";
  voiceHelp.textContent=neuralAvailable
    ?"HD voices are free and sound natural online. If signal drops in a shop, AisleAgent switches to your best phone voice automatically."
    :english.length
      ?"Uses voices installed on your device. Automatic picks the clearest British English voice available."
      :"No English voices are currently available on this device.";
  window.dispatchEvent(new CustomEvent("aislemate-voices-updated"));
}
function speakDevice(text,preferredURI="",isFallback=false){
  const english=getRankedEnglishVoices();
  const voice=english.find(v=>v.voiceURI===preferredURI)||english.find(v=>v.name===preferredURI)||english[0];
  if(window.NativeTts?.speakVoice){
    try{window.NativeTts.speakVoice(text,voice?voice.voiceURI:"")}catch{}
    emitVoiceStatus(
      isFallback?"fallback":"device",
      isFallback?"HD voice unavailable — using phone voice.":(voice?`Playing ${prettyVoiceLabel(voice)}`:"Playing phone voice"),
      voice?voice.voiceURI:""
    );
    return;
  }
  if(!window.speechSynthesis)return;
  const u=new SpeechSynthesisUtterance(text);u.rate=.96;u.pitch=1.0;
  if(voice){u.voice=voice;u.lang=voice.lang||"en-GB";u.voiceURI=voice.voiceURI||""}
  else{u.lang="en-GB"}
  try{speechSynthesis.cancel();speechSynthesis.speak(u)}catch{}
  if(isFallback){
    emitVoiceStatus("fallback","HD voice couldn't load — using your phone voice instead.",voice?voice.voiceURI:"");
  }else{
    emitVoiceStatus("device",voice?`Playing ${prettyVoiceLabel(voice)}`:"Playing phone voice",voice?voice.voiceURI:"");
  }
}
function playMp3Bytes(bytes,seq,voiceId,line){
  if(seq!==ttsReqSeq)return;
  const meta=neuralVoices.find(v=>v.id===voiceId);
  const label=meta?`${meta.name} (${meta.accent} HD)`:"HD voice";
  const ctx=ensureAudioCtx();
  const playWithBlob=()=>{
    if(seq!==ttsReqSeq)return;
    try{
      const blob=new Blob([bytes],{type:"audio/mpeg"});
      const url=URL.createObjectURL(blob);
      const audio=new Audio(url);
      ttsBlobAudio=audio;
      ttsBlobUrl=url;
      audio.onended=()=>{if(seq===ttsReqSeq){if(ttsBlobUrl===url){try{URL.revokeObjectURL(url)}catch{}ttsBlobUrl=""}ttsBlobAudio=null}};
      audio.onerror=()=>{if(seq===ttsReqSeq)speakDevice(line,"",true)};
      const p=audio.play();
      if(p&&typeof p.then==="function"){
        p.then(()=>{if(seq===ttsReqSeq)emitVoiceStatus("hd",`Playing ${label}`,voiceId)})
         .catch(()=>{if(seq===ttsReqSeq)speakDevice(line,"",true)});
      }else{
        emitVoiceStatus("hd",`Playing ${label}`,voiceId);
      }
    }catch{
      if(seq===ttsReqSeq)speakDevice(line,"",true);
    }
  };
  if(ctx&&typeof ctx.decodeAudioData==="function"){
    try{
      const copy=bytes.slice(0);
      const dec=ctx.decodeAudioData(copy);
      const onDecoded=buf=>{
        if(seq!==ttsReqSeq)return;
        const src=ctx.createBufferSource();
        src.buffer=buf;
        src.connect(ctx.destination);
        ttsSource=src;
        src.onended=()=>{if(ttsSource===src)ttsSource=null};
        src.start(0);
        emitVoiceStatus("hd",`Playing ${label}`,voiceId);
      };
      if(dec&&typeof dec.then==="function")dec.then(onDecoded).catch(playWithBlob);
      return;
    }catch{}
  }
  playWithBlob();
}
function speak(text,{force=false,voiceOverride}={}){
  const line=String(text||"").replace(/confetti/gi, "celebrations").trim();
  if(!line||(!voiceOn&&!force))return;
  stopSpeech();
  const seq=ttsReqSeq;
  const choice=voiceOverride!==undefined?voiceOverride:selectedVoiceURI;
  const wantNeural=neuralAvailable&&choice.startsWith("neural:")?choice.slice(7):choice===""?(neuralAvailable&&navigator.onLine?"en-GB-LibbyNeural":null):null;
  if(wantNeural&&location.protocol!=="file:"&&navigator.onLine){
    ensureAudioCtx();
    const shortLine=line.slice(0,300);
    const cacheKey=`${wantNeural}|${shortLine}`;
    const cached=ttsBufCache.get(cacheKey);
    if(cached){
      playMp3Bytes(cached,seq,wantNeural,line);
      return;
    }
    const meta=neuralVoices.find(v=>v.id===wantNeural);
    emitVoiceStatus("loading",`Loading ${meta?meta.name:"HD voice"}…`,wantNeural);
    const ac=typeof AbortController!=="undefined"?new AbortController():null;
    ttsAbort=ac;
    const url=`./tts?voice=${encodeURIComponent(wantNeural)}&text=${encodeURIComponent(shortLine)}`;
    fetch(url,{signal:ac?ac.signal:undefined})
      .then(res=>{
        if(!res.ok)throw new Error(`HTTP ${res.status}`);
        const ct=(res.headers.get("content-type")||"").toLowerCase();
        if(!ct.includes("audio"))throw new Error(`Unexpected content-type: ${ct}`);
        return res.arrayBuffer();
      })
      .then(buf=>{
        if(seq!==ttsReqSeq)return;
        if(!buf||!buf.byteLength)throw new Error("Empty audio");
        ttsBufCache.set(cacheKey,buf);
        if(ttsBufCache.size>TTS_BUF_LIMIT){
          const oldest=ttsBufCache.keys().next().value;
          if(oldest!==undefined)ttsBufCache.delete(oldest);
        }
        playMp3Bytes(buf,seq,wantNeural,line);
      })
      .catch(err=>{
        if(seq!==ttsReqSeq||(err&&err.name==="AbortError"))return;
        speakDevice(line,"",true);
      });
    return;
  }
  speakDevice(line,choice.startsWith("neural:")?"":choice,false);
}
if(!window.speechSynthesis&&window.NativeTts){
  window.speechSynthesis={
    getVoices:getNativeAndroidVoices,
    cancel:()=>{try{window.NativeTts.stop()}catch{}},
    addEventListener:()=>{},
    _fireVoicesChanged:refreshVoiceOptions,
  };
}
window.AisleMateVoice={
  isEnabled:()=>voiceOn,
  setEnabled:on=>{voiceOn=!!on;if(canSaveAndShare()){try{localStorage.setItem(VOICE_ON_KEY,voiceOn?"1":"0")}catch{}}if(!voiceOn)stopSpeech();syncVoiceBtn();window.dispatchEvent(new CustomEvent("aislemate-voices-updated"))},
  getSelected:()=>selectedVoiceURI,
  select:uri=>{stopSpeech();selectedVoiceURI=uri||"";if(canSaveAndShare()){try{localStorage.setItem(VOICE_URI_KEY,selectedVoiceURI)}catch{}}refreshVoiceOptions()},
  getNeuralVoices:()=>neuralVoices,
  isNeuralAvailable:()=>neuralAvailable,
  getDeviceVoices:getRankedEnglishVoices,
  getStatus:()=>ttsVoiceStatus,
  prettyVoiceLabel,
  speak,
  speakOnce,
  resetLastSpoken:()=>{lastSpokenLine=""},
  stop:stopSpeech,
  refresh:refreshVoiceOptions,
};
if(location.protocol!=="file:"){
  fetch("./tts-voices").then(r=>r.ok?r.json():null).then(data=>{
    if(data?.voices?.length){neuralVoices=data.voices;neuralAvailable=true;refreshVoiceOptions()}
    else{neuralAvailable=false;refreshVoiceOptions()}
  }).catch(()=>{neuralAvailable=false;refreshVoiceOptions()});
}
let lastSpokenLine="",softSkipArmedFor=-1;
function setGuide(msg,{shout=false,gentle=false,face}={}){
  guideText.textContent=msg;
  if(face&&avatar)avatar.textContent=face;
  if(guideEl){
    guideEl.classList.remove("shout","gentle");
    if(shout){void guideEl.offsetWidth;guideEl.classList.add("shout")}
    else if(gentle){guideEl.classList.add("gentle")}
  }
  if(shoutEl)shoutEl.classList.remove("show");
}
function speakOnce(msg){
  if(!msg||msg===lastSpokenLine)return;
  lastSpokenLine=msg;
  speak(msg);
}
const LINES={
  start:["Following your floor plan. Let’s go.","Tick items as you grab them."],
  complete:["Done here. Next aisle.","All clear — onward.","Nice. Keep moving."],
  almost:["Nearly done here."],
  forget:[
    (i)=>`Hold on — you still need ${i}! Grab it, or tap All aisles to go back.`,
    (i)=>`Oi, don’t leave ${i} behind! Tick it off, or tap All aisles.`,
    (i)=>`Not yet — missing: ${i}. You can’t move on yet — tap All aisles to go back.`
  ],
  allDone:["That’s the lot. Head to the tills.","All done. Nice work."],
  cameraOn:["Barcode scanner on."],
  add:["Added"],
  switch:["Switched list.","List ready."]
};
function random(a){return a[Math.floor(Math.random()*a.length)]}
function renderItemRow(sec,it,opts={}){
  const key=itemKey(sec.id,it.name),done=doneSet(),label=document.createElement("label");label.className="item";
  const cb=document.createElement("input");cb.type="checkbox";cb.checked=done.has(key);
  cb.addEventListener("change",()=>{
    const qty=Number(it.qty)||1;
    if(cb.checked&&qty>1&&cb.dataset.qtyOk!=="1"&&typeof window._amConfirm==="function"){
      cb.checked=false;
      cb.dataset.qtyConfirm="1";
      window._amConfirm(`Have you got all ${qty}?`,`Mark “${it.name}” (×${qty}) as in the trolley?`,`Yes, got all ${qty}`,()=>{
        cb.dataset.qtyOk="1";
        cb.checked=true;
        cb.dispatchEvent(new Event("change"));
        delete cb.dataset.qtyOk;
      });
      return;
    }
    delete cb.dataset.qtyConfirm;
    if(cb.checked)done.add(key);else done.delete(key);
    persistDone();updateHeader();refreshCurrent();
    if(opts.onChange)opts.onChange();
    if(typeof toast==="function"){
      toast(cb.checked?`✓ In the trolley — ${it.name}`:`↩ Back on the list — ${it.name}`,()=>{
        if(cb.checked)done.delete(key);else done.add(key);
        persistDone();updateHeader();refreshCurrent();
        if(opts.onChange)opts.onChange();
      });
    }
  });
  const body=document.createElement("div");body.className="item-body";
  const nameEl=document.createElement("div");nameEl.className="item-name";nameEl.append(document.createTextNode(it.name));
  if(it.qty>1||it.unit&&it.unit!=="each"){const q=document.createElement("span");q.className="qty";q.textContent=it.unit&&it.unit!=="each"?`${it.qty}${it.unit}`:"×"+it.qty;nameEl.append(q)}
  body.append(nameEl);
  const itemNotes=[it.note,it.sourceSupermarket?`Catalog: ${RETAILERS[it.sourceSupermarket]?.name||it.sourceSupermarket}`:""].filter(Boolean);
  if(itemNotes.length){const note=document.createElement("small");note.className="item-note";note.textContent=itemNotes.join(" · ");if(/Substituted for /.test(it.note||""))note.dataset.sub="1";body.append(note)}
  const actions=document.createElement("div");actions.className="item-actions";
  if(opts.allowQty){
    const uom=it.unit||"each";
    const stepCfg=ShoppingCore.getUnitStepConfig?ShoppingCore.getUnitStepConfig(uom):{step:1};
    const minus=document.createElement("button");minus.type="button";minus.className="qty-btn";minus.textContent="−";
    minus.setAttribute("aria-label",`Decrease ${it.name} by ${stepCfg.step} ${uom}`);
    minus.addEventListener("click",e=>{
      e.preventDefault();
      const next=ShoppingCore.stepItemQty?ShoppingCore.stepItemQty(it.qty,uom,-1):Math.max(0,(Number(it.qty)||1)-1);
      if(next<=0){
        const idx=sec.items.indexOf(it);
        if(idx>=0){sec.items.splice(idx,1)}
        done.delete(key);
        persistDone();updateHeader();refreshCurrent();
        if(typeof toast==="function")toast(`Removed “${it.name}” from list.`);
      }else{
        it.qty=next;
        saveStore();refreshCurrent();
      }
      if(opts.onChange)opts.onChange()
    });
    const plus=document.createElement("button");plus.type="button";plus.className="qty-btn";plus.textContent="+";
    plus.setAttribute("aria-label",`Increase ${it.name} by ${stepCfg.step} ${uom}`);
    plus.addEventListener("click",e=>{
      e.preventDefault();
      const prevQty=it.qty;
      it.qty=ShoppingCore.stepItemQty?ShoppingCore.stepItemQty(it.qty,uom,1):(Number(it.qty)||1)+1;
      if(ShoppingCore.untickIfQtyIncreased)ShoppingCore.untickIfQtyIncreased(activeList(),sec.id,it.name,prevQty,uom,it.qty,uom);
      persistDone();refreshCurrent();if(opts.onChange)opts.onChange()
    });
    actions.append(minus,plus)
  }
  label.append(cb,body,actions);return label
}
function refreshCurrent(){
  updateHeader();const secs=sections();
  if(aisleIndex<0){softSkipArmedFor=-1;secTitle.textContent="Ready?";secMeta.textContent="Aisles follow your store layout.";secItems.innerHTML="";btnPrev.disabled=true;btnNext.textContent="Start shopping";btnNext.disabled=secs.every(s=>s.items.length===0);return}
  if(aisleIndex>=secs.length){softSkipArmedFor=-1;secTitle.textContent="All done";secMeta.textContent="Everything on this list has been checked off.";secItems.innerHTML="";btnNext.textContent="Finish";btnNext.disabled=true;btnPrev.disabled=false;const doneLine=random(LINES.allDone);setGuide(doneLine,{gentle:false});speakOnce(doneLine);return}
  const sec=secs[aisleIndex],left=remainingIn(sec);
  secTitle.textContent=sec.title;secMeta.textContent=`Aisle ${aisleIndex+1} of ${secs.length}${sec.tip?` · ${sec.tip}`:""}`;secItems.innerHTML="";
  if(!sec.items.length){const p=document.createElement("p");p.className="aisle-meta";p.textContent="Nothing needed in this aisle.";secItems.append(p)}
  else for(const it of sec.items)secItems.append(renderItemRow(sec,it,{onChange:()=>{softSkipArmedFor=-1;const still=remainingIn(sec);if(!still.length){const msg=random(LINES.complete);setGuide(msg);speakOnce(msg)}else if(still.length<=2)setGuide(`${random(LINES.almost)} Left: ${still.map(i=>i.name).join(", ")}.`)}}));
  btnPrev.disabled=aisleIndex<=0;btnNext.textContent=aisleIndex===secs.length-1?"Finish":"Next aisle";btnNext.disabled=false;
  if(sec.items.length&&!left.length)setGuide(random(LINES.complete));
  else if(sec.items.length)setGuide(`${left.length} item${left.length===1?"":"s"} left in this aisle.`);
  else setGuide("Nothing here — tap Next to continue.")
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
function cachedMealSuggestions(){
  try{
    const coveredCatalogIds=new Set((typeof HOUSE_MEALS!=="undefined"?HOUSE_MEALS:[]).map(m=>m.catalogRecipeId).filter(Boolean));
    const cache=JSON.parse(localStorage.getItem(MEAL_CACHE_KEY)||"{}"),seen=new Set(),meals=[];
    for(const entry of Object.values(cache)){
      for(const meal of entry.items||[]){
        if(!meal||!meal.id)continue;
        if(meal.attribution?.provider==="TheMealDB"||/^https?:\/\/(?:www\.)?themealdb\.com/i.test(meal.thumbnail||""))continue;
        if(coveredCatalogIds.has(meal.id))continue;
        if(!seen.has(meal.id)){seen.add(meal.id);meals.push(meal)}
      }
    }
    const bundled=Array.isArray(window.RECIPE_CATALOG?.recipes)?window.RECIPE_CATALOG.recipes:[];
    for(const meal of bundled){
      if(meal&&meal.id&&!coveredCatalogIds.has(meal.id)&&!seen.has(meal.id)){seen.add(meal.id);meals.push(meal)}
    }
    return ShoppingCore.rankRecipes(ShoppingCore.deduplicateRecipes(meals),store.preferences,store.dietaryRequirements)
  }catch(error){console.warn("Saved recipes could not be loaded",error);return []}
}
function isValidMealImage(url){
  if(typeof window!=="undefined"&&window.RecipePhotoGuard?.isValidMealImage){
    return window.RecipePhotoGuard.isValidMealImage(url);
  }
  const s=String(url||"").trim();
  if(!s)return false;
  if(s.startsWith("data:")){
    return s.length<=65000&&/^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
  }
  return s.startsWith("https://")||s.startsWith("./")||s.startsWith("/");
}
function evaluateMealDietary(meal){
  if(typeof ShoppingCore.applyDietaryRestrictions==="function")return ShoppingCore.applyDietaryRestrictions(meal,store.dietaryRequirements);
  return{allowed:true,status:"suitable",violations:[],unknownIngredients:[],checkLabelNote:"Always check the label"}
}
function formatDietaryWarning(dietary){
  const parts=[];
  if(dietary.violations?.length)parts.push(`Not suitable for ${dietary.violations.join(", ")}`);
  if(dietary.unknownIngredients?.length){
    const sample=dietary.unknownIngredients.slice(0,3).join(", ")+(dietary.unknownIngredients.length>3?` (+${dietary.unknownIngredients.length-3} more)`:"");
    parts.push(`Unverified ingredients (${sample})`);
  }
  parts.push(dietary.checkLabelNote||"Always check the label");
  return parts.join(" · ");
}
// Recipe import: the Android app has no server, so it downloads the page natively and reads it here
window.__amHttp={};
function nativeFetchPage(url){
  return new Promise((resolve,reject)=>{
    const id=`r${Date.now()}${Math.random().toString(36).slice(2,6)}`;
    const timer=setTimeout(()=>{delete window.__amHttp[id];reject(new Error("The website took too long to respond"))},25000);
    window.__amHttp[id]=(error,body)=>{clearTimeout(timer);delete window.__amHttp[id];error?reject(new Error(error)):resolve(body)};
    window.NativeHttp.get(id,url)
  })
}
function parseRecipeHtml(html){
  const doc=new DOMParser().parseFromString(html,"text/html");
  const clean=v=>new DOMParser().parseFromString(String(v??""),"text/html").body.textContent.replace(/\s+/g," ").trim();
  const find=node=>{
    if(!node||typeof node!=="object")return null;
    if([].concat(node["@type"]).includes("Recipe"))return node;
    for(const child of Object.values(node)){const hit=find(child);if(hit)return hit}
    return null
  };
  let data=null;
  for(const script of doc.querySelectorAll('script[type="application/ld+json"]')){
    try{data=find(JSON.parse(script.textContent.replace(/[\u0000-\u001f]+/g," ")))}catch{}
    if(data)break
  }
  if(!data)throw new Error("No recipe details found on that page. Add the ingredients by hand.");
  const steps=v=>Array.isArray(v)?v.flatMap(steps):v&&typeof v==="object"?(v.itemListElement?steps(v.itemListElement):steps(v.text||v.name)):clean(v)?[clean(v)]:[];
  const image=[].concat(data.image||[])[0];
  return{
    name:clean(data.name),
    cuisine:[].concat(data.recipeCuisine||[]).map(clean).join(", "),
    ingredients:[].concat(data.recipeIngredient||data.ingredients||[]).map(clean).filter(Boolean),
    instructions:steps(data.recipeInstructions).map((t,i)=>`${i+1}. ${t}`).join("\n"),
    thumbnail:String((typeof image==="string"?image:image?.url)||"")
  }
}
async function importRecipe(link){
  if(window.NativeHttp)return parseRecipeHtml(await nativeFetchPage(link));
  const res=await fetch(`/api/scrape-recipe?url=${encodeURIComponent(link)}`);
  let data;
  try{data=await res.json()}catch{throw new Error("Link import isn't available here. It needs the Android app or the Node server.")}
  if(!res.ok||!data.success)throw new Error(data.error||"Failed to read the recipe");
  return data.recipe
}
function isRecipeBookmarked(meal){
  if(!meal)return false;
  store.bookmarkedRecipes=store.bookmarkedRecipes||[];
  return store.bookmarkedRecipes.includes(meal.id)||store.bookmarkedRecipes.includes(meal.name);
}
function toggleRecipeBookmark(meal){
  if(!meal)return;
  store.bookmarkedRecipes=store.bookmarkedRecipes||[];
  const key=meal.id||meal.name;
  const idx=store.bookmarkedRecipes.findIndex(x=>x===meal.id||x===meal.name);
  if(idx>=0){
    store.bookmarkedRecipes.splice(idx,1);
    if(typeof toast==="function")toast(`Removed “${meal.name}” from My Recipes`);
  }else{
    store.bookmarkedRecipes.push(key);
    if(typeof toast==="function")toast(`★ Saved “${meal.name}” to My Recipes`);
  }
  saveStore();
  searchMeals();
  if(typeof window.renderMyRecipesTab==="function")window.renderMyRecipesTab();
  if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();
}
window.isRecipeBookmarked=isRecipeBookmarked;
window.toggleRecipeBookmark=toggleRecipeBookmark;

let activeMealChip="All";
function filterMealsByChip(meals){
  const chip=activeMealChip||"All";
  if(chip==="All")return meals;
  return (meals||[]).filter(m=>{
    if(chip==="Quick")return (Number(m.totalTimeMins)||999)<=30;
    if(chip==="Veggie")return m.dietary?.vegetarian===true;
    if(chip==="Family")return /family/i.test(`${m.category||""} ${m.method||""}`);
    if(chip==="Baking")return /bake|cake|bread/i.test(`${m.category||""} ${m.name||""}`);
    if(chip==="Fakeaway")return /fakeaway|takeaway|burger|pizza|kebab/i.test(`${m.category||""} ${m.name||""}`);
    return true;
  });
}
function offerNearestMeals(query){
  const names=[...HOUSE_MEALS,...(window.RECIPE_CATALOG?.recipes||[])].map(m=>m.name).filter(Boolean);
  const q=String(query||"").toLowerCase();
  let best="",bestScore=99;
  for(const name of names){
    const n=name.toLowerCase();
    let dist=0,i=0,j=0;
    while(i<q.length&&j<n.length){if(q[i]===n[j]){i++;j++;}else{dist++;if(q.length>n.length)i++;else if(n.length>q.length)j++;else{i++;j++;}}}
    dist+=Math.abs(q.length-n.length);
    if(n.startsWith(q.slice(0,3)))dist=Math.min(dist,1);
    if(dist<bestScore){bestScore=dist;best=name;}
  }
  if(best&&bestScore<=2){
    const btn=document.createElement("button");btn.type="button";btn.className="list-btn";btn.textContent=`Did you mean ${best}?`;
    btn.onclick=()=>{mealSearch.value=best;searchMeals();};
    mealResults.append(btn);
    const heading=document.createElement("p");heading.textContent="Nearest matches";mealResults.append(heading);
    renderMealResults(houseMeals(best).slice(0,10));
  }
}
function populateMealFilters(){
  const host=document.getElementById("amMealFilters");
  if(!host||host.dataset.ready)return;
  host.dataset.ready="1";
  ["All","Quick","Veggie","Family","Baking","Fakeaway"].forEach(label=>{
    const chip=document.createElement("button");chip.type="button";chip.className="list-btn";chip.textContent=label;
    chip.style.minHeight="48px";
    chip.setAttribute("aria-pressed",String(label==="All"));
    chip.onclick=()=>{
      activeMealChip=label;
      [...host.children].forEach(c=>c.setAttribute("aria-pressed",String(c.textContent.replace(/^✓ /, "")===label)));
      chip.textContent=(label===activeMealChip?"✓ ":"")+label;
      window._amMealShown=40;
      searchMeals();
    };
    host.append(chip);
  });
}
populateMealFilters();
document.getElementById("amYourWeekLink")?.addEventListener("click",()=>window._amSwitchRecipeSubtab?.("planner"));
function createMealCardElement(meal,activeReqs){
  const isCommCard=meal.source==="user-community"||String(meal.id||"").startsWith("community-");
  const photoHiddenByReports=isCommCard&&meal.photoStatus==="hidden";
  const hasLoadedPhoto=!photoHiddenByReports&&isValidMealImage(meal.thumbnail);
  const expectsCommPhoto=isCommCard&&!photoHiddenByReports&&Boolean(meal.hasPhoto);
  const hasPhoto=hasLoadedPhoto||expectsCommPhoto;
  const compactComm=isCommCard&&!hasPhoto;
  const card=document.createElement("article");card.className=compactComm?"meal-card am-community-card":"meal-card";
  card.dataset.recipeId=meal.id;
  const starBtn=document.createElement("button");starBtn.type="button";
  const saved=isRecipeBookmarked(meal);
  starBtn.className="am-bookmark-btn"+(compactComm?"":" meal-card-fav")+(saved?" on":"");
  starBtn.setAttribute("aria-label",saved?`Remove ${meal.name} from My Recipes`:`Save ${meal.name} to My Recipes`);
  starBtn.setAttribute("aria-pressed",saved?"true":"false");
  starBtn.setAttribute("title",saved?"In My Recipes (tap to remove)":"Save to My Recipes");
  starBtn.innerHTML=saved
    ?'<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>'
    :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>';
  starBtn.addEventListener("click",e=>{e.stopPropagation();toggleRecipeBookmark(meal)});

  if(compactComm){
    const body=document.createElement("div");body.className="meal-card-body am-comm-body";
    const head=document.createElement("div");head.className="am-comm-title-row";
    const name=document.createElement("button");name.type="button";name.className="am-comm-title-btn";name.textContent=meal.name;
    name.setAttribute("aria-label",`View recipe ${meal.name}`);
    name.addEventListener("click",()=>openRecipe(meal));
    head.append(name,starBtn);
    const meta=document.createElement("div");meta.className="meal-card-meta";
    const metaParts=[];
    if(meal.cuisine)metaParts.push(meal.cuisine);
    metaParts.push(`${meal.servings||4} servings`,`${meal.ingredients.length} ingredients`);
    if(typeof isMealIncomplete==="function"&&isMealIncomplete(meal))metaParts.push("⚠️ Needs accompaniments");
    if(activeReqs.length)metaParts.push("Check label");
    meta.textContent=metaParts.join(" · ");
    body.append(head,meta);
    if(Array.isArray(meal.ingredients)&&meal.ingredients.length){
      const previewNames=meal.ingredients.slice(0,4).map(i=>i?.name||i?.display||String(i||"")).filter(Boolean);
      if(previewNames.length){
        const preview=document.createElement("div");preview.className="am-comm-card-preview";
        preview.textContent=`${previewNames.join(", ")}${meal.ingredients.length>4?"…":""}`;
        body.append(preview);
      }
    }
    if(meal.preferenceExplanation?.length){
      const explanation=document.createElement("div");explanation.className="meal-card-note";
      explanation.textContent=meal.preferenceExplanation.join(" · ");body.append(explanation);
    }
    const statusRow=document.createElement("div");statusRow.className="am-comm-meta-line";
    const warnTag=document.createElement("span");warnTag.className="am-comm-inline-warn";
    warnTag.textContent="⚠️ Check ingredients";
    const up=Math.max(0,Number(meal.upvotes)||0),down=Math.max(0,Number(meal.downvotes)||0);
    const voteTag=document.createElement("span");voteTag.className="am-comm-inline-vote";
    voteTag.textContent=(up||down)?`👍 ${up} · 👎 ${down}`:"New";
    statusRow.append(warnTag,voteTag);
    body.append(statusRow);
    const footer=document.createElement("div");footer.className="meal-card-footer am-comm-footer";
    const actions=document.createElement("div");actions.className="meal-card-actions";
    const view=document.createElement("button");view.type="button";view.className="list-btn";view.textContent="View";
    view.setAttribute("aria-label",`View recipe ${meal.name}`);
    view.addEventListener("click",()=>openRecipe(meal));
    const add=document.createElement("button");add.type="button";add.className="add-btn";add.textContent="+ Add";
    add.setAttribute("aria-label",`Add meal ${meal.name}`);
    const already=(activeList().meals||[]).some(item=>item.recipeId===meal.id);
    if(already){add.textContent="Add more";add.setAttribute("aria-label",`Add more ${meal.name} — top up ingredients`);}
    add.addEventListener("click",()=>addMealToList(meal, already?{direct:true,topUp:true}:{}));
    actions.append(view,add);
    footer.append(actions);
    body.append(footer);
    card.append(body);
    return card;
  }

  const media=document.createElement("div");media.className="meal-card-media";
  const openBtn=document.createElement("button");openBtn.type="button";openBtn.className="meal-card-open";
  openBtn.setAttribute("aria-label",`View recipe ${meal.name}`);
  openBtn.addEventListener("click",()=>openRecipe(meal));
  const attachCardPhoto=url=>{
    if(!isValidMealImage(url))return false;
    const image=document.createElement("img");image.src=url;image.alt=meal.name;image.loading="lazy";image.referrerPolicy="no-referrer";
    image.onerror=()=>{
      const placeholder=document.createElement("div");placeholder.className="meal-placeholder";placeholder.textContent=meal.emoji||"🍽️";
      openBtn.replaceChildren(placeholder);
      media.querySelector(".am-comm-media-flag")?.remove();
    };
    openBtn.replaceChildren(image);
    if(isCommCard&&!media.querySelector(".am-comm-media-flag")){
      const flagBtn=document.createElement("button");
      flagBtn.type="button";
      flagBtn.className="am-comm-media-flag";
      flagBtn.setAttribute("aria-label",`Report photo for ${meal.name}`);
      flagBtn.title="Report photo";
      flagBtn.textContent="⚑ Report";
      flagBtn.addEventListener("click",e=>{e.stopPropagation();openReportCommunityPhotoDialog(meal);});
      media.append(flagBtn);
    }
    return true;
  };
  if(hasLoadedPhoto){
    attachCardPhoto(meal.thumbnail);
  }else{
    const placeholder=document.createElement("div");placeholder.className="meal-placeholder";placeholder.textContent=meal.emoji||"🍽️";openBtn.append(placeholder);
    if(expectsCommPhoto){
      ensureCommunityPhotoLoaded(meal).then(url=>{
        if(url&&card.isConnected&&meal.photoStatus!=="hidden"){
          attachCardPhoto(url);
        }
      }).catch(()=>{});
    }
  }
  media.append(openBtn,starBtn);
  card.append(media);

  const body=document.createElement("div");body.className="meal-card-body";
  const copy=document.createElement("div");copy.className="meal-card-copy";
  const name=document.createElement("div");name.className="meal-card-name";name.textContent=meal.name;
  name.addEventListener("click",()=>openRecipe(meal));
  copy.append(name);
  const meta=document.createElement("div");meta.className="meal-card-meta";
  const metaParts=[];
  if(meal.category||meal.cuisine)metaParts.push(meal.category||meal.cuisine);
  metaParts.push(`${meal.servings||4} servings`,`${meal.ingredients.length} ingredients`);
  if(isCommCard){
    const netVotes=(Number(meal.upvotes)||0)-(Number(meal.downvotes)||0);
    if(netVotes!==0)metaParts.push(netVotes>0?`👍 +${netVotes}`:`👎 ${netVotes}`);
    metaParts.push("⚠️ Community · please check");
  }
  if(typeof isMealIncomplete==="function"&&isMealIncomplete(meal))metaParts.push("⚠️ Needs accompaniments");
  if(activeReqs.length)metaParts.push("Check label");
  meta.textContent=metaParts.join(" · ");
  copy.append(meta);
  if(meal.preferenceExplanation?.length){
    const explanation=document.createElement("div");explanation.className="meal-card-note";
    explanation.textContent=meal.preferenceExplanation.join(" · ");copy.append(explanation)
  }
  const footer=document.createElement("div");footer.className="meal-card-footer";
  const stats=document.createElement("div");stats.className="meal-card-stats";
  const price=document.createElement("div");price.className="meal-card-price";
  stats.append(price);
  const prepMins=Number(meal.prepTimeMins)||0;
  const cookOnlyMins=Number(meal.cookTimeMins)||0;
  const cookMins=(prepMins>0&&cookOnlyMins>0)?prepMins+cookOnlyMins:(Number(meal.totalTimeMins)||cookOnlyMins||prepMins||0);
  if(cookMins>0){
    const time=document.createElement("div");time.className="meal-card-time";
    const label=cookMins>=2880?`${Math.round(cookMins/1440)} days`:cookMins>=60?(cookMins%60?`${Math.floor(cookMins/60)}h ${cookMins%60}m`:`${Math.floor(cookMins/60)}h`):`${cookMins} min`;
    time.innerHTML=`<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>${label}</span>`;
    time.setAttribute("aria-label",`Total time ${label}`);
    stats.append(time);
  }
  const actions=document.createElement("div");actions.className="meal-card-actions";
  const view=document.createElement("button");view.type="button";view.className="list-btn";view.textContent="View";
  view.setAttribute("aria-label",`View recipe ${meal.name}`);
  view.addEventListener("click",()=>openRecipe(meal));
  const add=document.createElement("button");add.type="button";add.className="add-btn";add.textContent="+ Add";
  add.setAttribute("aria-label",`Add meal ${meal.name}`);
  const already=(activeList().meals||[]).some(item=>item.recipeId===meal.id);
  if(already){add.textContent="Add more";add.setAttribute("aria-label",`Add more ${meal.name} — top up ingredients`);}
  add.addEventListener("click",()=>addMealToList(meal, already?{direct:true,topUp:true}:{}));
  actions.append(view,add);
  footer.append(stats,actions);
  body.append(copy,footer);
  card.append(body);
  return card;
}
function renderMealResults(meals){
  mealResults.replaceChildren();
  const activeReqs=Array.isArray(store.dietaryRequirements)?store.dietaryRequirements:[];
  const deduped=[...new Map(meals.map(m=>[m.id,m])).values()].filter(m=>!activeReqs.length||evaluateMealDietary(m).allowed);
  const isComm=m=>m.source==="user-community"||String(m.id||"").startsWith("community-");
  const filtered=[...deduped.filter(m=>!isComm(m)),...deduped.filter(isComm)];
  if(!filtered.length){
    const empty=document.createElement("p");empty.className="catalog-note";
    empty.textContent=activeReqs.length
      ?"No meals match all selected dietary requirements (Always check the label)."
      :"No matching meals found.";
    mealResults.append(empty);
    updateMealSelectionIndicators();
    return;
  }
  const frag=document.createDocumentFragment();
  let insertedCommunityDivider=false;
  const hasCurated=filtered.some(m=>!isComm(m));
  for(const meal of filtered){
    if(isComm(meal)&&hasCurated&&!insertedCommunityDivider){
      insertedCommunityDivider=true;
      const div=document.createElement("div");
      div.className="am-community-search-divider";
      div.textContent="🌍 Community recipes — always check ingredients & steps";
      frag.append(div);
    }
    frag.append(createMealCardElement(meal,activeReqs));
  }
  mealResults.append(frag);
  updateMealSelectionIndicators()
}
function updateMealSelectionIndicators(){
  const order=ShoppingCore.mealSelectionOrder(activeList().meals||[]);
  for(const container of [mealResults, document.getElementById("amCommunityGrid")]){
    if(!container)continue;
    for(const card of container.querySelectorAll(".meal-card")){
      card.querySelector(".meal-selection")?.remove();
      const position=order.get(card.dataset.recipeId);
      if(position===undefined)continue;
      const badge=document.createElement("span");badge.className="meal-selection";
      badge.textContent=`#${position}`;badge.setAttribute("aria-label",`Selection ${position}`);
      const media=card.querySelector(".meal-card-media");
      if(media)media.append(badge);
      else card.querySelector(".meal-card-name")?.append(badge);
    }
  }
}
function renderPlannedMeals(){
  const list=activeList();
  syncListMealsWithSections(list);
  plannedMeals.hidden=true;
  mealPlan.replaceChildren();
  window._amSyncPlannerBadge?.();
  window._amRefreshPlannerSubtabIfActive?.();
  updateMealSelectionIndicators()
}
function mergeIntoList(list,additions){
  const existing=list.sections.flatMap(section=>section.items.map(item=>({...item,aisleId:item.aisleId||section.id})));
  const merged=ShoppingCore.mergeIngredients(existing,additions);
  const validIds=new Set(list.sections.map(s=>s.id));
  const fallbackId=validIds.has("other")?"other":list.sections[list.sections.length-1]?.id;
  for(const item of merged){
    if(!item.aisleId||!validIds.has(item.aisleId))item.aisleId=fallbackId;
  }
  for(const section of list.sections)section.items=merged.filter(item=>item.aisleId===section.id);
  for(const item of merged){
    if(additions.some(entry=>ShoppingCore.normalizeName(entry.name)===ShoppingCore.normalizeName(item.name)))doneSet().delete(itemKey(item.aisleId,item.name))
  }
}
function addMealToList(meal,opts={}){
  if(store.dietaryRequirements.length&&!opts.allowUnsafe){
    const dietary=evaluateMealDietary(meal);
    if(!dietary.allowed){
      const msg=`${meal.name}: ${formatDietaryWarning(dietary)}.`;
      if(typeof window._amConfirm==="function"){
        window._amConfirm("Dietary warning",msg,"Add anyway",()=>addMealToList(meal,{...opts,allowUnsafe:true}),true);
      }else{
        mealStatus.textContent=msg;
        openRecipe(meal);
      }
      return;
    }
  }
  if(!opts.direct&&typeof window._amOpenRecipeListPicker==="function"){
    window._amOpenRecipeListPicker(meal);
    return;
  }
  const list=opts.targetList||activeList();if(!Array.isArray(list.meals))list.meals=[];
  syncListMealsWithSections(list);
  const isLeftover=opts.leftovers===true||Boolean(meal.leftoversOf);
  const existingMeal=list.meals.find(existing=>existing.recipeId===meal.id);
  if(existingMeal&&!isLeftover&&!opts.topUp){
    mealStatus.textContent=`${meal.name} is already on this list.`;return existingMeal
  }
  if(existingMeal&&opts.topUp){
    const additions=(meal.ingredients||[]).map(item=>ShoppingCore.shoppingIngredient(item)).filter(item=>!/^(?:(?:cold|hot|warm|boiling|fresh|filtered) )?water$/i.test(item.name)).map((item,index)=>({...item,source:{id:`${existingMeal.id}:top:${index}`,type:"meal",mealId:existingMeal.id,recipeId:meal.id,mealName:meal.name,label:meal.name}}));
    mergeIntoList(list,additions);saveStore();updateHeader();renderFullList();
    return existingMeal;
  }
  const mealId=`${meal.id}-${Date.now()}`;
  const ingredients=(meal.ingredients||[]).map(item=>({...item}));
  const record={id:mealId,recipeId:meal.id,name:meal.name,source:meal.source||"",thumbnail:meal.thumbnail||"",imageAttribution:meal.imageAttribution||null,servings:meal.servings||4,prepTimeMins:meal.prepTimeMins||null,cookTimeMins:meal.cookTimeMins||null,totalTimeMins:meal.totalTimeMins||null,ingredientCount:ingredients.length,ingredients,cuisine:meal.cuisine||"",category:meal.category||"",method:meal.method||"",instructions:meal.instructions||"",tips:meal.tips||"",storage:meal.storage||"",equipment:meal.equipment||"",dietary:meal.dietary||null,allergenNotes:meal.allergenNotes||"",untested:Boolean(meal.untested),verificationStatus:meal.verificationStatus||"",verificationNote:meal.verificationNote||"",video:meal.video||"",sourceUrl:meal.sourceUrl||meal.attribution?.url||"",day:meal.day||"Any day",date:meal.date||null,note:meal.note||"",leftoversOf:meal.leftoversOf||null};
  const sid=list.storeId||selectedSupermarket||"tesco";
  const additions=ingredients.map(item=>{
    const canon=typeof ShoppingCore.canonicalizeIngredient==="function"?ShoppingCore.canonicalizeIngredient(item):ShoppingCore.shoppingIngredient(item);
    const note=[item&&item.note?item.note:"",canon.prepNote||""].filter(Boolean).join(" · ");
    return {...canon,...(note?{note}:{})};
  }).filter(item=>!(typeof ShoppingCore.isWaterIngredient==="function"?ShoppingCore.isWaterIngredient(item):/^(?:(?:cold|hot|warm|boiling|fresh|filtered) )?water$/i.test(item.name))).map((item,index)=>{
    const res=typeof window._amResolveAisle==="function"?window._amResolveAisle(item.name,[],sid,item.unit):ShoppingCore.resolveAisleForStore?ShoppingCore.resolveAisleForStore(item.name,[],sid,store.aisleOverrides,item.unit):{aisleId:ShoppingCore.assignAisle(item.name,[],item.unit),verified:false};
    return {...item,aisleId:res.aisleId,aisleVerified:res.verified,source:{id:`${mealId}:${index}`,type:"meal",mealId,recipeId:meal.id,mealName:meal.name,label:meal.name}};
  });
  if(!additions.length){
    if(isLeftover){
      list.meals.push(record);
      saveStore();updateHeader();renderFullList();
      return record
    }
    mealStatus.textContent=`No ingredients needed on your list for ${meal.name}.`;
    return null
  }
  list.meals.push(record);mergeIntoList(list,additions);
  if(meal.id&&!isLeftover&&!isRecipeBookmarked(meal)){
    toggleRecipeBookmark(meal);
  }
  saveStore();updateHeader();renderFullList();
  mealStatus.textContent=`Added ${meal.name}; ingredients merged into your aisle list. Always check the label.`;
  setGuide(`Added ${meal.name} to this list.`,{face:"🍽️"});
  if(!opts.skipPairings)showPairings(meal,record);
  return record
}
// Side suggestions: first matching rules win, then general ones
const PAIRINGS=[
  [/chinese|tso|sweet and sour|kung po/,["Egg fried rice:cupboard","Prawn crackers:treats","Spring rolls:frozen","Pak choi:fruit"]],
  [/japanese|katsu|teriyaki|ramen/,["Jasmine rice:cupboard","Gyoza:frozen","Edamame beans:frozen","Cucumber:fruit"]],
  [/curry|indian|tikka|korma|masala|biryani/,["Naan bread:bakery","Basmati rice:cupboard","Poppadoms:cupboard","Mango chutney:cupboard"]],
  [/thai|vietnamese/,["Jasmine rice:cupboard","Prawn crackers:treats","Limes:fruit","Pak choi:fruit"]],
  [/italian|pasta|spaghetti|lasagne|risotto/,["Garlic bread:bakery","Parmesan:dairy","Side salad:fruit"]],
  [/mexican|fajita|taco|enchilada|chilli/,["Tortilla chips:treats","Guacamole:chilled","Sour cream:chilled","Salsa:cupboard"]],
  [/fried chicken|american|burger|bbq|barbecue/,["Chips:frozen","Coleslaw:chilled","Corn on the cob:fruit"]],
  [/spanish|french|greek|mediterranean/,["Crusty bread:bakery","Side salad:fruit","Olives:cupboard"]],
  [/british|roast|pie|parmentier|stew|casserole|mustard/,["Tenderstem broccoli:fruit","Green beans:fruit","Carrots:fruit","Crusty bread:bakery"]]
];
const GENERAL_SIDES=["Side salad:fruit","Crusty bread:bakery","Green beans:fruit","Potatoes:fruit"];
// Complete meals: name, cuisine, ingredients, method, sides
const HOUSE_MEAL_IMAGE_ATTRIBUTION={"Spaghetti bolognese":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/spaghetti-bolognese.jpg"},"Chicken curry and rice":{"source":"Pexels","license":"Pexels License (commercial use permitted)","credit":"Photo via Pexels","url":"https://images.pexels.com/photos/674574/pexels-photo-674574.jpeg"},"Roast chicken dinner":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/roast-chicken-dinner.jpg"},"Sausage and mash":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/sausage-and-mash.jpg"},"Chilli con carne":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/chilli-con-carne.jpg"},"Chicken fajitas":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/chicken-fajitas.jpg"},"Cottage pie":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/cottage-pie.jpg"},"Fish and chips tea":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/fish-and-chips.jpg"},"Chicken stir fry":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/chicken-stir-fry.jpg"},"Macaroni cheese":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/mac-and-cheese.jpg"},"Full English breakfast":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/full-english-breakfast.jpg"},"Pizza night":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/margherita-pizza.jpg"},"Toad in the hole":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/toad-in-the-hole.jpg"},"Shepherd's pie":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/shepherds-pie.jpg"},"Lasagne":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/lasagne.jpg"},"Chicken tikka masala":{"source":"Pexels","license":"Pexels License (commercial use permitted)","credit":"Photo via Pexels","url":"https://images.pexels.com/photos/2474661/pexels-photo-2474661.jpeg"},"Sweet and sour chicken":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/sweet-and-sour-chicken.jpg"},"Beef stew and dumplings":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/beef-stew-dumplings.jpg"},"Chicken and leek pie":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/chicken-leek-pie.jpg"},"Carbonara":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/carbonara.jpg"},"Burgers and chips":{"source":"Pexels","license":"Pexels License (commercial use permitted)","credit":"Photo via Pexels","url":"https://images.pexels.com/photos/70497/pexels-photo-70497.jpeg"},"Jacket potatoes":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/jacket-potatoes.jpg"},"Tuna pasta bake":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/tuna-pasta-bake.jpg"},"Beef tacos":{"source":"Pexels","license":"Pexels License (commercial use permitted)","credit":"Photo via Pexels","url":"https://images.pexels.com/photos/2092507/pexels-photo-2092507.jpeg"},"Oven Bang Bang Chicken":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/oven-bang-bang-chicken.jpg"},"Paprika Marry Me Chicken with Hasselback Potatoes":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/paprika-marry-me-chicken.jpg"},"Classic Lasagne al Forno":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/lasagne.jpg"},"Halloumi & Roasted Vegetable Bake":{"source":"Pexels","license":"Pexels License (commercial use permitted)","credit":"Photo via Pexels","url":"https://images.pexels.com/photos/8751405/pexels-photo-8751405.jpeg"},"Honey Soy Glazed Ribs":{"source":"Pexels","license":"Pexels License (commercial use permitted)","credit":"Photo via Pexels","url":"https://images.pexels.com/photos/35325869/pexels-photo-35325869.jpeg"},"Lemon Herb Roast Chicken Traybake":{"source":"Pexels","license":"Pexels License (commercial use permitted)","credit":"Photo via Pexels","url":"https://images.pexels.com/photos/4589138/pexels-photo-4589138.jpeg"},"Moussaka":{"source":"AisleAgent","license":"AisleAgent original","credit":"AisleAgent Kitchen","url":"./assets/food/moussaka.jpg"},"Tuscan Garlic Butter Salmon Bake":{"source":"Pexels","license":"Pexels License (commercial use permitted)","credit":"Photo via Pexels","url":"https://images.pexels.com/photos/842142/pexels-photo-842142.jpeg"}};
const HOUSE_MEAL_PHOTOS=Object.fromEntries(Object.entries(HOUSE_MEAL_IMAGE_ATTRIBUTION).map(([k,v])=>[k,v.url]));
const HOUSE_MEALS=[{"id":"am-1","name":"Spaghetti bolognese","reviewedName":"Hidden-Veggie Bolognese","catalogRecipeId":"am-r-1","sourceId":"1","cuisine":"Italian","category":"50/50 Family","mealType":"dinner","method":"50/50 Family","description":"A rich beef and tomato sauce with mushrooms and carrot cooked down until sweet, tossed through spaghetti.","thumbnail":"","imageAttribution":null,"emoji":"🍳","servings":4,"prepTimeMins":15,"cookTimeMins":45,"totalTimeMins":60,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":true},"allergenNotes":"Gluten-containing cereals (check labels)","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Finely chop the mushrooms, grate the carrots, dice the onion and mince the garlic.\nHeat 1 tbsp oil in a deep pan over medium heat. Soften the onion and carrot for 6-8 minutes, then add garlic for 1 minute.\nTurn the heat up, add the mince and break it up. Fry 5-6 minutes until browned with no pink.\nAdd the mushrooms and cook 5 minutes until their liquid has mostly gone.\nStir in puree (1 minute), then tomatoes, oregano and 100ml water. Simmer on low, part-covered, for 25 minutes, stirring now and then, until thick.\nAbout 12 minutes before the end, boil the spaghetti in salted water for 10-11 minutes. Keep a mugful of water, drain, and toss with the sauce, loosening as needed. Season.","sides":["Garlic bread:bakery","Side salad:fruit"],"ingredientsRaw":["250g lean beef mince","150g chestnut mushrooms, finely chopped","100g carrots, grated","1 onion, diced","2 cloves garlic, minced","400g chopped tomatoes","2 tbsp tomato puree","1 tsp dried oregano","300g spaghetti","1 tbsp oil","Salt and pepper"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-2","name":"Chicken curry and rice","reviewedName":"Slow Cooker Chicken Curry","catalogRecipeId":"am-r-539","sourceId":"539","cuisine":"Indian","category":"Slow Cooker","mealType":"dinner","method":"Slow Cooker","description":"Family-friendly slow-cooker coconut chicken curry with spinach and freshly cooked rice.","thumbnail":"","imageAttribution":null,"emoji":"🍛","servings":4,"prepTimeMins":20,"cookTimeMins":300,"totalTimeMins":320,"tips":"Use a mild paste for children; Thai curry pastes may contain fish or prawns, so check labels and choose suitable varieties.","storage":"Cool chicken curry within 2 hours, refrigerate up to 48 hours or freeze portions. Cool rice ideally within 1 hour, refrigerate separately and eat within 24 hours. Reheat once until piping hot.","equipment":"Slow cooker 3–5L; frying pan; rice saucepan; thermometer; stirring spoon","dietary":{"vegetarian":false,"vegan":false,"glutenFree":true,"dairyFree":true},"allergenNotes":"Curry paste may contain fish, crustaceans, soya or other allergens; stock may contain celery. Check product labels; coconut is not a UK 14 allergen.","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Heat oil in a frying pan on medium; soften diced onion 4–5 minutes, add garlic and mild curry paste and stir for one minute until fragrant.\nTransfer aromatics to slow cooker, add chicken pieces, coconut milk and stock and stir. Cover and cook on LOW for 4.5–5.5 hours or on HIGH for about 2.5–3.5 hours until the chicken is tender and cooked through (75°C or 70°C held two minutes).\nStir spinach into the hot curry during the final 10–15 minutes and cook until completely wilted. If sauce is thin, uncover only near the end and let reduce, or stir in a small amount of cornflour mixed with cold water (not included).\nWash rice if preferred, then cook separately close to serving according to packet timing; fluff and spoon into four bowls. Top with curry, tasting before adding salt because the paste and stock may be salty. Do not add raw rice to the slow cooker.","sides":["Poppadoms:cupboard","Naan bread:bakery","Mango chutney:cupboard"],"ingredientsRaw":["600g boneless skinless chicken thighs, cut into large pieces","400ml coconut milk","2 tbsp mild curry paste (check allergens)","1 onion, diced","200g spinach leaves","2 garlic cloves, chopped","100ml low-salt chicken stock","300g uncooked basmati rice, cooked separately","1 tbsp neutral cooking oil"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Kitchen (original)","license":"AisleAgent curated original"}},{"id":"am-3","name":"Roast chicken dinner","reviewedName":"Lemon Herb Roast Chicken Traybake","catalogRecipeId":"am-r-402","sourceId":"402","cuisine":"British","category":"Chicken & Poultry","mealType":"dinner","method":"Chicken & Poultry","description":"Golden lemon-and-herb roasted chicken thighs with crisp potatoes, soft onions and sweet roasted garlic.","thumbnail":"https://images.pexels.com/photos/4589138/pexels-photo-4589138.jpeg","imageAttribution":{"source":"Pexels","license":"Pexels License (commercial use permitted)","credit":"Photo via Pexels","url":"https://images.pexels.com/photos/4589138/pexels-photo-4589138.jpeg"},"emoji":"🍗","servings":4,"prepTimeMins":15,"cookTimeMins":55,"totalTimeMins":70,"tips":"Use two roasting tins if crowded; overcrowding steams the chicken and stops potatoes browning.","storage":"Cool chicken and potatoes within 2 hours, refrigerate for up to 48 hours and reheat only once until steaming hot; do not save food left on the table.","equipment":"Oven, large roasting tin (or two), tongs, meat thermometer","dietary":{"vegetarian":false,"vegan":false,"glutenFree":true,"dairyFree":true},"allergenNotes":"No named major allergens; check any packaged seasonings.","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Heat oven to 210°C (190°C fan / gas 6). Halve large new potatoes and cut onions into wedges. Slice one lemon, juice the other and halve garlic bulbs across their centres.\nPut potatoes, onion, garlic and lemon slices in a large roasting tin. Toss with 2 tbsp olive oil, rosemary, thyme, pepper and a pinch of salt. Roast for 15 minutes to give the potatoes a head start.\nPat chicken thighs dry with kitchen paper (do not wash raw chicken); rub with remaining oil, lemon juice and a little salt and pepper. Nestle skin-side up over the vegetables without crowding.\nRoast for another 35–45 minutes, turning potatoes once, until the chicken skin is golden, the potatoes are tender and the thighs are thoroughly cooked (75°C at the thickest part away from bone, or 70°C held for 2 minutes). If skin colours too quickly, loosely cover with foil.\nRest the chicken for 5 minutes, squeeze roasted garlic from skins and spoon over the pan juices. Divide two thighs per person with potatoes and onions.","sides":["Yorkshire puddings:frozen","Stuffing:cupboard","Chicken gravy:cupboard"],"ingredientsRaw":["8 bone-in, skin-on chicken thighs (about 1.2–1.5kg total)","800g new potatoes, halved if large","2 red onions, cut into wedges","2 lemons, one sliced and one juiced","2 garlic bulbs, halved across the middle","4 sprigs rosemary and 4 sprigs thyme","3 tbsp olive oil","Salt and freshly ground black pepper"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Original","license":"AisleAgent curated original"}},{"id":"am-4","name":"Sausage and mash","reviewedName":"Sausage & Mash","catalogRecipeId":"am-r-63","sourceId":"63","cuisine":"British","category":"Beef, Pork & Lamb","mealType":"dinner","method":"Beef, Pork & Lamb","description":"Sticky roasted sausages, buttery mash and onion gravy.","thumbnail":"","imageAttribution":null,"emoji":"🍽️","servings":4,"prepTimeMins":15,"cookTimeMins":35,"totalTimeMins":50,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Milk (check labels)","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Heat oven to 200°C (180°C fan / gas 6). Roast sausages for 25-30 minutes, turning once, until browned and cooked through.\nPeel and chunk potatoes.\nBoil in salted water for 18-20 minutes until tender.\nDrain and steam dry 2 minutes.\nMash with butter and warm milk; season.\nSimmer gravy 3 minutes and serve over.","sides":["Mustard:cupboard","Carrots:fruit"],"ingredientsRaw":["8 pork sausages","800g potatoes","50g butter","50ml milk","300ml onion gravy","Salt and pepper"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-5","name":"Chilli con carne","reviewedName":"Chilli Con Carne","catalogRecipeId":"am-r-3","sourceId":"3","cuisine":"Mexican","category":"50/50 Family","mealType":"dinner","method":"50/50 Family","description":"A thick, gently smoky chilli with beef, red lentils and kidney beans.","thumbnail":"","imageAttribution":null,"emoji":"🍲","servings":4,"prepTimeMins":15,"cookTimeMins":50,"totalTimeMins":65,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":true,"dairyFree":true},"allergenNotes":"None identified from ingredient names; always check packaging labels","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Dice the onion and pepper. Rinse the lentils until the water runs fairly clear.\nHeat 1 tbsp oil in a large pan over medium heat. Cook onion and pepper for 7 minutes until soft.\nTurn up the heat, add mince and brown for 5-6 minutes.\nStir in paprika and cumin for 1 minute.\nAdd lentils, tomatoes and 400ml water or stock. Bring to the boil, cover partly and simmer for 25 minutes, stirring often as lentils catch.\nAdd the kidney beans and simmer 10 minutes until the lentils are soft. Add a splash of water if too thick; season and serve.\nFood safety check: cook meat, poultry and eggs thoroughly until steaming hot throughout with no pink meat and clear juices (UK FSA: 75°C instant or 70°C for 2 minutes). Wash hands, boards and knives after handling raw meat.","sides":["Tortilla chips:treats","Sour cream:chilled"],"ingredientsRaw":["250g beef mince","150g red lentils, rinsed","100g bell pepper, finely diced","1 onion, diced","400g kidney beans, drained","400g chopped tomatoes","2 tsp smoked paprika","1 tsp cumin","1 tbsp oil","400ml water or stock","Salt and pepper"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-6","name":"Chicken fajitas","reviewedName":"Chicken Fajitas","catalogRecipeId":"am-r-41","sourceId":"41","cuisine":"Mexican","category":"Chicken & Poultry","mealType":"dinner","method":"Chicken & Poultry","description":"Smoky seasoned chicken and charred peppers wrapped in warm tortillas.","thumbnail":"","imageAttribution":null,"emoji":"🌮","servings":4,"prepTimeMins":10,"cookTimeMins":15,"totalTimeMins":25,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":true},"allergenNotes":"Gluten-containing cereals (check labels)","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Slice the chicken, peppers and onion into strips.\nToss the chicken with the seasoning and 1 tbsp oil.\nFry in a very hot pan for 6-7 minutes until no pink remains; set aside.\nFry peppers and onion for 5 minutes until charred but crisp.\nReturn the chicken for 1 minute.\nWarm tortillas 20 seconds a side and fill.","sides":["Guacamole:chilled","Sour cream:chilled"],"ingredientsRaw":["400g chicken breast, sliced","2 bell peppers","1 onion","2 tsp fajita seasoning","8 tortillas","1 tbsp oil"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-7","name":"Cottage pie","reviewedName":"Family Cottage Pie","catalogRecipeId":"am-r-772","sourceId":"772","cuisine":"British","category":"Family Classics","mealType":"dinner","method":"Family Classics","description":"Traditional family cottage pie with slow-simmered beef, sweet carrots and golden cheesy mash.","thumbnail":"","imageAttribution":null,"emoji":"🍽️","servings":6,"prepTimeMins":20,"cookTimeMins":55,"totalTimeMins":75,"tips":"A thick mince filling supports the mash and prevents the pie becoming soupy; freeze in individual portions.","storage":"Cool within 2 hours, refrigerate up to 48 hours, or freeze. Reheat once until piping hot through the centre.","equipment":"Oven; deep frying pan; saucepan; masher; baking dish","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Milk (butter, cheddar); Fish (if Worcestershire sauce contains anchovies); check stock and sauce labels","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Heat oven to 200°C (180°C fan / gas 6). Peel and chop potatoes; boil in lightly salted water 15–20 minutes until tender. Drain well and mash with butter and half the grated cheddar.\nWhile they cook, dice onion and carrots. Heat oil in a deep frying pan; soften vegetables for 7–8 minutes. Add beef mince and brown, breaking up lumps, for another 6–8 minutes.\nStir in tomato purée for a minute, then pour in stock and optional Worcestershire sauce. Simmer uncovered 15–20 minutes until beef is cooked thoroughly and gravy is thick, not watery.\nSpoon beef into a deep ovenproof dish, top with mash, roughen with a fork and scatter over remaining cheddar.\nBake 20–25 minutes until bubbling and golden. Rest 5 minutes before serving; check centre is piping hot.","sides":["Green beans:fruit","Brown sauce:cupboard"],"ingredientsRaw":["700g beef mince","2 carrots","1 onion","400ml stock","1kg potatoes","50g butter","50g cheddar","1 tbsp olive oil","2 tbsp tomato purée","1 tbsp Worcestershire sauce (optional; check fish allergen)"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Chef-Style (original)","license":"AisleAgent curated original"}},{"id":"am-8","name":"Fish and chips tea","reviewedName":"","catalogRecipeId":"","sourceId":"","cuisine":"British","category":"Family Classics","mealType":"dinner","method":"Complete meal","description":"","thumbnail":"","imageAttribution":null,"emoji":"🐟","servings":4,"prepTimeMins":5,"cookTimeMins":25,"totalTimeMins":30,"tips":"","storage":"","equipment":"","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Always check product labels and declared allergens.","untested":true,"notTestCooked":true,"verificationStatus":"unmatched-house-meal","verificationNote":"","instructions":"Heat the oven to the temperature on the fish and chips packets.\nCook the breaded fish and frozen chips for the packet times until golden and piping hot.\nMeanwhile boil the peas for 3–4 minutes until tender, then drain.\nServe the fish and chips with the peas and a wedge of lemon.","sides":["Bread:bakery","Ketchup:cupboard"],"ingredientsRaw":["4 breaded fish fillets","1 frozen chips","1 frozen peas","1 lemon","1 tartare sauce"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Built-In","license":"AisleAgent original"}},{"id":"am-9","name":"Chicken stir fry","reviewedName":"Chicken Stir-Fry","catalogRecipeId":"am-r-43","sourceId":"43","cuisine":"Chinese","category":"Chicken & Poultry","mealType":"dinner","method":"Chicken & Poultry","description":"A quick wok stir-fry with a glossy honey, soy and ginger sauce.","thumbnail":"","imageAttribution":null,"emoji":"🍗","servings":4,"prepTimeMins":10,"cookTimeMins":10,"totalTimeMins":20,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":true},"allergenNotes":"Gluten-containing cereals (check labels); Soya","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Slice the chicken thinly. Mix soy, honey and ginger.\nHeat 1 tbsp oil in a wok over high heat.\nStir-fry chicken for 5-6 minutes until cooked through; set aside.\nStir-fry the vegetables for 3 minutes until crisp-tender.\nReturn chicken, add sauce and bubble 1-2 minutes until glossy.","sides":["Prawn crackers:treats","Spring rolls:frozen"],"ingredientsRaw":["400g chicken breast","300g mixed stir-fry veg","3 tbsp soy sauce","1 tbsp honey","1 tsp ginger","1 tbsp oil"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-10","name":"Macaroni cheese","reviewedName":"","catalogRecipeId":"","sourceId":"","cuisine":"British","category":"Family Classics","mealType":"dinner","method":"Complete meal","description":"","thumbnail":"","imageAttribution":null,"emoji":"🍝","servings":4,"prepTimeMins":10,"cookTimeMins":20,"totalTimeMins":30,"tips":"","storage":"","equipment":"","dietary":{"vegetarian":true,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Always check product labels and declared allergens.","untested":true,"notTestCooked":true,"verificationStatus":"unmatched-house-meal","verificationNote":"","instructions":"Bring a large pan of salted water to the boil and cook the macaroni until tender, then drain.\nMeanwhile melt the butter in a saucepan, stir in the flour and cook for 1 minute.\nGradually whisk in the milk and simmer for 4–5 minutes until the sauce thickens.\nStir in most of the cheese until melted, then mix the sauce with the pasta.\nTip into a dish, top with the remaining cheese and grill until golden and bubbling.","sides":["Garlic bread:bakery","Bacon:meat"],"ingredientsRaw":["400g macaroni pasta","300g cheddar cheese","1 milk","1 butter","1 flour"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Built-In","license":"AisleAgent original"}},{"id":"am-11","name":"Full English breakfast","reviewedName":"Full English Breakfast","catalogRecipeId":"am-r-570","sourceId":"570","cuisine":"British","category":"Breakfast","mealType":"breakfast","method":"Breakfast","description":"Full English Breakfast is a practical breakfast breakfast for 2 featuring 4 sausages, 4 bacon rashers, 4 eggs, 1 tin baked beans. It delivers comforting, balanced flavours and suits a relaxed morning or busy weekday start.","thumbnail":"","imageAttribution":null,"emoji":"🍳","servings":2,"prepTimeMins":10,"cookTimeMins":25,"totalTimeMins":35,"tips":"Roast rather than shallow-fry sausages for less hands-on work; use low-sugar beans if preferred.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":true},"allergenNotes":"Egg; wheat/gluten (toast and many sausages); check sausages, baked beans and bacon for sulphites or other declared allergens.","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Heat oven to 200°C (180°C fan / gas 6). Arrange 4 sausages on a tray and roast 20-25 minutes, turning halfway, until browned and cooked through to 75°C in the centre (or equivalent safe cooking). Add halved tomatoes and halved mushrooms to the tray for the final 12-15 minutes.\nWhile sausages roast, pan-fry bacon rashers until crisp (about 5-7 minutes). Heat baked beans in a small saucepan over low heat, stirring until piping hot.\nJust before serving, toast the four bread slices and cook four eggs in a lightly oiled non-stick pan until whites are set and yolks are cooked to the diners' needs; cook eggs fully for vulnerable people. Divide all components between two warm plates and serve at once.","sides":["Hash browns:frozen","Orange juice:drinks"],"ingredientsRaw":["4 sausages","4 bacon rashers","4 eggs","1 tin baked beans","4 mushrooms","2 tomatoes, halved","4 slices bread, to toast"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Kitchen (original)","license":"AisleAgent curated original"}},{"id":"am-12","name":"Pizza night","reviewedName":"","catalogRecipeId":"","sourceId":"","cuisine":"Italian","category":"Family Classics","mealType":"dinner","method":"Complete meal","description":"","thumbnail":"","imageAttribution":null,"emoji":"🍕","servings":4,"prepTimeMins":5,"cookTimeMins":15,"totalTimeMins":20,"tips":"","storage":"","equipment":"","dietary":{"vegetarian":true,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Always check product labels and declared allergens.","untested":true,"notTestCooked":true,"verificationStatus":"unmatched-house-meal","verificationNote":"","instructions":"Heat the oven to the temperature on the pizza and garlic bread packets.\nBake the pizzas and garlic bread for the packet times until the cheese is bubbling and the bases are crisp.\nMeanwhile put the salad and coleslaw into serving bowls.\nSlice the pizzas and garlic bread and serve straight away.","sides":["Potato wedges:frozen","Ice cream:frozen"],"ingredientsRaw":["2 pizza","1 garlic bread","1 coleslaw","1 salad"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Built-In","license":"AisleAgent original"}},{"id":"am-13","name":"Toad in the hole","reviewedName":"Toad in the Hole","catalogRecipeId":"am-r-64","sourceId":"64","cuisine":"British","category":"Beef, Pork & Lamb","mealType":"dinner","method":"Beef, Pork & Lamb","description":"Crisp, puffy batter risen around browned sausages.","thumbnail":"","imageAttribution":null,"emoji":"🍽️","servings":4,"prepTimeMins":15,"cookTimeMins":45,"totalTimeMins":60,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Milk (check labels); Eggs; Gluten-containing cereals (check labels)","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Whisk flour, eggs, a pinch of salt and milk until smooth; rest while the oven heats.\nHeat oven to 220°C (200°C fan / gas 7).\nPut oil and sausages in a metal tin and roast 12 minutes.\nWorking quickly, pour batter into the very hot fat.\nBake 30 minutes without opening the door until tall, crisp and golden and sausages are cooked.\nFood safety check: cook meat, poultry and eggs thoroughly until steaming hot throughout with no pink meat and clear juices (UK FSA: 75°C instant or 70°C for 2 minutes). Wash hands, boards and knives after handling raw meat.","sides":["Peas:frozen"],"ingredientsRaw":["8 pork sausages","140g plain flour","4 eggs","200ml milk","2 tbsp oil","Pinch of salt"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-14","name":"Shepherd's pie","reviewedName":"Shepherd's Pie Classic","catalogRecipeId":"am-r-73","sourceId":"73","cuisine":"British","category":"Beef, Pork & Lamb","mealType":"treat/side/drink","method":"Beef, Pork & Lamb","description":"A traditional lamb shepherd's pie with a crisp mash top.","thumbnail":"","imageAttribution":null,"emoji":"🍽️","servings":4,"prepTimeMins":20,"cookTimeMins":55,"totalTimeMins":75,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Ovenproof dish or baking tray (180C / 160C fan)","dietary":{"vegetarian":false,"vegan":false,"glutenFree":true,"dairyFree":true},"allergenNotes":"None identified from ingredient names; always check packaging labels","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Dice onion and carrots.\nBrown lamb over high heat for 6 minutes; drain excess fat.\nAdd onion and carrots for 8 minutes.\nAdd stock and 1 tbsp tomato puree; simmer 20 minutes until thick, adding peas at the end.\nHeat oven to 200°C (180°C fan / gas 6). Top filling with mash and fork it.\nBake 25-30 minutes until bubbling. Start with cold mash and add 5 minutes.\nFood safety check: cook meat, poultry and eggs thoroughly until steaming hot throughout with no pink meat and clear juices (UK FSA: 75°C instant or 70°C for 2 minutes). Wash hands, boards and knives after handling raw meat.","sides":["Green beans:fruit"],"ingredientsRaw":["500g lamb mince","1 onion","2 carrots","100g peas","400ml stock","700g mashed potato","1 tbsp tomato puree","Salt and pepper"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-15","name":"Lasagne","reviewedName":"Classic Lasagne al Forno","catalogRecipeId":"am-r-405","sourceId":"405","cuisine":"Italian","category":"Pasta & Grains","mealType":"treat/side/drink","method":"Pasta & Grains","description":"Layered lasagne al forno with a slow-simmered beef and vegetable ragù, smooth white sauce and a bubbling cheese top.","thumbnail":"https://images.pexels.com/photos/28908099/pexels-photo-28908099.jpeg","imageAttribution":{"source":"Pexels","license":"Pexels License (commercial use permitted)","credit":"Photo via Pexels","url":"https://images.pexels.com/photos/28908099/pexels-photo-28908099.jpeg"},"emoji":"🍝","servings":6,"prepTimeMins":25,"cookTimeMins":70,"totalTimeMins":95,"tips":"Keep the ragù slightly saucy so dried sheets soften; the rest before serving gives neat, satisfying squares.","storage":"Cool within 2 hours, refrigerate in shallow portions for up to 48 hours, or freeze. Reheat only once until steaming hot through the centre.","equipment":"Oven, two saucepans, whisk, deep baking dish","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Milk, wheat/gluten, celery; check cheese and pasta packaging.","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Heat oven to 190°C (170°C fan / gas 5). Finely chop onion, carrot and celery; crush garlic. Heat olive oil in a large saucepan and soften vegetables for 7–8 minutes. Add garlic for 30 seconds, then beef mince and cook 6–8 minutes, breaking it up until browned with no raw pink patches.\nStir in tomato purée for a minute. Add canned tomatoes and oregano; simmer uncovered for 15–20 minutes until thick but still spoonable. Season lightly.\nMeanwhile melt butter in another saucepan, stir in flour for 1 minute, then gradually whisk in milk. Simmer gently for 4–5 minutes, stirring, until smooth and coating the back of a spoon. Keep a little sauce for the top.\nSpread a thin layer of ragù in a 23 x 30cm baking dish. Layer with dried no-preboil pasta and white sauce; repeat, finishing with white sauce and grated cheese. Ensure all pasta is covered in moisture.\nBake for 35–40 minutes until golden and bubbling, with the pasta tender to a knife and the middle piping hot throughout. Rest 10 minutes before slicing into six portions.","sides":["Garlic bread:bakery","Side salad:fruit"],"ingredientsRaw":["500g lean beef mince","1 onion, finely chopped","1 carrot, finely diced","1 celery stick, finely diced","2 garlic cloves, crushed","2 x 400g tins chopped tomatoes","2 tbsp tomato purée","12–15 dried lasagne sheets (no-preboil type)","600ml milk","50g unsalted butter","50g plain flour","100g grated mature Cheddar (or vegetarian hard cheese)","1 tsp dried oregano","1 tbsp olive oil"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Original","license":"AisleAgent curated original"}},{"id":"am-16","name":"Chicken tikka masala","reviewedName":"Chicken Tikka Masala","catalogRecipeId":"am-r-46","sourceId":"46","cuisine":"Indian","category":"Chicken & Poultry","mealType":"dinner","method":"Chicken & Poultry","description":"Charred yoghurt-marinated chicken in a creamy spiced tomato sauce.","thumbnail":"","imageAttribution":null,"emoji":"🍛","servings":4,"prepTimeMins":20,"cookTimeMins":30,"totalTimeMins":50,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":true,"dairyFree":false},"allergenNotes":"Milk (check labels)","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Cut chicken into 3cm pieces and mix with yoghurt and paste. Chill 15 minutes or longer.\nHeat the grill to high. Spread chicken on a lined tray.\nGrill 10-12 minutes, turning once, until charred and nearly cooked.\nSimmer tomatoes in a pan for 10 minutes until thickened.\nAdd chicken and simmer 8 minutes until cooked through.\nStir in cream over low heat for 2 minutes and season.","sides":["Poppadoms:cupboard"],"ingredientsRaw":["500g chicken breast","150g yogurt","2 tbsp tikka paste","400g chopped tomatoes","100ml cream","Salt"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-17","name":"Sweet and sour chicken","reviewedName":"Jarred Sweet & Sour Chicken with Frozen Veg","catalogRecipeId":"am-r-169","sourceId":"169","cuisine":"Chinese","category":"Supermarket Quick","mealType":"dinner","method":"Supermarket Quick","description":"Jarred Sweet & Sour Chicken with Frozen Veg is a practical supermarket quick dinner for 4 featuring 400g diced chicken, 200g frozen stir-fry veg, 1 jar sweet & sour sauce, 2 pouches microwave rice. It delivers comforting, balanced flavours and suits an everyday weeknight dinner or casual weekend table.","thumbnail":"","imageAttribution":null,"emoji":"🍗","servings":4,"prepTimeMins":5,"cookTimeMins":20,"totalTimeMins":25,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":true,"dairyFree":true},"allergenNotes":"None identified from ingredient names; always check packaging labels","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Pat diced chicken dry and heat a teaspoon of oil in a wide frying pan or wok.\nBrown chicken over medium-high heat for about 5–7 minutes, stirring so it colours evenly, then remove temporarily.\nAdd frozen vegetables and stir-fry 4–6 minutes until any water has evaporated and vegetables are hot.\nReturn chicken to pan, pour in sweet-and-sour sauce and simmer 7–8 minutes, stirring, until chicken reaches 75°C and sauce bubbles.\nMicrowave rice according to each pouch until steaming, fluff and serve under the hot chicken and vegetables; do not reheat cooked rice again.\nIf you have rice left over, cool it quickly, refrigerate within 1 hour and reheat only once until steaming hot.","sides":["Prawn crackers:treats"],"ingredientsRaw":["400g fresh chicken breast, evenly diced","200g frozen stir-fry vegetables","1 jar sweet & sour sauce","2 pouches microwave rice","1 tsp neutral oil"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-18","name":"Beef stew and dumplings","reviewedName":"Beef Stew & Dumplings","catalogRecipeId":"am-r-74","sourceId":"74","cuisine":"British","category":"Beef, Pork & Lamb","mealType":"dinner","method":"Beef, Pork & Lamb","description":"Slow-braised beef with light, fluffy suet dumplings.","thumbnail":"","imageAttribution":null,"emoji":"🍲","servings":4,"prepTimeMins":25,"cookTimeMins":160,"totalTimeMins":185,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":true},"allergenNotes":"Gluten-containing cereals (check labels)","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Dust beef in 2 tbsp flour and brown in batches in 2 tbsp oil.\nAdd carrot and potato chunks, stock and beef to a casserole.\nCover and simmer gently 2 hours until nearly tender.\nMix flour, suet, salt and about 5 tbsp cold water; shape 8 dumplings.\nSit on the stew, cover and cook 20-25 minutes without lifting the lid until puffed and fluffy through.\nFood safety check: cook meat, poultry and eggs thoroughly until steaming hot throughout with no pink meat and clear juices (UK FSA: 75°C instant or 70°C for 2 minutes). Wash hands, boards and knives after handling raw meat.","sides":["Crusty bread:bakery"],"ingredientsRaw":["600g stewing beef","2 carrots","2 potatoes","500ml beef stock","150g self-raising flour","75g suet","2 tbsp plain flour","2 tbsp oil","5 tbsp cold water","Salt"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-19","name":"Chicken and leek pie","reviewedName":"Chicken & Leek Pie Skillet","catalogRecipeId":"am-r-647","sourceId":"647","cuisine":"British","category":"One-Pan Family","mealType":"dinner","method":"One-Pan Family","description":"Chicken & Leek Pie frying pan is a practical one-pan family dinner for 4 featuring 600g chicken thigh, cubed, 2 leeks, sliced, 300ml chicken stock, 100ml cream. It delivers comforting, balanced flavours and suits an everyday weeknight dinner or casual weekend table.","thumbnail":"","imageAttribution":null,"emoji":"🍗","servings":4,"prepTimeMins":16,"cookTimeMins":40,"totalTimeMins":56,"tips":"Cool filling for a few minutes before topping so pastry stays crisp.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Ovenproof dish or baking tray (180C / 160C fan)","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Wheat/gluten (pastry and flour), milk (butter and cream); check puff pastry and stock labels.","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Preheat oven to 210°C (190°C fan / gas 6). Melt butter in a deep ovenproof frying pan and soften sliced leeks over medium heat for 6-8 minutes without browning. Add diced chicken and stir for 5 minutes until the outside loses its raw colour.\nSprinkle plain flour over filling and stir for 1 minute. Slowly add chicken stock, stirring to prevent lumps; simmer 5-7 minutes until slightly thickened, and check chicken is cooked through (75°C). Stir in cream and thyme, season gently and remove from heat.\nCover filling loosely with puff pastry, tucking edges just inside the pan rim; make a steam slit in centre. Keep pastry away from an exposed hot handle.\nBake 22-27 minutes until pastry is deeply golden and crisp and filling bubbles. Rest 5 minutes before serving. The frying pan must be oven-safe; otherwise transfer filling to a pie dish first.","sides":["Potatoes:fruit","Peas:frozen"],"ingredientsRaw":["600g boneless chicken thigh, cubed","2 leeks, sliced","300ml chicken stock","100ml double cream","1 ready-rolled puff pastry sheet (about 320g)","2 tbsp butter","1 tsp thyme","1 tbsp plain flour"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Kitchen (original)","license":"AisleAgent curated original"}},{"id":"am-20","name":"Carbonara","reviewedName":"Carbonara","catalogRecipeId":"am-r-24","sourceId":"24","cuisine":"Italian","category":"Pasta & Grains","mealType":"dinner","method":"Pasta & Grains","description":"The Roman classic: egg, Pecorino, crisp pancetta and black pepper clinging to spaghetti.","thumbnail":"","imageAttribution":null,"emoji":"🍝","servings":2,"prepTimeMins":10,"cookTimeMins":12,"totalTimeMins":22,"tips":"Prep aromatics and measure liquids before turning on the heat; swap herbs or spices to suit milder palates for children.","storage":"Cool leftovers within 1-2 hours, refrigerate in an airtight container for up to 48 hours, or freeze within 24 hours for up to 1-2 months where texture allows. Reheat until steaming hot throughout (UK FSA guidance). Do not reheat more than once.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Eggs; Gluten-containing cereals (check labels)","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Whisk the yolks, whole egg, finely grated Pecorino and plenty of pepper in a bowl.\nBoil the spaghetti in lightly salted water for 9-10 minutes.\nMeanwhile fry the pancetta in a dry pan over medium heat for 6-8 minutes until crisp. Take off the heat.\nKeep a mugful of pasta water, drain and toss the pasta in the pancetta pan. Let it cool for 1 minute.\nStill off the heat, add the egg mixture and toss quickly, adding water a spoonful at a time, until creamy. Serve at once. The eggs stay soft, so use British Lion eggs for vulnerable people.\nFood safety check: cook meat, poultry and eggs thoroughly until steaming hot throughout with no pink meat and clear juices (UK FSA: 75°C instant or 70°C for 2 minutes). Wash hands, boards and knives after handling raw meat.","sides":["Garlic bread:bakery"],"ingredientsRaw":["200g spaghetti","100g pancetta or guanciale","2 egg yolks + 1 whole egg","50g Pecorino Romano","Black pepper","Salt"],"attribution":{"provider":"AisleAgent","source":"Original Dataset (Generated)","license":"AisleAgent curated original"}},{"id":"am-21","name":"Burgers and chips","reviewedName":"","catalogRecipeId":"","sourceId":"","cuisine":"American","category":"Family Classics","mealType":"dinner","method":"Complete meal","description":"","thumbnail":"","imageAttribution":null,"emoji":"🍔","servings":4,"prepTimeMins":5,"cookTimeMins":25,"totalTimeMins":30,"tips":"","storage":"","equipment":"","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Always check product labels and declared allergens.","untested":true,"notTestCooked":true,"verificationStatus":"unmatched-house-meal","verificationNote":"","instructions":"Heat the oven or grill and cook the beef burgers and chips for the packet times until the burgers are piping hot with no pink remaining.\nMeanwhile shred the lettuce, slice the tomatoes and have the cheese ready.\nToast the buns lightly if you like.\nBuild each burger with lettuce, tomato and cheese, and serve with the chips.","sides":["Coleslaw:chilled"],"ingredientsRaw":["4 beef burgers","4 burger buns","1 frozen chips","1 lettuce","2 tomatoes","1 cheese"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Built-In","license":"AisleAgent original"}},{"id":"am-22","name":"Jacket potatoes","reviewedName":"Jacket Potato Bar","catalogRecipeId":"am-r-599","sourceId":"599","cuisine":"British","category":"Kid-Friendly","mealType":"dinner","method":"Kid-Friendly","description":"Jacket Potato Bar is a practical kid-friendly dinner for 4 featuring 4 baking potatoes, 100g cheddar, 1 tin baked beans, 100g tuna. It delivers comforting, balanced flavours and suits an everyday weeknight dinner or casual weekend table.","thumbnail":"","imageAttribution":null,"emoji":"🍽️","servings":4,"prepTimeMins":12,"cookTimeMins":70,"totalTimeMins":82,"tips":"Large potatoes can take 90 minutes; a skewer should slip right through.","storage":"Cool baked potatoes promptly and refrigerate within 2 hours; tuna mayonnaise refrigerated and consumed within 24 hours. Do not leave filled potatoes standing warm.","equipment":"Chopping board and sharp knife; Measuring jug and spoons; Large frying pan or saucepan with lid","dietary":{"vegetarian":false,"vegan":false,"glutenFree":true,"dairyFree":false},"allergenNotes":"Milk (cheddar/butter), fish (tuna), egg and possible mustard (mayonnaise); check baked bean labels.","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Heat oven to 220°C (200°C fan / gas 7). Scrub and dry the baking potatoes, prick each a few times with a fork, and rub skins lightly with a little of the measured butter if desired. Set directly on the oven shelf with a tray below and bake for 60-75 minutes until crisp-skinned and completely soft through the centre; large potatoes can take longer.\nNear the end, heat baked beans in a small pan until piping hot. Drain canned tuna and combine with mayonnaise in a separate bowl; grate cheddar. Keep tuna mix chilled until serving.\nSplit potatoes, fluff insides with a fork and dot with remaining butter. Offer cheddar, hot beans and chilled tuna mayonnaise in separate bowls so each diner chooses a filling. Keep hot and cold toppings separate; do not heat the mayonnaise.","sides":["Tuna:cupboard","Side salad:fruit"],"ingredientsRaw":["4 medium baking potatoes (about 250g each)","100g cheddar","1 x 400g tin baked beans","100g canned tuna, drained","4 tbsp mayonnaise","50g butter"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Kitchen (original)","license":"AisleAgent curated original"}},{"id":"am-23","name":"Tuna pasta bake","reviewedName":"","catalogRecipeId":"","sourceId":"","cuisine":"British","category":"Family Classics","mealType":"dinner","method":"Complete meal","description":"","thumbnail":"","imageAttribution":null,"emoji":"🍝","servings":4,"prepTimeMins":10,"cookTimeMins":30,"totalTimeMins":40,"tips":"","storage":"","equipment":"","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Always check product labels and declared allergens.","untested":true,"notTestCooked":true,"verificationStatus":"unmatched-house-meal","verificationNote":"","instructions":"Heat the oven to 200°C (180°C fan / gas 6).\nBoil the pasta until just tender, then drain.\nMix the pasta with the drained tuna, sweetcorn and pasta bake sauce.\nTip into a baking dish, top with cheese and bake for 20 minutes until golden and piping hot.","sides":["Side salad:fruit"],"ingredientsRaw":["400g pasta","2 tuna","1 sweetcorn","1 pasta bake sauce","1 cheese"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Built-In","license":"AisleAgent original"}},{"id":"am-24","name":"Beef tacos","reviewedName":"","catalogRecipeId":"","sourceId":"","cuisine":"Mexican","category":"Family Classics","mealType":"dinner","method":"Complete meal","description":"","thumbnail":"","imageAttribution":null,"emoji":"🌮","servings":4,"prepTimeMins":10,"cookTimeMins":15,"totalTimeMins":25,"tips":"","storage":"","equipment":"","dietary":{"vegetarian":false,"vegan":false,"glutenFree":false,"dairyFree":false},"allergenNotes":"Always check product labels and declared allergens.","untested":true,"notTestCooked":true,"verificationStatus":"unmatched-house-meal","verificationNote":"","instructions":"Heat a frying pan and brown the beef mince for 6–8 minutes until no pink remains.\nStir in the taco seasoning and a splash of water, then simmer for 3–4 minutes.\nWarm the taco shells according to the packet.\nFill the shells with mince, lettuce, tomato and cheese, and serve.","sides":["Guacamole:chilled","Sour cream:chilled"],"ingredientsRaw":["500g beef mince","1 taco kit","1 lettuce","2 tomatoes","1 cheese"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Built-In","license":"AisleAgent original"}},{"id":"am-25","name":"Oven Bang Bang Chicken","reviewedName":"Oven Bang Bang Chicken","catalogRecipeId":"am-r-1278","sourceId":"1278","cuisine":"Asian-Inspired","category":"Trending Comfort","mealType":"dinner","method":"Trending Comfort","description":"Crispy baked chicken bites tossed in a creamy, sweet and spicy bang bang sauce, served over rice with veggies.","thumbnail":"","imageAttribution":null,"emoji":"🍗","servings":4,"prepTimeMins":10,"cookTimeMins":20,"totalTimeMins":30,"tips":"Bake the chicken hot so it catches at the edges. Toss with the sauce immediately while steaming hot so it absorbs all the flavour.","storage":"Cool leftovers promptly within 2 hours, refrigerate in an airtight container for up to 48 hours, and reheat thoroughly until steaming hot throughout.","equipment":"Baking tray; mixing bowl; measuring spoons; chopping board and knife","dietary":{"vegetarian":false,"vegan":false,"glutenFree":true,"dairyFree":true},"allergenNotes":"Egg (mayonnaise); check sweet chilli, sriracha, and hot sauce labels for gluten or declared allergens.","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Preheat oven to 200°C (180°C fan).\nToss diced chicken with a light spray of oil, salt, and black pepper on a baking tray.\nBake for 18–20 minutes until cooked through and starting to catch at the edges.\nWhile the chicken cooks, stir together the mayonnaise, sweet chilli sauce, and sriracha in a bowl until smooth.\nCook the rice according to packet instructions and steam or roast your veggies.\nToss the hot chicken straight into the sauce until glossy and fully coated, then serve immediately over rice with veggies on the side.","sides":["Prawn crackers:treats","Spring rolls:frozen","Pak choi:fruit"],"ingredientsRaw":["500g chicken breasts, diced","1 tbsp vegetable oil","Salt and black pepper","4 tbsp mayonnaise","3 tbsp sweet chilli sauce","2 tsp sriracha or hot sauce","300g rice","300g mixed vegetables (broccoli, peppers, or frozen veg)"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Kitchen (original)","license":"AisleAgent curated original"}},{"id":"am-26","name":"Paprika Marry Me Chicken with Hasselback Potatoes","reviewedName":"Paprika Marry Me Chicken with Hasselback Potatoes","catalogRecipeId":"am-r-1279","sourceId":"1279","cuisine":"Italian","category":"Family Classics","mealType":"dinner","method":"Family Classics","description":"Tender chicken breasts smothered in a rich, creamy sun-dried tomato and smoked paprika sauce, served with crispy garlic hasselback potatoes.","thumbnail":"","imageAttribution":null,"emoji":"🍗","servings":4,"prepTimeMins":15,"cookTimeMins":50,"totalTimeMins":65,"tips":"Place wooden spoons on either side of each potato while slicing so you don't cut all the way through.","storage":"Cool leftovers promptly within 2 hours, refrigerate in an airtight container for up to 48 hours, and reheat once until piping hot throughout.","equipment":"Baking tray; large frying pan with lid; chopping board and sharp knife; tongs","dietary":{"vegetarian":false,"vegan":false,"glutenFree":true,"dairyFree":false},"allergenNotes":"Milk (double cream, parmesan cheese); check chicken stock cube labels for celery or gluten.","untested":false,"notTestCooked":true,"verificationStatus":"editorial-not-test-cooked","verificationNote":"","instructions":"Preheat oven to 200°C (180°C fan).\nPlace each potato between two wooden spoons and slice thinly 3/4 of the way through. Place on a tray, brush with 1 tbsp olive oil, season with salt, pepper, and garlic, and bake for 45–50 minutes until golden and crisp.\nSeason chicken breasts with smoked paprika, salt, and pepper. Heat 1 tbsp olive oil in a wide frying pan over medium-high heat and sear chicken 5–6 minutes per side until golden and cooked through; transfer to a plate.\nIn the same pan, fry minced garlic for 30 seconds. Add chicken stock, double cream, and sliced sun-dried tomatoes; simmer gently for 3–4 minutes until sauce thickens slightly.\nStir in parmesan cheese, return chicken and any resting juices to the pan to coat in the creamy paprika sauce, and serve hot with the crisp hasselback potatoes.","sides":["Garlic bread:bakery","Side salad:fruit","Green beans:fruit"],"ingredientsRaw":["4 chicken breasts","4 baking potatoes","1 tbsp smoked paprika","2 tbsp olive oil","3 garlic cloves, minced","100g sun-dried tomatoes","200ml double cream","150ml chicken stock","40g parmesan cheese, grated","Salt and black pepper"],"attribution":{"provider":"AisleAgent","source":"AisleAgent Kitchen (original)","license":"AisleAgent curated original"}}].map(({ingredientsRaw,...entry})=>({...entry,thumbnail:HOUSE_MEAL_PHOTOS[entry.name]||entry.thumbnail||"",ingredients:ingredientsRaw.map(text=>{const p=ShoppingCore.parseIngredient(text);return{name:p.name,qty:p.qty,unit:p.unit,display:text}})}));
const HOUSE_MEALS_BY_ID=new Map(HOUSE_MEALS.map(m=>[m.id,m]));
let communityRecipes = [];
let communityRefreshSequence = 0;
let communityRefreshPromise = null;
let communityRecipesUnavailable = false;
let communityNextCursor = null;
let communityHasMore = false;
let communityLoadingMore = false;
const communityPhotoCache = new Map();
const communityPhotoInFlight = new Map();
function ensureCommunityPhotoLoaded(meal){
  if(!meal||meal.photoStatus==="hidden"||!meal.hasPhoto)return Promise.resolve("");
  const sid=String(meal.submissionId||String(meal.id||"").replace(/^community-/,""));
  if(!/^[a-f0-9]{36}$/.test(sid))return Promise.resolve("");
  if(isValidMealImage(meal.thumbnail))return Promise.resolve(meal.thumbnail);
  if(communityPhotoCache.has(sid)){
    const cached=communityPhotoCache.get(sid);
    if(cached&&cached.status==="hidden"){
      meal.photoStatus="hidden";
      meal.thumbnail="";
      return Promise.resolve("");
    }
    const url=cached&&cached.url||"";
    if(url)meal.thumbnail=url;
    return Promise.resolve(url);
  }
  if(communityPhotoInFlight.has(sid))return communityPhotoInFlight.get(sid);
  if(!window.AisleHouseholdSync?.getCommunityRecipePhoto)return Promise.resolve("");
  const task=window.AisleHouseholdSync.getCommunityRecipePhoto(sid).then(res=>{
    if(!res){communityPhotoCache.set(sid,{url:"",status:"missing"});return "";}
    if(res.status==="hidden"){
      communityPhotoCache.set(sid,{url:"",status:"hidden"});
      meal.photoStatus="hidden";
      meal.thumbnail="";
      return "";
    }
    const url=res.photoData||res.photoUrl||"";
    if(isValidMealImage(url)){
      communityPhotoCache.set(sid,{url,status:"approved"});
      meal.thumbnail=url;
      return url;
    }
    communityPhotoCache.set(sid,{url:"",status:"missing"});
    return "";
  }).catch(()=>"").finally(()=>{
    communityPhotoInFlight.delete(sid);
  });
  communityPhotoInFlight.set(sid,task);
  return task;
}
function openReportCommunityPhotoDialog(meal){
  if(!meal)return;
  const sid=String(meal.submissionId||String(meal.id||"").replace(/^community-/,""));
  if(!/^[a-f0-9]{36}$/.test(sid)){
    toast("Photo reporting is not available for this recipe.");
    return;
  }
  if(!window.AisleHouseholdSync?.isSignedIn?.()){
    requireSignInForFeature("Sign in to report a photo","Sign in with Google to flag inappropriate or non-food community photos.");
    return;
  }
  if(typeof navigator!=="undefined"&&navigator.onLine===false){
    toast("You are offline. Reconnect to report this photo.");
    return;
  }
  const reasons=(typeof window!=="undefined"&&window.RecipePhotoGuard?.PHOTO_REPORT_REASONS)||[
    {id:"inappropriate",label:"Inappropriate or nudity"},
    {id:"not-food",label:"Not a food or meal photo"},
    {id:"spam",label:"Spam, ad, or misleading image"},
    {id:"copyright",label:"Copied or copyrighted photo"}
  ];
  let dialog=document.getElementById("reportCommunityPhotoDialog");
  if(!dialog){
    dialog=document.createElement("dialog");
    dialog.id="reportCommunityPhotoDialog";
    dialog.className="am-dialog";
    document.body.append(dialog);
  }
  dialog.style.cssText="position:fixed;inset:auto 0 0 0;width:100%;max-width:30rem;max-height:86dvh;overflow-y:auto;margin:0 auto;padding:0;border-radius:24px 24px 0 0;border:1px solid var(--line);border-bottom:none;background:var(--card);color:var(--ink);box-shadow:0 -10px 40px rgba(0,0,0,.3);z-index:96;";
  dialog.replaceChildren(document.createRange().createContextualFragment(`
    <div style="padding:1rem 1.1rem 1.25rem;">
      <h3 style="margin:.1rem 0 .35rem;font-size:1.08rem;">Report meal photo</h3>
      <p style="margin:0 0 .75rem;font-size:.82rem;line-height:1.4;color:var(--muted);">Tell us what's wrong with this photo on “${String(meal.name||"recipe").replace(/</g,"&lt;")}”. Flagged photos are automatically hidden after 2 reports.</p>
      <div id="rcpReasons" style="display:grid;gap:.4rem;">
        ${reasons.map((r,i)=>`
          <label style="display:flex;align-items:center;gap:.55rem;min-height:48px;padding:.45rem .75rem;border:1px solid var(--line);border-radius:12px;background:var(--paper);cursor:pointer;font-size:.88rem;font-weight:650;">
            <input type="radio" name="rcpReason" value="${r.id}" ${i===0?"checked":""} style="width:18px;height:18px;accent-color:var(--red);">
            <span>${r.label}</span>
          </label>
        `).join("")}
      </div>
      <p id="rcpErr" hidden style="margin:.65rem 0 0;font-size:.8rem;color:var(--red);font-weight:650;"></p>
      <div style="display:flex;gap:.55rem;margin-top:.95rem;">
        <button type="button" id="rcpCancel" class="list-btn" style="flex:1;min-height:48px;">Cancel</button>
        <button type="button" id="rcpSubmit" class="list-btn danger" style="flex:1;min-height:48px;font-weight:750;">Report photo</button>
      </div>
    </div>
  `));
  const close=()=>{if(dialog.open)dialog.close();};
  dialog.querySelector("#rcpCancel").addEventListener("click",close);
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.onclick=e=>{if(e.target===dialog)close();};
  dialog.querySelector("#rcpSubmit").addEventListener("click",async()=>{
    const btn=dialog.querySelector("#rcpSubmit");
    const errEl=dialog.querySelector("#rcpErr");
    const selected=dialog.querySelector('input[name="rcpReason"]:checked');
    const reason=selected?selected.value:"inappropriate";
    if(!window.AisleHouseholdSync?.reportCommunityRecipePhoto){
      if(errEl){errEl.hidden=false;errEl.textContent="Photo reporting isn't available right now.";}
      return;
    }
    btn.disabled=true;
    btn.textContent="Sending…";
    try{
      const res=await window.AisleHouseholdSync.reportCommunityRecipePhoto(sid,reason);
      if(res&&res.hidden){
        meal.photoStatus="hidden";
        meal.thumbnail="";
        communityPhotoCache.set(sid,{url:"",status:"hidden"});
        const live=communityRecipes.find(c=>c.submissionId===sid||c.id===meal.id);
        if(live){live.photoStatus="hidden";live.thumbnail="";live.photoReports=res.reports||2;}
        const imgEl=document.getElementById("recipeImage");
        if(imgEl&&document.getElementById("recipeDialog")?.open)imgEl.hidden=true;
        const repBtn=document.getElementById("recipePhotoReportBtn");
        if(repBtn)repBtn.hidden=true;
      }
      close();
      if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();
      if(typeof mealSearch!=="undefined")searchMeals().catch(()=>{});
      toast(res&&res.hidden?"Thanks — this photo has been hidden for review.":"Thanks — your photo report has been submitted.");
    }catch(err){
      btn.disabled=false;
      btn.textContent="Report photo";
      if(errEl){errEl.hidden=false;errEl.textContent=err&&err.message?err.message:"Could not send report right now.";}
    }
  });
  dialog.showModal();
}
function mapCommunityRecipeToMeal(r){
  const photoHidden=r.photoStatus==="hidden";
  const initialThumb=photoHidden?"":(r.photoData||r.photoUrl||r.thumbnail||"");
  return {
    id:`community-${r.id}`,submissionId:r.id,name:r.title,cuisine:r.cuisine||"",category:"AisleAgent community",
    mealType:r.mealType||"",method:"Community recipe",source:"user-community",
    upvotes:Math.max(0,Number(r.upvotes)||0),downvotes:Math.max(0,Number(r.downvotes)||0),
    thumbnail:isValidMealImage(initialThumb)?initialThumb:"",
    hasPhoto:Boolean(r.hasPhoto&&!photoHidden),
    photoStatus:photoHidden?"hidden":(r.photoStatus||""),
    photoReports:Math.max(0,Number(r.photoReports)||0),
    photoModeration:r.photoModeration||null,
    emoji:"🍽️",servings:r.servings||4,prepTimeMins:r.prepTimeMins||null,
    cookTimeMins:r.cookTimeMins||null,instructions:r.sourceUrl?"":(r.instructions||""),sourceUrl:r.sourceUrl||"",dietary:r.dietary||null,
    allergenNotes:r.allergenNotes||"",sides:[],
    ingredients:r.ingredients.map(text=>{
      const p=ShoppingCore.parseIngredient(text);
      return {name:p.name,qty:p.qty,unit:p.unit,display:text};
    })
  };
}
async function refreshCommunityRecipes(options){
  const append = Boolean(options && options.append);
  const signedInNow = Boolean(window.AisleHouseholdSync?.isSignedIn?.() && window.AisleHouseholdSync?.canSaveAndShare?.());
  if(!signedInNow){
    communityRecipes = [];
    communityNextCursor = null;
    communityHasMore = false;
    communityLoadingMore = false;
    communityRecipesUnavailable = false;
    return;
  }
  if(append){
    if(communityLoadingMore || !communityHasMore || !communityNextCursor) return;
    if(!window.AisleHouseholdSync?.listPublishedCommunityRecipesPage) return;
    const sequence = communityRefreshSequence;
    communityLoadingMore = true;
    try{
      const page = await window.AisleHouseholdSync.listPublishedCommunityRecipesPage({ pageSize: 25, cursor: communityNextCursor });
      if(sequence !== communityRefreshSequence) return;
      const seen = new Set(communityRecipes.map(c => c.submissionId || c.id));
      for(const r of (page.recipes || [])){
        if(seen.has(r.id) || seen.has(`community-${r.id}`)) continue;
        seen.add(r.id);
        communityRecipes.push(mapCommunityRecipeToMeal(r));
      }
      communityNextCursor = page.nextCursor || null;
      communityHasMore = Boolean(page.hasMore && page.nextCursor);
    }catch(error){
      console.warn("Could not load more community recipes", error);
    }finally{
      communityLoadingMore = false;
    }
    return;
  }
  if(communityRefreshPromise)return communityRefreshPromise;
  const sequence=++communityRefreshSequence;
  communityRecipes=[];
  communityNextCursor=null;
  communityHasMore=false;
  communityLoadingMore=false;
  if(!window.AisleHouseholdSync?.listPublishedCommunityRecipesPage && !window.AisleHouseholdSync?.listPublishedCommunityRecipes) {
    communityRecipesUnavailable=true;
    return;
  }
  const task=(async()=>{
   try{
    let recipes=[];
    if(window.AisleHouseholdSync?.listPublishedCommunityRecipesPage){
      const page=await window.AisleHouseholdSync.listPublishedCommunityRecipesPage({ pageSize: 25 });
      if(sequence!==communityRefreshSequence) return;
      recipes=Array.isArray(page?.recipes)?page.recipes:[];
      communityNextCursor=page?.nextCursor||null;
      communityHasMore=Boolean(page?.hasMore && page?.nextCursor);
    } else {
      recipes=await window.AisleHouseholdSync.listPublishedCommunityRecipes();
      if(sequence!==communityRefreshSequence) return;
      communityNextCursor=null;
      communityHasMore=false;
    }
    communityRecipesUnavailable=false;
    communityRecipes=recipes.map(mapCommunityRecipeToMeal);
   }catch(error){
    if(sequence===communityRefreshSequence){
      communityRecipesUnavailable=true;
      communityNextCursor=null;
      communityHasMore=false;
      console.warn("Community recipes unavailable",error);
    }
   }
  })();
  communityRefreshPromise=task;
  try{await task}finally{if(communityRefreshPromise===task)communityRefreshPromise=null}
}
window.addEventListener("offline",()=>{
  communityRefreshSequence++;communityRecipes=[];communityRefreshPromise=null;communityRecipesUnavailable=true;communityNextCursor=null;communityHasMore=false;communityLoadingMore=false;
  if(typeof mealSearch!=="undefined")searchMeals().catch(error=>console.warn("Recipe search unavailable",error));
  if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();
});
window.addEventListener("online",()=>{
  communityRecipesUnavailable=false;
  communityRefreshPromise=null;
  refreshCommunityRecipes().then(()=>{
    if(typeof mealSearch!=="undefined")searchMeals().catch(()=>{});
    if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();
    if(typeof renderMyRecipesTab==="function"&&!$("#recipes")?.hidden)renderMyRecipesTab();
    if(typeof window._amRefreshPlannerSubtabIfActive==="function")window._amRefreshPlannerSubtabIfActive();
  }).catch(()=>{});
});
function customRecipeMeals(query){
  const words=query.toLowerCase().split(/\s+/).filter(Boolean);
  return (store.customRecipes||[]).map(r=>({
    id:`custom-${r.id||Date.now()}`,
    name:r.name,
    cuisine:r.cuisine||"Custom",
    category:"Custom Recipe",
    method:"Custom recipe",
    thumbnail:r.thumbnail||"",
    photoModeration:r.photoModeration||null,
    emoji:"🍳",
    servings:r.servings||4,
    prepTimeMins:r.prepTimeMins||null,
    cookTimeMins:r.cookTimeMins||null,
    totalTimeMins:r.totalTimeMins||null,
    tips:r.tips||"",
    storage:r.storage||"",
    equipment:r.equipment||"",
    dietary:r.dietary||null,
    allergenNotes:r.allergenNotes||"Check product labels for any custom ingredients.",
    instructions:r.instructions||"",
    sourceUrl:r.sourceUrl||"",
    sides:[],
    ingredients:(r.ingredients||[]).map(text=>{
      const p=ShoppingCore.parseIngredient(text);
      return{name:p.name,qty:p.qty,unit:p.unit,display:text};
    })
  })).filter(m=>words.every(w=>`${m.name} ${m.cuisine} ${m.category||""} ${m.ingredients.map(i=>i.name).join(" ")}`.toLowerCase().includes(w)));
}

function recipeIngredientText(meal){
  return (meal?.ingredients||[]).map(i=>typeof i==="string"?i:`${i?.name||""} ${i?.display||""}`).join(" ");
}
function houseMeals(query){
  const words=query.toLowerCase().split(/\s+/).filter(Boolean);
  const SYN={spag:"spaghetti",bol:"bolognese",veg:"vegetable",choc:"chocolate",bbq:"barbecue",fryup:"full english",sarnie:"sandwich",tatties:"potato"};
  const matches=m=>words.every(w=>{
    const hay=`${m.name} ${m.reviewedName||""} ${m.cuisine||""} ${m.category||""} ${m.mealType||""} ${recipeIngredientText(m)}`.toLowerCase();
    const syn=SYN[w];
    return hay.includes(w)||(syn&&hay.includes(syn));
  });
  const found=[...HOUSE_MEALS,...communityRecipes].filter(matches);
  const coveredIds=new Set(found.map(m=>m.catalogRecipeId).filter(Boolean));
  const custom=customRecipeMeals(query);
  const weekly=words.length?(window.RECIPE_CATALOG?.recipes||[]).filter(m=>!coveredIds.has(m.id)&&matches(m)):[];
  const ranked=ShoppingCore.rankRecipes(ShoppingCore.deduplicateRecipes([...custom,...found,...weekly]),store.preferences,store.dietaryRequirements);
  if(!words.length)return ranked.slice(0,40);
  return ranked.sort((a,b)=>{
    const isCommA=a.source==="user-community"||String(a.id||"").startsWith("community-")?1:0;
    const isCommB=b.source==="user-community"||String(b.id||"").startsWith("community-")?1:0;
    const aText=`${a.name} ${a.reviewedName||""} ${a.cuisine||""} ${a.category||""}`.toLowerCase(),bText=`${b.name} ${b.reviewedName||""} ${b.cuisine||""} ${b.category||""}`.toLowerCase();
    const aHits=words.filter(w=>aText.includes(w)).length,bHits=words.filter(w=>bText.includes(w)).length;
    return isCommA-isCommB||bHits-aHits||(b.rankScore||0)-(a.rankScore||0)||String(a.name).localeCompare(String(b.name));
  });
}
// Partners for single items added by hand
const ITEM_PAIRS=[
  [/spaghetti|pasta|penne/,"Pasta sauce:cupboard|Parmesan:dairy|Garlic bread:bakery"],
  [/sausage/,"Potatoes:fruit|Onions:fruit|Gravy:cupboard"],
  [/mince/,"Chopped tomatoes:cupboard|Onions:fruit|Spaghetti:cupboard"],
  [/bacon/,"Eggs:breakfast|Bread:bakery|Brown sauce:cupboard"],
  [/curry/,"Basmati rice:cupboard|Naan bread:bakery|Poppadoms:cupboard"],
  [/strawberr/,"Cream:dairy|Meringues:bakery"],
  [/cracker/,"Cheese:dairy|Chutney:cupboard|Grapes:fruit"],
  [/pizza/,"Garlic bread:bakery|Coleslaw:chilled"]
];
function suggestForItem(name){
  const hit=ITEM_PAIRS.find(([pattern])=>pattern.test(name.toLowerCase()));
  if(hit)showPairings({name,ingredients:[{name}],sides:hit[1].split("|"),only:true})
}
function pairingsFor(meal){
  const text=`${meal.name} ${meal.cuisine||""}`.toLowerCase();
  const have=meal.ingredients.map(item=>` ${ShoppingCore.normalizeName(item.name)} `).join("|");
  const matched=PAIRINGS.filter(([pattern])=>new RegExp(`\\b(?:${pattern.source})`).test(text)).flatMap(([,sides])=>sides);
  return[...new Set([...(meal.sides||[]),...(meal.only?[]:[...matched,...GENERAL_SIDES])])].map(entry=>{
    const[name,aisleId]=entry.split(":");return{name,aisleId}
  }).filter(({name})=>{
    const key=ShoppingCore.normalizeName(name);
    if(have.includes(` ${key} `)||(/rice/.test(key)&&/\brice\b/.test(have)))return false;
    if(store.preferences.ingredients[ShoppingCore.canonicalIngredientId(name)]==="EXCLUDE")return false;
    return ShoppingCore.applyDietaryRestrictions({ingredients:[name]},store.dietaryRequirements).allowed
  }).slice(0,4)
}
function showPairings(meal,mealRecord=null){
  const sides=pairingsFor(meal);if(!sides.length)return;
  $("#pairingTitle").textContent=`Goes well with ${meal.name}`;
  $("#pairingCheck").hidden=false;
  $("#pairingCheck").textContent=store.dietaryRequirements.length?"Filtered for your dietary settings · Always check the label.":"Always check the label for allergens and dietary suitability.";
  $("#pairingList").replaceChildren(...sides.map(({name,aisleId})=>{
    const row=document.createElement("div");row.className="planned-meal";
    const label=document.createElement("span");label.textContent=name;
    const add=document.createElement("button");add.type="button";add.className="add-btn";add.textContent="Add";
    add.setAttribute("aria-label",`Add ${name}`);
    add.addEventListener("click",()=>{
      const list=activeList();
      if(list._isPlaceholder){toast("Create or select a list first.");return}
      const planned=mealRecord||(list.meals||[]).find(m=>(meal.id&&m.recipeId===meal.id)||(meal.name&&ShoppingCore.normalizeName(m.name)===ShoppingCore.normalizeName(meal.name)));
      const source=planned?{id:`${planned.id}:side:${name}`,type:"meal",mealId:planned.id,recipeId:planned.recipeId||meal.id||"",mealName:planned.name||meal.name,label:planned.name||meal.name,isPairing:true}:undefined;
      mergeIntoList(list,[{name,qty:1,unit:"each",aisleId,...(source?{source}:{})}]);
      persistDone();updateHeader();renderFullList();
      add.textContent="Added ✓";add.disabled=true
    });
    row.append(label,add);return row
  }));
  let host=document.getElementById("amPairingChips");
  if(!host){
    host=document.createElement("div");
    host.id="amPairingChips";
    host.style.cssText="margin:.5rem 0;padding:.65rem .75rem;border:1px solid var(--line);border-radius:14px;background:var(--paper)";
    (document.getElementById("fullList")||document.body).prepend(host);
  }
  host.hidden=false;
  const title=document.createElement("div");
  title.style.cssText="display:flex;justify-content:space-between;gap:.5rem;align-items:center";
  title.append(document.createTextNode(`Goes well with ${meal.name}`));
  const dismiss=document.createElement("button");dismiss.type="button";dismiss.textContent="✕";dismiss.setAttribute("aria-label","Dismiss pairings");
  dismiss.onclick=()=>{host.hidden=true;host.replaceChildren();};
  title.append(dismiss);
  const chips=document.createElement("div");chips.style.cssText="display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.45rem";
  sides.forEach(({name,aisleId})=>{
    const chip=document.createElement("button");chip.type="button";chip.className="list-btn";chip.textContent=name;chip.style.minHeight="48px";
    chip.onclick=()=>{
      const list=activeList();
      if(list._isPlaceholder){toast("Create or select a list first.");return}
      const planned=mealRecord||(list.meals||[]).find(m=>(meal.id&&m.recipeId===meal.id)||(meal.name&&ShoppingCore.normalizeName(m.name)===ShoppingCore.normalizeName(meal.name)));
      const source=planned?{id:`${planned.id}:side:${name}`,type:"meal",mealId:planned.id,recipeId:planned.recipeId||meal.id||"",mealName:planned.name||meal.name,label:planned.name||meal.name,isPairing:true}:undefined;
      mergeIntoList(list,[{name,qty:1,unit:"each",aisleId,...(source?{source}:{})}]);
      persistDone();updateHeader();renderFullList();
      chip.disabled=true;chip.textContent="Added ✓";
    };
    chips.append(chip);
  });
  const note=document.createElement("p");note.className="catalog-note";
  note.textContent=store.dietaryRequirements.length?"Filtered for your dietary settings · Always check the label.":"Always check the label for allergens and dietary suitability.";
  host.replaceChildren(title,chips,note);
  clearTimeout(showPairings._t);
  showPairings._t=setTimeout(()=>{host.hidden=true;},6500);
}
$("#pairingClose").addEventListener("click",()=>$("#pairingDialog").close());
function removeMealFromList(mealId){
  const list=activeList(),meal=(list.meals||[]).find(item=>item.id===mealId);
  if(!meal)return;
  const contributing=[];
  for(const sec of (list.sections||[])){
    for(const it of (sec.items||[])){
      const sources=Array.isArray(it.sources)?it.sources:[];
      const match=sources.find(s=>s&&s.type==="meal"&&String(s.mealId)===String(mealId));
      if(match&&Number(match.qty)>0){
        contributing.push({name:it.name,qty:match.qty,unit:match.unit||it.unit||"each"});
      }
    }
  }
  const mealName=meal.name||"this meal";
  const dialogId="amMealRemoveDialog";
  let dlg=document.getElementById(dialogId);
  if(!dlg){
    dlg=document.createElement("dialog");
    dlg.id=dialogId;
    dlg.className="am-dialog am-meal-remove-dialog";
    document.body.append(dlg);
    const style=document.createElement("style");
    style.textContent=`#amMealRemoveDialog{width:calc(100% - 1.75rem);max-width:28rem;max-height:calc(100dvh - 3.5rem);margin:auto;padding:1.25rem;border-radius:22px;border:1px solid var(--line);background:var(--card);color:var(--ink);box-shadow:0 20px 60px rgba(0,0,0,.35);box-sizing:border-box;display:none;flex-direction:column;overflow-y:auto}#amMealRemoveDialog[open]{display:flex}#amMealRemoveDialog::backdrop{background:rgba(10,18,14,.6)}`;
    document.head.append(style);
  }
  const ingsDiv = document.createElement("div");
  const ingredientIntro=document.createElement("p");
  ingredientIntro.style.cssText="margin:.35rem 0 .5rem;font-size:.85rem;color:var(--muted)";
  ingredientIntro.textContent=contributing.length?`Ingredients contributed by ${mealName}:`:"No active ingredients from this meal remain on the list.";
  ingsDiv.append(ingredientIntro);
  if(contributing.length){
    const listEl=document.createElement("ul");
    listEl.style.cssText="margin:0 0 1rem;padding-left:1.2rem;font-size:.85rem;max-height:8rem;overflow-y:auto";
    for(const i of contributing){
      const item=document.createElement("li");
      item.textContent=`${i.name} (${i.qty}${i.unit&&i.unit!=="each"?" "+i.unit:""})`;
      listEl.append(item);
    }
    ingsDiv.append(listEl);
  }

  const btn1=document.createElement("button");btn1.type="button";btn1.className="list-btn primary";btn1.style.cssText="min-height:48px;padding:.5rem 1rem;font-weight:750;border-radius:12px;width:100%";btn1.textContent="Remove meal and ingredients";
  btn1.onclick=()=>{
    dlg.close();
    const before=JSON.stringify(list);
    const leftoverIds=(list.meals||[]).filter(item=>item.leftoversOf&&(item.leftoversOf===meal.recipeId||item.leftoversOf===meal.id)).map(item=>item.id);
    list.meals=(list.meals||[]).filter(item=>item.id!==mealId&&!leftoverIds.includes(item.id));
    for(const section of list.sections){
      const beforeSec=section.items;
      section.items=ShoppingCore.removeMealSources(beforeSec,mealId);
      for(const item of beforeSec){
        if(!section.items.some(remaining=>remaining.name===item.name))doneSet().delete(itemKey(section.id,item.name))
      }
    }
    saveStore();updateHeader();renderFullList();
    if(typeof renderPlannerSubtab==="function")renderPlannerSubtab();
    toast(`Removed “${mealName}” and its ingredients`,()=>{
      Object.assign(list,JSON.parse(before));
      list._done=null;
      saveStore();updateHeader();renderFullList();
      if(typeof renderPlannerSubtab==="function")renderPlannerSubtab();
    });
  };

  const btn3=document.createElement("button");btn3.type="button";btn3.className="list-btn danger";btn3.style.cssText="min-height:48px;padding:.5rem 1rem;font-weight:700;border-radius:12px;width:100%";btn3.textContent="Cancel";
  btn3.onclick=()=>dlg.close();

  const actionsWrap=document.createElement("div");
  actionsWrap.style.cssText="display:flex;flex-direction:column;gap:.55rem;margin-top:.85rem";
  actionsWrap.append(btn1,btn3);

  dlg.replaceChildren(
    make("h3",{textContent:`Remove “${mealName}”?`}),
    make("p",{className:"catalog-note",textContent:`Also remove its ingredients from your shopping list? (Items needed by other meals, manual additions, or ticked items will be preserved).`}),
    ingsDiv,
    actionsWrap
  );
  if(typeof dlg.showModal==="function")dlg.showModal();
}
const recipeProviders={
  theMealDb:{
    name:"TheMealDB",
    enabled:false,
    async search(){return[]}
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
  const enabled=Object.values(recipeProviders).filter(provider=>provider.enabled);
  const jobs=enabled.map(async provider=>{
    try{return{provider:provider.name,ok:true,items:await provider.search(query,signal)}}
    catch(error){console.warn(`${provider.name} unavailable`,error);return{provider:provider.name,ok:false,items:[],error}}
  });
  const results=await Promise.allSettled(jobs);
  const fulfilled=results.map(r=>r.status==="fulfilled"?r.value:{ok:false,items:[],error:r.reason});
  if(enabled.length&&fulfilled.every(r=>!r.ok)){
    const firstErr=fulfilled.find(r=>r.error)?.error;
    throw firstErr||new Error("All recipe providers unavailable");
  }
  return fulfilled.flatMap(r=>r.items)
}
async function searchMeals(){
  const query=mealSearch.value.trim(),normalized=query.toLowerCase(),sequence=++mealSearchSequence;
  if(mealSearchAbort)mealSearchAbort.abort();
  await refreshCommunityRecipes();
  if(sequence!==mealSearchSequence)return;
  if(!window.RECIPE_CATALOG?.recipes){
    try{await window.ensureRecipeCatalog?.()}catch{}
    if(sequence!==mealSearchSequence)return;
  }
  if(query.length<2){
    const saved=cachedMealSuggestions();
    const browseDefaults=houseMeals("").filter(m=>m.source!=="user-community");
    renderMealResults(filterMealsByChip([...browseDefaults,...saved]).slice(0, window._amMealShown||40));
    mealStatus.textContent=query?"Type 1 more letter to search.":"";
    mealRetry.hidden=true;return
  }
  const hasEnabledProviders=Object.values(recipeProviders).some(provider=>provider.enabled);
  const rawCached=readQueryCache(MEAL_CACHE_KEY,normalized);
  const cachedItems=Array.isArray(rawCached?.items)?rawCached.items.filter(m=>m&&m.attribution?.provider!=="TheMealDB"&&!/^https?:\/\/(?:www\.)?themealdb\.com/i.test(m.thumbnail||"")):[];
  const cached=rawCached&&cachedItems.length?{...rawCached,items:cachedItems}:null;
  if(!hasEnabledProviders){
    const localMatches=houseMeals(query);
    const activeReqs=Array.isArray(store.dietaryRequirements)?store.dietaryRequirements:[];
    const shown=activeReqs.length?localMatches.filter(m=>evaluateMealDietary(m).allowed):localMatches;
    const filteredShown=filterMealsByChip(shown);
    const cap=window._amMealShown||40;
    const isComm=m=>m.source==="user-community"||String(m.id||"").startsWith("community-");
    const curatedShown=filteredShown.filter(m=>!isComm(m));
    const commShown=filteredShown.filter(isComm);
    const shownResults=[...curatedShown.slice(0,cap),...commShown];
    renderMealResults(shownResults);
    mealStatus.textContent=shownResults.length
      ?`Showing ${shownResults.length} of ${filteredShown.length} matching recipes`
      :"No suitable recipes found. Try a different search.";
    if(!filteredShown.length&&query)offerNearestMeals(query);
    mealRetry.hidden=true;return
  }
  if(cached){
    const safeCached=ShoppingCore.rankRecipes(cached.items,store.preferences,store.dietaryRequirements);
    renderMealResults([...houseMeals(query),...safeCached]);
    mealStatus.textContent="Showing saved recipes while checking for updates…"
  }else{
    renderMealResults(houseMeals(query));
    mealStatus.textContent="Searching recipes…"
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
    });
    const saved=writeQueryCache(MEAL_CACHE_KEY,normalized,deduplicated);
    const localMatches=houseMeals(query);
    const combined=ShoppingCore.deduplicateRecipes([...localMatches,...meals]);
    const activeReqs=Array.isArray(store.dietaryRequirements)?store.dietaryRequirements:[];
    const shown=activeReqs.length?combined.filter(m=>evaluateMealDietary(m).allowed):combined;
    const localIds=new Set(localMatches.map(m=>m.id));
    const extraOnline=shown.filter(m=>!localIds.has(m.id)).length;
    renderMealResults(shown);
    if(extraOnline){
      mealStatus.textContent=`Showing all ${shown.length} matching recipe${shown.length===1?"":"s"} (${shown.length-extraOnline} local + ${extraOnline} extra online${saved?" · cached for offline use":" · could not save offline cache"}).`;
    }else if(shown.length){
      mealStatus.textContent=`Showing all ${shown.length} matching recipe${shown.length===1?"":"s"} from your offline recipe database.`;
    }else{
      mealStatus.textContent="No suitable recipes found. Try a different search.";
    }
  }catch(error){
    if(sequence!==mealSearchSequence)return;
    console.warn("Meal search failed",error);
    const fallback=ShoppingCore.rankRecipes(cached?.items||[],store.preferences,store.dietaryRequirements);
    const localMatches=houseMeals(query);
    const combined=ShoppingCore.deduplicateRecipes([...localMatches,...fallback]);
    const activeReqs=Array.isArray(store.dietaryRequirements)?store.dietaryRequirements:[];
    const shown=activeReqs.length?combined.filter(m=>evaluateMealDietary(m).allowed):combined;
    renderMealResults(shown);
    mealStatus.textContent=cached
      ?`Offline or unavailable · showing all ${shown.length} saved & local recipe${shown.length===1?"":"s"} from ${new Date(cached.savedAt).toLocaleDateString()}.`
      :shown.length
        ?`Offline or unavailable · showing all ${shown.length} built-in & catalog recipe${shown.length===1?"":"s"}.`
        :"No saved recipes for this search. Retry when online.";
    mealRetry.hidden=false
  }finally{
    clearTimeout(timeout);
  }
}
function scheduleMealSearch(){
  clearTimeout(mealSearchTimer);mealSearchSequence++;
  if(mealSearchAbort)mealSearchAbort.abort();
  mealSearchTimer=setTimeout(searchMeals,350)
}
mealSearch.addEventListener("input",scheduleMealSearch);
mealRetry.addEventListener("click",searchMeals);
let openRecipeId=null;
function isMealIncomplete(meal){
  if(!meal)return false;
  const name=String(meal.name||meal.title||"").trim();

  // 1. Meals that already include sides or combo pairings in the name are complete
  const hasSideInName=/\b(?:with|&|and|\+)\s+(?:[a-z0-9-]+\s+)*(?:chips|fries|wedges|mash(?:ed)?|potatoes?|rice|couscous|pasta|salad|peas|beans|veg(?:etables?)?|slaw|coleslaw)\b/i.test(name);
  if(hasSideInName)return false;

  // 2. Inherently complete dishes: curries, bakes, pasta, stews, casseroles, roasts, pies, pizza, chilli, etc.
  const isCompleteDish=/\b(?:curry|pasta|stew|casserole|chilli|bolognese|lasagne|lasagna|stir[- ]fry|risotto|bakes?|traybake|roasts?|tacos?|fajitas?|burritos?|enchiladas?|noodles?|ramen|fried rice|paella|hotpot|shepherd'?s pie|cottage pie|fish pie|pizza)\b/i.test(name);
  if(isCompleteDish)return false;

  // 3. Standalone finger foods, snacks, or party items that lack dinner substance
  const isStandaloneSnack=/\b(?:sausage rolls?|kettle corn|popcorn|pork pies?|scotch eggs?|spring rolls?|samosas?|pakoras?|croissants?|muffins?)\b/i.test(name);
  if(isStandaloneSnack)return true;

  // 4. Standalone side dishes (e.g. just "Chips", "Garlic bread", "Doughballs", "Onion rings")
  const isStandaloneSide=/^(?:frozen\s+|oven\s+|garlic\s+|homemade\s+)?(?:chips|french fries|fries|potato wedges|wedges|garlic bread|doughballs?|onion rings?|hash browns?|baked beans|side salad|coleslaw)$/i.test(name);
  if(isStandaloneSide)return true;

  // 5. Standalone soups (light on their own unless paired)
  if(/\bsoup\b/i.test(name)&&!/\b(?:stew|bread|sandwich|roll)\b/i.test(name))return true;

  // 6. Explicit snack or side categories
  const isSideOrSnackCategory=/^(?:sides|sides & extras|treats|snacks)$/i.test(String(meal.category||""));
  if(isSideOrSnackCategory)return true;

  // 7. Minimal ingredient meals lacking main components
  const ingCount=Array.isArray(meal.ingredients)?meal.ingredients.filter(ing=>ing&&ing.include!==false&&!ShoppingCore?.isWaterIngredient?.(ing)).length:(Number(meal.ingredientCount)||0);
  if(ingCount>0&&ingCount<=2&&!/\b(?:curry|pasta|stew|casserole|chilli|bolognese|lasagne|stir[- ]fry|risotto|bake|pie|tacos?|pizza|burger)\b/i.test(name)){
    return true;
  }

  return false;
}
window.isMealIncomplete=isMealIncomplete;
function showRecipe(meal, opts = {}){
  if(meal.source!=="user-community" && !meal.thumbnail && typeof HOUSE_MEAL_PHOTOS !== "undefined" && HOUSE_MEAL_PHOTOS[meal.name]) meal.thumbnail = HOUSE_MEAL_PHOTOS[meal.name];
  $("#recipeTitle").textContent=meal.name;
  const formatRecipeMins=mins=>{
    const n=Number(mins)||0;
    if(n>=2880){const days=Math.round(n/1440);return days===1?"1 day":`${days} days`}
    return `${n}m`;
  };
  const timeText=meal.prepTimeMins||meal.cookTimeMins
    ?[meal.prepTimeMins?`Prep ${formatRecipeMins(meal.prepTimeMins)}`:"",meal.cookTimeMins?`Cook ${formatRecipeMins(meal.cookTimeMins)}`:""].filter(Boolean).join(" · ")
    :(meal.totalTimeMins?`${formatRecipeMins(meal.totalTimeMins)} total`:"");
  $("#recipeMeta").textContent=[meal.category||meal.cuisine||meal.method,`${meal.servings||4} servings`,timeText,`${meal.ingredients.length} ingredients`].filter(Boolean).join(" · ");
  const flagsEl=$("#recipeFlags");
  if(flagsEl){
    const flags=[];
    if(meal.difficulty)flags.push([meal.difficulty,""]);
    if(meal.dietary){
      if(meal.dietary.vegan)flags.push(["Vegan",""]);
      else if(meal.dietary.vegetarian)flags.push(["Vegetarian",""]);
      if(meal.dietary.glutenFree)flags.push(["Gluten-free",""]);
      if(meal.dietary.dairyFree)flags.push(["Dairy-free",""]);
    }
    if(isMealIncomplete(meal)){
      flags.push(["⚠️ Needs accompaniments","am-recipe-flag-side"]);
    }
    
    flagsEl.hidden=!flags.length;
    flagsEl.replaceChildren(...flags.map(([label,cls])=>{
      const s=document.createElement("span");
      s.className=`am-recipe-flag${cls?` ${cls}`:""}`;
      s.textContent=label;
      return s;
    }));
  }
  const allergenEl=$("#recipeAllergenNotes");
  const warnEl=$("#recipeDietaryWarning"),labelEl=$("#recipeLabelNote");
  const rawAllergen=String(meal.allergenNotes||"").trim();
  const isGenericAllergen=!rawAllergen||/^always check(?: product)? labels?(?: and declared allergens)?\.?$/i.test(rawAllergen);
  if(allergenEl){
    if(!isGenericAllergen){
      const needsLabel=!/check|label/i.test(rawAllergen);
      allergenEl.hidden=false;
      allergenEl.textContent=`Allergens: ${rawAllergen}${needsLabel?" Always check the label.":""}`;
      if(labelEl)labelEl.hidden=true;
    }else{
      allergenEl.hidden=true;
      allergenEl.textContent="";
      if(labelEl){
        labelEl.hidden=false;
        labelEl.textContent="Always check product labels — ingredients and allergens may vary.";
      }
    }
  }else if(labelEl){
    labelEl.hidden=false;
    labelEl.textContent="Always check product labels — ingredients and allergens may vary.";
  }
  const dietary=evaluateMealDietary(meal);
  if(warnEl){
    if(store.dietaryRequirements.length&&!dietary.allowed){
      warnEl.hidden=false;
      warnEl.textContent=`Dietary warning: ${formatDietaryWarning(dietary)}.`;
    }else{
      warnEl.hidden=true;warnEl.textContent=""
    }
  }
  const isCommunityMeal=meal.source==="user-community"||String(meal.id||"").startsWith("community-");
  let commBox=document.getElementById("recipeCommunityBox");
  if(!commBox){
    commBox=document.createElement("div");
    commBox.id="recipeCommunityBox";
    commBox.style.cssText="margin:.65rem 0;padding:.75rem .9rem;border-radius:14px;border:1px solid color-mix(in srgb,var(--amber,#B86800) 45%,transparent);background:color-mix(in srgb,var(--amber,#B86800) 10%,transparent);display:grid;gap:.55rem;";
    ($("#recipeLabelNote")||$("#recipeMeta"))?.after(commBox);
  }
  if(isCommunityMeal){
    const sid=String(meal.submissionId||String(meal.id||"").replace(/^community-/,""));
    const liveMatch=communityRecipes.find(c=>c.id===meal.id||(sid&&c.submissionId===sid));
    let upCount=Math.max(0,Number(liveMatch?liveMatch.upvotes:meal.upvotes)||0);
    let downCount=Math.max(0,Number(liveMatch?liveMatch.downvotes:meal.downvotes)||0);
    let myVote=0;
    try{
      const savedVotes=JSON.parse(localStorage.getItem("aislemate-community-votes-v1")||"{}");
      if(savedVotes&&typeof savedVotes[sid]==="number")myVote=savedVotes[sid];
    }catch{}
    commBox.hidden=false;
    commBox.replaceChildren();
    const warnTitle=document.createElement("div");
    warnTitle.style.cssText="font-size:.86rem;font-weight:800;color:var(--ink);";
    warnTitle.textContent="⚠️ Community-created recipe — please check";
    const warnBody=document.createElement("p");
    warnBody.style.cssText="margin:0;font-size:.8rem;line-height:1.4;color:var(--ink);";
    warnBody.textContent="Shared by an AisleAgent user and not tested or moderated by AisleAgent. Please check ingredients, measurements, allergens, and cooking safety before cooking.";

    const voteRow=document.createElement("div");
    voteRow.style.cssText="display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;margin-top:.15rem;";
    const upBtn=document.createElement("button");
    upBtn.type="button";upBtn.id="recipeVoteUpBtn";upBtn.className="list-btn";
    upBtn.style.cssText="min-height:48px;padding:.45rem .85rem;font-weight:750;";
    const downBtn=document.createElement("button");
    downBtn.type="button";downBtn.id="recipeVoteDownBtn";downBtn.className="list-btn";
    downBtn.style.cssText="min-height:48px;padding:.45rem .85rem;font-weight:750;";
    const voteHint=document.createElement("span");
    voteHint.id="recipeCommunityVoteHint";
    voteHint.style.cssText="font-size:.76rem;color:var(--muted);";
    voteHint.textContent="Upvotes highlight helpful recipes; enough downvotes auto-hide a recipe.";

    const syncVoteButtons=()=>{
      upBtn.textContent=`👍 Helpful (${upCount})`;
      downBtn.textContent=`👎 Downvote (${downCount})`;
      upBtn.setAttribute("aria-pressed",myVote===1?"true":"false");
      downBtn.setAttribute("aria-pressed",myVote===-1?"true":"false");
      upBtn.className=myVote===1?"list-btn primary":"list-btn";
      downBtn.className=myVote===-1?"list-btn danger":"list-btn";
    };
    syncVoteButtons();

    const handleVote=async(desired)=>{
      if(!window.AisleHouseholdSync?.isSignedIn?.()){
        requireSignInForFeature("Sign in to vote on community recipes","Sign in with Google to upvote or downvote community recipes.");
        return;
      }
      if(!window.AisleHouseholdSync?.voteCommunityRecipe||!/^[a-f0-9]{36}$/.test(sid)){
        toast("Voting is not available for this recipe.");
        return;
      }
      upBtn.disabled=true;downBtn.disabled=true;
      try{
        const res=await window.AisleHouseholdSync.voteCommunityRecipe(sid,desired);
        upCount=Math.max(0,Number(res?.upvotes)||0);
        downCount=Math.max(0,Number(res?.downvotes)||0);
        myVote=res&&typeof res.userVote==="number"?res.userVote:0;
        meal.upvotes=upCount;meal.downvotes=downCount;
        if(liveMatch){liveMatch.upvotes=upCount;liveMatch.downvotes=downCount;}
        try{
          const savedVotes=JSON.parse(localStorage.getItem("aislemate-community-votes-v1")||"{}");
          if(myVote===0)delete savedVotes[sid];
          else savedVotes[sid]=myVote;
          localStorage.setItem("aislemate-community-votes-v1",JSON.stringify(savedVotes));
        }catch{}
        syncVoteButtons();
        if(res&&res.hidden){
          communityRecipes=communityRecipes.filter(c=>c.id!==meal.id&&c.submissionId!==sid);
          const dlg=document.getElementById("recipeDialog");
          if(dlg?.open)dlg.close();
          if(typeof mealSearch!=="undefined")searchMeals().catch(()=>{});
          if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();
          toast("Vote saved — this recipe was automatically hidden by community downvotes.");
          return;
        }
        if(typeof mealSearch!=="undefined")searchMeals().catch(()=>{});
        if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();
        toast(myVote===1?"Upvoted recipe":myVote===-1?"Downvoted recipe":"Vote removed");
      }catch(err){
        toast(err&&err.message?err.message:"Could not save your vote right now.");
      }finally{
        upBtn.disabled=false;downBtn.disabled=false;
      }
    };
    upBtn.addEventListener("click",()=>handleVote(1));
    downBtn.addEventListener("click",()=>handleVote(-1));
    voteRow.append(upBtn,downBtn);
    if(meal.hasPhoto&&meal.photoStatus!=="hidden"){
      const reportPhotoBtn=document.createElement("button");
      reportPhotoBtn.type="button";
      reportPhotoBtn.id="recipePhotoReportBtn";
      reportPhotoBtn.className="am-comm-report-btn";
      reportPhotoBtn.style.minHeight="48px";
      reportPhotoBtn.textContent="⚑ Report photo";
      reportPhotoBtn.addEventListener("click",()=>openReportCommunityPhotoDialog(meal));
      voteRow.append(reportPhotoBtn);
    }
    commBox.append(warnTitle,warnBody,voteRow,voteHint);

    if(/^[a-f0-9]{36}$/.test(sid)&&window.AisleHouseholdSync?.getMyCommunityRecipeVote&&window.AisleHouseholdSync?.isSignedIn?.()){
      window.AisleHouseholdSync.getMyCommunityRecipeVote(sid).then(remoteVote=>{
        if(typeof remoteVote==="number"&&remoteVote!==myVote){
          myVote=remoteVote;
          syncVoteButtons();
        }
      }).catch(()=>{});
    }
  }else{
    commBox.hidden=true;
    commBox.replaceChildren();
  }
  const incompleteAlert=$("#recipeIncompleteAlert");
  if(incompleteAlert){
    const isIncomplete=isMealIncomplete(meal);
    const sides=typeof pairingsFor==="function"?pairingsFor(meal):[];
    if(isIncomplete&&sides.length){
      incompleteAlert.hidden=false;
      const title=document.createElement("div");
      title.style.fontWeight="750";
      title.style.marginBottom="0.35rem";
      title.textContent=`⚠️ "${meal.name}" needs accompaniments for a full meal. Choose side pairings to add to your list:`;
      const chips=document.createElement("div");
      chips.style.cssText="display:flex;flex-wrap:wrap;gap:0.35rem;margin-top:0.35rem";
      sides.forEach(({name,aisleId})=>{
        const chip=document.createElement("button");
        chip.type="button";
        chip.className="list-btn";
        chip.textContent=`+ ${name}`;
        chip.style.minHeight="38px";
        chip.style.fontSize="0.78rem";
        chip.onclick=()=>{
          const list=activeList();
          if(!list||list._isPlaceholder){if(typeof toast==="function")toast("Create or select a list first.");return;}
          const source={id:`recipe:${meal.id||meal.name}:side:${name}`,type:"meal",recipeId:meal.id||"",mealName:meal.name,label:meal.name,isPairing:true};
          if(typeof mergeIntoList==="function")mergeIntoList(list,[{name,qty:1,unit:"each",aisleId,source}]);
          if(typeof persistDone==="function")persistDone();
          if(typeof updateHeader==="function")updateHeader();
          if(typeof renderFullList==="function")renderFullList();
          chip.disabled=true;
          chip.textContent=`Added ${name} ✓`;
        };
        chips.append(chip);
      });
      incompleteAlert.replaceChildren(title,chips);
    }else{
      incompleteAlert.hidden=true;
      incompleteAlert.replaceChildren();
    }
  }
  const image=$("#recipeImage");
  const creditEl=$("#recipeImageCredit");
  const isCommHiddenPhoto=isCommunityMeal&&meal.photoStatus==="hidden";
  const applyRecipeImage=url=>{
    const valid=!isCommHiddenPhoto&&isValidMealImage(url);
    image.hidden=!valid;
    if(valid){
      image.referrerPolicy="no-referrer";image.src=url;image.alt=meal.name;image.loading="lazy";
      image.onerror=()=>{image.hidden=true;if(creditEl){creditEl.hidden=true;creditEl.textContent="";}};
    }
  };
  applyRecipeImage(meal.thumbnail);
  if(isCommunityMeal&&!isCommHiddenPhoto&&meal.hasPhoto&&!isValidMealImage(meal.thumbnail)){
    ensureCommunityPhotoLoaded(meal).then(url=>{
      if(url&&document.getElementById("recipeDialog")?.open&&$("#recipeTitle").textContent===meal.name){
        applyRecipeImage(url);
      }
    }).catch(()=>{});
  }
  if(!image.hidden){
    const imgAttr=meal.imageAttribution||(typeof HOUSE_MEAL_IMAGE_ATTRIBUTION!=="undefined"?HOUSE_MEAL_IMAGE_ATTRIBUTION[meal.name]:null);
    if(creditEl){
      if(imgAttr&&(imgAttr.credit||imgAttr.source||imgAttr.license)){
        creditEl.hidden=false;
        const isApprox=Boolean(imgAttr.isApproximate||imgAttr.confidence==="approximate"||imgAttr.confidence==="reused");
        const parts=[imgAttr.credit||imgAttr.source,imgAttr.license];
        if(isApprox)parts.push("(Serving suggestion / similar dish)");
        creditEl.textContent=parts.filter(Boolean).join(" · ");
        if(/^https?:\/\//.test(imgAttr.url||"")){
          const link=document.createElement("a");
          link.href=imgAttr.url;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Source";
          creditEl.append(document.createTextNode(" · "),link);
        }
      }else{
        creditEl.hidden=true;
        creditEl.textContent="";
      }
    }
  }else if(creditEl){
    creditEl.hidden=true;
    creditEl.textContent="";
  }
  $("#recipeIngredients").replaceChildren(...(meal.ingredients||[]).filter(ing=>ing&&ing.include!==false&&!(typeof ShoppingCore?.isWaterIngredient==="function"&&ShoppingCore.isWaterIngredient(ing))).map(item=>{
    const li=document.createElement("li");
    if(item.display&&!/^11\b/.test(item.display))li.textContent=item.display;
    else if(typeof ShoppingCore?.shoppingIngredient==="function"){
      const parsed=ShoppingCore.shoppingIngredient(item);
      li.textContent=`${ShoppingCore.formatQtyValue?ShoppingCore.formatQtyValue(parsed.qty):parsed.qty}${parsed.unit&&parsed.unit!=="each"?" "+parsed.unit:""} ${parsed.name}`.trim();
    }else{
      li.textContent=item.display||`${item.qty} ${item.unit==="each"?"":item.unit} ${item.name}`;
    }
    return li
  }));
  const steps=String(meal.instructions||"").split(/\r?\n+/).map(line=>line.trim()).filter(line=>line&&!/^(step\s*)?\d+[.)]?$/i.test(line));
  const safeSourceUrl=sanitizeRecipeSourceUrl(meal.sourceUrl||meal.attribution?.url);
  const stepsEl=$("#recipeSteps");
  let sourceMethodBox=document.getElementById("recipeSourceMethodBox");
  if(!sourceMethodBox && stepsEl){
    sourceMethodBox=document.createElement("div");
    sourceMethodBox.id="recipeSourceMethodBox";
    sourceMethodBox.style.cssText="margin:.35rem 0 .65rem;padding:.75rem .9rem;border:1px solid var(--line);border-radius:14px;background:var(--paper);display:grid;gap:.55rem;";
    stepsEl.before(sourceMethodBox);
  }
  if(!steps.length && safeSourceUrl){
    if(stepsEl){stepsEl.hidden=true;stepsEl.replaceChildren();}
    if(sourceMethodBox){
      sourceMethodBox.hidden=false;
      const msg=document.createElement("p");
      msg.style.cssText="margin:0;color:var(--muted);font-size:.9rem;line-height:1.4;";
      msg.textContent="Method is on the original website.";
      const linkBtn=document.createElement("a");
      linkBtn.className="list-btn primary";
      linkBtn.href=safeSourceUrl;
      linkBtn.target="_blank";
      linkBtn.rel="noopener noreferrer";
      linkBtn.style.cssText="display:inline-flex;align-items:center;justify-content:center;gap:.35rem;min-height:48px;text-decoration:none;padding:.55rem 1rem;";
      linkBtn.textContent="View method on website ↗";
      sourceMethodBox.replaceChildren(msg,linkBtn);
    }
  }else{
    if(sourceMethodBox){sourceMethodBox.hidden=true;sourceMethodBox.replaceChildren();}
    if(stepsEl){
      stepsEl.hidden=false;
      stepsEl.replaceChildren(...(steps.length?steps:["No method saved for this recipe."]).map(text=>{
        const li=document.createElement("li");li.textContent=text;return li
      }));
    }
  }
  const closeBtnEl=$("#recipeClose");
  if(closeBtnEl)closeBtnEl.textContent=opts.backLabel||(opts.viewOnly||opts.isDinnerPlan?"← Back":"Close");
  let cookBtn=document.getElementById("amCookModeBtn");
  if(!cookBtn){
    cookBtn=document.createElement("button");cookBtn.type="button";cookBtn.id="amCookModeBtn";cookBtn.className="list-btn";cookBtn.textContent="Cook mode";
    $("#recipeSteps")?.before(cookBtn);
  }
  cookBtn.hidden=Boolean((opts&&(opts.readOnly||opts.viewOnly))||!steps.length);
  cookBtn.onclick=()=>{
    const dlg=document.getElementById("recipeDialog");
    if(dlg?.open)dlg.close();
    startHandsFreeCookMode(meal);
  };
  const extraEl=$("#recipeExtraNotes");
  if(extraEl){
    const noteRows=[];
    if(meal.tips)noteRows.push(["Tip",meal.tips]);
    if(meal.storage)noteRows.push(["Storage",meal.storage]);
    if(meal.equipment)noteRows.push(["Equipment",meal.equipment]);
    extraEl.hidden=!noteRows.length;
    extraEl.replaceChildren(...noteRows.map(([heading,body])=>{
      const p=document.createElement("p");
      const strong=document.createElement("strong");
      strong.textContent=`${heading}: `;
      p.append(strong,document.createTextNode(body));
      return p;
    }));
  }
  const links=[
    ["Watch video",meal.video],
    ["Original recipe",safeSourceUrl],
    ["Google Recipes",`https://www.google.com/search?q=${encodeURIComponent(meal.name+" recipe")}`],
    ["YouTube Cooking",`https://www.youtube.com/results?search_query=${encodeURIComponent(meal.name+" recipe how to cook")}`]
  ].filter(([,url])=>/^https?:\/\//i.test(String(url||"")));
  $("#recipeLinks").replaceChildren(...links.map(([label,url])=>{
    const a=document.createElement("a");a.textContent=label;a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a
  }));
  let headBookmarkBtn = $("#recipeBookmarkToggle");
  if(!headBookmarkBtn){
    headBookmarkBtn = document.createElement("button");
    headBookmarkBtn.type = "button";
    headBookmarkBtn.id = "recipeBookmarkToggle";
    $("#recipeTitle")?.after(headBookmarkBtn);
  }
  const syncBookmarkBtn = (saved) => {
    headBookmarkBtn.className = "am-bookmark-btn am-recipe-head-fav" + (saved ? " on" : "");
    headBookmarkBtn.setAttribute("aria-label", saved ? `Remove ${meal.name} from My Recipes` : `Save ${meal.name} to My Recipes`);
    headBookmarkBtn.setAttribute("aria-pressed", saved ? "true" : "false");
    headBookmarkBtn.setAttribute("title", saved ? "Saved in My Recipes (tap to remove)" : "Save to My Recipes");
    headBookmarkBtn.innerHTML = saved
      ? '<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>';
  };
  syncBookmarkBtn(isRecipeBookmarked(meal));
  headBookmarkBtn.onclick = () => {
    toggleRecipeBookmark(meal);
    syncBookmarkBtn(isRecipeBookmarked(meal));
  };
  $("#recipeAdd").hidden=Boolean(opts&&(opts.readOnly||opts.viewOnly))||(activeList().meals||[]).some(item=>item.recipeId===meal.id);
  $("#recipeAdd").onclick=()=>{addMealToList(meal);$("#recipeDialog").close()}
}
let cookWakeLock=null,cookTimerId=0,cookTimerLeft=0;
function cookedMealIds(list=activeList()){
  return Array.isArray(list?.cookedMealIds)?list.cookedMealIds.map(String):[];
}
function mealIsCooked(meal,list=activeList()){
  const ids=new Set(cookedMealIds(list));
  return ids.has(String(meal?.id||""))||ids.has(String(meal?.recipeId||""));
}
function readyToCookMeals(list=activeList()){
  if(!list||list._isPlaceholder)return[];
  const synced=syncListMealsWithSections(list);
  const meals=Array.isArray(list.meals)?list.meals:[];
  return meals.filter(meal=>{
    if(mealIsCooked(meal,list))return false;
    const stat=synced?.statsById?.get(String(meal.id));
    return Boolean(stat&&stat.total>0&&stat.remaining===0);
  });
}
function markMealCooked(meal){
  const list=activeList();
  if(!list||list._isPlaceholder||!meal)return;
  const ids=new Set(cookedMealIds(list));
  if(meal.id)ids.add(String(meal.id));
  if(meal.recipeId)ids.add(String(meal.recipeId));
  list.cookedMealIds=[...ids];
  saveStore();
  window._amRenderReadyToCookStrip?.();
  window._amRenderRecipesReadyCard?.();
}
const COOK_STATE_KEY="aislemate-cook-state-v1";
const COOK_PHOTO_KEY="aislemate-cook-photo-v1";
const COOK_STATE_TTL_MS=24*60*60*1000;
function snapshotCookMeal(meal){
  if(!meal||typeof meal!=="object")return null;
  return {
    id:meal.id||meal.recipeId||"",
    recipeId:meal.recipeId||meal.id||"",
    name:String(meal.name||""),
    cuisine:meal.cuisine||"",
    servings:meal.servings||4,
    prepTimeMins:meal.prepTimeMins||0,
    cookTimeMins:meal.cookTimeMins||0,
    totalTimeMins:meal.totalTimeMins||0,
    thumbnail:meal.thumbnail||"",
    attribution:meal.attribution||null,
    sourceUrl:meal.sourceUrl||"",
    video:meal.video||"",
    tips:meal.tips||"",
    storage:meal.storage||"",
    equipment:meal.equipment||"",
    ingredients:Array.isArray(meal.ingredients)?meal.ingredients.slice(0,60):[],
    instructions:String(meal.instructions||"")
  };
}
function saveCookSessionState(meal,{index=0,stage="steps"}={}){
  try{
    const snap=snapshotCookMeal(meal);
    if(!snap||!snap.name)return;
    localStorage.setItem(COOK_STATE_KEY,JSON.stringify({meal:snap,index:Number(index)||0,stage:stage==="cooked"?"cooked":"steps",savedAt:Date.now()}));
  }catch{}
}
function clearCookSessionState(){
  try{localStorage.removeItem(COOK_STATE_KEY);}catch{}
  try{localStorage.removeItem(COOK_PHOTO_KEY);}catch{}
}
async function persistCookPhotoFile(file){
  if(!file)return;
  try{
    const bmp=typeof createImageBitmap==="function"?await createImageBitmap(file,{imageOrientation:"from-image"}):null;
    if(!bmp)return;
    const maxW=720;
    const scale=bmp.width>maxW?maxW/bmp.width:1;
    const c=document.createElement("canvas");
    c.width=Math.max(1,Math.round(bmp.width*scale));
    c.height=Math.max(1,Math.round(bmp.height*scale));
    c.getContext("2d")?.drawImage(bmp,0,0,c.width,c.height);
    bmp.close?.();
    const dataUrl=c.toDataURL("image/jpeg",0.72);
    if(dataUrl&&dataUrl.length<450000){
      localStorage.setItem(COOK_PHOTO_KEY,dataUrl);
    }
  }catch{}
}
async function requestCookWakeLock(){
  try{
    if(navigator.wakeLock?.request)cookWakeLock=await navigator.wakeLock.request("screen");
  }catch{}
  window._amSetKeepAwake?.(true);
}
function releaseCookWakeLock(){
  try{cookWakeLock?.release?.()}catch{}
  cookWakeLock=null;
  window._amSyncKeepAwake?.();
}
function stopCookTimer(){
  if(cookTimerId){clearInterval(cookTimerId);cookTimerId=0}
  cookTimerLeft=0;
}
function alertCookTimerDone(){
  try{navigator.vibrate?.([180,80,180])}catch{}
  try{
    const ctx=new (window.AudioContext||window.webkitAudioContext)();
    const osc=ctx.createOscillator();
    const gain=ctx.createGain();
    osc.frequency.value=880;gain.gain.value=0.08;
    osc.connect(gain);gain.connect(ctx.destination);
    osc.start();setTimeout(()=>{try{osc.stop();ctx.close()}catch{}},420);
  }catch{}
  if(typeof toast==="function")toast("Timer finished.");
}
function startHandsFreeCookMode(meal, initialOpts={}){
  if(!meal)return;
  const dlg=document.getElementById("recipeDialog");
  if(dlg?.open)dlg.close();
  let overlay=document.getElementById("amCookOverlay");
  if(!overlay){
    overlay=document.createElement("div");
    overlay.id="amCookOverlay";
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    overlay.setAttribute("aria-labelledby","amCookTitle");
    document.body.append(overlay);
  }
  const steps=String(meal.instructions||"").split(/\r?\n+/).map(line=>line.trim()).filter(line=>line&&!/^(step\s*)?\d+[.)]?$/i.test(line));
  const method=steps.length?steps:["No method saved for this recipe."];
  let index=Math.max(0,Math.min(method.length-1,Number(initialOpts?.index)||0));
  let cookedPhotoFile=null;
  let cookedPhotoUrl=typeof initialOpts?.restoredPhotoDataUrl==="string"?initialOpts.restoredPhotoDataUrl:"";
  if(cookedPhotoUrl&&cookedPhotoUrl.startsWith("data:image/")&&typeof fetch==="function"&&typeof File==="function"){
    fetch(cookedPhotoUrl).then(r=>r.blob()).then(blob=>{
      if(!cookedPhotoFile&&cookedPhotoUrl){
        cookedPhotoFile=new File([blob],"meal-photo.jpg",{type:blob.type||"image/jpeg"});
      }
    }).catch(()=>{});
  }
  const clearCookedPhoto=()=>{
    if(cookedPhotoUrl&&cookedPhotoUrl.startsWith("blob:")){try{URL.revokeObjectURL(cookedPhotoUrl)}catch{}}
    cookedPhotoUrl="";cookedPhotoFile=null;
    try{localStorage.removeItem(COOK_PHOTO_KEY);}catch{}
  };
  const closeCookOverlay=()=>{
    clearCookedPhoto();clearCookSessionState();stopCookTimer();releaseCookWakeLock();overlay.hidden=true;
  };
  const ingredients=(meal.ingredients||[]).map(item=>item.display||`${item.qty||""} ${item.unit&&item.unit!=="each"?item.unit:""} ${item.name||item}`.trim());
  const timeHint=meal.totalTimeMins?`${meal.totalTimeMins}m total`:[meal.prepTimeMins?`Prep ${meal.prepTimeMins}m`:"",meal.cookTimeMins?`Cook ${meal.cookTimeMins}m`:""].filter(Boolean).join(" · ");
  const renderCookedShare=()=>{
    saveCookSessionState(meal,{index,stage:"cooked"});
    overlay.hidden=false;
    overlay.replaceChildren();
    const shell=document.createElement("div");
    shell.className="am-cook-shell";

    const topbar=document.createElement("div");
    topbar.className="am-cook-topbar";
    const badge=document.createElement("span");
    badge.className="am-cook-badge";
    badge.textContent="Cooked!";
    const close=document.createElement("button");
    close.type="button";close.className="am-cook-close-btn";close.textContent="Close";
    close.onclick=closeCookOverlay;
    topbar.append(badge,close);

    const header=document.createElement("div");
    header.className="am-cook-header";
    const title=document.createElement("h2");
    title.id="amCookTitle";title.textContent=`Nice work cooking ${meal.name}!`;
    const sub=document.createElement("p");
    sub.className="am-cook-celebrate-sub";
    sub.textContent="Snap or pick a photo of your dish and share it with friends.";
    header.append(title,sub);

    const shareCard=document.createElement("div");
    shareCard.className="am-cook-card";

    const photoInput=document.createElement("input");
    photoInput.type="file";photoInput.accept="image/*";photoInput.hidden=true;
    photoInput.onchange=()=>{
      const file=photoInput.files&&photoInput.files[0];
      if(!file)return;
      clearCookedPhoto();
      cookedPhotoFile=file;
      cookedPhotoUrl=URL.createObjectURL(file);
      persistCookPhotoFile(file);
      renderCookedShare();
    };
    shareCard.append(photoInput);

    if(cookedPhotoUrl){
      const preview=document.createElement("div");
      preview.className="am-cook-photo-preview";
      const img=document.createElement("img");
      img.src=cookedPhotoUrl;
      img.alt=`Your ${meal.name}`;
      const tag=document.createElement("span");
      tag.className="am-cook-photo-tag";
      tag.textContent=`Made with AisleAgent · ${meal.name}`;
      preview.append(img,tag);
      const tools=document.createElement("div");
      tools.className="am-cook-photo-tools";
      const changeBtn=document.createElement("button");
      changeBtn.type="button";changeBtn.className="list-btn";changeBtn.textContent="Change photo";
      changeBtn.onclick=()=>photoInput.click();
      const removeBtn=document.createElement("button");
      removeBtn.type="button";removeBtn.className="list-btn";removeBtn.textContent="Remove";
      removeBtn.onclick=()=>{clearCookedPhoto();renderCookedShare()};
      tools.append(changeBtn,removeBtn);
      shareCard.append(preview,tools);
    }else{
      const box=document.createElement("div");
      box.className="am-cook-photo-box";
      const pickBtn=document.createElement("button");
      pickBtn.type="button";pickBtn.className="list-btn";pickBtn.textContent="📸 Add a meal photo";
      pickBtn.onclick=()=>photoInput.click();
      const hint=document.createElement("p");
      hint.className="am-cook-share-hint";
      hint.textContent="Optional: take a quick photo or choose one from your camera roll.";
      box.append(pickBtn,hint);
      shareCard.append(box);
    }

    const shareUrl=window.location.origin&&/^https?:/i.test(window.location.origin)?window.location.origin:"https://aisleagent.app";
    const shareQuote=`Just cooked ${meal.name} with AisleAgent!`;

    const nativeShareBtn=document.createElement("button");
    nativeShareBtn.type="button";
    nativeShareBtn.className="add-btn am-cook-share-btn";
    nativeShareBtn.textContent=cookedPhotoFile?"📸 Share meal photo":"Share meal";
    nativeShareBtn.onclick=async()=>{
      try{
        if(cookedPhotoFile&&navigator.share&&navigator.canShare?.({files:[cookedPhotoFile]})){
          await navigator.share({title:meal.name,text:shareQuote,files:[cookedPhotoFile]});
          return;
        }
        if(navigator.share){
          await navigator.share({title:meal.name,text:shareQuote,url:shareUrl});
          return;
        }
      }catch(err){
        if(err&&err.name==="AbortError")return;
      }
      try{
        await navigator.clipboard?.writeText(`${shareQuote} ${shareUrl}`);
        if(typeof toast==="function")toast("Share text copied — paste it wherever you post!");
      }catch{
        if(typeof toast==="function")toast(shareQuote);
      }
    };

    const fbLink=document.createElement("a");
    fbLink.className="am-fb-share-btn";
    fbLink.href=`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(shareQuote)}`;
    fbLink.target="_blank";
    fbLink.rel="noopener";
    fbLink.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.84c0-2.52 1.49-3.91 3.78-3.91 1.1 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.77-1.63 1.57v1.89h2.78l-.44 2.91h-2.34V22c4.78-.76 8.44-4.92 8.44-9.94Z"/></svg><span>Share to Facebook</span>';
    shareCard.append(nativeShareBtn,fbLink);
    if(cookedPhotoFile||cookedPhotoUrl){
      const photoNote=document.createElement("p");
      photoNote.className="am-cook-share-hint";
      photoNote.textContent="Use “Share meal photo” to send your photo straight to the Facebook app, or tap “Share to Facebook” to post a link.";
      shareCard.append(photoNote);
    }

    const feedbackCard=document.createElement("div");
    feedbackCard.className="am-cook-feedback-card";
    const fbHeading=document.createElement("p");
    fbHeading.className="am-cook-feedback-title";
    fbHeading.textContent="Enjoyed cooking with AisleAgent?";
    const fbRow=document.createElement("div");
    fbRow.className="am-cook-feedback-row";
    let reviewed=false;
    try{reviewed=localStorage.getItem("aislemate-reviewed-v1")==="1";}catch{}
    if(!reviewed){
      const reviewLink=document.createElement("a");
      reviewLink.href="https://play.google.com/store/apps/details?id=app.aisleagent.shopping";
      reviewLink.target="_blank";
      reviewLink.rel="noopener";
      reviewLink.className="list-btn";
      reviewLink.textContent="⭐ Leave a review";
      reviewLink.addEventListener("click",()=>{
        try{localStorage.setItem("aislemate-reviewed-v1","1");}catch{}
      });
      fbRow.append(reviewLink);
    }
    const feedbackBtn=document.createElement("button");
    feedbackBtn.type="button";
    feedbackBtn.className="list-btn";
    feedbackBtn.textContent="Send feedback";
    feedbackBtn.onclick=()=>{
      const form=document.createElement("form");
      form.className="am-cook-feedback-form";
      const input=document.createElement("input");
      input.type="text";
      input.placeholder="Tell us what worked or what to improve...";
      const send=document.createElement("button");
      send.type="submit";
      send.className="add-btn";
      send.textContent="Send";
      form.append(input,send);
      form.onsubmit=async(e)=>{
        e.preventDefault();
        const msg=String(input.value||"").trim();
        if(!msg){input.focus();return;}
        const sentToCloud=await window.AisleHouseholdSync?.logAnonymousFeedback?.({
          message:msg,
          context:"cooked_it"
        });
        if(sentToCloud){
          if(typeof toast==="function")toast("Thank you! Your feedback has been sent.");
          feedbackCard.remove();
          return;
        }
        const mailHref=`mailto:matthewvize@gmail.com?subject=${encodeURIComponent("AisleAgent feedback")}&body=${encodeURIComponent(msg)}`;
        const note=document.createElement("p");
        note.className="am-cook-share-hint";
        note.style.textAlign="left";
        note.textContent="You’re offline or browsing as a guest, so tap below to email this note directly.";
        const mailRow=document.createElement("div");
        mailRow.className="am-cook-feedback-row";
        const mailLink=document.createElement("a");
        mailLink.href=mailHref;mailLink.className="add-btn";mailLink.textContent="Open email app";
        const dismissBtn=document.createElement("button");
        dismissBtn.type="button";dismissBtn.className="list-btn";dismissBtn.textContent="Close";
        dismissBtn.onclick=()=>feedbackCard.remove();
        mailRow.append(mailLink,dismissBtn);
        feedbackCard.replaceChildren(fbHeading,note,mailRow);
      };
      feedbackCard.replaceChildren(fbHeading,form);
      setTimeout(()=>input.focus(),20);
    };
    fbRow.append(feedbackBtn);
    feedbackCard.append(fbHeading,fbRow);

    const doneBtn=document.createElement("button");
    doneBtn.type="button";
    doneBtn.className="list-btn am-cook-done-btn";
    doneBtn.textContent="Done";
    doneBtn.onclick=closeCookOverlay;

    shell.append(topbar,header,shareCard,feedbackCard,doneBtn);
    overlay.append(shell);
  };
  const render=()=>{
    saveCookSessionState(meal,{index,stage:"steps"});
    const step=method[index]||"";
    const seconds=ShoppingCore.parseCookDuration?ShoppingCore.parseCookDuration(step):null;
    const isLast=index===method.length-1;
    const pct=Math.round(((index+1)/method.length)*100);
    overlay.hidden=false;
    overlay.replaceChildren();

    const shell=document.createElement("div");
    shell.className="am-cook-shell";

    const topbar=document.createElement("div");
    topbar.className="am-cook-topbar";
    const badge=document.createElement("span");
    badge.className="am-cook-badge";
    badge.textContent="Cooking";
    const topActions=document.createElement("div");
    topActions.className="am-cook-top-actions";
    const infoBtn=document.createElement("button");
    infoBtn.type="button";infoBtn.className="am-cook-info-btn";
    infoBtn.setAttribute("aria-label","View full recipe instructions and ingredients");
    infoBtn.title="Full recipe & ingredients";
    infoBtn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>';
    infoBtn.onclick=()=>{openRecipe(meal,{readOnly:true})};
    const close=document.createElement("button");
    close.type="button";close.className="am-cook-close-btn";close.textContent="Close";
    close.onclick=closeCookOverlay;
    topActions.append(infoBtn,close);
    topbar.append(badge,topActions);

    const header=document.createElement("div");
    header.className="am-cook-header";
    const title=document.createElement("h2");
    title.id="amCookTitle";title.textContent=meal.name;
    const progRow=document.createElement("div");
    progRow.className="am-cook-progress-row";
    const meta=document.createElement("span");
    meta.textContent=`Step ${index+1} of ${method.length}`;
    progRow.append(meta);
    if(timeHint){
      const timeSpan=document.createElement("span");
      timeSpan.textContent=timeHint;
      progRow.append(timeSpan);
    }
    const track=document.createElement("div");
    track.className="am-cook-progress-track";
    const fill=document.createElement("i");
    fill.style.width=`${pct}%`;
    track.append(fill);
    header.append(title,progRow,track);

    const card=document.createElement("div");
    card.className="am-cook-card";
    const body=document.createElement("p");
    body.className="am-cook-step";
    body.textContent=step;
    card.append(body);
    if(seconds){
      const timerBtn=document.createElement("button");
      timerBtn.type="button";timerBtn.className="am-cook-timer-btn";
      const label=()=>{
        if(!cookTimerId)return `⏱ Start ${Math.round(seconds/60)||seconds}${seconds>=60?" min":" sec"} timer`;
        const m=Math.floor(cookTimerLeft/60),s=cookTimerLeft%60;
        return `⏱ Timer ${m}:${String(s).padStart(2,"0")}`;
      };
      timerBtn.textContent=label();
      timerBtn.classList.toggle("active",Boolean(cookTimerId));
      timerBtn.onclick=()=>{
        if(cookTimerId){stopCookTimer();timerBtn.classList.remove("active");timerBtn.textContent=label();return}
        cookTimerLeft=seconds;
        timerBtn.classList.add("active");
        timerBtn.textContent=label();
        cookTimerId=setInterval(()=>{
          cookTimerLeft-=1;
          timerBtn.textContent=label();
          if(cookTimerLeft<=0){stopCookTimer();alertCookTimerDone();timerBtn.classList.remove("active");timerBtn.textContent="Timer finished"}
        },1000);
      };
      card.append(timerBtn);
    }

    const nav=document.createElement("div");
    nav.className="am-cook-nav";
    const prev=document.createElement("button");
    prev.type="button";prev.className="list-btn";prev.textContent="← Prev";prev.disabled=index===0;
    prev.onclick=()=>{stopCookTimer();index=Math.max(0,index-1);render()};
    const next=document.createElement("button");
    next.type="button";next.className="add-btn";next.textContent=isLast?"Last step":"Next →";
    next.disabled=isLast;
    next.onclick=()=>{stopCookTimer();index=Math.min(method.length-1,index+1);render()};
    nav.append(prev,next);

    const peek=document.createElement("details");
    peek.className="am-cook-peek";
    const sum=document.createElement("summary");
    sum.textContent=`Ingredients (${ingredients.length})`;
    const ul=document.createElement("ul");
    ingredients.forEach(text=>{const li=document.createElement("li");li.textContent=text;ul.append(li)});
    peek.append(sum,ul);

    const footer=document.createElement("div");
    footer.className="am-cook-footer";
    const cooked=document.createElement("button");
    cooked.type="button";cooked.className=isLast?"add-btn am-cook-cooked-btn":"list-btn am-cook-cooked-btn";cooked.textContent="✓ Cooked it";
    cooked.onclick=()=>{
      markMealCooked(meal);
      window._amOnMealCooked?.(meal);
      stopCookTimer();releaseCookWakeLock();
      if(typeof toast==="function")toast(`Cooked ${meal.name}.`);
      window._amRefreshPlannerSubtabIfActive?.();
      renderCookedShare();
    };
    const actions=document.createElement("div");
    actions.className="am-cook-actions";
    const swap=document.createElement("button");
    swap.type="button";swap.className="list-btn";swap.textContent="Not tonight";
    swap.onclick=()=>{
      const allReady=typeof window._amAllReadyToCookMeals==="function"?window._amAllReadyToCookMeals(activeList()):readyToCookMeals();
      const remaining=allReady.filter(m=>String(m.id)!==String(meal.id)&&String(m.recipeId||"")!==String(meal.recipeId||meal.id||""));
      const nextMeal=ShoppingCore.quickestMeal?ShoppingCore.quickestMeal(remaining):remaining[0];
      stopCookTimer();clearCookedPhoto();
      if(!nextMeal){if(typeof toast==="function")toast("No other bought meals waiting.");return}
      const matched=(typeof HOUSE_MEALS!=="undefined"?HOUSE_MEALS:[]).find(x=>x.id===nextMeal.recipeId||x.name===nextMeal.name);
      startHandsFreeCookMode(matched||{...nextMeal,id:nextMeal.recipeId||nextMeal.id});
    };
    const staple=document.createElement("button");
    staple.type="button";staple.className="list-btn";staple.textContent="Add to next shop";
    staple.onclick=()=>{
      const name=prompt("Which staple did you run out of?");
      const clean=String(name||"").trim();
      if(!clean)return;
      if(typeof window._amAddCustomToActiveList==="function")window._amAddCustomToActiveList(clean);
      else if(typeof window._amAddSmartItems==="function")window._amAddSmartItems([clean]);
      else{
        const list=activeList();
        if(!list||list._isPlaceholder){toast?.("Create or select a list first.");return}
        const aisle=ShoppingCore.assignAisle?ShoppingCore.assignAisle(clean):"other";
        const sec=(list.sections||[]).find(s=>s.id===aisle)||(list.sections||[]).find(s=>s.id==="other")||list.sections?.[0];
        if(sec){sec.items.push({name:clean,qty:1,unit:"each",aisleId:sec.id});saveStore();updateHeader();renderFullList();}
      }
      if(typeof toast==="function")toast(`Added ${clean} for the next shop.`);
    };
    actions.append(swap,staple);
    footer.append(cooked,actions);

    shell.append(topbar,header,card,nav,peek,footer);
    overlay.append(shell);
  };
  requestCookWakeLock();
  if(initialOpts?.stage==="cooked")renderCookedShare();
  else render();
}
window._amStartCookMode=startHandsFreeCookMode;
window._amReadyToCookMeals=readyToCookMeals;
window._amMarkMealCooked=markMealCooked;
window._amRestoreCookSession=()=>{
  try{
    const raw=localStorage.getItem(COOK_STATE_KEY);
    if(!raw)return false;
    const saved=JSON.parse(raw);
    if(!saved||!saved.meal||!saved.meal.name)return false;
    if(saved.savedAt&&Date.now()-Number(saved.savedAt)>COOK_STATE_TTL_MS){
      clearCookSessionState();
      return false;
    }
    let photo="";
    try{photo=localStorage.getItem(COOK_PHOTO_KEY)||"";}catch{}
    startHandsFreeCookMode(saved.meal,{index:saved.index||0,stage:saved.stage||"steps",restoredPhotoDataUrl:photo});
    return true;
  }catch{return false;}
};
async function openRecipe(meal, opts = {}){
  if(opts&&opts.cook){
    const dlg=document.getElementById("recipeDialog");
    if(dlg?.open)dlg.close();
    startHandsFreeCookMode(meal);
    return;
  }
  if(meal.source!=="user-community" && !String(meal.id||"").startsWith("community-") && !meal.thumbnail && typeof HOUSE_MEAL_PHOTOS !== "undefined" && HOUSE_MEAL_PHOTOS[meal.name]) meal.thumbnail = HOUSE_MEAL_PHOTOS[meal.name];
  try{
    const id=meal.id||meal.name;
    let recents=JSON.parse(localStorage.getItem("aislemate-recent-recipes-v1")||"[]");
    if(!Array.isArray(recents))recents=[];
    recents=[id,...recents.filter(x=>x!==id)].slice(0,8);
    localStorage.setItem("aislemate-recent-recipes-v1",JSON.stringify(recents));
  }catch{}
  openRecipeId=meal.id;showRecipe(meal, opts);$("#recipeDialog").showModal();
}
$("#recipeClose").addEventListener("click",()=>$("#recipeDialog").close());

function findDuplicateInList(list,candidateName,candidateCode=""){
  if(!list||list._isPlaceholder)return null;
  const flat=[];
  for(const sec of list.sections||[]){
    for(const item of sec.items||[]){
      flat.push({sec,item,name:item.name,productCode:item.productCode||""});
    }
  }
  const candCode=String(candidateCode||"").trim();
  const hasRealCode=Boolean(candCode&&!/^(?:price-\d+|offline-\d+|manual:|recipe:|usage:)/.test(candCode));
  const candNorm=ShoppingCore.normalizeName(candidateName);
  const candClean=ProductCatalog.normalize(candidateName);
  const candCanon=typeof ShoppingCore.canonicalizeIngredient==="function"?ShoppingCore.canonicalizeIngredient(candidateName):null;
  for(const entry of flat){
    if(hasRealCode&&entry.productCode&&ProductCatalog.productKey(entry.productCode)===ProductCatalog.productKey(candCode))return entry;
    if(candNorm&&ShoppingCore.normalizeName(entry.name)===candNorm)return entry;
    if(candClean&&ProductCatalog.normalize(entry.name)===candClean)return entry;
    if(candCanon&&candCanon.canonicalId&&!candCanon.allergenProtected&&!candCanon.allergenUncertain){
      const entryCanon=entry.item?.canonicalId||(typeof ShoppingCore.canonicalizeIngredient==="function"?ShoppingCore.canonicalizeIngredient(entry.name).canonicalId:"");
      if(entryCanon&&entryCanon===candCanon.canonicalId&&!entry.item?.allergenProtected&&!entry.item?.allergenUncertain)return entry;
    }
  }
  return null;
}
$("#manualForm").addEventListener("submit",event=>{
  event.preventDefault();
  const rawName=$("#manualName").value.trim(),status=$("#manualStatus");
  const rawQty=Number($("#manualQty").value);
  if(!rawName){status.textContent="Enter an item name.";return}
  if(!(rawQty>0)){status.textContent="Enter a quantity above 0.";return}
  const rawUnit=$("#manualUnit").value,note=$("#manualNote").value.trim();
  const parsed=typeof ShoppingCore.parseIngredient==="function"?ShoppingCore.parseIngredient(rawName):{name:rawName,qty:1,unit:"each"};
  const name=parsed.name||rawName;
  const qty=rawQty===1&&parsed.qty&&parsed.qty!==1?parsed.qty:rawQty;
  const unit=rawUnit==="each"&&parsed.unit&&parsed.unit!=="each"?parsed.unit:rawUnit;
  const list=activeList();
  if(list._isPlaceholder){status.textContent="Create or select a list first.";toast("Create or select a list first.");return}
  const dup=findDuplicateInList(list,name);
  if(dup){
    const go=()=>{
      const prevQty=dup.item.qty;
      dup.item.qty=(Number(dup.item.qty)||1)+1;
      if(ShoppingCore.untickIfQtyIncreased)ShoppingCore.untickIfQtyIncreased(list,dup.sec.id,dup.item.name,prevQty,dup.item.unit,dup.item.qty,dup.item.unit);
      persistDone();updateHeader();renderFullList();
    };
    if(typeof window._amConfirm==="function"){
      window._amConfirm("Already on list — add another?",`“${dup.item.name}” is already on your list.`,"Add another",go);
    }else if(confirm(`Already on list — add another?\n“${dup.item.name}” is already on your list.`)){
      go();
    }
    return;
  }
  const sid=list.storeId||selectedSupermarket||"tesco";
  const picked=$("#manualAisle").value;
  const resolved=picked?{aisleId:picked,verified:true}:(typeof window._amResolveAisle==="function"?window._amResolveAisle(name,[],sid,unit):ShoppingCore.resolveAisleForStore?ShoppingCore.resolveAisleForStore(name,[],sid,store.aisleOverrides,unit):{aisleId:ShoppingCore.assignAisle(name,[],unit),verified:false});
  const aisleId=resolved.aisleId;
  const canonManual=typeof ShoppingCore.canonicalizeIngredient==="function"?ShoppingCore.canonicalizeIngredient({name,qty,unit}):{canonicalId:ShoppingCore.canonicalBatchNorm?ShoppingCore.canonicalBatchNorm(name):"",prepNote:""};
  mergeIntoList(list,[{name,qty,unit,aisleId,aisleVerified:resolved.verified,...(canonManual.canonicalId?{canonicalId:canonManual.canonicalId}:{}),...(canonManual.prepNote?{prepNote:canonManual.prepNote}:{})}]);
  const key=ShoppingCore.normalizeName(name),dimension=ShoppingCore.normalizeUnit(unit).dimension;
  let where="";
  for(const section of list.sections)for(const item of section.items){
    if(ShoppingCore.normalizeName(item.name)===key&&ShoppingCore.normalizeUnit(item.unit).dimension===dimension){
      if(note)item.note=note;
      where=section.title
    }
  }
  persistDone();updateHeader();renderFullList();
  suggestForItem(name);
  ProductCatalog.save([ProductCatalog.manualProduct(name,aisleId)]).catch(()=>{});
  const typo=!picked&&typeof ShoppingCore.suggestTypoCorrection==="function"?ShoppingCore.suggestTypoCorrection(name):null;
  if(typo&&typo.suggestion){
    status.replaceChildren(document.createTextNode(`Added “${name}” to ${where}. Did you mean `));
    const fixBtn=document.createElement("button");fixBtn.type="button";fixBtn.className="am-link-btn";fixBtn.textContent=typo.suggestion;
    fixBtn.addEventListener("click",()=>{
      if(typeof window._amRenameListItem==="function")window._amRenameListItem(aisleId,name,typo.suggestion,typo.aisleId);
      status.textContent=`Updated “${name}” → “${typo.suggestion}” (${aisleTitle(typo.aisleId)}).`;
    });
    status.append(fixBtn,document.createTextNode("?"));
  }else{
    status.textContent=`Added “${name}” to ${where}.`;
  }
  $("#manualForm").reset();$("#manualName").focus()
});

function productAisleId(product){return product.aisleId||ShoppingCore.assignAisle(product.product_name||product.product_name_en,product.categories_tags)}
function aisleTitle(id){return activeList().sections.find(section=>section.id===id)?.title||"Other"}
function clearProductResults(message){
  productResults.replaceChildren();
  productStatus.textContent=message;productRetry.hidden=true
}
function activeBrowseStoreId(){
  return activeList()?.storeId||selectedSupermarket||"tesco";
}
function syncPricesForLabel(){
  let lab=document.getElementById("amPricesFor");
  if(!lab){
    lab=document.createElement("span");
    lab.id="amPricesFor";
    lab.className="catalog-note";
    productSearch?.after(lab);
  }
  const sid=activeBrowseStoreId();
  lab.textContent=`Prices for: ${RETAILERS[sid]?.name||"your shop"}`;
}
syncPricesForLabel();
function productStoreMatches(product){
  const sid=activeBrowseStoreId();
  if(ProductCatalog.matchesStoreFilter)return ProductCatalog.matchesStoreFilter(product,sid,RETAILERS);
  const allowed=RETAILERS[sid]?.tags||[];
  if(!allowed.length)return false;
  return (product.stores_tags||[]).some(tag=>{
    const normalized=String(tag).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
    return allowed.some(value=>normalized===value||normalized.startsWith(value+"-"))
  })
}
function cleanProductHit(hit){
  const rawName=String(hit.product_name||hit.product_name_en||"").trim();
  const product_name=rawName?rawName.charAt(0).toUpperCase()+rawName.slice(1):"";
  return{
    ...hit,
    product_name,
    product_name_en:String(hit.product_name_en||product_name||"").trim(),
    brands:[].concat(hit.brands||[]).map(b=>String(b||"").replace(/^[a-z]{2}:/i,"").replace(/-/g," ").trim().replace(/\b[a-z]/g,c=>c.toUpperCase())).filter(Boolean).join(", "),
    stores_tags:Array.isArray(hit.stores_tags)?hit.stores_tags:[].concat(hit.stores||[]),
    categories_tags:Array.isArray(hit.categories_tags)?hit.categories_tags:typeof hit.categories==="string"?hit.categories.split(",").map(s=>s.trim()).filter(Boolean):[].concat(hit.categories||[]).map(s=>String(s||"").trim()).filter(Boolean),
  };
}
if(typeof window!=="undefined"&&window.AisleAddProduct&&typeof window.AisleAddProduct.setEnvironment==="function"){
  window.AisleAddProduct.setEnvironment({
    getStoreId:()=>activeBrowseStoreId(),
    getStoreLabel:()=>RETAILERS[activeBrowseStoreId()]?.name||"your shop",
    getRetailers:()=>RETAILERS,
    productStoreMatches,
    aisleTitleFor:(id)=> (typeof window._amAisleTitleFor==="function"?window._amAisleTitleFor(id):aisleTitle(id)),
    assignAisle:(name,tags,unit)=>ShoppingCore.assignAisle(name,tags,unit),
    getUsage:()=>store?.usage||{},
    getHouseMeals:()=>typeof HOUSE_MEALS!=="undefined"?HOUSE_MEALS:[],
    cleanProductHit,
    fetchDirectOffProducts,
    readQueryCache,
    writeQueryCache,
    productCacheKey:PRODUCT_CACHE_KEY,
    toast
  });
}
function renderProductResults(products){
  productResults.replaceChildren();
  const query=productSearch.value.trim();
  const sid=activeBrowseStoreId();
  // Filter to active shop first, then rank best name match
  const named=products.filter(product=>String(product.product_name||product.product_name_en||"").trim()&&(!ProductCatalog.matchesStoreFilter||ProductCatalog.matchesStoreFilter(product,sid,RETAILERS)));
  const ranked=ProductCatalog.rank(named,query,productStoreMatches);
  const collapsed=ProductCatalog.rankCollapsedResults?ProductCatalog.rankCollapsedResults(ranked.length?ranked:named,query,productStoreMatches):(ranked.length?ranked:named);
  const junk=(p)=>{
    const n=ShoppingCore.normalizeName(p.product_name||p.product_name_en||"");
    return !n||n.length<3||/^\d+$/.test(n)||n.startsWith("and ");
  };
  const matches=collapsed.filter(p=>!junk(p));
  const storeLabel=RETAILERS[sid]?.name||"your shop";
  if(!matches.length){
    productStatus.textContent=`No matching ${storeLabel} products for “${query}”. Add it directly below.`;
    return
  }
  const storeTagged=matches.filter(productStoreMatches).length;
  productStatus.textContent=storeTagged>0
    ?`${matches.length} ${storeLabel} product${matches.length===1?"":"s"} found.`
    :`${matches.length} ${storeLabel} match${matches.length===1?"":"es"} for “${query}”.`;
  for(const product of matches){
    const name=String(product.product_name||product.product_name_en).trim();
    const aisleId=productAisleId(product),aisle=aisleTitle(aisleId);
    const category=ProductCatalog.resolveCategoryLabel?ProductCatalog.resolveCategoryLabel({...product,aisleId},{aisleTitle:(id)=>aisleTitle(id)}):aisle;
    const card=document.createElement("article");card.className="am-ap-row catalog-result";
    const thumbWrap=document.createElement("div");thumbWrap.className="am-ap-thumb";
    const imageURL=String(product.image_front_small_url||"");
    if(imageURL.startsWith("https://")){
      const image=document.createElement("img");image.src=imageURL;image.alt="";image.loading="lazy";
      image.onerror=()=>{thumbWrap.textContent="🛒"};
      thumbWrap.append(image)
    }else{
      thumbWrap.textContent="🛒"
    }
    const copy=document.createElement("div");copy.className="am-ap-copy catalog-result-copy";
    const productName=document.createElement("div");productName.className="am-ap-name catalog-result-name";productName.textContent=name;copy.append(productName);
    const metaRow=document.createElement("div");metaRow.className="am-ap-meta-row";
    const catPill=document.createElement("span");catPill.className="am-ap-cat";catPill.textContent=category;
    metaRow.append(catPill);
    const details=[productStoreMatches(product)?`✓ ${storeLabel}`:"",product.brands&&!/^(offline example|uk staple|uk reported price|uk guide)$/i.test(product.brands)?product.brands:"",product.quantity].filter(Boolean).join(" · ");
    if(details){const meta=document.createElement("span");meta.className="am-ap-meta catalog-result-meta";meta.textContent=details;metaRow.append(meta)}
    copy.append(metaRow);
    const dup=Boolean(findDuplicateInList(activeList(),name,product.code));
    const add=document.createElement("button");add.type="button";add.className=`am-ap-plus-btn${dup?" is-duplicate":""}`;add.textContent="+";
    add.setAttribute("aria-label",`Add ${name} (${category})`);
    add.addEventListener("click",()=>addProductToList(product,name));
    card.append(thumbWrap,copy,add);productResults.append(card)
  }
}
async function fetchDirectOffProducts(query,storeId,signal){
  const terms=query.replace(/[^\p{L}\p{N}' &-]/gu," ").trim();
  if(!terms)return[];
  const storeTag=(RETAILERS[storeId]?.tags||[])[0]||"";
  const fields="code,product_name,product_name_en,brands,quantity,image_front_small_url,stores,categories";
  const fetchHits=async(q)=>{
    const u=`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=35&fields=${fields}`;
    const r=await fetch(u,{signal,headers:{Accept:"application/json"}});
    if(!r.ok)throw new Error(`HTTP ${r.status}`);
    const j=await r.json();
    return Array.isArray(j.hits)?j.hits:[];
  };
  const out=[],seen=new Set();
  const collect=(raw,unverified)=>{
    for(const hit of raw){
      const cleaned=cleanProductHit(hit);
      if(unverified){
        // Fallback hits: UK products with no/other store tag. Keep them
        // (marked unverified, ranked below store-tagged) unless they are
        // a competing supermarket's own brand.
        if(ProductCatalog.mentionsCompetingRetailer&&ProductCatalog.mentionsCompetingRetailer(cleaned,storeId))continue;
        cleaned.storeUnverified=true;
      }else if(ProductCatalog.matchesStoreFilter&&!ProductCatalog.matchesStoreFilter(cleaned,storeId,RETAILERS))continue;
      const code=String(cleaned.code||"").trim();
      if(code&&seen.has(code))continue;
      if(code)seen.add(code);
      if(cleaned.product_name)out.push(cleaned);
    }
  };
  collect(await fetchHits(storeTag
    ?`${terms} countries:"en:united-kingdom" stores:"${storeTag}"`
    :`${terms} countries:"en:united-kingdom"`),false);
  // Store-tagged OFF coverage is patchy (baby/pharmacy/branded staples often
  // untagged). If it returned little, top up with untagged UK matches so
  // expected products still show; store-tagged results stay first.
  if(storeTag&&out.length<5){
    try{collect(await fetchHits(`${terms} countries:"en:united-kingdom"`),true)}catch(e){if(e&&e.name==="AbortError")throw e}
  }
  return out;
}
function offlineStapleFallback(query){
  const sid=activeBrowseStoreId();
  const priceItems=ProductCatalog.buildPriceItems?ProductCatalog.buildPriceItems(window.PRICES?.items):[];
  if(ProductCatalog.mergeCatalogCandidates){
    return ProductCatalog.mergeCatalogCandidates({offline:OFFLINE_PRODUCTS,prices:priceItems},query,{storeId:sid,retailers:RETAILERS,storeMatches:productStoreMatches});
  }
  const pool=[...OFFLINE_PRODUCTS,...priceItems].filter(p=>!ProductCatalog.matchesStoreFilter||ProductCatalog.matchesStoreFilter(p,sid,RETAILERS));
  return ProductCatalog.rank(pool,query,productStoreMatches);
}
function addCustomTextToActiveList(rawText,opts={}){
  const typed=String(rawText||"").trim();
  if(!typed)return false;
  const list=activeList();
  if(list._isPlaceholder){toast("Create or select a list first.");productStatus.textContent="Create or select a list first.";return false}
  const parsed=typeof ShoppingCore.parseIngredient==="function"?ShoppingCore.parseIngredient(typed):{name:typed,qty:1,unit:"each"};
  const name=(parsed?.name||typed).trim();
  if(!name)return false;
  const dup=findDuplicateInList(list,name)||findDuplicateInList(list,typed);
  if(dup){
    const msg=`“${dup.item.name}” is already in ${dup.sec.title}.`;
    if(opts.statusEl)opts.statusEl.textContent=msg;
    else if(productStatus)productStatus.textContent=msg;
    toast(msg);
    return false;
  }
  const sid=list.storeId||selectedSupermarket||"tesco";
  const unit=opts.unit||parsed?.unit||"each";
  const baseQty=Number(opts.qty)||1;
  const qty=baseQty===1&&parsed?.qty&&parsed.qty>0&&parsed.qty!==1?parsed.qty:baseQty;
  const resolved=opts.aisleId
    ?{aisleId:opts.aisleId,verified:true}
    :(typeof window._amResolveAisle==="function"
      ?window._amResolveAisle(name,[],sid,unit)
      :ShoppingCore.resolveAisleForStore
        ?ShoppingCore.resolveAisleForStore(name,[],sid,store.aisleOverrides,unit)
        :{aisleId:ShoppingCore.assignAisle(name,[],unit),verified:false});
  const secs=sections();
  const sec=secs.find(s=>s.id===resolved.aisleId)||secs.find(s=>s.id==="other")||secs[secs.length-1];
  if(!sec)return false;
  const canonCustom=typeof ShoppingCore.canonicalizeIngredient==="function"?ShoppingCore.canonicalizeIngredient({name,qty:qty>0?qty:1,unit}):{canonicalId:ShoppingCore.canonicalBatchNorm?ShoppingCore.canonicalBatchNorm(name):"",prepNote:""};
  const customNote=[opts.note||"",canonCustom.prepNote||""].filter(Boolean).join(" · ");
  sec.items.push({
    name,
    qty:qty>0?qty:1,
    unit,
    aisleId:sec.id,
    aisleVerified:Boolean(resolved.verified),
    ...(canonCustom.canonicalId?{canonicalId:canonCustom.canonicalId}:{}),
    ...(canonCustom.prepNote?{prepNote:canonCustom.prepNote}:{}),
    ...(customNote?{note:customNote}:{}),
    ...(typeof opts.price==="number"&&Number.isFinite(opts.price)?{price:opts.price}:{})
  });
  persistDone();updateHeader();renderFullList();
  suggestForItem(name);
  ProductCatalog.save([ProductCatalog.manualProduct(name,sec.id)]).catch(()=>{});
  const addedMsg=`Added “${name}” to ${sec.title}.`;
  if(opts.statusEl)opts.statusEl.textContent=addedMsg;
  else if(productStatus)productStatus.textContent=addedMsg;
  setGuide(random(LINES.add)+` “${name}”.`,{face:"🧭"});
  toast(`Added “${name}” → ${sec.title}`);
  return true;
}
window._amFindDuplicateInList=findDuplicateInList;
window._amAddCustomToActiveList=addCustomTextToActiveList;
async function searchProducts(){
  if(window._amBrowseAddWidget&&typeof window._amBrowseAddWidget.search==="function"){
    return window._amBrowseAddWidget.search(true);
  }
}
function addProductToList(product,name){
  const list=activeList();
  if(list._isPlaceholder){toast("Create or select a list first.");productStatus.textContent="Create or select a list first.";return false}
  const cleanName=String(name||product?.product_name||product?.product_name_en||"").trim();
  if(!cleanName)return false;
  const sid=list.storeId||selectedSupermarket||"tesco";
  const res=typeof window._amResolveAisle==="function"?window._amResolveAisle(cleanName,product.categories_tags||[],sid):ShoppingCore.resolveAisleForStore?ShoppingCore.resolveAisleForStore(cleanName,product.categories_tags||[],sid,store.aisleOverrides):{aisleId:productAisleId(product),verified:false};
  const secs=sections();
  const sec=secs.find(section=>section.id===res.aisleId)||secs.find(section=>section.id==="other")||secs[secs.length-1];
  if(!sec)return false;
  const code=String(product.code||"").trim();
  const existingInSec=sec.items.find(item=>(code&&item.productCode)?String(item.productCode)===code:item.name.trim().toLowerCase()===cleanName.toLowerCase());
  const existingAny=existingInSec?{sec,item:existingInSec}:findDuplicateInList(list,cleanName,code);
  if(existingAny){
    const it=existingAny.item;
    const prevQty=it.qty||1;
    it.qty=prevQty+1;
    persistDone();updateHeader();renderFullList();
    toast(`⚠ That's ${it.qty} — ${it.name} ×${it.qty}. Got both?`,()=>{it.qty=prevQty;persistDone();updateHeader();renderFullList();});
    return true
  }
  const qty=browseAddQty();
  const note=[product.quantity,product.brands&&!/^(offline example|uk staple|uk reported price|uk guide)$/i.test(product.brands)?product.brands:""].filter(Boolean).join(" · ");
  const catTags=Array.isArray(product.categories_tags)?product.categories_tags.map(s=>String(s||"").trim()).filter(Boolean).slice(0,12):[];
  const canonProd=typeof ShoppingCore.canonicalizeIngredient==="function"?ShoppingCore.canonicalizeIngredient({name:cleanName,qty,unit:"each"}):{canonicalId:ShoppingCore.canonicalBatchNorm?ShoppingCore.canonicalBatchNorm(cleanName):""};
  sec.items.push({name:cleanName,qty,unit:"each",aisleId:sec.id,aisleVerified:res.verified,productCode:String(product.code||""),...(canonProd.canonicalId?{canonicalId:canonProd.canonicalId}:{}),...(catTags.length?{categories_tags:catTags}:{}),...(note?{note}:{}),...(product.manual||product.offlineExample?{}:{sourceSupermarket:selectedSupermarket})});
  saveStore();updateHeader();renderFullList();
  clearTimeout(productSearchTimer);productSearchSequence++;if(productSearchAbort)productSearchAbort.abort();
  productSearch.value="";
  productResults.replaceChildren();
  productRetry.hidden=true;
  if(productQty)productQty.value="1";
  productStatus.textContent=`Added “${cleanName}” ×${qty} to ${sec.title}.`;
  setGuide(random(LINES.add)+` “${cleanName}”${qty>1?" ×"+qty:""}.`,{face:"🧭"});
  return true
}
if(typeof window!=="undefined"&&window.AisleAddProduct&&typeof window.AisleAddProduct.mount==="function"){
  const browseControlsEl=productSearch.closest(".catalog-controls");
  window._amBrowseAddWidget=window.AisleAddProduct.mount({
    preserveInputHost:true,
    inputEl:productSearch,
    statusEl:productStatus,
    retryEl:productRetry,
    resultsListEl:productResults,
    mountAfterEl:browseControlsEl||productSearch,
    targetLabel:"list",
    keepStatusAfterAdd:true,
    showRetry:true,
    maxResults:20,
    getStoreId:()=>activeList()?.storeId||selectedSupermarket||"tesco",
    getStoreLabel:()=>RETAILERS[activeList()?.storeId||selectedSupermarket]?.name||"your shop",
    getExistingItems:()=>(activeList().sections||[]).flatMap(s=>s.items||[]),
    onAddProduct:(product,name)=>addProductToList(product,name),
    onAddCustom:(typed,helpers)=>(typeof window._amAddCustomToActiveList==="function"?window._amAddCustomToActiveList:addCustomTextToActiveList)(typed,{qty:browseAddQty(),statusEl:helpers?.statusEl}),
    onAfterRender:(info)=>{if(typeof window._amEnhanceBrowseResults==="function")window._amEnhanceBrowseResults(info);}
  });
}
supermarketSelect.addEventListener("change",()=>{
  if(typeof window._amSwitchStoreFromSelect==="function"){window._amSwitchStoreFromSelect(supermarketSelect.value);return;}
  syncPricesForLabel();
  const next=supermarketSelect.value,previous=activeBrowseStoreId();
  if(next===previous)return;
  selectedSupermarket=next;
  const cur=activeList();
  if(cur&&!cur._isPlaceholder){cur.storeId=next;saveStore();}
  if(canSaveAndShare()){try{localStorage.setItem(SHOP_KEY,selectedSupermarket)}catch{}}
  const storeLabel=RETAILERS[next]?.name||"your shop";
  if(productSearch.value.trim()){
    window._amBrowseAddWidget?.search(true);
  }else{
    clearProductResults(`Switched catalogue search to ${storeLabel}. Existing list items stay unchanged.`);
  }
});
function renderListsManager(){
  if (window.AisleHouseholdSync && typeof window.AisleHouseholdSync.renderCard === "function") {
    window.AisleHouseholdSync.renderCard();
  }
  syncHeaderShareBtn();

  listsContainer.innerHTML="";
  if(!store.lists.length){
    const empty=document.createElement("p");empty.className="catalog-note";empty.textContent="No saved lists yet. Create a new list or load a template.";
    listsContainer.append(empty);
    return
  }
  const allowShared=canSaveAndShare();
  const ownLists = store.lists.filter(l => !getSharedOwnerInfo(l.id).isShared);
  const sharedLists = allowShared ? store.lists.filter(l => getSharedOwnerInfo(l.id).isShared) : [];
  const orderedLists = ownLists.concat(sharedLists);
  for(const list of orderedLists){
    const ownerInfo=getSharedOwnerInfo(list.id);
    const isCurrent=!store.noListSelected&&list.id===store.activeId;
    const row=document.createElement("div");row.className="list-item"+(isCurrent?" active":"")+(ownerInfo.isShared?" shared":"");
    row.dataset.listId=list.id;
    const info=document.createElement("div");info.style.flex="1";
    const nameRow=document.createElement("div");nameRow.className="name-row";
    const name=document.createElement("div");name.className="name";name.style.flex="0 1 auto";name.textContent=list.name+(isCurrent?" · current":"");
    nameRow.append(name);
    if(ownerInfo.isShared){
      const badge=document.createElement("span");badge.className="am-shared-badge";badge.textContent=`👥 ${ownerInfo.ownerName}’s list`;
      nameRow.append(badge);
    }
    const meta=document.createElement("div");meta.className="meta";
    const total=list.sections.reduce((n,s)=>n+s.items.length,0),doneN=(list.done||[]).length;
    meta.textContent=total?`${doneN} / ${total} ticked`:"Empty";info.append(nameRow,meta);row.append(info);
    if(!isCurrent){const open=document.createElement("button");open.type="button";open.className="list-btn";open.textContent="Open";open.addEventListener("click",()=>switchList(list.id));row.append(open)}
    if(!ownerInfo.isShared){
      const del=document.createElement("button");del.type="button";del.className="list-btn danger";del.textContent="Delete";
      del.addEventListener("click",()=>{
        if(typeof window._amDeleteList==="function"){window._amDeleteList(list);return}
        store.lists=store.lists.filter(l=>l.id!==list.id);
        if(!store.lists.length){store.activeId="";store.noListSelected=true}
        else if(store.activeId===list.id)store.activeId=store.lists[0].id;
        saveStore();aisleIndex=-1;renderListsManager();updateHeader();refreshCurrent()
      });row.append(del)
    }else if(ownerInfo.ownerUid){
      const leave=document.createElement("button");leave.type="button";leave.className="list-btn danger";leave.textContent="Leave";
      leave.setAttribute("aria-label",`Leave ${ownerInfo.ownerName}’s lists`);
      leave.addEventListener("click",()=>{
        if(window.AisleHouseholdSync&&typeof window.AisleHouseholdSync.confirmLeaveHousehold==="function"){
          window.AisleHouseholdSync.confirmLeaveHousehold(ownerInfo.ownerUid,ownerInfo.ownerName)
        }
      });row.append(leave)
    }
    listsContainer.append(row)
  }
}
function switchList(id){if(getSharedOwnerInfo(id).isShared&&!canSaveAndShare()){requireSignInForFeature("Sign in to view shared lists","Guests cannot view someone else’s shopping list. Sign in with Google to view shared lists.");return}clearScan();store.noListSelected=false;store.activeId=id;const nextStore=activeList()?.storeId;if(nextStore&&RETAILERS[nextStore]){selectedSupermarket=nextStore;supermarketSelect.value=nextStore;}saveStore();aisleIndex=-1;setGuide(random(LINES.switch)+` “${activeList().name}”.`,{face:"🧭"});renderListsManager();updateHeader();refreshCurrent();if(productSearch?.value?.trim())window._amBrowseAddWidget?.search(true);showTour()}
function createShoppingList(name,storeId){
  name=String(name||"").trim();
  if(!name)return null;
  const id="list-"+Date.now();
  const chosenStore=String(storeId||selectedSupermarket||"tesco");
  store.lists.push({id,name,storeId:chosenStore,meals:[],sections:emptySections(),done:[],aisleVersion:AISLE_VERSION});
  store.noListSelected=false;
  store.activeId=id;saveStore();aisleIndex=-1;
  const created=store.lists.find(list=>list.id===id);
  if(typeof window._amHydrateList==="function")window._amHydrateList(created,chosenStore);
  window.dispatchEvent(new CustomEvent("aislemate-list-created",{detail:{list:created}}));
  return created
}
function findExistingTemplateList(tmpl){
  if(!tmpl)return null;
  const targetName=String(tmpl.name||"").trim().toLowerCase();
  return store.lists.find(l=>l.id===tmpl.id||(targetName&&String(l.name||"").trim().toLowerCase()===targetName))||null
}
function applyTemplateAsFresh(tmpl,existing,opts={}){
  const freshSections=templateSections(tmpl);
  const count=getTemplateItemCount(tmpl);
  let target=existing;
  let overwritten=false;
  if(target){
    target.name=tmpl.name;
    target.storeId=selectedSupermarket;
    target.meals=[];
    target.sections=freshSections;
    target.done=[];
    target._done=new Set();
    target.aisleVersion=AISLE_VERSION;
    overwritten=true;
  }else{
    target={id:tmpl.id,name:tmpl.name,storeId:selectedSupermarket||"tesco",meals:[],sections:freshSections,done:[],aisleVersion:AISLE_VERSION};
    store.lists.push(target);
  }
  resortAisles({lists:[target]});
  if(typeof window._amHydrateList==="function")window._amHydrateList(target,target.storeId||"tesco");
  clearScan();
  store.noListSelected=false;
  store.activeId=target.id;
  saveStore();
  aisleIndex=-1;
  window.dispatchEvent(new CustomEvent(overwritten?"aislemate-template-loaded":"aislemate-list-created",{detail:{list:target,overwritten,count}}));
  setGuide(overwritten?`Reset “${target.name}” as fresh and switched to it.`:`Loaded “${target.name}” (${count} items).`,{face:"🧭"});
  renderListsManager();updateHeader();renderFullList();refreshCurrent();showList();
  opts.onDone?.({list:target,overwritten,loaded:true,count});
  return{list:target,overwritten,loaded:true,count}
}
function loadListTemplate(templateId,opts={}){
  if(!templateId)return null;
  const tmpl=getListTemplates().find(t=>t.id===templateId);
  if(!tmpl)return null;
  const existing=findExistingTemplateList(tmpl);
  const freshCount=getTemplateItemCount(tmpl);
  if(existing&&!opts.forceOverwrite){
    const existingTotal=(existing.sections||[]).reduce((n,s)=>n+(s.items||[]).length,0);
    const existingDone=(existing.done||[]).length;
    const msg=`“${existing.name}” already exists${existingTotal?` (${existingTotal} item${existingTotal===1?"":"s"}${existingDone?`, ${existingDone} ticked`:""})`:""}. Overwrite it as a fresh ${freshCount}-item list and switch to it?`;
    if(typeof window._amConfirm==="function"){
      window._amConfirm(`Overwrite “${existing.name}”?`,msg,"Overwrite & switch",()=>applyTemplateAsFresh(tmpl,existing,opts),true);
    }
    return{pendingConfirmation:true,existing,count:freshCount}
  }
  return applyTemplateAsFresh(tmpl,existing,opts)
}
function loadChristmasTemplate(opts={}){return loadListTemplate("christmas",opts)}
window._amListTemplates=LIST_TEMPLATES;
window._amGetListTemplates=getListTemplates;
window._amGetTemplateItemCount=getTemplateItemCount;
window._amSaveListTemplate=saveListTemplate;
window._amResetOrDeleteTemplate=resetOrDeleteTemplate;
window._amSaveListAsTemplate=saveListAsTemplate;
window._amFindTemplateList=findExistingTemplateList;
window._amLoadListTemplate=loadListTemplate;
window._amLoadChristmasTemplate=loadChristmasTemplate;
function renderListChooser(){
  const container=$("#listChoices");if(!container)return;
  container.replaceChildren();
  if(!store.lists.length){
    const empty=document.createElement("p");empty.className="catalog-note";empty.textContent="No lists yet — create a new list below.";
    container.append(empty);
    return
  }
  const ownLists=store.lists.filter(l=>!getSharedOwnerInfo(l.id).isShared);
  const sharedLists=canSaveAndShare()?store.lists.filter(l=>getSharedOwnerInfo(l.id).isShared):[];
  const hasBothGroups=ownLists.length>0&&sharedLists.length>0;
  const appendChooserGroup=(label,listArr)=>{
    if(!listArr.length)return;
    if(hasBothGroups||label==="Shared with you"){
      const hdr=document.createElement("div");hdr.className="am-chooser-group-label";hdr.textContent=label;
      container.append(hdr);
    }
    for(const list of listArr){
      const ownerInfo=getSharedOwnerInfo(list.id);
      const isCurrent=!store.noListSelected&&list.id===store.activeId;
      const row=document.createElement("div");row.className="am-chooser-row"+(isCurrent?" current":"")+(ownerInfo.isShared?" shared":"");
      row.dataset.listId=list.id;
      const button=document.createElement("button");button.type="button";
      button.className="list-choice"+(isCurrent?" current":"");
      const copy=document.createElement("span");copy.style.minWidth="0";
      const titleLine=document.createElement("span");titleLine.className="am-chooser-title-line";
      const title=document.createElement("strong");title.textContent=list.name;
      titleLine.append(title);
      if(ownerInfo.isShared){
        const badge=document.createElement("span");badge.className="am-shared-badge";badge.textContent=`👥 ${ownerInfo.ownerName}’s list`;
        titleLine.append(badge);
      }
      const total=list.sections.reduce((sum,section)=>sum+section.items.length,0);
      const done=(list.done||[]).length;
      const meta=document.createElement("small");meta.textContent=isCurrent?`Current · ${total?`${done} of ${total} ticked`:"Blank"}`:total?`${done} of ${total} ticked`:"Blank";
      copy.append(titleLine,meta);button.append(copy);
      if(isCurrent){const tick=document.createElement("span");tick.textContent="✓";tick.setAttribute("aria-hidden","true");button.append(tick)}
      button.addEventListener("click",()=>{
        $("#listChooser").close();
        if(store.noListSelected||list.id!==store.activeId)switchList(list.id);
      });
      row.append(button);
      container.append(row);
    }
  };
  appendChooserGroup("Your lists",ownLists);
  appendChooserGroup("Shared with you",sharedLists);
}
const listNameButton=$("#listName");
if(listNameButton)listNameButton.addEventListener("click",()=>{
  renderListChooser();
  const err=$("#chooserNewListError");if(err){err.hidden=true;err.textContent=""}
  $("#chooserNewListName")?.classList.remove("invalid");
  $("#listChooser").showModal();
  if(!store.lists.length)setTimeout(()=>$("#chooserNewListName")?.focus(),30);
});
const listChooserClose=$("#listChooserClose");
if(listChooserClose)listChooserClose.addEventListener("click",()=>$("#listChooser").close());
const chooserNewListForm=$("#chooserNewListForm");
const chooserNewListInput=$("#chooserNewListName");
if(chooserNewListInput)chooserNewListInput.addEventListener("input",()=>{
  const err=$("#chooserNewListError");
  if(chooserNewListInput.value.trim()){
    chooserNewListInput.classList.remove("invalid");
    if(err){err.hidden=true;err.textContent=""}
  }
});
if(chooserNewListForm)chooserNewListForm.addEventListener("submit",event=>{
  event.preventDefault();
  const input=$("#chooserNewListName");
  const err=$("#chooserNewListError");
  const storeSel=$("#chooserNewListStore");
  const list=createShoppingList(input.value,storeSel?.value);
  if(!list){
    input.classList.add("invalid");
    if(err){err.textContent="Please enter a name for your new list.";err.hidden=false}
    input.focus();
    return
  }
  input.value="";input.classList.remove("invalid");
  if(err){err.hidden=true;err.textContent=""}
  $("#listChooser").close();
  setGuide(`Created blank list “${list.name}”. Add items whenever you're ready.`,{face:"🧭"});
  renderListsManager();updateHeader();showList()
});
function nextOpenAisle(secs,from){
  const open=secs.map((s,i)=>remainingIn(s).length?i:-1).filter(i=>i>=0);
  return open.find(i=>i>from)??open[0]??secs.length
}
function tryNext(){
  const secs=sections();
  if(aisleIndex<0){aisleIndex=nextOpenAisle(secs,-1);softSkipArmedFor=-1;const line=random(LINES.start);setGuide(line);speakOnce(line);refreshCurrent();return}
  if(aisleIndex>=secs.length)return;
  const sec=secs[aisleIndex],left=remainingIn(sec);
  if(left.length){
    softSkipArmedFor=-1;
    const names=left.slice(0,3).map(i=>i.qty>1?`${i.name} ×${i.qty}`:i.name).join(", ")+(left.length>3?` and ${left.length-3} more`:"");
    const msg=random(LINES.forget)(names);
    setGuide(msg,{shout:true});
    speak(msg);
    return
  }
  softSkipArmedFor=-1;
  const nextIdx=secs.findIndex((s,i)=>i>aisleIndex&&remainingIn(s).length>0);
  const wrapIdx=secs.findIndex((s,i)=>i<aisleIndex&&remainingIn(s).length>0);
  aisleIndex=nextIdx>=0?nextIdx:(wrapIdx>=0?wrapIdx:secs.length);
  if(aisleIndex<secs.length){
    const target=secs[aisleIndex];
    const line=`Next: ${target.title}.`;
    setGuide(line);
    speakOnce(line);
  }
  refreshCurrent()
}
function goPrev(){if(aisleIndex>0){softSkipArmedFor=-1;aisleIndex--;setGuide("Back one aisle.");refreshCurrent()}}
btnNext.addEventListener("click",tryNext);btnPrev.addEventListener("click",goPrev);
function showView(which){viewTour.hidden=which!=="tour";viewList.hidden=which!=="list";viewLists.hidden=which!=="lists";$("#btnTour").classList.toggle("active",which==="tour");$("#btnList").classList.toggle("active",which==="list");$("#btnLists").classList.toggle("active",which==="lists");if(which==="tour")refreshCurrent();if(which==="list")renderFullList();if(which==="lists")renderListsManager()}
function showTour(){showView("tour")}
function showList(){showView("list")}
function showLists(){showView("lists")}
$("#btnTour").addEventListener("click",showTour);$("#btnList").addEventListener("click",showList);$("#btnLists").addEventListener("click",showLists);
const btnHdrShare = document.getElementById("btnHeaderShare");
if(btnHdrShare){
  btnHdrShare.addEventListener("click", () => {
    if (window.AisleHouseholdSync && typeof window.AisleHouseholdSync.openDialog === "function") {
      window.AisleHouseholdSync.openDialog();
      return;
    }
    showLists();
    const card = document.getElementById("amCloudSyncCard");
    if(card) {
      setTimeout(() => card.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }
  });
}
function placePipDefault(){
 const pad=12,panelHeight=$("#scanPanel").hidden?0:$("#scanPanel").offsetHeight;
 pip.style.left=Math.max(pad,window.innerWidth-pip.offsetWidth-pad)+"px";
 pip.style.top=Math.max(pad,window.innerHeight-pip.offsetHeight-panelHeight-pad*2)+"px"
}
function stopCamera(){
 clearScan();$("#scanPanel").hidden=true;
 if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null}
 pip.classList.remove("active","scanning","hit","miss");$("#btnCam").classList.remove("active");
 const scanIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3.5"/></svg>';
 $("#btnCam").innerHTML=scanIcon+'<span>Scan barcode</span>';camVideo.srcObject=null
}
async function toggleCamera(){
  if(window.AisleMateLiveScan)return;
  if(cameraStream){stopCamera();setGuide("Camera off.");return}
  if(location.protocol==="file:"){hostTip.hidden=false;setGuide("Camera needs a hosted HTTPS page.",{gentle:true});return}
  hostTip.hidden=true;
  try{
    cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:1600}},audio:false});
    camVideo.srcObject=cameraStream;$("#scanPanel").hidden=true;pip.classList.add("active","scanning");$("#btnCam").classList.add("active");$("#btnCam").innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3.5"/></svg><span>Camera on</span>';
    camVideo.play().catch(error=>console.warn("Camera preview could not start",error));
    detectLoop();
    requestAnimationFrame(()=>{if(!pip.style.left)placePipDefault()});
    const line=random(LINES.cameraOn);setGuide(line);speakOnce(line)
  }catch(err){hostTip.hidden=false;setGuide("Couldn’t open the camera. Allow permission or host over HTTPS.",{gentle:true});console.warn(err)}
}
$("#btnCam").addEventListener("click",toggleCamera);$("#pipClose").addEventListener("click",e=>{e.stopPropagation();stopCamera()});
(function(){let dragging=false,sx,sy,ol,ot;pip.addEventListener("pointerdown",e=>{if(e.target.closest(".pip-close")||e.target.closest(".pip-resize"))return;pip.setPointerCapture(e.pointerId);dragging=true;sx=e.clientX;sy=e.clientY;const r=pip.getBoundingClientRect();ol=r.left;ot=r.top});pip.addEventListener("pointermove",e=>{if(!dragging)return;let nl=ol+(e.clientX-sx),nt=ot+(e.clientY-sy);nl=Math.max(0,Math.min(window.innerWidth-pip.offsetWidth,nl));nt=Math.max(0,Math.min(window.innerHeight-pip.offsetHeight,nt));pip.dataset.dragged="true";pip.style.left=nl+"px";pip.style.top=nt+"px"});pip.addEventListener("pointerup",()=>dragging=false);pip.addEventListener("pointercancel",()=>dragging=false)})();
(function(){const handle=$("#pipResize");let resizing=false,sx,sw;handle.addEventListener("pointerdown",e=>{e.stopPropagation();resizing=true;handle.setPointerCapture(e.pointerId);sx=e.clientX;sw=pip.offsetWidth});handle.addEventListener("pointermove",e=>{if(!resizing)return;let nw=Math.max(110,Math.min(280,sw+(e.clientX-sx))),nh=nw*(4/3);if(nh>window.innerHeight*.55){nh=window.innerHeight*.55;nw=nh*(3/4)}pip.style.width=nw+"px";pip.style.height=nh+"px"});handle.addEventListener("pointerup",()=>resizing=false);handle.addEventListener("pointercancel",()=>resizing=false)})();
$("#newListName").addEventListener("input",()=>{
  const err=$("#newListNameError");
  if($("#newListName").value.trim()){
    $("#newListName").classList.remove("invalid");
    if(err){err.hidden=true;err.textContent=""}
  }
});
$("#btnNewList").addEventListener("click",()=>{
  const input=$("#newListName");
  const err=$("#newListNameError");
  const storeSel=$("#newListStore");
  const list=createShoppingList(input.value,storeSel?.value);
  if(!list){
    input.classList.add("invalid");
    if(err){err.textContent="Please enter a name for your new list.";err.hidden=false}
    input.focus();
    return
  }
  input.value="";input.classList.remove("invalid");
  if(err){err.hidden=true;err.textContent=""}
  setGuide(`Created blank list “${list.name}”. Add items whenever you're ready.`,{face:"🧭"});renderListsManager();updateHeader();showList()
});
$("#newListName").addEventListener("keydown",e=>{if(e.key==="Enter")$("#btnNewList").click()});
function savePreferences(){saveStore();renderMealResults([...houseMeals(""),...cachedMealSuggestions()]);window._amSyncSettingSubtitles?.()}
function renderPreferenceCategories(query=""){
  const container=$("#preferenceCategories");container.replaceChildren();
  const needle=String(query||"").trim().toLowerCase();
  for(const [parent,groups] of Object.entries(ShoppingCore.PREFERENCE_CATALOG)){
    for(const [child,ingredients] of Object.entries(groups)){
      const visible=ingredients.filter(name=>!needle||`${parent} ${child} ${name}`.toLowerCase().includes(needle));
      if(!visible.length)continue;
      const category=document.createElement("details");category.className="preference-category";
      const summary=document.createElement("summary");
      const title=parent+(child!==parent?` · ${child}`:"");
      summary.textContent=`${title} (${visible.length})`;
      const body=document.createElement("div");body.className="preference-category-body";
      category.append(summary,body);
      const populateCategory=()=>{
        if(body.dataset.loaded==="1")return;
        body.dataset.loaded="1";
        const preferenceMap=parent==="Cuisines"?store.preferences.cuisines:parent==="Cooking methods"?store.preferences.methods:store.preferences.ingredients;
        for(const name of visible){
          const id=ShoppingCore.canonicalIngredientId(name);
          const row=document.createElement("div");row.className="preference-ingredient";
          const label=document.createElement("label");label.textContent=name;row.append(label);
          const rowBtns=[];
          for(const level of ["LOVE","LIKE","NEUTRAL","DISLIKE","EXCLUDE"]){
            const button=document.createElement("button");button.type="button";button.textContent=level[0]+level.slice(1).toLowerCase();
            button.dataset.level=level;
            const active=(preferenceMap[id]||"NEUTRAL")===level;
            button.classList.toggle("active",active);
            button.setAttribute("aria-pressed",String(active));
            button.setAttribute("aria-label",`${name}: ${level}`);
            button.addEventListener("click",()=>{
              if(level==="NEUTRAL")delete preferenceMap[id];else preferenceMap[id]=level;
              for(const peer of rowBtns){
                const isOn=peer.dataset.level===level;
                peer.classList.toggle("active",isOn);
                peer.setAttribute("aria-pressed",String(isOn));
              }
              savePreferences();
            });
            rowBtns.push(button);
            row.append(button);
          }
          body.append(row);
        }
      };
      category.addEventListener("toggle",()=>{if(category.open)populateCategory()});
      if(needle){category.open=true;populateCategory()}
      container.append(category)
    }
  }
  if(!container.children.length){const empty=document.createElement("p");empty.className="catalog-note";empty.textContent="No matching preferences.";container.append(empty)}
}
function refreshMealsForDietaryChange(){
  if(mealSearch.value.trim().length>=2){searchMeals()}
  else{renderMealResults([...houseMeals(""),...cachedMealSuggestions()])}
  renderPlannedMeals();
  window._amSyncSettingSubtitles?.();
  if(store.dietaryRequirements.length){
    mealStatus.textContent=`Dietary filter active (${store.dietaryRequirements.length}). Always check the label.`;
  }else if(mealSearch.value.trim().length<2){
    mealStatus.textContent="";
  }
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
      refreshMealsForDietaryChange();
    });
    label.append(input,document.createTextNode(rule.label));container.append(label)
  }
}
$("#preferenceSearch").addEventListener("input",event=>{
  const panel=$("#preferenceDetails");
  if(panel&&event.target.value.trim())panel.open=true;
  renderPreferenceCategories(event.target.value);
});
renderPreferenceCategories();renderDietaryRequirements();

function photoLinesToEntries(text){
  const noise=/^(?:shopping list|items?|qty|quantity|grocery|groceries|tesco|basket|total|subtotal|grand total)\b.*$/i;
  const entries=[];
  for(const rawLine of String(text||"").split(/\r?\n/)){
    let line=rawLine.replace(/^\s*(?:[-*•▪◦]+\s*|\d+[.)]\s*|[A-Za-z][.)]\s*)/, "").replace(/^[\[\](){}\s]+|[\[\](){}\s]+$/g,"").trim();
    if(!line||noise.test(line)||/^\d+(?:[.]\d+)?\s*(?:£|\$|€)/.test(line)||line.length>80)continue;
    line=line.replace(/\b(?:add|buy|need|get)\b\s*/i,"").replace(/\s{2,}/g," ").trim();
    if(!line)continue;
    const parsed=ShoppingCore.parseIngredient(line);
    const countedMatch=line.match(/^\s*(\d+(?:[./]\d+)?)\s*(?:x|×)\s*(.+)$/i);
    const quantityMatch=countedMatch?null:line.match(/^\s*(\d+(?:[./]\d+)?)\s*(kg|g|ml|loaf|loaves|litres?|liters?|l|tsp|tbsp|pack|packs|bunch|bunches|tin|tins|can|cans|item|items)?\s*(.+)$/i);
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
    const key=ShoppingCore.normalizeName(entry.name);
    if(seen.has(key)){const existing=seen.get(key);existing.qty+=entry.qty}
    else seen.set(key,{...entry})
  }
  return[...seen.values()]
}
window.photoLinesToEntries=photoLinesToEntries;
let photoWorker=null,photoCancelVersion=0;
let handwriting=false;
window._amSetPhotoHandwriting=v=>{handwriting=Boolean(v)};
$("#btnPhotoList").addEventListener("click",()=>{handwriting=false;$("#photoInput").click()});
$("#btnHandwriting").addEventListener("click",()=>{handwriting=true;$("#photoInput").click()});
$("#photoCancel").addEventListener("click",()=>{
  photoCancelVersion++;
  if(photoWorker){photoWorker.terminate();photoWorker=null}
  const srcNote=$("#readerSource");if(srcNote)srcNote.textContent="";
  $("#photoDialog").hidden=true;$("#photoInput").value="";
});
$("#photoInput").addEventListener("change",async event=>{
  const file=event.target.files?.[0];if(!file)return;
  photoCancelVersion++;const version=photoCancelVersion;
  const dialog=$("#photoDialog"),progress=$("#photoProgress"),text=$("#photoText");
  const srcNote=$("#readerSource");if(srcNote)srcNote.textContent="";
  dialog.hidden=false;text.value="";text.dispatchEvent(new Event("input"));text.disabled=true;progress.textContent="Preparing photo…";
  let worker=null;
  try{
    if(handwriting){
      const read=await PhotoOCR.recognize(file,{progress:message=>{if(typeof message==="string")progress.textContent=message},cancelled:()=>version!==photoCancelVersion});
      if(version!==photoCancelVersion)return;
      text.value=String(read||"");
      progress.textContent=text.value?"Check each line carefully, then create the list.":"No text found. Cancel or type the items.";
      return
    }
    const bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
    const scale=Math.min(1,2000/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const context=canvas.getContext("2d",{alpha:false});context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js");
    if(version!==photoCancelVersion)return;
    worker=await Tesseract.createWorker("eng",1,{logger:event=>{
      if(event.status==="recognizing text")progress.textContent=`Recognising text… ${Math.round((event.progress||0)*100)}%`
    }});
    photoWorker=worker;
    await worker.setParameters({tessedit_pageseg_mode:"4"});
    const result=await worker.recognize(canvas);
    if(version!==photoCancelVersion)return;
    const lines=String(result.data?.text||"").trim();
    text.value=lines?photoLinesToEntries(lines).map(entry=>entry.qty>1?`${entry.qty} ${entry.unit==="each"?"":entry.unit+" "}${entry.name}`:entry.name).join("\n"):"";
    progress.textContent=text.value?"Review and edit one item per line.":"No text found. Cancel or edit the text.";
  }catch(error){
    console.warn("Photo OCR failed",error);
    progress.textContent="Photo could not be read. Choose a clearer image or enter items manually.";
  }finally{
    text.disabled=false;
    if(worker){await worker.terminate();if(photoWorker===worker)photoWorker=null}
  }
});
const photoListNameIn=$("#photoListName");
if(photoListNameIn)photoListNameIn.addEventListener("input",()=>{
  const err=$("#photoListNameError");
  if(photoListNameIn.value.trim()){
    photoListNameIn.classList.remove("invalid");
    if(err){err.hidden=true;err.textContent=""}
  }
});
$("#photoCreate").addEventListener("click",()=>{
  const reviewed=typeof window._amGetReviewedPhotoItems==="function"?window._amGetReviewedPhotoItems():null;
  const entries=(reviewed&&reviewed.length)?reviewed:photoLinesToEntries($("#photoText").value);
  if(!entries.length){$("#photoProgress").textContent="Tick or add at least one item before creating the list.";return}
  const nameInput=$("#photoListName");
  const err=$("#photoListNameError");
  const listName=String(nameInput?.value||"").trim();
  if(!listName){
    if(nameInput){nameInput.classList.add("invalid");nameInput.focus()}
    if(err){err.textContent="Please enter a name for this list.";err.hidden=false}
    return
  }
  const list=createShoppingList(listName,$("#chooserNewListStore")?.value||selectedSupermarket);
  if(!list)return;
  if(nameInput){nameInput.value="";nameInput.classList.remove("invalid")}
  if(err){err.hidden=true;err.textContent=""}
  const sid=list.storeId||selectedSupermarket||"tesco";
  const additions=entries.map((entry,index)=>{
    const res=entry.aisleId?{aisleId:entry.aisleId,verified:true}:(typeof window._amResolveAisle==="function"?window._amResolveAisle(entry.name,[],sid):{aisleId:ShoppingCore.assignAisle(entry.name),verified:false});
    const canonPhoto=typeof ShoppingCore.canonicalizeIngredient==="function"?ShoppingCore.canonicalizeIngredient({name:entry.name,qty:entry.qty||1,unit:entry.unit||"each"}):{canonicalId:""};
    return {name:entry.name,qty:entry.qty||1,unit:entry.unit||"each",aisleId:res.aisleId,aisleVerified:res.verified,...(canonPhoto.canonicalId?{canonicalId:canonPhoto.canonicalId}:{}),source:{id:`photo:${Date.now()}:${index}`,type:"photo",label:"Photo import",qty:entry.qty||1,unit:entry.unit||"each"}};
  });
  mergeIntoList(list,additions);saveStore();renderListsManager();updateHeader();showList();
  photoCancelVersion++;
  if(photoWorker){photoWorker.terminate();photoWorker=null}
  const srcNote=$("#readerSource");if(srcNote)srcNote.textContent="";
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
// Continuous shelf/label analysis (COCO-SSD & Tesseract OCR) has been removed.
// Barcode-only scanning is managed by live-scan.js when the camera overlay is opened.
async function detectLoop(){
 setBadge('scan','Point at a barcode');
 scanStatus.textContent='Barcode scanning only — hold a barcode steady inside the frame.';
}

document.querySelector("#btnVoice").addEventListener("click",()=>{window.AisleMateVoice.setEnabled(!voiceOn);if(voiceOn)speak("Voice on. Ready to guide you.",{force:true})});
voiceSelect.addEventListener("change",()=>{window.AisleMateVoice.select(voiceSelect.value);if(voiceOn)speak("This is your selected voice.",{force:true})});
$("#voicePreview").addEventListener("click",()=>speak("Hello! I’ll guide you through your shopping list, one aisle at a time.",{force:true}));
if(window.speechSynthesis)speechSynthesis.addEventListener("voiceschanged",refreshVoiceOptions);
function init(){syncVoiceBtn();refreshVoiceOptions();updateHeader();refreshCurrent();if(window.speechSynthesis)speechSynthesis.getVoices();if(location.protocol==="file:")hostTip.hidden=false;setGuide("Ready when you are.")}
init();
window.addEventListener("pagehide",stopCamera);
window.addEventListener("orientationchange",()=>{if(cameraStream)setTimeout(placePipDefault,300)});
if("serviceWorker" in navigator && location.protocol !== "file:"){
  const hadController=Boolean(navigator.serviceWorker.controller);
  let swReloading=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    if(!hadController||swReloading)return;
    try{
      if(sessionStorage.getItem("aislemate-sw-reloaded")==="1")return;
      sessionStorage.setItem("aislemate-sw-reloaded","1");
    }catch{}
    swReloading=true;
    location.reload();
  });
  window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").then(reg=>reg?.update?.().catch(()=>{})).catch(()=>{}));
}

// ---- AisleAgent shell: bottom tabs, usuals, week plan, shop mode, share and backup
(function(){
  const css=document.createElement("style");
  css.textContent=`.mode-bar,.utility-bar #btnVoice,#guide .avatar{display:none}#app{padding-bottom:6rem}
  #tabs{position:fixed;left:0;right:0;bottom:0;z-index:30;display:grid;grid-template-columns:repeat(4,1fr);background:var(--card);border-top:1px solid var(--line);padding:.35rem .4rem calc(.35rem + env(safe-area-inset-bottom))}
  #tabs button{min-height:48px;border:0;background:none;padding:.25rem .15rem;font:650 .78rem Figtree,system-ui,sans-serif;color:var(--muted)}
  #tabs button.on{color:var(--primary);box-shadow:inset 0 3px var(--primary)}
  .chips{display:flex;flex-wrap:wrap;gap:.5rem}.chips button{border:1px solid var(--line);border-radius:999px;background:var(--card);padding:.5rem .9rem;font-weight:700;color:var(--primary)}
  #restoreText{width:100%;min-height:5.5rem;margin:.6rem 0;padding:.65rem .85rem}label.item{min-height:3.8rem}
  .am-recipe-subtabs{display:flex;gap:.25rem;padding:.3rem;background:var(--paper);border:1px solid var(--line);border-radius:14px;margin:0 0 .75rem;max-width:100%;box-sizing:border-box;min-width:0}
  .am-subtab-btn{flex:1 1 auto;min-width:0;min-height:48px;padding:.4rem .4rem;border:0;border-radius:10px;background:none;color:var(--muted);font:700 .78rem system-ui;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:.25rem;white-space:nowrap;transition:all .15s ease}
  @media(max-width:520px){.am-recipe-subtabs{flex-wrap:wrap;gap:.25rem;padding:.28rem}.am-subtab-btn{flex:1 1 calc(50% - .25rem);font-size:.76rem;padding:.42rem .4rem;gap:.2rem}}
  @media(max-width:420px){.am-recipe-subtabs{gap:.22rem;padding:.28rem}.am-subtab-btn{font-size:.72rem;padding:.4rem .3rem;gap:.18rem;letter-spacing:-.01em}}
  @media(max-width:360px){.am-recipe-subtabs{flex-wrap:wrap}.am-subtab-btn{flex:1 1 calc(50% - .22rem)}}
  .am-subtab-btn.active{background:var(--card);color:var(--primary);border:1px solid color-mix(in srgb,var(--primary) 35%,transparent);box-shadow:0 2px 6px rgba(0,0,0,.1);font-weight:800}
  .am-comm-banner{margin:0 0 .55rem;padding:.38rem .65rem;border-radius:10px;background:color-mix(in srgb,var(--amber,#B86800) 11%,transparent);border:1px solid color-mix(in srgb,var(--amber,#B86800) 28%,transparent);font-size:.75rem;font-weight:650;line-height:1.3;color:var(--ink)}
  .am-comm-body{padding:.7rem .85rem .75rem!important;display:flex;flex-direction:column;gap:.24rem}
  .am-comm-title-row{display:flex;align-items:center;justify-content:space-between;gap:.5rem}
  .am-comm-title-btn{flex:1 1 auto;min-width:0;padding:0;margin:0;border:0;background:transparent;color:var(--ink);font:800 1.02rem/1.25 system-ui;text-align:left;cursor:pointer;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .am-comm-title-btn:hover{color:var(--primary)}
  .am-comm-card-preview{font-size:.8rem;color:var(--muted);line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .am-comm-meta-line{display:flex;align-items:center;flex-wrap:wrap;gap:.3rem .6rem;font-size:.73rem;font-weight:700;padding-top:.1rem}
  .am-comm-inline-warn{color:var(--amber,#B86800)}
  .am-comm-inline-vote{color:var(--muted)}
  .am-comm-footer{margin-top:.25rem!important;padding-top:0!important;border-top:0!important}
  .am-comm-footer .meal-card-actions{width:100%;display:grid;grid-template-columns:1fr 1fr;gap:.45rem}
  .am-comm-footer .meal-card-actions button{min-height:44px!important;width:100%}
  .am-community-search-divider{grid-column:1/-1;margin:.35rem 0 .1rem;padding:.5rem .75rem;border-radius:10px;border:1px solid color-mix(in srgb,var(--amber,#B86800) 35%,transparent);background:color-mix(in srgb,var(--amber,#B86800) 8%,transparent);font-size:.8rem;font-weight:750;color:var(--ink)}
  #amCommunityGrid{display:grid;grid-template-columns:1fr;gap:.7rem;min-width:0;max-width:100%}
  @media(min-width:600px){#amCommunityGrid{grid-template-columns:repeat(2,minmax(0,1fr))}}
  #amMyRecipesSection,#amMyRecipesContainer,#amMySavedPane,#amMyCustomPane,#amMyWebPane,#savedRecipesGrid,#customRecipesGrid,#webImportedRecipesGrid{min-width:0;max-width:100%;box-sizing:border-box}
  .am-my-subtabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.22rem;padding:.25rem;background:var(--paper);border:1px solid var(--line);border-radius:12px;margin:0 0 .85rem;width:100%;max-width:100%;box-sizing:border-box;min-width:0}
  .am-my-subtab-btn{min-width:0;width:100%;min-height:52px;padding:.38rem .2rem;border:0;border-radius:9px;background:none;color:var(--muted);font:700 .7rem/1.15 system-ui;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.18rem;text-align:center;white-space:normal;overflow-wrap:break-word;box-sizing:border-box;transition:all .15s ease}
  .am-my-subtab-btn .am-my-subtab-ico{font-size:.95rem;line-height:1}
  .am-my-subtab-btn.active{background:var(--card);color:var(--primary);border:1px solid color-mix(in srgb,var(--primary) 35%,transparent);box-shadow:0 2px 6px rgba(0,0,0,.08);font-weight:800}
  .am-my-pane-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin:0 0 .65rem;min-width:0}
  .am-my-pane-head h4{margin:0;font-size:.98rem;font-weight:800;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .am-my-pane-head .list-btn{flex:none;min-height:40px!important;padding:.35rem .8rem!important;font-size:.82rem!important;white-space:nowrap}
  .am-dinner-actions{display:flex;flex-wrap:wrap;gap:.45rem;min-width:0;max-width:100%}
  .am-my-card{display:flex;flex-direction:column;gap:.5rem;padding:.82rem .88rem;border:1px solid var(--line);border-radius:14px;background:var(--paper);min-width:0;max-width:100%;width:100%;box-sizing:border-box}
  .am-my-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.5rem;min-width:0}
  .am-my-card-title{flex:1 1 auto;min-width:0;margin:0;padding:0;border:0;background:transparent;color:var(--ink);font:800 .98rem/1.25 system-ui;text-align:left;cursor:pointer;overflow-wrap:anywhere}
  .am-my-card-title:hover{color:var(--primary)}
  .am-my-card-meta{font-size:.79rem;line-height:1.3;color:var(--muted);overflow-wrap:anywhere;margin-top:.12rem}
  .am-my-card-status{display:inline-flex;align-items:center;gap:.3rem;font-size:.74rem;font-weight:700;color:var(--primary);margin-top:.22rem}
  .am-my-card-status.is-muted{color:var(--muted)}
  .am-my-card-status.is-warn{color:var(--amber,#B86800)}
  .am-my-card-status-dot{width:6px;height:6px;border-radius:999px;background:currentColor;flex:none}
  .am-my-card-primary{display:grid;grid-template-columns:1fr 1fr;gap:.45rem;width:100%;min-width:0}
  .am-my-card-primary button{min-height:42px!important;width:100%;min-width:0;border-radius:10px!important;font-size:.84rem!important;font-weight:700;padding:.35rem .6rem!important}
  .am-my-card-utility{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding-top:.38rem;border-top:1px solid color-mix(in srgb,var(--line) 65%,transparent);min-width:0}
  .am-my-link-btn{min-height:40px;padding:.25rem .35rem;border:0;background:transparent;color:var(--muted);font:700 .78rem system-ui;cursor:pointer;display:inline-flex;align-items:center;gap:.25rem;border-radius:8px;min-width:0;text-align:left}
  .am-my-link-btn:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 6%,transparent)}
  .am-my-link-btn.is-share{color:var(--primary)}
  .am-my-link-btn.is-danger{color:color-mix(in srgb,var(--danger,#e05252) 92%,var(--ink))}
  .am-my-link-btn:disabled{opacity:.5;cursor:not-allowed}
  .am-web-details{margin-top:.85rem;padding:.68rem .85rem;border:1px solid var(--line);border-radius:14px;background:var(--paper);min-width:0;max-width:100%;box-sizing:border-box}
  .am-web-details summary{cursor:pointer;font-size:.86rem;font-weight:750;color:var(--ink);list-style:none;display:flex;align-items:center;justify-content:space-between;gap:.65rem;min-height:36px}
  .am-web-details summary>span:first-child{min-width:0;line-height:1.3}
  .am-web-details summary>span:last-child{flex:none;white-space:nowrap}
  .am-web-details summary::-webkit-details-marker{display:none}
  .am-recipe-saved-flag{display:inline-flex;align-items:center;gap:3px;font-size:.72rem;font-weight:750;padding:2px 8px;border-radius:999px;background:var(--mint);color:var(--on-mint);margin-left:6px;vertical-align:middle;box-shadow:0 1px 2px rgba(0,0,0,0.05)}
  .am-bookmark-btn{width:48px;height:48px;min-width:48px;min-height:48px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--muted);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none;transition:all .15s ease;padding:0}
  .am-bookmark-btn:hover{color:var(--ink);border-color:var(--ink)}
  .am-bookmark-btn.on{color:var(--on-amber-soft);background:var(--amber-soft);border-color:var(--amber)}`;
  document.head.append(css);
  $(".brand-mark").textContent="A";
  const panel=(title,html="")=>{const el=document.createElement("div");el.className="add-panel";el.innerHTML=`<h3>${title}</h3>${html}`;return el};
  const recipes=document.createElement("div");recipes.hidden=true;recipes.style.cssText="min-width:0;max-width:100%;overflow-x:clip";$("#app").append(recipes);

  const subtabsBar = document.createElement("div");
  subtabsBar.className = "am-recipe-subtabs";
  subtabsBar.innerHTML = `
    <button type="button" class="am-subtab-btn active" data-sub="browse">🍽️ Browse</button>
    <button type="button" class="am-subtab-btn" data-sub="planner">🗓️ Dinner Planner</button>
    <button type="button" class="am-subtab-btn" data-sub="myrecipes">🔖 My Recipes</button>
    <button type="button" class="am-subtab-btn" data-sub="community">🌍 Community</button>
  `;
  recipes.append(subtabsBar);

  const browseCommunityFooter = document.getElementById("amCommunityFooterLink") || (() => {
    const p = document.createElement("p");
    p.className = "catalog-note";
    p.id = "amCommunityFooterRow";
    p.style.cssText = "margin:.5rem 0 0;padding-top:.55rem;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap;";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "am-link-btn";
    btn.id = "amCommunityFooterLink";
    btn.textContent = "🌍 Explore community-shared recipes →";
    btn.onclick = () => switchRecipeSubtab("community");
    p.append(btn);
    $(".meal-panel")?.append(p);
    return btn;
  })();
  void browseCommunityFooter;

  const communityCard = document.createElement("div");
  communityCard.className = "add-panel";
  communityCard.innerHTML = `<div id="amCommunityContainer"></div>`;
  communityCard.id = "amCommunitySection";
  communityCard.hidden = true;

  const plannerCard = panel("5-Day Dinner Planner", `
    <p class="catalog-note" style="margin:0 0 .75rem">Five dinners picked for you, matched to your preferences. Customise any recipe and check your cupboard before shopping.</p>
    <div id="amPlannerHost"></div>
    <div id="amPlannerActiveSummary" style="margin-top:.85rem"></div>
  `);
  plannerCard.id = "amPlannerSection";
  plannerCard.hidden = true;

  const myRecipesCard = panel("My Recipes", `
    <div id="amMyRecipesContainer"></div>
  `);
  myRecipesCard.id = "amMyRecipesSection";
  myRecipesCard.hidden = true;

  const recipesReadyCard = document.createElement("div");
  recipesReadyCard.id = "amRecipesReadyCard";
  recipesReadyCard.className = "add-panel";
  recipesReadyCard.hidden = true;
  function renderRecipesReadyCard(){
    const list = activeList();
    const meals = typeof window._amAllReadyToCookMeals === "function"
      ? (window._amAllReadyToCookMeals(list) || [])
      : readyToCookMeals(list);
    recipesReadyCard.replaceChildren();
    recipesReadyCard.hidden = !meals.length;
    if(!meals.length) return;
    const head = document.createElement("div");
    head.className = "am-recipes-ready-head";
    const h3 = document.createElement("h3");
    h3.textContent = `🍽️ Ready to cook (${meals.length})`;
    head.append(h3);
    const sub = document.createElement("p");
    sub.className = "catalog-note";
    sub.style.margin = "0";
    sub.textContent = "Ingredients bought — start hands-free cooking anytime.";
    const listEl = document.createElement("div");
    listEl.className = "am-recipes-ready-list";
    meals.forEach((meal) => {
      const row = document.createElement("div");
      row.className = "am-recipes-ready-row";
      const info = document.createElement("div");
      info.className = "am-recipes-ready-info";
      const title = document.createElement("strong");
      title.textContent = meal.name;
      const meta = document.createElement("span");
      meta.textContent = meal.totalTimeMins ? `${meal.totalTimeMins} mins` : (meal.cuisine || "Ready in your kitchen");
      info.append(title, meta);
      const btns = document.createElement("div");
      btns.className = "am-recipes-ready-btns";
      const cookNow = document.createElement("button");
      cookNow.type = "button";
      cookNow.className = "add-btn";
      cookNow.textContent = "Cook →";
      cookNow.onclick = () => {
        const matched = (typeof HOUSE_MEALS !== "undefined" ? HOUSE_MEALS : []).find((x) => x.id === (meal.recipeId || meal.id) || x.name === meal.name);
        startHandsFreeCookMode(matched || { ...meal, id: meal.recipeId || meal.id });
      };
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.className = "am-recipes-ready-dismiss";
      dismiss.setAttribute("aria-label", `Remove ${meal.name} from ready to cook`);
      dismiss.textContent = "×";
      dismiss.onclick = () => {
        const finishDismiss = () => {
          window._amDismissBoughtCookMeal?.(meal);
          markMealCooked(meal);
        };
        if (typeof window._amConfirm === "function") {
          window._amConfirm(
            `Remove ${meal.name}?`,
            `“${meal.name}” is saved to your recipes! Check this meal out under your Recipes tab whenever you're ready to cook.`,
            "Save to Recipes",
            () => {
              if (typeof window.isRecipeBookmarked === "function" && typeof window.toggleRecipeBookmark === "function") {
                if (!window.isRecipeBookmarked(meal)) window.toggleRecipeBookmark(meal);
              }
              finishDismiss();
              if (typeof toast === "function") toast(`Saved ${meal.name} to your Recipes tab!`);
            }
          );
          return;
        }
        finishDismiss();
      };
      btns.append(cookNow, dismiss);
      row.append(info, btns);
      listEl.append(row);
    });
    recipesReadyCard.append(head, sub, listEl);
  }
  window._amRenderRecipesReadyCard = renderRecipesReadyCard;

  recipes.append(recipesReadyCard, $(".meal-panel"), communityCard, plannerCard, myRecipesCard);

  function openCustomRecipeDialog(editMeal = null, opts = {}){
    let dialog = document.getElementById("customRecipeDialog");
    if(!dialog){
      dialog = document.createElement("dialog");
      dialog.id = "customRecipeDialog";
      dialog.className = "am-dialog am-custom-recipe-dialog";
      document.body.append(dialog);
      const openStyle = document.createElement("style");
      openStyle.textContent = "#customRecipeDialog[open]{display:flex}";
      document.head.append(openStyle);
    }
    dialog.style.cssText = "position:fixed; inset:auto 0 0 0; width:100%; max-width:32rem; height:94dvh; max-height:94dvh; margin:0 auto; padding:0; border-radius:24px 24px 0 0; border:1px solid var(--line); border-bottom:none; background:var(--card); box-shadow:0 -10px 40px rgba(0,0,0,0.3); flex-direction:column; overflow:hidden; z-index:80;";

    let recipeIngredients = [];

    function parseIngredientLine(line) {
      line = String(line || "").trim().replace(/\s+/g, " ");
      if (!line) return null;
      const reCompact = /^(\d+(?:\.\d+)?)(g|kg|ml|l|oz|lb)(\/.*)?\s+(.*)$/i;
      const reStandard = /^((?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?))\s*([a-zA-Z]+)?\s+(.*)$/;
      let m = line.match(reCompact);
      if (m) {
        return {
          id: "ing-" + Math.random().toString(36).slice(2, 9),
          qty: m[1],
          unit: m[2],
          name: m[4] || line,
          display: line,
          include: true,
          _editing: false,
        };
      }
      m = line.match(reStandard);
      if (m) {
        return {
          id: "ing-" + Math.random().toString(36).slice(2, 9),
          qty: m[1],
          unit: m[2] || "",
          name: m[3] || line,
          display: line,
          include: true,
          _editing: false,
        };
      }
      return {
        id: "ing-" + Math.random().toString(36).slice(2, 9),
        qty: "1",
        unit: "",
        name: line,
        display: line,
        include: true,
        _editing: false,
      };
    }

    if (editMeal && Array.isArray(editMeal.ingredients)) {
      recipeIngredients = editMeal.ingredients.map(ing => {
        if (typeof ing === "string") return parseIngredientLine(ing);
        if (ing && typeof ing === "object") {
          return {
            id: "ing-" + Math.random().toString(36).slice(2, 9),
            qty: String(ing.qty || "1"),
            unit: String(ing.unit === "each" ? "" : (ing.unit || "")),
            name: String(ing.name || ing.display || ""),
            display: ing.display || `${ing.qty ? ing.qty + " " : ""}${ing.unit && ing.unit !== "each" ? ing.unit + " " : ""}${ing.name}`,
            include: true,
            _editing: false,
          };
        }
        return null;
      }).filter(Boolean);
    }

    dialog.replaceChildren(
      document.createRange().createContextualFragment(`
        <div class="am-dialog-head" style="position:sticky; top:0; z-index:25; background:var(--card); padding:.85rem 1.15rem .65rem; border-bottom:1px solid var(--line); margin:0; display:flex; align-items:center; justify-content:space-between; flex-shrink:0;">
          <h3 style="margin:0;font-size:1.15rem;font-weight:800">${editMeal ? "Edit Custom Recipe" : "Add Custom Recipe"}</h3>
          <button type="button" class="am-dialog-close" id="crCloseTop" aria-label="Close dialog" style="font-size:1.15rem; width:48px; height:48px; min-width:48px; min-height:48px; display:flex; align-items:center; justify-content:center; border:none; background:transparent; cursor:pointer;">✕</button>
        </div>

        <div class="am-custom-recipe-scroll" style="flex:1 1 auto; overflow-y:auto; padding:.85rem 1rem 1.75rem; display:grid; gap:.75rem; -webkit-overflow-scrolling:touch;">
          <p class="catalog-status" style="margin:0;font-size:.82rem;color:var(--muted)">Paste any recipe URL to auto-fill for free, or add ingredients with measurements one by one.</p>
          
          <div style="padding:.75rem .95rem; border:1px solid var(--line); border-radius:14px; background:var(--paper); box-shadow:0 2px 6px rgba(0,0,0,0.02);">
            <label style="display:grid; gap:.2rem; font-size:.82rem; font-weight:750; color:var(--ink);">
              ⚡ Auto-fill from recipe link (free)
              <span style="font-size:.74rem; font-weight:500; color:var(--muted);">Paste recipe URL (e.g. recipetineats.com, bbcgoodfood.com, blogs)</span>
            </label>
            <div style="display:flex; gap:.4rem; flex-wrap:wrap; margin-top:.35rem;">
              <input type="url" id="crLinkInput" placeholder="https://www.recipetineats.com/..." style="flex:1 1 12rem; min-height:48px; padding:.45rem .75rem; border:1px solid var(--line); border-radius:12px; background:var(--card); color:var(--ink); font-size:.88rem;">
              <button type="button" class="list-btn" id="crFetchBtn" style="min-height:48px; padding:.45rem 1rem; font-size:.84rem; font-weight:700;">Auto-fill</button>
            </div>
            <p id="crFetchStatus" style="font-size:.78rem; color:var(--muted); margin:.3rem 0 0;"></p>
          </div>

          <form id="customRecipeForm" style="display:grid; gap:.7rem;">
            <label style="display:grid; gap:.25rem; font-size:.82rem; font-weight:700; color:var(--muted);">
              Recipe Name
              <input type="text" id="crName" required placeholder="e.g. My Go-to Chicken Breast" value="${editMeal?.name ? String(editMeal.name).replace(/"/g, '&quot;') : ''}" style="width:100%; min-height:48px; padding:.5rem .75rem; border:1px solid var(--line); border-radius:12px; background:var(--paper); color:var(--ink);">
            </label>
            <label style="display:grid; gap:.25rem; font-size:.82rem; font-weight:700; color:var(--muted);">
              Cuisine / Style
              <input type="text" id="crCuisine" placeholder="e.g. Western / Italian / British" value="${editMeal?.cuisine ? String(editMeal.cuisine).replace(/"/g, '&quot;') : ''}" style="width:100%; min-height:48px; padding:.5rem .75rem; border:1px solid var(--line); border-radius:12px; background:var(--paper); color:var(--ink);">
            </label>

            <div id="crGallerySection" style="display:grid; gap:.5rem;"></div>

            <label style="display:grid; gap:.25rem; font-size:.82rem; font-weight:700; color:var(--muted);">
              Instructions
              <textarea id="crInstructions" placeholder="Cooking steps and preparation..." style="width:100%; min-height:5rem; margin:0; padding:.55rem .75rem; border:1px solid var(--line); border-radius:12px; background:var(--paper); color:var(--ink); line-height:1.4;">${editMeal?.instructions ? String(editMeal.instructions).replace(/</g, '&lt;') : ''}</textarea>
            </label>
            <div class="am-photo-uploader" id="crPhotoUploader">
              <div class="am-photo-head">
                <span class="am-photo-title">Meal photo (optional)</span>
                <span class="am-photo-badge is-busy" id="crPhotoBadge" hidden></span>
              </div>
              <input type="file" id="crPhotoFile" accept="image/jpeg,image/png,image/webp" hidden>
              <input type="file" id="crPhotoCamera" accept="image/jpeg,image/png,image/webp" capture="environment" hidden>
              <div class="am-photo-drop" id="crPhotoDrop" role="button" tabindex="0" aria-label="Upload a meal photo">
                <img id="crPhotoPreview" alt="Meal photo preview" hidden>
                <div class="am-photo-empty" id="crPhotoEmpty">
                  <div class="am-photo-empty-ico" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                  </div>
                  <strong>Add a photo of your dish</strong>
                  <span>Checked on your device to block nudity &amp; non-food images. Location data is stripped automatically.</span>
                </div>
              </div>
              <div class="am-photo-actions">
                <button type="button" class="list-btn" id="crPhotoChooseBtn">Choose photo</button>
                <button type="button" class="list-btn" id="crPhotoCamBtn">Take photo</button>
                <button type="button" class="list-btn danger" id="crPhotoRemoveBtn" hidden>Remove</button>
              </div>
              <p class="am-photo-status" id="crPhotoStatus">JPG, PNG or WebP. Private unless you share this recipe.</p>
              <details class="am-photo-url-details">
                <summary>Or paste an image URL</summary>
                <input type="url" id="crThumbnail" placeholder="https://images.pexels.com/..." value="${editMeal?.thumbnail && String(editMeal.thumbnail).startsWith('https://') ? String(editMeal.thumbnail).replace(/"/g, '&quot;') : ''}" style="width:100%; min-height:46px; margin-top:.35rem; padding:.5rem .75rem; border:1px solid var(--line); border-radius:10px; background:var(--card); color:var(--ink);">
              </details>
            </div>
            <div style="padding:.65rem .85rem; border:1px solid var(--line); border-radius:14px; background:var(--paper); display:grid; gap:.3rem;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:.5rem;">
                <div style="display:flex; align-items:center; gap:.25rem; min-width:0; flex:1;">
                  <label id="crShareLabel" for="crShareToggle" style="font-size:.86rem; font-weight:750; color:var(--ink); cursor:pointer;">Share with AisleAgent community</label>
                  <button type="button" id="crShareInfoBtn" aria-label="Information about sharing with AisleAgent community" title="Sharing info and terms" style="min-width:48px; min-height:48px; margin:-10px 0 -10px -6px; border:none; background:transparent; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0;">
                    <span aria-hidden="true" style="width:22px; height:22px; border-radius:999px; border:1.5px solid var(--muted); color:var(--muted); font-size:.76rem; font-weight:800; line-height:1; display:inline-flex; align-items:center; justify-content:center;">i</span>
                  </button>
                </div>
                <button type="button" id="crShareToggle" role="switch" aria-checked="true" aria-labelledby="crShareLabel" style="min-width:48px; min-height:48px; padding:0; border:none; background:transparent; display:inline-flex; align-items:center; justify-content:flex-end; cursor:pointer; flex-shrink:0;">
                  <span class="am-cr-switch-track" style="width:46px; height:26px; border-radius:999px; background:var(--primary-btn, var(--primary)); padding:3px; display:inline-flex; align-items:center; transition:background .15s ease;">
                    <span class="am-cr-switch-knob" style="width:20px; height:20px; border-radius:999px; background:#fff; box-shadow:0 1px 3px rgba(0,0,0,.25); transform:translateX(20px); transition:transform .15s ease;"></span>
                  </span>
                </button>
              </div>
              <p id="crShareNote" style="margin:0; font-size:.76rem; color:var(--muted); line-height:1.35;">Anonymised copy publishes immediately — self-moderated by community votes (requires instructions).</p>
            </div>
            <div class="photo-actions" style="display:flex; gap:.55rem; justify-content:flex-end; margin-top:.4rem;">
              <button type="button" class="list-btn" id="crCancel" style="min-height:48px">Cancel</button>
              <button type="submit" class="add-btn" style="min-height:48px">Save recipe</button>
            </div>
          </form>
        </div>
      `)
    );

    const gallerySection = dialog.querySelector("#crGallerySection");

    function renderIngredientsGallery() {
      const includedCount = recipeIngredients.filter(i => i.include).length;
      const allIncluded = recipeIngredients.length > 0 && includedCount === recipeIngredients.length;

      const container = document.createElement("div");
      container.style.cssText = "display:grid; gap:.55rem;";

      // Header row
      const headRow = document.createElement("div");
      headRow.style.cssText = "display:flex; align-items:center; justify-content:space-between; gap:.5rem; flex-wrap:wrap;";
      const headTitle = document.createElement("span");
      headTitle.style.cssText = "font-size:.84rem; font-weight:750; color:var(--ink);";
      headTitle.textContent = "Recipe Ingredients (customisable)";
      const countBadge = document.createElement("span");
      countBadge.style.cssText = "font-size:.8rem; font-weight:700; color:var(--muted);";
      countBadge.textContent = `${includedCount} of ${recipeIngredients.length} included`;
      headRow.append(headTitle, countBadge);

      // Actions toolbar
      const toolbar = document.createElement("div");
      toolbar.style.cssText = "display:flex; align-items:center; gap:.45rem; flex-wrap:wrap;";

      const stapleBtn = document.createElement("button");
      stapleBtn.type = "button";
      stapleBtn.className = "am-cupboard-helper-btn";
      stapleBtn.style.cssText = "display:inline-flex; align-items:center; min-height:48px; padding:.35rem .9rem; border-radius:999px; border:1px solid var(--line); background:var(--paper); font-size:.8rem; font-weight:700; color:var(--primary); cursor:pointer;";
      stapleBtn.textContent = "Mark oil, salt, pepper… as already have.";
      stapleBtn.onclick = () => {
        const stapleRegex = /oil|salt|pepper|flour|sugar|stock|vinegar|spice|herb|paprika|cumin|oregano/i;
        let tagged = 0;
        recipeIngredients.forEach(ing => {
          if (stapleRegex.test(ing.name || ing.display)) {
            ing.include = false;
            tagged++;
          }
        });
        renderIngredientsGallery();
        toast(`Unticked ${tagged} pantry staples`);
      };

      const toggleAllBtn = document.createElement("button");
      toggleAllBtn.type = "button";
      toggleAllBtn.className = "list-btn";
      toggleAllBtn.style.cssText = "min-height:48px; padding:.35rem .9rem; font-size:.8rem; border-radius:999px;";
      toggleAllBtn.textContent = allIncluded ? "Deselect all" : "Select all";
      toggleAllBtn.onclick = () => {
        const targetState = !allIncluded;
        recipeIngredients.forEach(ing => ing.include = targetState);
        renderIngredientsGallery();
      };

      toolbar.append(stapleBtn, toggleAllBtn);

      // Gallery rows container
      const rowsBox = document.createElement("div");
      rowsBox.className = "am-review-list";
      rowsBox.style.cssText = "display:grid; gap:.45rem;";

      if (!recipeIngredients.length) {
        const empty = document.createElement("div");
        empty.style.cssText = "padding:.85rem; text-align:center; color:var(--muted); font-size:.84rem; border:1px dashed var(--line); border-radius:14px; background:var(--paper);";
        empty.textContent = "No ingredients yet. Add items one at a time below or auto-fill from a recipe URL!";
        rowsBox.append(empty);
      } else {
        recipeIngredients.forEach((ing, idx) => {
          if (ing._editing) {
            const editRow = document.createElement("div");
            editRow.style.cssText = "display:flex; flex-wrap:wrap; gap:.45rem; align-items:center; padding:.5rem .7rem; border-radius:12px; background:var(--paper); border:1px solid var(--primary);";
            
            const qtyIn = document.createElement("input");
            qtyIn.type = "text";
            qtyIn.value = ing.qty || "1";
            qtyIn.placeholder = "Qty";
            qtyIn.style.cssText = "width:4.2rem; min-height:48px; padding:.35rem .55rem; border:1px solid var(--line); border-radius:10px; font-size:.86rem;";

            const unitIn = document.createElement("input");
            unitIn.type = "text";
            unitIn.value = ing.unit || "";
            unitIn.placeholder = "unit";
            unitIn.style.cssText = "width:5.4rem; min-height:48px; padding:.35rem .55rem; border:1px solid var(--line); border-radius:10px; font-size:.86rem;";

            const nameIn = document.createElement("input");
            nameIn.type = "text";
            nameIn.value = ing.name || "";
            nameIn.placeholder = "ingredient name";
            nameIn.style.cssText = "flex:1 1 7.5rem; min-width:0; min-height:48px; padding:.35rem .65rem; border:1px solid var(--line); border-radius:10px; font-size:.86rem;";

            const saveBtn = document.createElement("button");
            saveBtn.type = "button";
            saveBtn.className = "add-btn";
            saveBtn.style.cssText = "min-height:48px; padding:.35rem .9rem; font-size:.84rem;";
            saveBtn.textContent = "✓ Save";
            saveBtn.onclick = () => {
              const newName = nameIn.value.trim();
              if (!newName) return;
              ing.qty = qtyIn.value.trim() || "1";
              ing.unit = unitIn.value.trim();
              ing.name = newName;
              const unitPart = ing.unit && ing.unit !== "each" ? `${ing.unit} ` : "";
              ing.display = `${ing.qty ? ing.qty + " " : ""}${unitPart}${ing.name}`.trim();
              ing._editing = false;
              renderIngredientsGallery();
            };

            const cancelBtn = document.createElement("button");
            cancelBtn.type = "button";
            cancelBtn.className = "list-btn";
            cancelBtn.style.cssText = "min-height:48px; min-width:48px; padding:.35rem .7rem; font-size:.84rem;";
            cancelBtn.setAttribute("aria-label", "Cancel editing ingredient");
            cancelBtn.textContent = "✕";
            cancelBtn.onclick = () => {
              ing._editing = false;
              renderIngredientsGallery();
            };

            editRow.append(qtyIn, unitIn, nameIn, saveBtn, cancelBtn);
            rowsBox.append(editRow);
            return;
          }

          const card = document.createElement("div");
          card.style.cssText = `display:flex; align-items:center; gap:.55rem; min-height:48px; padding:.5rem .75rem; border-radius:14px; background:var(--paper); border:1px solid ${ing.include ? "color-mix(in srgb,var(--primary) 40%,var(--line))" : "var(--line)"}; cursor:pointer; transition:all .15s ease;`;

          const checkIcon = document.createElement("span");
          checkIcon.style.cssText = `width:1.5rem; height:1.5rem; border-radius:50%; display:flex; align-items:center; justify-content:center; background:${ing.include ? "var(--primary)" : "var(--card)"}; color:${ing.include ? "var(--primary-ink)" : "var(--muted)"}; border:1px solid ${ing.include ? "var(--primary)" : "var(--line)"}; font-size:.82rem; font-weight:800; transition:all .15s ease; flex-shrink:0;`;
          checkIcon.textContent = ing.include ? "✓" : "";

          const labelSpan = document.createElement("span");
          labelSpan.style.cssText = `flex:1; min-width:0; font-size:.88rem; font-weight:650; color:${ing.include ? "var(--ink)" : "var(--muted)"}; ${ing.include ? "" : "text-decoration:line-through;"}`;
          labelSpan.textContent = ing.display || `${ing.qty ? ing.qty + " " : ""}${ing.unit && ing.unit !== "each" ? ing.unit + " " : ""}${ing.name}`.trim();

          const editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "list-btn";
          editBtn.style.cssText = "min-height:48px; min-width:48px; padding:.25rem .6rem; font-size:.82rem; flex-shrink:0;";
          editBtn.setAttribute("aria-label", `Edit ${ing.name}`);
          editBtn.title = `Edit ${ing.name}`;
          editBtn.textContent = "✏️";
          editBtn.onclick = (e) => {
            e.stopPropagation();
            ing._editing = true;
            renderIngredientsGallery();
          };

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "list-btn danger";
          delBtn.style.cssText = "min-height:48px; min-width:48px; padding:.25rem .6rem; font-size:.84rem; flex-shrink:0;";
          delBtn.setAttribute("aria-label", `Remove ${ing.name}`);
          delBtn.title = `Remove ${ing.name}`;
          delBtn.textContent = "✕";
          delBtn.onclick = (e) => {
            e.stopPropagation();
            recipeIngredients.splice(idx, 1);
            renderIngredientsGallery();
          };

          card.onclick = () => {
            ing.include = !ing.include;
            renderIngredientsGallery();
          };

          card.append(checkIcon, labelSpan, editBtn, delBtn);
          rowsBox.append(card);
        });
      }

      // Shared "Add product" component inside Custom Recipe Editor
      const addBox = document.createElement("div");
      addBox.style.cssText = "margin:.55rem 0 .35rem; padding:.8rem .95rem; border:1px dashed var(--line); border-radius:14px; background:var(--card); display:grid; gap:.5rem;";

      const addTitle = document.createElement("div");
      addTitle.style.cssText = "font-size:.84rem; font-weight:750; color:var(--ink);";
      addTitle.textContent = "Add product or ingredient";

      const rowTop = document.createElement("div");
      rowTop.style.cssText = "display:flex; gap:.45rem;";

      const qtyInput = document.createElement("input");
      qtyInput.type = "text";
      qtyInput.value = "1";
      qtyInput.placeholder = "Qty";
      qtyInput.style.cssText = "width:4.4rem; min-height:48px; padding:.45rem .65rem; border:1px solid var(--line); border-radius:12px; font-size:.88rem; background:var(--paper); color:var(--ink);";
      qtyInput.setAttribute("aria-label", "Quantity");

      const unitInput = document.createElement("input");
      unitInput.type = "text";
      unitInput.placeholder = "unit (e.g. g, tbsp, pack)";
      unitInput.style.cssText = "flex:1 1 7rem; min-height:48px; padding:.45rem .7rem; border:1px solid var(--line); border-radius:12px; font-size:.88rem; background:var(--paper); color:var(--ink);";
      unitInput.setAttribute("aria-label", "Measurement unit");

      rowTop.append(qtyInput, unitInput);

      const addMount = document.createElement("div");

      function addIngredientItem(rawInputName, overrideUnit = "") {
        const rawName = String(rawInputName || "").trim();
        if (!rawName) return false;
        const duplicate = ProductCatalog.isDuplicateEntry
          ? ProductCatalog.isDuplicateEntry(rawName, recipeIngredients, ShoppingCore.normalizeName)
          : recipeIngredients.some(i => ShoppingCore.normalizeName(i.name) === ShoppingCore.normalizeName(rawName));
        if (duplicate) {
          toast(`“${rawName}” is already in this recipe`);
          return false;
        }
        const q = qtyInput.value.trim() || "1";
        const u = unitInput.value.trim() || String(overrideUnit || "").trim();
        const unitPart = u && u !== "each" ? `${u} ` : "";
        const display = `${q ? q + " " : ""}${unitPart}${rawName}`.trim();

        recipeIngredients.push({
          id: "ing-" + Math.random().toString(36).slice(2, 9),
          qty: q,
          unit: u,
          name: rawName,
          display,
          include: true,
          _editing: false,
        });

        unitInput.value = "";
        qtyInput.value = "1";
        renderIngredientsGallery();
        toast(`Added “${rawName}” to recipe`);
        return true;
      }

      if (typeof window !== "undefined" && window.AisleAddProduct && typeof window.AisleAddProduct.mount === "function") {
        window.AisleAddProduct.mount({
          container: addMount,
          targetLabel: "recipe",
          compact: true,
          includeRecipes: true,
          includeUsage: true,
          openOnFocus: true,
          beforeInput: rowTop,
          placeholder: "Search products or type ingredient, e.g. chicken",
          ariaLabel: "Add ingredient to custom recipe",
          getExistingItems: () => recipeIngredients,
          onAddProduct: (product, name) => addIngredientItem(name, product.unit || product.quantity || ""),
          onAddCustom: (typed) => addIngredientItem(typed),
        });
      }

      addBox.append(addTitle, addMount);

      // Suggested optional additions chips (exact from screenshot)
      const suggestions = ["Crusty bread", "Side salad", "Garlic bread", "Grated parmesan", "Olive oil", "Salt & pepper", "Garlic", "Butter"];
      const chipsBox = document.createElement("div");
      chipsBox.style.cssText = "display:flex; align-items:center; gap:.45rem; flex-wrap:wrap; margin:.25rem 0 .45rem;";
      
      const chipsLabel = document.createElement("span");
      chipsLabel.style.cssText = "font-size:.78rem; font-weight:700; color:var(--muted); margin-right:.2rem;";
      chipsLabel.textContent = "Optional extras:";
      chipsBox.append(chipsLabel);

      suggestions.forEach(extra => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "list-btn";
        chip.style.cssText = "min-height:48px; padding:.35rem .85rem; border-radius:999px; font-size:.8rem; background:var(--card); font-weight:650;";
        chip.textContent = `+ ${extra}`;
        chip.onclick = () => {
          if (recipeIngredients.some(i => i.name.toLowerCase() === extra.toLowerCase())) {
            toast(`“${extra}” is already in this recipe`);
            return;
          }
          recipeIngredients.push({
            id: "ing-" + Math.random().toString(36).slice(2, 9),
            qty: "1",
            unit: "",
            name: extra,
            display: `1 ${extra}`,
            include: true,
            _editing: false,
          });
          renderIngredientsGallery();
          toast(`Added “${extra}” to recipe`);
        };
        chipsBox.append(chip);
      });

      container.append(headRow, toolbar, rowsBox, addBox, chipsBox);
      gallerySection.replaceChildren(container);
    }

    renderIngredientsGallery();

    const linkInput = dialog.querySelector("#crLinkInput");
    const fetchBtn = dialog.querySelector("#crFetchBtn");
    const statusEl = dialog.querySelector("#crFetchStatus");
    const nameInput = dialog.querySelector("#crName");
    const cuisineInput = dialog.querySelector("#crCuisine");
    const instructionsInput = dialog.querySelector("#crInstructions");
    const thumbnailInput = dialog.querySelector("#crThumbnail");
    const photoFileInput = dialog.querySelector("#crPhotoFile");
    const photoCamInput = dialog.querySelector("#crPhotoCamera");
    const photoDrop = dialog.querySelector("#crPhotoDrop");
    const photoPreview = dialog.querySelector("#crPhotoPreview");
    const photoEmpty = dialog.querySelector("#crPhotoEmpty");
    const photoBadge = dialog.querySelector("#crPhotoBadge");
    const photoStatus = dialog.querySelector("#crPhotoStatus");
    const photoChooseBtn = dialog.querySelector("#crPhotoChooseBtn");
    const photoCamBtn = dialog.querySelector("#crPhotoCamBtn");
    const photoRemoveBtn = dialog.querySelector("#crPhotoRemoveBtn");
    const submitRecipeBtn = dialog.querySelector('#customRecipeForm button[type="submit"]');

    let uploadedPhotoData = (editMeal?.thumbnail && String(editMeal.thumbnail).startsWith("data:")) ? String(editMeal.thumbnail) : "";
    let uploadedPhotoModeration = editMeal?.photoModeration || null;
    let photoCheckBusy = false;

    function syncPhotoUi(customStatusText, customStatusTone){
      const urlVal = thumbnailInput ? thumbnailInput.value.trim() : "";
      const activeSrc = uploadedPhotoData || (isValidMealImage(urlVal) ? urlVal : "");
      if(photoPreview) photoPreview.hidden = !activeSrc;
      if(photoPreview && activeSrc) photoPreview.src = activeSrc;
      if(photoEmpty) photoEmpty.hidden = Boolean(activeSrc);
      if(photoDrop) photoDrop.classList.toggle("has-photo", Boolean(activeSrc));
      if(photoRemoveBtn) photoRemoveBtn.hidden = !activeSrc;

      if(photoBadge){
        if(photoCheckBusy){
          photoBadge.hidden = false;
          photoBadge.className = "am-photo-badge is-busy";
          photoBadge.textContent = "Checking…";
        } else if(uploadedPhotoData && uploadedPhotoModeration?.status === "approved"){
          photoBadge.hidden = false;
          photoBadge.className = "am-photo-badge is-ok";
          photoBadge.textContent = "✓ Safety checked";
        } else if(uploadedPhotoData && uploadedPhotoModeration?.status === "unverified"){
          photoBadge.hidden = false;
          photoBadge.className = "am-photo-badge is-warn";
          photoBadge.textContent = "Private only";
        } else if(customStatusTone === "err"){
          photoBadge.hidden = false;
          photoBadge.className = "am-photo-badge is-err";
          photoBadge.textContent = "Blocked";
        } else {
          photoBadge.hidden = true;
          photoBadge.textContent = "";
        }
      }
      if(photoStatus){
        photoStatus.className = "am-photo-status" + (customStatusTone ? ` is-${customStatusTone}` : "");
        if(customStatusText){
          photoStatus.textContent = customStatusText;
        } else if(uploadedPhotoData && uploadedPhotoModeration?.status === "approved"){
          const kb = window.RecipePhotoGuard?.formatBytes ? window.RecipePhotoGuard.formatBytes(window.RecipePhotoGuard.estimateDataUrlBytes(uploadedPhotoData)) : "";
          photoStatus.className = "am-photo-status is-ok";
          photoStatus.textContent = `Passed safety & food check${kb ? ` (${kb})` : ""}. Ready to save or share.`;
        } else if(uploadedPhotoData && uploadedPhotoModeration?.status === "unverified"){
          photoStatus.className = "am-photo-status is-warn";
          photoStatus.textContent = "Saved privately only — reconnect and re-upload to publish this photo to Community.";
        } else if(urlVal && isValidMealImage(urlVal)){
          photoStatus.className = "am-photo-status";
          photoStatus.textContent = "Using pasted image URL.";
        } else {
          photoStatus.className = "am-photo-status";
          photoStatus.textContent = "JPG, PNG or WebP. Private unless you share this recipe.";
        }
      }
      if(submitRecipeBtn) submitRecipeBtn.disabled = photoCheckBusy;
    }

    async function handleSelectedPhotoFile(file){
      if(!file || photoCheckBusy) return;
      if(!window.RecipePhotoGuard?.processAndCheckMealPhoto){
        syncPhotoUi("Photo uploader is still loading. Try again in a moment.", "err");
        return;
      }
      photoCheckBusy = true;
      syncPhotoUi("Optimising photo & running safety check…", "");
      try{
        const result = await window.RecipePhotoGuard.processAndCheckMealPhoto(file, msg => {
          if(photoStatus){
            photoStatus.className = "am-photo-status";
            photoStatus.textContent = msg;
          }
        });
        photoCheckBusy = false;
        if(!result.ok){
          syncPhotoUi(result.error || "That photo couldn't be used. Please choose another meal photo.", "err");
          toast(result.error || "Photo didn't pass the safety check.");
          return;
        }
        uploadedPhotoData = result.dataUrl;
        uploadedPhotoModeration = result.moderation;
        if(thumbnailInput) thumbnailInput.value = "";
        const tone = result.moderation.status === "approved" ? "ok" : "warn";
        syncPhotoUi(result.moderation.message, tone);
        toast(result.moderation.status === "approved" ? "Meal photo passed safety check!" : "Photo saved privately only.");
      }catch(err){
        photoCheckBusy = false;
        syncPhotoUi((err && err.message) || "Could not process that photo.", "err");
      }
    }

    if(photoChooseBtn && photoFileInput){
      photoChooseBtn.onclick = () => photoFileInput.click();
      photoFileInput.addEventListener("change", () => {
        const f = photoFileInput.files && photoFileInput.files[0];
        photoFileInput.value = "";
        if(f) handleSelectedPhotoFile(f);
      });
    }
    if(photoCamBtn && photoCamInput){
      photoCamBtn.onclick = () => photoCamInput.click();
      photoCamInput.addEventListener("change", () => {
        const f = photoCamInput.files && photoCamInput.files[0];
        photoCamInput.value = "";
        if(f) handleSelectedPhotoFile(f);
      });
    }
    if(photoDrop && photoFileInput){
      photoDrop.addEventListener("click", () => {
        if(!uploadedPhotoData && !(thumbnailInput?.value?.trim())) photoFileInput.click();
      });
      photoDrop.addEventListener("keydown", e => {
        if((e.key === "Enter" || e.key === " ") && !uploadedPhotoData){
          e.preventDefault();
          photoFileInput.click();
        }
      });
      photoDrop.addEventListener("dragover", e => { e.preventDefault(); photoDrop.classList.add("is-drag"); });
      photoDrop.addEventListener("dragleave", () => photoDrop.classList.remove("is-drag"));
      photoDrop.addEventListener("drop", e => {
        e.preventDefault();
        photoDrop.classList.remove("is-drag");
        const f = e.dataTransfer?.files && e.dataTransfer.files[0];
        if(f) handleSelectedPhotoFile(f);
      });
    }
    if(photoRemoveBtn){
      photoRemoveBtn.onclick = () => {
        uploadedPhotoData = "";
        uploadedPhotoModeration = null;
        if(thumbnailInput) thumbnailInput.value = "";
        syncPhotoUi();
      };
    }
    if(thumbnailInput){
      thumbnailInput.addEventListener("input", () => {
        if(thumbnailInput.value.trim()){
          uploadedPhotoData = "";
          uploadedPhotoModeration = null;
        }
        syncPhotoUi();
      });
    }
    syncPhotoUi();

    fetchBtn.onclick = async () => {
      let link = linkInput.value.trim();
      if (!link) {
        statusEl.textContent = "Please enter a recipe URL.";
        return;
      }
      if (!/^https?:\/\//i.test(link)) {
        link = "https://" + link;
        linkInput.value = link;
      }
      statusEl.textContent = "Fetching recipe details from link…";
      try {
        const rec = await importRecipe(link);
        if (rec.name) nameInput.value = rec.name;
        if (rec.cuisine) cuisineInput.value = rec.cuisine;
        if (rec.instructions) instructionsInput.value = rec.instructions;
        if (rec.thumbnail) {
          uploadedPhotoData = "";
          uploadedPhotoModeration = null;
          thumbnailInput.value = rec.thumbnail;
          syncPhotoUi();
        }
        if (Array.isArray(rec.ingredients) && rec.ingredients.length) {
          recipeIngredients = rec.ingredients.map(parseIngredientLine).filter(Boolean);
          renderIngredientsGallery();
        }
        statusEl.textContent = `✓ Auto-filled “${rec.name || "recipe"}” with ${recipeIngredients.length} ingredients! Customise below.`;
        if (typeof syncShareToggleUi === "function") syncShareToggleUi();
      } catch (err) {
        statusEl.textContent = "Could not auto-fill: " + (err.message || "network error");
      }
    };

    const existingRawEdit = editMeal && editMeal.id
      ? (store.customRecipes || []).find(r => r.id === editMeal.id || `custom-${r.id}` === editMeal.id)
      : null;
    if (linkInput) {
      linkInput.value = existingRawEdit?.sourceUrl || editMeal?.sourceUrl || "";
    }
    const existingShareStatus = existingRawEdit?.communityShare?.status || editMeal?.communityShare?.status || null;
    const isAlreadyShared = existingShareStatus === "pending" || existingShareStatus === "approved" || existingShareStatus === "hidden" || existingShareStatus === "rejected";
    const shareToggleBtn = dialog.querySelector("#crShareToggle");
    const shareInfoBtn = dialog.querySelector("#crShareInfoBtn");
    const shareNoteEl = dialog.querySelector("#crShareNote");
    let shareWithCommunity = !editMeal;

    function syncShareToggleUi() {
      if (!shareToggleBtn) return;
      const track = shareToggleBtn.querySelector(".am-cr-switch-track");
      const knob = shareToggleBtn.querySelector(".am-cr-switch-knob");
      const on = isAlreadyShared ? true : Boolean(shareWithCommunity);
      const hasSourceLink = Boolean(sanitizeRecipeSourceUrl(linkInput ? linkInput.value : ""));
      shareToggleBtn.setAttribute("aria-checked", on ? "true" : "false");
      shareToggleBtn.disabled = isAlreadyShared;
      shareToggleBtn.style.opacity = isAlreadyShared ? ".65" : "1";
      shareToggleBtn.style.cursor = isAlreadyShared ? "default" : "pointer";
      if (track) track.style.background = on ? "var(--primary-btn, var(--primary))" : "var(--line)";
      if (knob) knob.style.transform = on ? "translateX(20px)" : "translateX(0)";
      if (shareNoteEl) {
        if (isAlreadyShared) {
          const labels = { pending: "Published", approved: "Published", hidden: "Hidden by community votes", rejected: "Hidden by community votes" };
          shareNoteEl.textContent = `Community status: ${labels[existingShareStatus] || existingShareStatus}. Manage or withdraw from My Recipes.`;
        } else if (on && hasSourceLink) {
          shareNoteEl.textContent = "Only ingredients & the website link will be published — your saved method stays private.";
        } else if (on) {
          shareNoteEl.textContent = "Anonymised copy publishes immediately — self-moderated by community votes (requires instructions or a link).";
        } else {
          shareNoteEl.textContent = "Private only — stays in your account unless you share it later.";
        }
      }
    }
    syncShareToggleUi();
    if (linkInput) linkInput.addEventListener("input", syncShareToggleUi);
    if (shareToggleBtn) {
      shareToggleBtn.onclick = () => {
        if (isAlreadyShared) return;
        shareWithCommunity = !shareWithCommunity;
        syncShareToggleUi();
      };
    }
    if (shareInfoBtn) {
      shareInfoBtn.onclick = () => openCommunityRecipeShareInfoDialog();
    }

    dialog.querySelector("#crCloseTop").onclick = () => dialog.close();
    dialog.querySelector("#crCancel").onclick = () => dialog.close();

    dialog.querySelector("#customRecipeForm").onsubmit = e => {
      e.preventDefault();
      if(!canSaveAndShare()){
        requireSignInForFeature("Sign in to save custom recipes","Creating and saving custom recipes is turned off when you’re not signed in.");
        return;
      }
      if(photoCheckBusy){
        toast("Please wait for the meal photo safety check to finish.");
        return;
      }
      const name = nameInput.value.trim();
      const cuisine = cuisineInput.value.trim();
      const instructions = instructionsInput.value.trim();
      const urlThumb = thumbnailInput ? thumbnailInput.value.trim() : "";
      const thumbnail = uploadedPhotoData || (isValidMealImage(urlThumb) ? urlThumb : "");
      const photoModeration = uploadedPhotoData ? uploadedPhotoModeration : null;
      const sourceUrl = sanitizeRecipeSourceUrl(linkInput ? linkInput.value : "");
      const included = recipeIngredients.filter(i => i.include);

      if(!name) {
        toast("Please enter a recipe name.");
        return;
      }
      if(!included.length) {
        toast("Please select or add at least one ingredient for your recipe.");
        return;
      }

      const ingredients = included.map(i => {
        if (i.display) return i.display;
        const u = i.unit && i.unit !== "each" ? `${i.unit} ` : "";
        return `${i.qty ? i.qty + " " : ""}${u}${i.name}`.trim();
      });

      store.customRecipes = store.customRecipes || [];
      let savedRec = null;
      if (editMeal && editMeal.id) {
        const matchIdx = store.customRecipes.findIndex(r => r.id === editMeal.id || `custom-${r.id}` === editMeal.id);
        if (matchIdx !== -1) {
          savedRec = { ...store.customRecipes[matchIdx], name, cuisine, ingredients, instructions, thumbnail, sourceUrl };
          if (photoModeration) savedRec.photoModeration = photoModeration;
          else delete savedRec.photoModeration;
          store.customRecipes[matchIdx] = savedRec;
        } else {
          savedRec = { id: `cr-${Date.now()}`, name, cuisine, ingredients, instructions, thumbnail, sourceUrl };
          if (photoModeration) savedRec.photoModeration = photoModeration;
          store.customRecipes.push(savedRec);
        }
      } else {
        savedRec = { id: `cr-${Date.now()}`, name, cuisine, ingredients, instructions, thumbnail, sourceUrl };
        if (photoModeration) savedRec.photoModeration = photoModeration;
        store.customRecipes.push(savedRec);
      }

      saveStore();
      dialog.close();
      searchMeals();
      mealStatus.textContent = `Saved custom recipe “${name}”!`;
      const targetMyTab = sourceUrl ? "web" : "custom";
      activeMyRecipesTab = targetMyTab;
      try{sessionStorage.setItem("aislemate-active-myrecipes-tab-v1", targetMyTab);}catch{}
      renderMyRecipesTab();
      if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();

      if (shareWithCommunity && !isAlreadyShared) {
        if (!instructions && !sourceUrl) {
          toast(`Saved “${name}”. Add cooking instructions or a source link (Edit) to share with the community.`);
          return;
        }
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          toast(`Saved “${name}”. Reconnect to share with the community from My Recipes.`);
          return;
        }
        if (window.AisleHouseholdSync && typeof window.AisleHouseholdSync.shareCommunityRecipe === "function") {
          toast(sourceUrl
            ? `Saved “${name}” — publishing ingredients & link to community…`
            : `Saved “${name}” — publishing to community…`);
          window.AisleHouseholdSync.shareCommunityRecipe(savedRec.id, savedRec).then(result => {
            if (!result || !result.submissionId) return;
            savedRec.communityShare = {
              submissionId: result.submissionId,
              status: result.status || "approved",
              consentVersion: "community-share-v1",
              sharedAt: Date.now(),
            };
            saveStore();
            refreshCommunityRecipes().then(() => {
              searchMeals().catch(() => {});
              if(typeof window.renderCommunityTab==="function")window.renderCommunityTab();
            }).catch(() => {});
            renderMyRecipesTab();
            toast(result.photoSkippedUnverified
              ? `Saved “${name}” & published (photo kept private until checked online).`
              : `Saved “${name}” & published to community`);
          }).catch(err => {
            const rawMsg = err && err.message ? String(err.message) : "";
            const msg = rawMsg && rawMsg.toLowerCase() !== "internal"
              ? rawMsg
              : "Could not publish to the community right now.";
            toast(`Saved “${name}”. ${msg}`);
          });
          return;
        }
      }

      toast(`Saved custom recipe “${name}”!`);
    };

    dialog.showModal();
    if (opts && opts.focusLink && linkInput) {
      setTimeout(() => { try { linkInput.focus(); } catch {} }, 60);
    }
  }

  const customRecipeBtn = document.createElement("button");
  customRecipeBtn.type = "button";
  customRecipeBtn.className = "list-btn";
  customRecipeBtn.style.cssText = "min-height:48px;padding:.4rem .95rem;font-size:.84rem";
  customRecipeBtn.textContent = canSaveAndShare() ? "+ Add recipe" : "🔒 Add recipe (Sign in)";
  customRecipeBtn.onclick = () => {
    if (!canSaveAndShare()) {
      requireSignInForFeature("Sign in to save custom recipes", "Creating and saving custom recipes requires Google Sign-In.");
      return;
    }
    openCustomRecipeDialog();
  };

  let activeRecipeSubtab = "browse";
  function syncPlannerSubtabBadge(){
    const plannerSubBtn = subtabsBar.querySelector('[data-sub="planner"]');
    if(!plannerSubBtn) return;
    const cur = activeList();
    syncListMealsWithSections(cur);
    const n = Array.isArray(cur?.meals) ? cur.meals.length : 0;
    plannerSubBtn.textContent = n > 0 ? `🗓️ Dinner Planner (${n})` : "🗓️ Dinner Planner";
  }
  window._amSyncPlannerBadge = syncPlannerSubtabBadge;
  window._amRefreshPlannerSubtabIfActive = () => {
    if(activeRecipeSubtab === "planner") renderPlannerSubtab();
  };
  syncPlannerSubtabBadge();
  function renderPlannerSubtab(){
    const host = $("#amPlannerHost");
    const planBtn = $("#planWeek");
    if(host && planBtn && !host.contains(planBtn)) host.replaceChildren(planBtn);
    const summary = $("#amPlannerActiveSummary");
    if(!summary) return;
    const list = activeList();
    const synced = syncListMealsWithSections(list);
    syncPlannerSubtabBadge();
    const meals = Array.isArray(list?.meals) ? list.meals : [];
    const dayOrder = { "Any day": 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
    const orderedMeals = meals
      .map((m, idx) => ({ meal: m, idx, order: dayOrder[m.day || "Any day"] ?? 0 }))
      .sort((a, b) => a.order - b.order || a.idx - b.idx)
      .map((entry) => entry.meal);

    const section = document.createElement("div");
    if(!orderedMeals.length){
      const listLabel = list && !list._isPlaceholder && list.name ? `“${list.name}”` : "this list";
      section.innerHTML = `
        <div style="padding:1.5rem;border:1px dashed var(--line);border-radius:16px;background:var(--paper);text-align:center;margin-top:.75rem">
          <div style="font-size:2.2rem;margin-bottom:.35rem">🗓️</div>
          <p style="margin:0 0 .3rem;font-weight:750;color:var(--ink);font-size:1rem">No dinners on ${listLabel} yet</p>
          <p class="catalog-note" style="margin:0 0 .9rem">Only dinners with ingredients on your current shopping list appear here. Tap "Plan 5 dinners for me" or add one from Browse.</p>
          <button type="button" class="list-btn primary" id="amPlannerBrowseCta" style="min-height:48px;padding:.5rem 1.15rem;border-radius:12px;font-weight:750">Browse recipes</button>
        </div>
      `;
      section.querySelector("#amPlannerBrowseCta").onclick = () => {
        if(typeof window._amSwitchRecipeSubtab === "function") window._amSwitchRecipeSubtab("browse");
      };
    } else {
      const headerRow = document.createElement("div");
      headerRow.style.cssText = "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.5rem;margin:.85rem 0 .65rem";
      const h4 = document.createElement("h4");
      h4.style.cssText = "margin:0;font-size:1rem;font-weight:750";
      h4.textContent = `🗓️ Your week (${orderedMeals.length} dinner${orderedMeals.length === 1 ? "" : "s"})`;
      const note = document.createElement("span");
      note.className = "catalog-note";
      note.style.margin = "0";
      note.textContent = list?.name ? `On “${list.name}”` : "On current list";
      headerRow.append(h4, note);

      const grid = document.createElement("div");
      grid.style.cssText = "display:grid;gap:.65rem;margin-bottom:1rem";

      orderedMeals.forEach((m) => {
        const card = document.createElement("article");
        card.className = "am-dinner-card am-planner-meal-card";
        card.style.margin = "0";

        const media = document.createElement("div");
        media.className = "am-dinner-media";
        const isCommMeal = m.source === "user-community" || String(m.recipeId || m.id || "").startsWith("community-");
        const imgUrl = (!isCommMeal && typeof HOUSE_MEAL_PHOTOS !== "undefined" && HOUSE_MEAL_PHOTOS[m.name]) || m.thumbnail;
        if(isValidMealImage(imgUrl)){
          const img = document.createElement("img");
          img.src = imgUrl;
          img.alt = m.name;
          img.loading = "lazy";
          img.referrerPolicy = "no-referrer";
          img.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:12px;";
          img.onerror = () => {
            const ph = document.createElement("span");
            ph.className = "placeholder";
            ph.textContent = "🍽️";
            media.replaceChildren(ph);
          };
          media.append(img);
        } else {
          const ph = document.createElement("span");
          ph.className = "placeholder";
          ph.textContent = "🍽️";
          media.append(ph);
        }

        const info = document.createElement("div");
        info.className = "am-dinner-info";
        const titleRow = document.createElement("div");
        titleRow.style.cssText = "display:flex;align-items:center;gap:.35rem;flex-wrap:wrap";
        const title = document.createElement("span");
        title.className = "am-dinner-title";
        title.textContent = m.name;
        const dietary = store.dietaryRequirements.length ? evaluateMealDietary(m) : null;
        const warnText = dietary && !dietary.allowed ? " ⚠️" : "";
        if(warnText){
          const warn = document.createElement("span");
          warn.title = formatDietaryWarning(dietary);
          warn.textContent = "⚠️";
          titleRow.append(title, warn);
        } else {
          titleRow.append(title);
        }
        if(typeof isMealIncomplete==="function"&&isMealIncomplete(m)){
          const sideBadge = document.createElement("span");
          sideBadge.className = "am-dinner-side-badge";
          sideBadge.textContent = "⚠️ Needs accompaniments";
          titleRow.append(sideBadge);
        }

        const stat = synced?.statsById?.get(String(m.id));
        const meta = document.createElement("div");
        meta.className = "am-dinner-meta";
        let listStatusText = `${m.ingredientCount || m.ingredients?.length || 0} ingredients`;
        if(stat && stat.total > 0){
          if(stat.remaining === 0){
            listStatusText = `${stat.total} in trolley`;
          } else if(stat.ticked > 0){
            listStatusText = `${stat.remaining} of ${stat.total} left on list`;
          } else {
            listStatusText = `${stat.total} ingredient${stat.total === 1 ? "" : "s"} on list`;
          }
        }
        meta.textContent = `${m.cuisine || "Global"} · ${listStatusText}`;

        const select = document.createElement("select");
        select.className = "am-planner-day-select";
        select.setAttribute("aria-label", `Day for ${m.name}`);
        ["Any day", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach(d => {
          select.add(new Option(d, d));
        });
        select.value = m.day || "Any day";
        select.onchange = () => {
          m.day = select.value;
          saveStore();
          renderPlannerSubtab();
        };
        let dateNote=null;
        if(m.date){
          dateNote=document.createElement("span");
          dateNote.className="am-dinner-meta";
          const d=new Date(`${m.date}T12:00:00`);
          const dayShort=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()]||m.day||"";
          const mon=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()]||"";
          dateNote.textContent=`${dayShort} ${d.getDate()} ${mon}`;
        }

        const viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "list-btn";
        const isBoughtReady = Boolean(window._amIsBoughtCookMeal?.(m));
        const ready = Boolean(((stat && stat.total > 0 && stat.remaining === 0) || isBoughtReady) && !mealIsCooked(m, list));
        viewBtn.textContent = ready ? "Cook" : "View";
        viewBtn.setAttribute("aria-label", ready ? `Cook ${m.name}` : `View ${m.name}`);
        viewBtn.addEventListener("click", () => {
          const isComm = m.source === "user-community" || String(m.recipeId || "").startsWith("community-");
          const pool = [
            ...(typeof communityRecipes !== "undefined" ? communityRecipes : []),
            ...(typeof HOUSE_MEALS !== "undefined" ? HOUSE_MEALS : []),
          ];
          const matched = pool.find(x => x.id === m.recipeId || (!isComm && x.name === m.name));
          openRecipe(matched || { ...m, id: m.recipeId }, ready ? { cook: true } : {});
        });

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "list-btn danger";
        removeBtn.setAttribute("aria-label", `Remove ${m.name} from list`);
        removeBtn.title = `Remove ${m.name}`;
        removeBtn.textContent = "Remove";
        removeBtn.addEventListener("click", () => {
          removeMealFromList(m.id);
          renderPlannerSubtab();
        });

        const controls = document.createElement("div");
        controls.className = "am-planner-card-controls";
        if(dateNote)controls.append(dateNote);
        controls.append(select, viewBtn, removeBtn);

        info.append(titleRow, meta, controls);
        card.append(media, info);
        grid.append(card);
      });

      const footerRow = document.createElement("div");
      footerRow.style.cssText = "display:flex;gap:.5rem;flex-wrap:wrap;justify-content:space-between;margin-top:.75rem";
      
      const listCta = document.createElement("button");
      listCta.type = "button";
      listCta.className = "list-btn primary";
      listCta.style.cssText = "min-height:48px;padding:.5rem 1rem;border-radius:12px;font-weight:750";
      listCta.textContent = "🛒 View ingredients on Shopping List";
      listCta.onclick = () => {
        if(typeof showView === "function") showView("list");
      };

      const clearCta = document.createElement("button");
      clearCta.type = "button";
      clearCta.className = "list-btn danger";
      clearCta.style.cssText = "min-height:48px;padding:.5rem 1rem;border-radius:12px";
      clearCta.textContent = "Clear week";
      const clearAllPlanned = () => {
        const curList = activeList();
        const before = JSON.stringify(curList);
        const mealIds = (curList.meals || []).map((x) => x.id);
        curList.meals = [];
        for(const mid of mealIds){
          for(const section of curList.sections){
            const prev = section.items;
            section.items = ShoppingCore.removeMealSources(prev, mid);
            for(const item of prev){
              if(!section.items.some((rem) => rem.name === item.name)){
                doneSet().delete(itemKey(section.id, item.name));
              }
            }
          }
        }
        persistDone();
        updateHeader();
        renderFullList();
        renderPlannerSubtab();
        toast("Cleared planned dinners", () => {
          Object.assign(curList, JSON.parse(before));
          curList._done = null;
          persistDone();
          updateHeader();
          renderFullList();
          renderPlannerSubtab();
        });
      };
      clearCta.onclick = () => {
        if(typeof window._amConfirm === "function"){
          window._amConfirm("Clear week", "Remove all planned dinners and their unshared ingredients from this list?", "Clear all", clearAllPlanned, true);
        } else {
          clearAllPlanned();
        }
      };

      footerRow.append(listCta, clearCta);
      section.append(headerRow, grid, footerRow);
    }
    summary.replaceChildren(section);
  }

  let activeMyRecipesTab = "saved";
  try{
    const savedMyTab = sessionStorage.getItem("aislemate-active-myrecipes-tab-v1");
    if(savedMyTab === "saved" || savedMyTab === "custom" || savedMyTab === "web") activeMyRecipesTab = savedMyTab;
  }catch{}

  function getRecipeSourceHost(rawUrl){
    const safe = sanitizeRecipeSourceUrl(rawUrl);
    if(!safe) return "";
    try{ return new URL(safe).hostname.replace(/^www\./i, ""); }catch{ return ""; }
  }

  function renderMyRecipesTab(){
    const container = $("#amMyRecipesContainer");
    if(!container) return;
    const bookmarks = store.bookmarkedRecipes || [];
    const customs = store.customRecipes || [];
    const allCustomMeals = customRecipeMeals("");
    const webMeals = allCustomMeals.filter(m => {
      const raw = customs.find(r => `custom-${r.id}` === m.id || r.id === m.id);
      return Boolean(sanitizeRecipeSourceUrl((raw && raw.sourceUrl) || m.sourceUrl));
    });
    const ownMeals = allCustomMeals.filter(m => {
      const raw = customs.find(r => `custom-${r.id}` === m.id || r.id === m.id);
      return !sanitizeRecipeSourceUrl((raw && raw.sourceUrl) || m.sourceUrl);
    });
    const coveredIds = new Set((typeof HOUSE_MEALS !== "undefined" ? HOUSE_MEALS : []).map(m => m.catalogRecipeId).filter(Boolean));
    const catalogMeals = (Array.isArray(window.RECIPE_CATALOG?.recipes) ? window.RECIPE_CATALOG.recipes : []).filter(m => m && !coveredIds.has(m.id));
    const allMeals = [
      ...(typeof HOUSE_MEALS !== "undefined" ? HOUSE_MEALS : []),
      ...communityRecipes,
      ...catalogMeals,
      ...allCustomMeals
    ];
    const saved = allMeals.filter(m => isRecipeBookmarked(m));

    const signedIn = canSaveAndShare();
    const section = document.createElement("div");
    const isSavedActive = activeMyRecipesTab === "saved";
    const isWebActive = activeMyRecipesTab === "web";
    const isCustomActive = activeMyRecipesTab === "custom";
    section.innerHTML = `
      ${signedIn ? `
        <div class="am-my-subtabs" role="tablist" aria-label="My Recipes sections">
          <button type="button" role="tab" class="am-my-subtab-btn${isSavedActive ? " active" : ""}" data-mytab="saved" aria-selected="${isSavedActive}"><span class="am-my-subtab-ico" aria-hidden="true">★</span><span>Saved (${saved.length})</span></button>
          <button type="button" role="tab" class="am-my-subtab-btn${isCustomActive ? " active" : ""}" data-mytab="custom" aria-selected="${isCustomActive}"><span class="am-my-subtab-ico" aria-hidden="true">🍳</span><span>Created By Me (${ownMeals.length})</span></button>
          <button type="button" role="tab" class="am-my-subtab-btn${isWebActive ? " active" : ""}" data-mytab="web" aria-selected="${isWebActive}"><span class="am-my-subtab-ico" aria-hidden="true">🌐</span><span>Saved from Web (${webMeals.length})</span></button>
        </div>

        <div id="amMySavedPane" ${!isSavedActive ? "hidden" : ""}>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:.65rem;margin-bottom:.65rem">
            <h4 style="margin:0;font-size:1rem;font-weight:750">Saved Recipes (${saved.length})</h4>
            <span class="catalog-note" style="margin:0">${bookmarks.length} bookmarked</span>
          </div>
          <div id="savedRecipesGrid" style="display:grid;gap:.65rem;margin-bottom:.5rem"></div>
        </div>

        <div id="amMyCustomPane" ${!isCustomActive ? "hidden" : ""}>
          <div class="am-my-pane-head">
            <h4>Created By Me (${ownMeals.length})</h4>
            <span id="amMyCustomBtnSlot"></span>
          </div>
          <div id="customRecipesGrid" style="display:grid;gap:.65rem;margin-bottom:.35rem;min-width:0"></div>
        </div>

        <div id="amMyWebPane" ${!isWebActive ? "hidden" : ""}>
          <div class="am-my-pane-head">
            <h4>Saved from Web (${webMeals.length})</h4>
            <button type="button" class="list-btn" id="amMyWebImportBtn">+ Import</button>
          </div>
          <p class="catalog-note" style="margin:0 0 .6rem;font-size:.78rem;line-height:1.35">Methods stay private to you. Sharing publishes only ingredients &amp; the source link.</p>
          <div id="webImportedRecipesGrid" style="display:grid;gap:.65rem;margin-bottom:.35rem;min-width:0"></div>
        </div>
      ` : `
        <div class="am-guest-lock-card" style="margin-bottom:1rem">
          <strong>Saving recipes is turned off</strong>
          <p>Sign in with Google to bookmark saved recipes, import web recipes, or create your own custom recipes.</p>
          <button type="button" class="add-btn primary" id="amMyRecipesSignInBtn" style="min-height:48px;justify-self:start">Sign in with Google</button>
        </div>
      `}

      <details class="am-web-details">
        <summary>
          <span>🌐 Search recipe websites</span>
          <span class="catalog-note" style="margin:0">Open ▾</span>
        </summary>
        <div style="margin-top:.7rem">
          <p class="catalog-note" style="margin:0 0 .65rem">Find original recipes and video guides from leading cooking sites.</p>
          <div style="display:flex;gap:.5rem;margin-bottom:.75rem">
            <input type="search" id="webRecipeQuery" placeholder="Search recipe, e.g. Sunday roast" style="flex:1;min-width:0;min-height:48px;padding:.55rem .85rem;border:1px solid var(--line);border-radius:12px;font-size:.92rem">
            <button type="button" class="add-btn" id="btnWebRecipeSearch" style="min-height:48px;padding:.45rem 1rem;font-size:.86rem">Search</button>
          </div>
          <div id="webSearchLinkButtons" style="display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:.9rem"></div>
          <div style="font-size:.78rem;font-weight:700;color:var(--muted);margin-bottom:.45rem">Popular oven dish ideas:</div>
          <div id="popularWebChips" style="display:flex;flex-wrap:wrap;gap:.45rem"></div>
        </div>
      </details>
    `;

    section.querySelectorAll(".am-my-subtab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.mytab === "custom" ? "custom" : btn.dataset.mytab === "web" ? "web" : "saved";
        activeMyRecipesTab = next;
        try{sessionStorage.setItem("aislemate-active-myrecipes-tab-v1", next);}catch{}
        section.querySelectorAll(".am-my-subtab-btn").forEach(b => {
          const on = b.dataset.mytab === next;
          b.classList.toggle("active", on);
          b.setAttribute("aria-selected", String(on));
        });
        const sp = section.querySelector("#amMySavedPane");
        const cp = section.querySelector("#amMyCustomPane");
        const wp = section.querySelector("#amMyWebPane");
        if(sp) sp.hidden = (next !== "saved");
        if(cp) cp.hidden = (next !== "custom");
        if(wp) wp.hidden = (next !== "web");
      });
    });

    const savedGrid = section.querySelector("#savedRecipesGrid");
    if(savedGrid && !saved.length){
      const emptyBox = document.createElement("div");
      emptyBox.style.cssText = "padding:1.15rem;border:1px dashed var(--line);border-radius:14px;background:var(--paper);text-align:center;";
      const p1 = document.createElement("p");
      p1.style.cssText = "margin:0 0 .4rem;font-weight:700;color:var(--ink)";
      p1.textContent = "No saved recipes yet";
      const p2 = document.createElement("p");
      p2.className = "catalog-note";
      p2.style.cssText = "margin:0 0 .65rem";
      p2.textContent = "Tap the star button (☆) on any recipe in Browse to save it here for later.";
      const quickRow = document.createElement("div");
      quickRow.style.cssText = "display:flex;justify-content:center;gap:.4rem;flex-wrap:wrap;";
      ["Shepherd's pie", "Carbonara", "Macaroni cheese"].forEach((sampleName) => {
        const qb = document.createElement("button");
        qb.type = "button";
        qb.className = "list-btn";
        qb.textContent = `+ ${sampleName}`;
        qb.addEventListener("click", () => {
          const match = (typeof HOUSE_MEALS !== "undefined" ? HOUSE_MEALS : []).find(x => x.name === sampleName);
          toggleRecipeBookmark(match || { name: sampleName });
          renderMyRecipesTab();
        });
        quickRow.append(qb);
      });
      emptyBox.append(p1, p2, quickRow);
      savedGrid.replaceChildren(emptyBox);
    } else if(savedGrid) {
      saved.forEach(m => {
        const card = document.createElement("article");
        card.className = "am-dinner-card";
        card.style.margin = "0";
        const media = document.createElement("div");
        media.className = "am-dinner-media";
        const isCommSaved = m.source === "user-community" || String(m.id || "").startsWith("community-");
        const imgUrl = (!isCommSaved && typeof HOUSE_MEAL_PHOTOS !== "undefined" && HOUSE_MEAL_PHOTOS[m.name]) || m.thumbnail;
        if(isValidMealImage(imgUrl)){
          const img = document.createElement("img");
          img.src = imgUrl;
          img.alt = m.name;
          img.loading = "lazy";
          img.referrerPolicy = "no-referrer";
          img.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:12px;";
          img.onerror = () => {
            const ph = document.createElement("span");
            ph.className = "placeholder";
            ph.textContent = "🍽️";
            media.replaceChildren(ph);
          };
          media.append(img);
        } else {
          const ph = document.createElement("span");
          ph.className = "placeholder";
          ph.textContent = "🍽️";
          media.append(ph);
        }
        const info = document.createElement("div");
        info.className = "am-dinner-info";
        const titleRow = document.createElement("div");
        titleRow.style.cssText = "display:flex;align-items:center;gap:.35rem;flex-wrap:wrap";
        const title = document.createElement("span");
        title.className = "am-dinner-title";
        title.textContent = m.name;
        const flag = document.createElement("span");
        flag.className = "am-recipe-saved-flag";
        flag.textContent = "★ Saved";
        titleRow.append(title, flag);
        const meta = document.createElement("div");
        meta.className = "am-dinner-meta";
        meta.textContent = `${m.cuisine || "Global"} · ${m.ingredients?.length || 0} ingredients`;
        info.append(titleRow, meta);

        const actions = document.createElement("div");
        actions.className = "am-dinner-actions";
        const viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "list-btn";
        viewBtn.textContent = "View";
        viewBtn.addEventListener("click", () => openRecipe(m));
        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "list-btn danger";
        removeBtn.title = "Remove bookmark";
        removeBtn.textContent = "Remove";
        removeBtn.addEventListener("click", () => {
          toggleRecipeBookmark(m);
          renderMyRecipesTab();
        });
        actions.append(viewBtn, removeBtn);

        card.append(media, info, actions);
        savedGrid.append(card);
      });
    }

    function openDeleteRecipeDialog(m, raw, isSharedNow, onConfirm){
      window._amPreloadDeleteInterstitial?.();
      let dlg = document.getElementById("amDeleteRecipeDialog");
      if(!dlg){
        dlg = document.createElement("dialog");
        dlg.id = "amDeleteRecipeDialog";
        dlg.className = "am-dialog";
        document.body.append(dlg);
      }
      dlg.style.cssText = "position:fixed;inset:auto 0 0 0;width:100%;max-width:28rem;margin:0 auto;padding:0;border-radius:22px 22px 0 0;border:1px solid var(--line);border-bottom:none;background:var(--card);color:var(--ink);box-shadow:0 -10px 40px rgba(0,0,0,.35);z-index:95;";
      const wrap = document.createElement("div");
      wrap.style.cssText = "padding:1rem 1.1rem calc(1.1rem + env(safe-area-inset-bottom));display:grid;gap:.65rem;";
      const h = document.createElement("h3");
      h.style.cssText = "margin:0;font-size:1.06rem;font-weight:800;";
      h.textContent = isSharedNow ? "Withdraw & delete recipe?" : "Delete recipe?";
      const p = document.createElement("p");
      p.style.cssText = "margin:0;font-size:.88rem;line-height:1.4;color:var(--muted);";
      p.textContent = isSharedNow
        ? `“${m.name}” is shared in Community. Deleting it will withdraw it from the community feed first and remove your saved copy.`
        : `Remove “${m.name}” from your recipes? This can’t be undone.`;
      const errEl = document.createElement("p");
      errEl.hidden = true;
      errEl.style.cssText = "margin:0;padding:.55rem .7rem;border-radius:10px;border:1px solid color-mix(in srgb,var(--danger,#c62828) 45%,transparent);background:color-mix(in srgb,var(--danger,#c62828) 12%,transparent);color:var(--ink);font-size:.82rem;line-height:1.35;";
      const row = document.createElement("div");
      row.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:.55rem;margin-top:.2rem;";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "list-btn";
      cancelBtn.style.cssText = "min-height:46px;border-radius:12px;";
      cancelBtn.textContent = "Cancel";
      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.className = "list-btn danger";
      confirmBtn.style.cssText = "min-height:46px;border-radius:12px;font-weight:800;";
      confirmBtn.textContent = isSharedNow ? "Withdraw & delete" : "Delete";
      const close = () => { if(dlg.open) dlg.close(); };
      cancelBtn.onclick = close;
      dlg.oncancel = e => { e.preventDefault(); close(); };
      dlg.onclick = e => { if(e.target === dlg) close(); };
      confirmBtn.onclick = async () => {
        errEl.hidden = true;
        errEl.textContent = "";
        confirmBtn.disabled = true;
        confirmBtn.textContent = isSharedNow ? "Removing…" : "Deleting…";
        try {
          await onConfirm();
          close();
          setTimeout(() => window._amTriggerDeleteInterstitial?.("recipe"), 250);
        } catch(err) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = isSharedNow ? "Withdraw & delete" : "Delete";
          errEl.textContent = (err && err.message) ? err.message : "Could not delete this recipe right now.";
          errEl.hidden = false;
        }
      };
      row.append(cancelBtn, confirmBtn);
      wrap.append(h, p, errEl, row);
      dlg.replaceChildren(wrap);
      dlg.showModal();
    }

    const cardShareControls = new Map();
    function renderPrivateRecipeCard(m, targetGrid){
      const raw = customs.find(r => `custom-${r.id}` === m.id || r.id === m.id);
      if (!raw) return;
      const card = document.createElement("article");
      card.className = "am-my-card";
      const head = document.createElement("div");
      head.className = "am-my-card-head";
      const info = document.createElement("div");
      info.style.cssText = "min-width:0;flex:1 1 auto";
      const title = document.createElement("button");
      title.type = "button";
      title.className = "am-my-card-title";
      title.textContent = m.name;
      title.addEventListener("click", () => openRecipe(m));
      const meta = document.createElement("div");
      meta.className = "am-my-card-meta";
      const sourceHost = getRecipeSourceHost(raw.sourceUrl || m.sourceUrl);
      meta.textContent = sourceHost
        ? `${sourceHost} · ${m.ingredients?.length || 0} ingredients`
        : `${m.cuisine || "Custom"} · ${m.ingredients?.length || 0} ingredients`;
      const status = document.createElement("div");
      status.className = "am-my-card-status";
      const statusDot = document.createElement("span");
      statusDot.className = "am-my-card-status-dot";
      statusDot.setAttribute("aria-hidden", "true");
      const statusText = document.createElement("span");
      status.append(statusDot, statusText);
      const statusLabels={pending:"Published",approved:"Published",hidden:"Hidden by votes",rejected:"Hidden by votes",withdrawn:"Withdrawn"};
      const applyShareStatus = (st) => {
        if(!st || st === "withdrawn"){
          if(st === "withdrawn"){
            status.hidden = false;
            status.className = "am-my-card-status is-muted";
            statusText.textContent = "Withdrawn from Community";
          } else {
            status.hidden = true;
            statusText.textContent = "";
          }
          return;
        }
        status.hidden = false;
        status.className = (st === "hidden" || st === "rejected")
          ? "am-my-card-status is-warn"
          : "am-my-card-status";
        statusText.textContent = st === "pending" || st === "approved"
          ? "Published to Community"
          : (statusLabels[st] || st);
      };
      const rawShareStatus = raw && raw.communityShare ? raw.communityShare.status : null;
      const hasActiveOrDecided = rawShareStatus === "pending" || rawShareStatus === "approved" || rawShareStatus === "hidden" || rawShareStatus === "rejected";
      applyShareStatus(rawShareStatus);
      const myThumb = raw.thumbnail || m.thumbnail;
      if(isValidMealImage(myThumb)){
        const thumbImg = document.createElement("img");
        thumbImg.className = "am-my-card-thumb";
        thumbImg.src = myThumb;
        thumbImg.alt = m.name;
        thumbImg.loading = "lazy";
        thumbImg.referrerPolicy = "no-referrer";
        thumbImg.onerror = () => thumbImg.remove();
        head.append(thumbImg);
      }
      info.append(title, meta, status);
      if(raw.thumbnail && String(raw.thumbnail).startsWith("data:") && raw.photoModeration?.status === "unverified"){
        const pvNote = document.createElement("div");
        pvNote.className = "am-my-card-status is-warn";
        pvNote.textContent = "Photo unverified · private only";
        info.append(pvNote);
      }
      head.append(info);

      const primaryRow = document.createElement("div");
      primaryRow.className = "am-my-card-primary";
      const viewBtn = document.createElement("button");
      viewBtn.type = "button";
      viewBtn.className = "list-btn";
      viewBtn.textContent = "View";
      viewBtn.addEventListener("click", () => openRecipe(m));
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "list-btn";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => {
        const currentRaw = (store.customRecipes || []).find(r => `custom-${r.id}` === m.id || r.id === m.id);
        openCustomRecipeDialog(currentRaw || m);
      });
      primaryRow.append(viewBtn, editBtn);

      const utilityRow = document.createElement("div");
      utilityRow.className = "am-my-card-utility";
      const leftSlot = document.createElement("div");
      leftSlot.style.cssText = "display:flex;align-items:center;min-width:0";
      const shareBtn = document.createElement("button");
      shareBtn.type = "button";
      shareBtn.className = "am-my-link-btn is-share";
      shareBtn.textContent = sourceHost ? "↗ Share link to community" : "↗ Share to community";
      shareBtn.hidden = hasActiveOrDecided;
      shareBtn.addEventListener("click", () => openCommunityRecipeShareDialog(raw, renderMyRecipesTab));

      const withdrawBtn = document.createElement("button");
      withdrawBtn.type = "button";
      withdrawBtn.className = "am-my-link-btn";
      withdrawBtn.textContent = "Withdraw share";
      withdrawBtn.hidden = !hasActiveOrDecided;
      withdrawBtn.addEventListener("click", () => withdrawCommunityRecipeAction(raw, renderMyRecipesTab));
      leftSlot.append(shareBtn, withdrawBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "am-my-link-btn is-danger";
      delBtn.textContent = "Delete";
      delBtn.title = `Delete ${m.name}`;
      delBtn.addEventListener("click", async () => {
        const signedInNow = Boolean(window.AisleHouseholdSync?.isSignedIn?.());
        if(signedInNow && typeof navigator !== "undefined" && navigator.onLine === false) {
          toast("You are offline. Reconnect to delete synced recipes.");
          return;
        }
        delBtn.disabled = true;
        let isSharedNow = raw.communityShare && raw.communityShare.status && raw.communityShare.status !== "withdrawn";
        let remoteCheckFailed = false;
        try {
          if(signedInNow && window.AisleHouseholdSync?.getCommunityRecipeShareStatus){
            const remote = await window.AisleHouseholdSync.getCommunityRecipeShareStatus(raw.id);
            isSharedNow = Boolean(remote && remote.status && remote.status !== "withdrawn");
            if(remote && remote.submissionId && isSharedNow){
              raw.communityShare = { ...(raw.communityShare || {}), submissionId: remote.submissionId, status: remote.status };
            }
          }
        } catch(error) {
          remoteCheckFailed = true;
          console.warn("Community share check failed before delete", error);
        } finally {
          delBtn.disabled = false;
        }
        if(remoteCheckFailed && isSharedNow){
          toast("Could not check the community share. Reconnect and try deleting again.");
          return;
        }
        openDeleteRecipeDialog(m, raw, Boolean(isSharedNow), async () => {
          if(isSharedNow && window.AisleHouseholdSync?.withdrawCommunityRecipe){
            const prevSid = raw.communityShare?.submissionId;
            await window.AisleHouseholdSync.withdrawCommunityRecipe(raw.id);
            communityRefreshSequence++;
            communityRefreshPromise = null;
            communityRecipes = prevSid
              ? communityRecipes.filter(c => c.submissionId !== prevSid && c.id !== `community-${prevSid}`)
              : communityRecipes;
          }
          store.customRecipes = (store.customRecipes || []).filter(r => `custom-${r.id}` !== m.id && r.id !== m.id);
          saveStore();
          renderMyRecipesTab();
          if(typeof window.renderCommunityTab === "function") window.renderCommunityTab();
          searchMeals();
          toast(isSharedNow ? `Withdrew & deleted “${m.name}”` : `Deleted “${m.name}”`);
        });
      });

      utilityRow.append(leftSlot, delBtn);
      card.append(head, primaryRow, utilityRow);
      targetGrid.append(card);
      if(raw && raw.id) {
        cardShareControls.set(String(raw.id), { raw, applyShareStatus, shareBtn, withdrawBtn });
      }
    }

    const customGrid = section.querySelector("#customRecipesGrid");
    if(customGrid && !ownMeals.length){
      const p = document.createElement("p");
      p.className = "catalog-note";
      p.style.margin = "0";
      p.textContent = 'No recipes created by you yet. Tap "+ Add recipe" to create one.';
      customGrid.replaceChildren(p);
    } else if(customGrid) {
      ownMeals.forEach(m => renderPrivateRecipeCard(m, customGrid));
    }

    const webImportedGrid = section.querySelector("#webImportedRecipesGrid");
    if(webImportedGrid && !webMeals.length){
      const p = document.createElement("p");
      p.className = "catalog-note";
      p.style.margin = "0";
      p.textContent = 'No web recipes saved yet. Tap "+ Import" and paste any recipe URL.';
      webImportedGrid.replaceChildren(p);
    } else if(webImportedGrid) {
      webMeals.forEach(m => renderPrivateRecipeCard(m, webImportedGrid));
    }

    if(cardShareControls.size > 0 && window.AisleHouseholdSync?.isSignedIn?.() && typeof window.AisleHouseholdSync.listOwnCommunityRecipeShares === "function"){
      window.AisleHouseholdSync.listOwnCommunityRecipeShares().then(shareMap => {
        if(!shareMap || typeof shareMap !== "object") return;
        let dirty = false;
        for(const [rid, ctrl] of cardShareControls.entries()){
          const remote = shareMap[rid];
          if(!remote || !remote.status){
            ctrl.withdrawBtn.hidden = true;
            ctrl.shareBtn.hidden = false;
            if(ctrl.raw.communityShare){
              delete ctrl.raw.communityShare;
              dirty = true;
            }
            ctrl.applyShareStatus(null);
            continue;
          }
          const remoteStatus = remote.status;
          const remoteActiveOrDecided = remoteStatus === "pending" || remoteStatus === "approved" || remoteStatus === "hidden" || remoteStatus === "rejected";
          ctrl.applyShareStatus(remoteStatus);
          ctrl.withdrawBtn.hidden = !remoteActiveOrDecided;
          ctrl.shareBtn.hidden = remoteActiveOrDecided;
          if(!ctrl.raw.communityShare || ctrl.raw.communityShare.status !== remoteStatus || ctrl.raw.communityShare.submissionId !== remote.submissionId){
            ctrl.raw.communityShare = { submissionId: remote.submissionId, status: remoteStatus };
            dirty = true;
          }
        }
        if(dirty) saveStore();
      }).catch(error => console.warn("Community share statuses unavailable", error));
    }

    const myRecipesSignInBtn = section.querySelector("#amMyRecipesSignInBtn");
    if(myRecipesSignInBtn){
      myRecipesSignInBtn.onclick = () => requireSignInForFeature("Sign in to save recipes", "Sign in with Google to bookmark recipes and create custom recipes.");
    }
    const customBtnSlot = section.querySelector("#amMyCustomBtnSlot");
    if(customBtnSlot){
      customRecipeBtn.textContent = canSaveAndShare() ? "+ Add recipe" : "🔒 Add";
      customBtnSlot.replaceChildren(customRecipeBtn);
    }
    const webImportBtn = section.querySelector("#amMyWebImportBtn");
    if(webImportBtn){
      webImportBtn.textContent = canSaveAndShare() ? "+ Import" : "🔒 Import";
      webImportBtn.onclick = () => {
        if(!canSaveAndShare()){
          requireSignInForFeature("Sign in to import recipes", "Importing and saving web recipes requires Google Sign-In.");
          return;
        }
        openCustomRecipeDialog(null, { focusLink: true });
      };
    }

    const webQuery = section.querySelector("#webRecipeQuery");
    const webBtn = section.querySelector("#btnWebRecipeSearch");
    const linkBtns = section.querySelector("#webSearchLinkButtons");
    const popularChips = section.querySelector("#popularWebChips");

    function updateSearchLinks(q){
      const term = q.trim() || "dinner recipes";
      linkBtns.innerHTML = `
        <a href="https://www.google.com/search?q=${encodeURIComponent(term + ' recipe')}" target="_blank" rel="noopener" class="list-btn" style="min-height:48px;padding:.45rem .95rem;text-decoration:none;display:inline-flex;align-items:center;gap:.35rem">🌐 Google Recipes</a>
        <a href="https://www.youtube.com/results?search_query=${encodeURIComponent(term + ' recipe how to cook')}" target="_blank" rel="noopener" class="list-btn" style="min-height:48px;padding:.45rem .95rem;text-decoration:none;display:inline-flex;align-items:center;gap:.35rem">📺 YouTube Cooking</a>
      `;
    }
    updateSearchLinks("");
    webBtn.onclick = () => updateSearchLinks(webQuery.value);
    webQuery.oninput = () => updateSearchLinks(webQuery.value);

    const ideas = ["Oven roast chicken", "Crispy pork belly", "Vegetarian lasagna", "Baked salmon", "Spanish paella", "Beef bourguignon"];
    ideas.forEach(idea => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "list-btn";
      chip.style.cssText = "min-height:48px;padding:.35rem .9rem;font-size:.82rem;border-radius:999px";
      chip.textContent = idea;
      chip.onclick = () => {
        webQuery.value = idea;
        updateSearchLinks(idea);
      };
      popularChips.append(chip);
    });

    container.replaceChildren(section);
  }
  window.renderMyRecipesTab = renderMyRecipesTab;

  let communitySearchQuery = "";
  function renderCommunityListInto(grid, statusEl, retryBtn, loadMoreBtn){
    if(!grid) return;
    const q = communitySearchQuery.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const activeReqs = Array.isArray(store.dietaryRequirements) ? store.dietaryRequirements : [];
    const sortedCommunity = [...communityRecipes]
      .filter(m => !activeReqs.length || evaluateMealDietary(m).allowed)
      .filter(m => !words.length || words.every(w => `${m.name} ${m.cuisine||""} ${recipeIngredientText(m)}`.toLowerCase().includes(w)))
      .sort((a, b) => {
        const netA = (Number(a.upvotes)||0) - (Number(a.downvotes)||0);
        const netB = (Number(b.upvotes)||0) - (Number(b.downvotes)||0);
        return netB - netA || String(a.name).localeCompare(String(b.name));
      });

    if(retryBtn) retryBtn.hidden = !communityRecipesUnavailable;
    if(loadMoreBtn){
      loadMoreBtn.hidden = communityRecipesUnavailable || !communityHasMore;
      loadMoreBtn.disabled = communityLoadingMore;
      loadMoreBtn.textContent = communityLoadingMore ? "Loading…" : "Load more recipes";
    }

    grid.replaceChildren();
    if(communityRecipesUnavailable){
      if(statusEl) statusEl.textContent = "Community recipes unavailable; connect and retry.";
      const offlineBox = document.createElement("div");
      offlineBox.style.cssText = "grid-column:1/-1;padding:1.15rem;border:1px dashed var(--line);border-radius:14px;background:var(--paper);text-align:center;";
      const p1 = document.createElement("p");
      p1.style.cssText = "margin:0 0 .35rem;font-weight:750;color:var(--ink)";
      p1.textContent = "Could not load community recipes right now";
      const p2 = document.createElement("p");
      p2.className = "catalog-note";
      p2.style.margin = "0";
      p2.textContent = "Check your connection and tap Retry above, or search the main recipe database in Browse.";
      offlineBox.append(p1, p2);
      grid.append(offlineBox);
      return;
    }

    if(!sortedCommunity.length){
      if(statusEl){
        statusEl.textContent = words.length
          ? "No community recipes match your search."
          : "No community recipes published yet.";
      }
      const emptyBox = document.createElement("div");
      emptyBox.style.cssText = "grid-column:1/-1;padding:1.15rem;border:1px dashed var(--line);border-radius:14px;background:var(--paper);text-align:center;";
      const p1 = document.createElement("p");
      p1.style.cssText = "margin:0 0 .35rem;font-weight:750;color:var(--ink)";
      p1.textContent = words.length ? "No matching community recipes" : "Be the first to share a recipe";
      const p2 = document.createElement("p");
      p2.className = "catalog-note";
      p2.style.cssText = "margin:0 0 .75rem";
      p2.textContent = words.length
        ? "Try fewer words, or search the full recipe database on Browse."
        : "Create a custom recipe with 'Share with AisleAgent community' switched on.";
      const actBtn = document.createElement("button");
      actBtn.type = "button";
      actBtn.className = "add-btn";
      actBtn.style.minHeight = "48px";
      if(words.length){
        actBtn.textContent = "Search all recipes in Browse";
        actBtn.onclick = () => {
          mealSearch.value = communitySearchQuery.trim();
          switchRecipeSubtab("browse");
          searchMeals();
        };
      } else {
        actBtn.textContent = canSaveAndShare() ? "+ Create & share a recipe" : "🔒 Sign in to share a recipe";
        actBtn.onclick = () => openCustomRecipeDialog();
      }
      emptyBox.append(p1, p2, actBtn);
      grid.append(emptyBox);
      return;
    }

    if(statusEl){
      if(words.length){
        statusEl.hidden = false;
        statusEl.textContent = `${sortedCommunity.length} match${sortedCommunity.length === 1 ? "" : "es"}`;
      } else {
        statusEl.hidden = true;
        statusEl.textContent = "";
      }
    }
    const frag = document.createDocumentFragment();
    for(const meal of sortedCommunity){
      frag.append(createMealCardElement(meal, activeReqs));
    }
    grid.append(frag);
    updateMealSelectionIndicators();
  }

  function renderCommunityTab(){
    const container = $("#amCommunityContainer");
    if(!container) return;
    let searchEl = container.querySelector("#amCommunitySearch");
    let grid = container.querySelector("#amCommunityGrid");
    let statusEl = container.querySelector("#amCommunityStatus");
    let retryBtn = container.querySelector("#amCommunityRetry");
    let shareBtn = container.querySelector("#amCommunityShareBtn");
    let loadMoreBtn = container.querySelector("#amCommunityLoadMoreBtn");

    if(!searchEl || !grid){
      const signedIn = Boolean(window.AisleHouseholdSync?.isSignedIn?.() && canSaveAndShare());
      container.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:.6rem;margin:0 0 .55rem">
          <h3 style="margin:0">Community Recipes</h3>
          <button type="button" class="add-btn" id="amCommunityShareBtn" style="flex:0 0 auto;min-height:44px;padding:.4rem .85rem;font-size:.86rem;white-space:nowrap">+ Add mine</button>
        </div>
        ${signedIn ? '' : `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.75rem 1rem;margin-bottom:.75rem;border:1px solid var(--line);border-radius:14px;background:var(--paper)">
            <div>
              <p style="margin:0 0 .15rem;font-weight:750;color:var(--ink);font-size:.9rem">Sign in to share &amp; vote</p>
              <p style="margin:0;font-size:.8rem;color:var(--muted)">Publish your own recipes and upvote community favorites.</p>
            </div>
            <button type="button" class="add-btn primary" id="amCommunityTabSignInBtn" style="flex:0 0 auto;min-height:40px;padding:.4rem .9rem;font-size:.82rem;white-space:nowrap">Sign in</button>
          </div>
        `}
        <div class="am-comm-banner">⚠️ User-shared — check before cooking.</div>
        <div style="display:flex;gap:.5rem;align-items:center;margin-bottom:.65rem">
          <input type="search" id="amCommunitySearch" placeholder="Search community recipes…" aria-label="Search community recipes" style="flex:1 1 0;min-width:0;min-height:48px;padding:.55rem .85rem;border:1px solid var(--line);border-radius:12px;font-size:.92rem">
          <button type="button" class="list-btn" id="amCommunityRetry" style="flex:0 0 auto;min-height:48px;padding:.45rem .85rem;white-space:nowrap" hidden>Retry</button>
        </div>
        <p class="catalog-status" id="amCommunityStatus" style="margin:0 0 .5rem" hidden></p>
        <div class="meal-results" id="amCommunityGrid"></div>
        <div style="display:flex;justify-content:center;margin-top:.75rem">
          <button type="button" class="list-btn" id="amCommunityLoadMoreBtn" style="min-height:48px;padding:.55rem 1.15rem" hidden>Load more recipes</button>
        </div>
      `;
      searchEl = container.querySelector("#amCommunitySearch");
      grid = container.querySelector("#amCommunityGrid");
      statusEl = container.querySelector("#amCommunityStatus");
      retryBtn = container.querySelector("#amCommunityRetry");
      shareBtn = container.querySelector("#amCommunityShareBtn");
      loadMoreBtn = container.querySelector("#amCommunityLoadMoreBtn");
      const signInBannerBtn = container.querySelector("#amCommunityTabSignInBtn");
      if(signInBannerBtn){
        signInBannerBtn.onclick = () => requireSignInForFeature("Sign in to share & vote", "Sign in with Google to publish your custom recipes and vote on community recipes.");
      }
      searchEl.value = communitySearchQuery;
      searchEl.addEventListener("input", () => {
        communitySearchQuery = searchEl.value;
        renderCommunityListInto(grid, statusEl, retryBtn, loadMoreBtn);
      });
      retryBtn.addEventListener("click", async () => {
        retryBtn.disabled = true;
        communityRecipesUnavailable = false;
        communityRefreshPromise = null;
        if(statusEl) statusEl.textContent = "Loading community recipes…";
        try {
          await refreshCommunityRecipes();
        } finally {
          retryBtn.disabled = false;
          renderCommunityListInto(grid, statusEl, retryBtn, loadMoreBtn);
          if(typeof mealSearch !== "undefined") searchMeals().catch(() => {});
        }
      });
      loadMoreBtn.addEventListener("click", async () => {
        loadMoreBtn.disabled = true;
        loadMoreBtn.textContent = "Loading…";
        try {
          await refreshCommunityRecipes({ append: true });
        } finally {
          renderCommunityListInto(grid, statusEl, retryBtn, loadMoreBtn);
          if(typeof mealSearch !== "undefined") searchMeals().catch(() => {});
        }
      });
      shareBtn.addEventListener("click", () => {
        activeMyRecipesTab = "custom";
        try { sessionStorage.setItem("aislemate-active-myrecipes-tab-v1", "custom"); } catch {}
        switchRecipeSubtab("myrecipes");
      });
    }
    if(shareBtn){
      shareBtn.textContent = canSaveAndShare() ? "+ Add mine" : "🔒 Add mine";
    }
    renderCommunityListInto(grid, statusEl, retryBtn, loadMoreBtn);
  }
  window.renderCommunityTab = renderCommunityTab;

  function switchRecipeSubtab(tab){
    activeRecipeSubtab = tab;
    subtabsBar.querySelectorAll(".am-subtab-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.sub === tab);
    });
    const mealPanel = $(".meal-panel");
    const quickBar = $("#mealQuickActions") || $("#planWeek");
    if(tab === "browse"){
      mealPanel.hidden = false;
      if(quickBar){
        quickBar.hidden = false;
        mealPanel.before(quickBar);
      }
      communityCard.hidden = true;
      plannerCard.hidden = true;
      myRecipesCard.hidden = true;
    } else if(tab === "community"){
      mealPanel.hidden = true;
      if(quickBar) quickBar.hidden = true;
      communityCard.hidden = false;
      plannerCard.hidden = true;
      myRecipesCard.hidden = true;
      renderCommunityTab();
    } else if(tab === "planner"){
      mealPanel.hidden = true;
      if(quickBar) quickBar.hidden = false;
      communityCard.hidden = true;
      plannerCard.hidden = false;
      myRecipesCard.hidden = true;
      renderPlannerSubtab();
    } else if(tab === "myrecipes"){
      mealPanel.hidden = true;
      if(quickBar) quickBar.hidden = true;
      communityCard.hidden = true;
      plannerCard.hidden = true;
      myRecipesCard.hidden = false;
      renderMyRecipesTab();
    }
    try{sessionStorage.setItem("aislemate-active-recipe-subtab-v1", tab);}catch{}
  }
  window._amSwitchRecipeSubtab = switchRecipeSubtab;
  try{
    const savedSub=sessionStorage.getItem("aislemate-active-recipe-subtab-v1");
    if(savedSub&&["browse","community","planner","myrecipes"].includes(savedSub))activeRecipeSubtab=savedSub;
  }catch{}
  subtabsBar.onclick = (e) => {
    const btn = e.target.closest(".am-subtab-btn");
    if(btn && btn.dataset.sub) switchRecipeSubtab(btn.dataset.sub);
  };
  const usuals=panel("Your usuals",'<div class="chips"></div>');
  viewList.prepend(usuals,$("#manualForm").parentElement);
  const data=panel("Share and back up",'<div class="chips"><button id="shareList">Share list</button><button id="backup">Back up</button><button id="restore">Restore</button></div><textarea id="restoreText" placeholder="Paste a backup here, then tap Restore" aria-label="Backup text"></textarea><p class="catalog-status" id="dataStatus"></p>');
  const appSharePanel = panel("Share AisleAgent & Grow", `
    <p class="catalog-note" id="amAppShareNote" style="margin:0 0 .65rem">Help friends stop zig-zagging across supermarkets. 100% free, privacy-focused & offline.</p>
    <div style="display:flex;gap:.55rem;flex-wrap:wrap">
      <button type="button" class="add-btn" id="amBtnShareApp" style="min-height:48px;padding:.45rem 1rem;font-size:.86rem">📲 Share AisleAgent</button>
    </div>
  `);
  viewLists.append(data, appSharePanel, $("#voiceSettings"), $("#btnVoice"));
  const shareAppBtn = appSharePanel.querySelector("#amBtnShareApp");
  const shareAppNote = appSharePanel.querySelector("#amAppShareNote");
  function syncAppSharePanel(){
    const allowShare = canSaveAndShare();
    if (shareAppBtn) shareAppBtn.hidden = !allowShare;
    if (shareAppNote) {
      shareAppNote.textContent = allowShare
        ? "Help friends stop zig-zagging across supermarkets. 100% free, privacy-focused & offline."
        : "Sign in with Google to share AisleAgent with friends.";
    }
  }
  syncAppSharePanel();
  if (shareAppBtn) shareAppBtn.onclick = async () => {
    if (!canSaveAndShare()) {
      requireSignInForFeature("Sign in to share", "Sharing features are turned off when you’re not signed in.");
      return;
    }
    const shareData = {
      title: "AisleAgent: Smart Grocery List & Meal Planner",
      text: "I've been using AisleAgent to sort my shopping list into exact supermarket aisle order so I stop zig-zagging across the store! Free and works offline:",
      url: window.location.href,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`);
        toast("Share link copied to clipboard!");
      }
    } catch {}
  };
  const nav=document.createElement("nav");nav.id="tabs";document.body.append(nav);
  const native=window.NativeTts||{};
  let view="tour";
  const baseShow=showView;
  showView=which=>{
    view=which;
    try{sessionStorage.setItem("aislemate-active-view-v1", which);}catch{}
    baseShow(which);recipes.hidden=which!=="recipes";
    if(which==="recipes"){
      renderRecipesReadyCard();
      switchRecipeSubtab(activeRecipeSubtab);
      refreshCommunityRecipes().then(()=>{
        if(recipes.hidden)return;
        if(activeRecipeSubtab==="community")renderCommunityTab();
        if(activeRecipeSubtab==="myrecipes")renderMyRecipesTab();
        if(activeRecipeSubtab==="planner")renderPlannerSubtab();
        if(!mealSearch.value.trim())renderMealResults(houseMeals("").filter(m=>m.source!=="user-community"));
        else if(mealSearch.value.trim().length>=2)searchMeals();
      });
      window.ensureRecipeCatalog?.().then(()=>{
        renderRecipesReadyCard();
        renderPlannedMeals();
        if(activeRecipeSubtab==="community")renderCommunityTab();
        if(activeRecipeSubtab==="myrecipes")renderMyRecipesTab();
        if(activeRecipeSubtab==="planner")renderPlannerSubtab();
        if(mealSearch?.value?.trim().length>=2)searchMeals();
      }).catch(()=>{});
      renderPlannedMeals();
      if(activeRecipeSubtab==="community")renderCommunityTab();
      if(activeRecipeSubtab==="myrecipes")renderMyRecipesTab();
      if(activeRecipeSubtab==="planner")renderPlannerSubtab();
    }
    if(which==="list")renderUsuals();
    for(const b of nav.children){
      const on=b.dataset.view===which;
      b.classList.toggle("on",on);
      if(on)b.setAttribute("aria-current","page");
      else b.removeAttribute("aria-current");
    }
    native.keepAwake?.(which==="tour" && localStorage.getItem("aislemate-keep-awake-v1")!=="0");window.scrollTo(0,0)
  };
  for(const [id,label] of [["tour","Shop"],["list","List"],["recipes","Recipes"],["lists","More"]]){
    const b=document.createElement("button");b.type="button";b.textContent=label;b.dataset.view=id;
    b.onclick=()=>{
      if(typeof window._amBeforeTabLeave==="function"&&window._amBeforeTabLeave(view,id,{deliberateTabTap:true})===false){
        return;
      }
      window._amDeliberateTabNav=true;
      try{showView(id)}finally{window._amDeliberateTabNav=false}
    };
    nav.append(b)
  }
  window.appBack=()=>{
    const open=document.querySelector("dialog[open]");
    if(open?.id==="week"){$("#weekCloseHeader").click();return true}
    if(open){open.close();return true}
    if(view!=="tour"){showView("tour");return true}
    return false
  };
  // usuals: learned from what you tick off
  if(!store.usage)store.usage={};if(!Array.isArray(store.trips))store.trips=[];
  const names=document.createElement("datalist");names.id="usualNames";document.body.append(names);
  let usualsRebuildTimer=0;
  function renderUsuals(){
    const on=new Set(sections().flatMap(s=>s.items.map(i=>ShoppingCore.normalizeName(i.name))));
    const top=Object.entries(store.usage).sort((a,b)=>b[1].count-a[1].count);
    names.replaceChildren(...top.map(([,u])=>new Option(u.name)));
    const chips=top.filter(([key])=>!on.has(key)).slice(0,10).map(([,u])=>{
      const b=document.createElement("button");b.type="button";b.textContent=`+ ${u.name}`;
      b.onclick=()=>{
        const list=activeList();
        if(list._isPlaceholder){toast("Create or select a list first.");return}
        if(b.disabled)return;
        mergeIntoList(list,[{name:u.name,qty:1,unit:"each",aisleId:u.aisleId}]);
        persistDone();updateHeader();renderFullList();
        b.disabled=true;b.textContent=`✓ ${u.name}`;b.style.opacity=".55";
        clearTimeout(usualsRebuildTimer);
        usualsRebuildTimer=setTimeout(renderUsuals,900);
        native.buzz?.()
      };
      return b
    });
    usuals.querySelector(".chips").replaceChildren(...chips);usuals.hidden=!chips.length
  }
  // learns your walking order; needs three finished trips
  function finishTrip(){
    const list=activeList();
    if(list.trip?.length>2){store.trips=[...store.trips,list.trip].slice(-10)}
    list.trip=[];
    const {order}=ShoppingCore.learnRoute(store.trips);
    const rank=s=>s.id==="frozen"?99:order.includes(s.id)?order.indexOf(s.id):50;
    if(order.length)list.sections.sort((a,b)=>rank(a)-rank(b));
    saveStore()
  }
  const baseRow=renderItemRow;
  renderItemRow=(sec,it,opts)=>{
    const row=baseRow(sec,it,opts),box=row.querySelector("input");
    box.addEventListener("change",()=>{
      if(!box.checked)return;
      native.buzz?.();
      const key=ShoppingCore.normalizeName(it.name),u=store.usage[key]||{count:0};
      store.usage[key]={name:it.name,aisleId:sec.id,count:u.count+1};
      const list=activeList();if(!Array.isArray(list.trip))list.trip=[];
      if(!list.trip.includes(sec.id))list.trip.push(sec.id);
      saveStore();
      if(doneCount()===totalItems())finishTrip()
    });
    return row
  };
  // week plan lives cleanly inside the Dinner Planner subtab (Option A)
  plannedMeals.hidden = true;
  mealPlan.replaceChildren();
  syncPlannerSubtabBadge();
  // remember the aisle you were on
  const baseRefresh=refreshCurrent;
  refreshCurrent=()=>{baseRefresh();if(canSaveAndShare()){try{localStorage.setItem(AISLE_POS_KEY,`${store.activeId}|${aisleIndex}`)}catch{}}};
  const [savedList,savedAisle]=readMigratedKey(AISLE_POS_KEY,"aisle-pos","").split("|");
  if(savedList===store.activeId&&savedAisle!==undefined&&savedAisle!==""){
    const parsedAisle=Number(savedAisle);
    if(Number.isInteger(parsedAisle)&&parsedAisle>=-1&&parsedAisle<=sections().length)aisleIndex=parsedAisle
  }
  // share and backup
  const status=text=>$("#dataStatus").textContent=text;
  const send=async(text,allowNativeWebShare=false)=>{
    if(native.share)return native.share(text);
    if(allowNativeWebShare&&navigator.share){try{await navigator.share({text});status("Shared.");return}catch{}}
    try{
      if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);status("Copied.");return}
    }catch{}
    const box=$("#restoreText");
    if(box){box.value=text;box.focus();box.select?.();status("Placed in box below — copy from there.")}
  };
  $("#shareList").onclick=()=>{
    if(!canSaveAndShare()){requireSignInForFeature("Sign in to share lists","Sharing shopping lists is turned off when you’re not signed in.");return}
    send(sections().map(s=>{
      const left=remainingIn(s);
      return left.length?`${s.title}\n${left.map(i=>`• ${i.name}${i.qty>1?` ×${i.qty}`:""}`).join("\n")}`:""
    }).filter(Boolean).join("\n\n")||"Nothing left to get.",true);
  };
  $("#backup").onclick=()=>{
    if(!canSaveAndShare()){requireSignInForFeature("Sign in to back up","Backing up lists is turned off when you’re not signed in.");return}
    saveStore();
    try{
      const copy=JSON.parse(localStorage.getItem(STORE_KEY)||"{}");
      if(Array.isArray(copy.lists)){
        copy.lists=copy.lists.filter(l=>l&&String(l.id||"").indexOf("s~")!==0);
        if(copy.activeId&&String(copy.activeId).indexOf("s~")===0){
          copy.activeId=copy.lists[0]?copy.lists[0].id:"";
          copy.noListSelected=copy.lists.length===0;
        }
      }
      send(JSON.stringify(copy));
    }catch{
      send(localStorage.getItem(STORE_KEY)||"");
    }
  };
  $("#restore").onclick=()=>{
    if(!canSaveAndShare()){requireSignInForFeature("Sign in to restore backups","Restoring backups is turned off when you’re not signed in.");return}
    try{
      const raw=JSON.parse($("#restoreText").value,(k,v)=>(k==="__proto__"||k==="constructor"||k==="prototype"?undefined:v));
      if(!raw||!Array.isArray(raw.lists)||!raw.lists.length||!raw.lists.every(l=>l&&Array.isArray(l.sections)))throw 0;
      const ownLists=raw.lists.filter(l=>l&&String(l.id||"").indexOf("s~")!==0).map(l=>{
        const copy={...l};delete copy.cloudId;delete copy.uid;return copy;
      });
      if(!ownLists.length)throw 0;
      const cleaned={...raw,lists:ownLists};
      if(cleaned.activeId&&String(cleaned.activeId).indexOf("s~")===0){
        cleaned.activeId=ownLists[0].id;
        cleaned.noListSelected=false;
      }
      const migrated=ShoppingCore.migrateStore(cleaned,selectedSupermarket||"tesco",AISLE_TEMPLATE);
      const applyRestore=async()=>{
        const serialized=JSON.stringify(migrated,(k,v)=>(k&&k.charAt(0)==="_"?undefined:v));
        localStorage.setItem(STORE_KEY,serialized);
        try{
          Object.keys(store).forEach(k=>{if(!(k in migrated))delete store[k]});
          Object.assign(store,migrated);
        }catch{}
        if(window.AisleHouseholdSync&&typeof window.AisleHouseholdSync.flushNow==="function"){
          try{await window.AisleHouseholdSync.flushNow()}catch{}
        }
        location.reload();
      };
      if(typeof window._amConfirm==="function"){window._amConfirm("Restore backup?","This replaces your personal lists and settings on this device and syncs the restored backup to your account.","Restore",applyRestore,true);return}
      applyRestore()
    }catch{status("That isn’t a complete AisleAgent backup.")}
  };
  window.addEventListener("aislemate-cloud-state-changed",()=>{
    customRecipeBtn.textContent=canSaveAndShare()?"+ Add recipe":"🔒 Add recipe (Sign in)";
    syncAppSharePanel();
    if(!recipes.hidden&&activeRecipeSubtab==="myrecipes")renderMyRecipesTab();
    if(view==="list")renderUsuals();
  });
  let initialView="tour";
  try{
    const savedView=sessionStorage.getItem("aislemate-active-view-v1");
    if(["tour","list","recipes","lists"].includes(savedView))initialView=savedView;
  }catch{}
  showView(initialView)
})();

// ---- AisleAgent brand, item editing, scan review, shopping memory and barcodes
(function(){
  const mark=`<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 108 108"><rect width="108" height="108" rx="26" fill="#D2ECD9"/><g fill="none" stroke="#146B46" stroke-width="5.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 33h9l9.5 34.5a4 4 0 0 0 3.9 2.9h29.5a4 4 0 0 0 3.8-2.8L84 44H59"/><path d="M40 44h11"/><path d="M42 56h37"/><path d="M51 44l3 26M66 44l-2 26"/><path d="M44 70l-3.5 9.5h36"/></g><circle cx="43.5" cy="84" r="5" fill="#146B46"/><circle cx="71.5" cy="84" r="5" fill="#146B46"/><path d="M54 20c-8.3 0-15 6.6-15 14.7 0 10.1 15 24.3 15 24.3s15-14.2 15-24.3C69 26.6 62.3 20 54 20z" fill="#B86800"/><circle cx="54" cy="34.5" r="5.5" fill="#D2ECD9"/></svg>`;
  $(".brand-mark").innerHTML=mark;$(".brand-mark").style.cssText="background:none;padding:0;overflow:hidden";
  const icon=document.createElement("link");icon.rel="icon";icon.href="data:image/svg+xml,"+encodeURIComponent(mark);document.head.append(icon);
  const css=document.createElement("style");
  css.textContent=`body{font-family:Figtree,system-ui,sans-serif;letter-spacing:-.005em;background:var(--bg);color:var(--ink)}
  .add-panel,label.item{border-radius:20px}button{transition:transform .12s,opacity .12s}button:active{transform:scale(.96)}
  label.item:has(input:checked){opacity:.55}
  #toast{position:fixed;inset:auto 1rem 5.4rem 1rem;margin:0;border:0;width:auto;max-width:none;height:auto;z-index:2147483647;display:flex;justify-content:space-between;align-items:center;gap:1rem;background:var(--toast-bg,#146B46);color:var(--toast-fg,#FFFFFF);padding:.88rem 1rem;border-radius:16px;box-shadow:0 10px 28px rgba(17,30,23,.22)}
  #toast button{background:none;border:0;color:var(--toast-accent,#FBDCA9);font-weight:800;cursor:pointer}#toast[hidden]{display:none}
  #editDialog{border:1px solid var(--line);border-radius:22px;width:calc(100% - 1.75rem);max-width:26rem;max-height:calc(100dvh - 3.5rem);margin:auto;padding:1.25rem;background:var(--card);color:var(--ink)}#editDialog :is(input,select){width:100%;min-height:3rem;padding:.55rem .85rem;margin-bottom:.65rem;border-radius:12px;border:1px solid var(--line);background:var(--paper);color:var(--ink)}
  @media(prefers-reduced-motion:reduce){button{transition:none}}`;
  document.head.append(css);
  if(!document.getElementById("toast")){
    const toastBox=make("div",{id:"toast",hidden:true,role:"status"});
    document.body.append(toastBox);
  }
  const redraw=()=>{saveStore();updateHeader();renderFullList();refreshCurrent()};
  const add=items=>{const list=activeList();if(list._isPlaceholder){toast("Create or select a list first.");return}mergeIntoList(list,items.map(i=>({qty:1,unit:"each",aisleId:ShoppingCore.assignAisle(i.name),...i})));persistDone();redraw()};
  // edit, move or remove any item
  const dialog=make("dialog",{id:"editDialog"});document.body.append(dialog);
  function edit(sec,it){
    const name=make("input",{value:it.name,ariaLabel:"Name"}),qty=make("input",{type:"number",min:.1,step:"any",value:it.qty,ariaLabel:"Quantity"}),aisle=make("select",{ariaLabel:"Aisle"});
    for(const a of AISLE_TEMPLATE)aisle.add(new Option(a.title,a.id));aisle.value=sec.id;
    const take=()=>{sec.items.splice(sec.items.indexOf(it),1);return doneSet().delete(itemKey(sec.id,it.name))};
    dialog.replaceChildren(name,qty,aisle,
      button("Save",()=>{
        const to=activeList().sections.find(s=>s.id===aisle.value)||sec,ticked=take();
        const nextName=name.value.trim()||it.name;
        const next={...it,name:nextName,qty:Number(qty.value)||it.qty,aisleId:to.id};
        if(ShoppingCore.normalizeName(nextName)!==ShoppingCore.normalizeName(it.name)){
          delete next.sources;
        }else if(Array.isArray(it.sources)&&ShoppingCore.syncSources){
          Object.assign(next,ShoppingCore.syncSources(next));
        }
        to.items.push(next);if(ticked)doneSet().add(itemKey(to.id,next.name));persistDone();redraw();dialog.close()
      },"add-btn"),
      button("Remove",()=>{
        const list=activeList(),before=JSON.stringify(list);take();persistDone();redraw();dialog.close();
        toast(`Removed ${it.name}`,()=>{Object.assign(list,JSON.parse(before));list._done=null;redraw()})
      }),button("Cancel",()=>dialog.close()));
    dialog.showModal()
  }
  // shopping memory: each finished shop is remembered on the phone
  if(!Array.isArray(store.history))store.history=[];if(!store.barcodes)store.barcodes={};
  const baseRow=renderItemRow;
  renderItemRow=(sec,it,opts)=>{
    const row=baseRow(sec,it,opts);
    row.querySelector("input").addEventListener("change",()=>{
      if(doneCount()!==totalItems())return;
      const lastHist=store.history[store.history.length-1];
      if(Date.now()-(lastHist?.t||0)<36e5)store.history.pop();
      store.history=[...store.history,{t:Date.now(),names:sections().flatMap(s=>s.items.map(i=>i.name)),items:sections().flatMap(s=>s.items.map(i=>({name:i.name,qty:i.qty,unit:i.unit,aisleId:s.id})))}].slice(-30);saveStore()
    });
    return row
  };
  const memory=make("div",{className:"add-panel"});viewList.prepend(memory);
  function remember(){
    const on=new Set(sections().flatMap(s=>s.items.map(i=>ShoppingCore.normalizeName(i.name)))),bought={},together={},displayNames={};
    for(const trip of store.history){
      const names=trip.names||(trip.items||[]).map(i=>i.name);
      const shares=names.some(n=>on.has(ShoppingCore.normalizeName(n)));
      for(const n of names){
        const k=ShoppingCore.normalizeName(n);displayNames[k]=displayNames[k]||n;
        if(!bought[k])bought[k]=[];
        bought[k].push(trip.t);
        if(shares&&!on.has(k))together[k]=(together[k]||0)+1
      }
    }
    const due=Object.keys(bought).filter(k=>{const t=bought[k],lastT=t[t.length-1];return !on.has(k)&&t.length>2&&Date.now()-lastT>(lastT-t[0])/(t.length-1)}).map(k=>displayNames[k]);
    const paired=Object.keys(together).filter(k=>together[k]>1&&!due.some(d=>ShoppingCore.normalizeName(d)===k)).map(k=>displayNames[k]);
    const group=(title,names)=>names.length?[make("h3",{textContent:title}),...names.slice(0,6).map(n=>button(`+ ${n}`,()=>{add([{name:n}]);remember()}))]:[];
    const last=store.history[store.history.length-1];
    const repeatItems=(last?.items||last?.names?.map(name=>({name,qty:1,unit:"each"}))||[]).filter(item=>!on.has(ShoppingCore.normalizeName(item.name)));
    memory.replaceChildren(...group("Probably due again",due),...group("Often bought with these",paired),...(repeatItems.length?[button("Repeat last shop",()=>{add(repeatItems);remember()},"add-btn")]:[]));
    memory.hidden=!memory.childElementCount
  }
  const baseShow=showView;showView=which=>{baseShow(which);if(which==="list")remember()};
  $("#tabs").children[1].onclick=()=>showView("list");
  // photo review: add to this list, suggest spellings, rotate and re-read
  const words="milk bread eggs butter cheese bananas apples potatoes carrots onions tomatoes chicken breast mince sausages bacon rice pasta cereal coffee yoghurt washing liquid toilet roll bags juice water biscuits crisps chocolate frozen pizza peas cucumber lettuce peppers mushrooms flour sugar".split(" ");
  const close=(a,b)=>{if(a===b||Math.abs(a.length-b.length)>1)return false;let i=0;while(a[i]===b[i])i++;return a.slice(i+1)===b.slice(i+1)||a.slice(i)===b.slice(i+1)||a.slice(i+1)===b.slice(i)};
  const text=$("#photoText"),fixes=make("div",{className:"chips"}),input=$("#photoInput");let photo;
  text.after(fixes);
  const suggest=()=>{
    const known=new Set([...words,...Object.keys(store.usage||{}).flatMap(n=>n.split(" "))]);
    fixes.replaceChildren(...[...new Set(text.value.match(/[A-Za-z]{5,}/g)||[])].flatMap(word=>{
      const low=word.toLowerCase(),near=[...known].filter(k=>close(low,k));
      return known.has(low)||near.length!==1?[]:[button(`${word} → ${near[0]}?`,e=>{text.value=text.value.replace(word,near[0]);e.target.remove()})]
    }))
  };
  new MutationObserver(suggest).observe($("#photoProgress"),{childList:true});
  input.addEventListener("change",()=>{photo=input.files[0]||photo},true);
  $("#photoCreate").after(button("Add to current list",()=>{
    if(store.noListSelected||!store.lists.length){
      const nameIn=$("#photoListName");
      const err=$("#photoListNameError");
      if(err){err.textContent="No active list — enter a name above and tap Create list.";err.hidden=false}
      nameIn?.classList.add("invalid");
      nameIn?.focus();
      return
    }
    const items=text.value.split("\n").map(line=>line.trim()).filter(Boolean).map(line=>{
      const m=line.match(/^(\d+)\s*(?:x\s*)?(pints?|packs?|tins?|bags?|bottles?)?\s+(.+)$/i),end=line.match(/^(.+?)\s*x\s*(\d+)$/i);
      return m?{name:m[3],qty:Number(m[1]),note:m[2]?`${m[1]} ${m[2]}`:""}:end?{name:end[1],qty:Number(end[2])}:{name:line}
    });
    if(!items.length)return;
    add(items);$("#photoCancel").click();showView("list");toast(`Added ${items.length} items`)
  },"add-btn"),button("Rotate and re-read",async()=>{
    if(!photo)return;
    try{
      const image=await createImageBitmap(photo,{imageOrientation:"from-image"}),c=make("canvas",{width:image.height,height:image.width}),g=c.getContext("2d");
      g.translate(c.width,0);g.rotate(Math.PI/2);g.drawImage(image,0,0);image.close?.();
      c.toBlob(blob=>{
        if(!blob){toast("Could not rotate that photo.");return}
        $("#photoCancel").click();const files=new DataTransfer();files.items.add(new File([blob],"photo.jpg",{type:"image/jpeg"}));input.files=files.files;input.dispatchEvent(new Event("change"))
      },"image/jpeg",.92);
    }catch{toast("Could not rotate that photo.")}
  }));
  // barcode: photograph it, look it up, remember it for offline
  const camera=make("input",{type:"file",accept:"image/*",hidden:true});camera.setAttribute("capture","environment");
  const scan=button("Scan a barcode",()=>camera.click(),"add-btn");$("#manualForm").before(scan,camera);
  camera.onchange=async()=>{
    const file=camera.files[0];camera.value="";if(!file)return;
    const url=URL.createObjectURL(file);
    try{
      toast("Reading barcode…");
      if(!window.ZXing){
        try{await new Promise((ok,fail)=>document.head.append(make("script",{src:"./ocr/zxing.js",onload:ok,onerror:fail})))}
        catch{await new Promise((ok,fail)=>document.head.append(make("script",{src:"https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js",onload:ok,onerror:fail})))}
      }
      const code=(await new ZXing.BrowserMultiFormatReader().decodeFromImageUrl(url)).getText();
      let name=store.barcodes[code];
      if(name&&typeof name==="object")name=name.name;
      if(!name){
        for(const endpoint of [`/off-product/${encodeURIComponent(code)}`,`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands`]){
          try{
            const res=await fetch(endpoint);if(!res.ok)continue;
            const body=await res.json(),p=body?.product;
            if(p?.product_name){name=[String(p.brands||"").split(",")[0],p.product_name].filter(Boolean).join(" ").trim();break}
          }catch{}
        }
      }
      if(!name){toast(`Barcode ${code} not found — type its name below.`);$("#manualName").focus();return}
      store.barcodes[code]=name;add([{name}]);toast(`Added ${name}`)
    }catch{toast("Couldn’t read that. Fill the frame with the barcode, or check your signal.")}
    finally{URL.revokeObjectURL(url)}
  };
  renderFullList();refreshCurrent()
})();
