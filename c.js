const AISLE_TEMPLATE=[
  {id:"fruit",title:"Fruit & veg",tip:"Near the entrance. Roots and brassicas first."},
  {id:"meat",title:"Meat & fish",tip:"Butcher / meat aisle after produce."},
  {id:"dairy",title:"Dairy & chilled",tip:"Chilled cabinets — milk, butter, desserts."},
  {id:"cupboard",title:"Food cupboard",tip:"Sauces, stuffing, tins, condiments."},
  {id:"treats",title:"Treats & snacks",tip:"Biscuits, chocolate, seasonal displays."},
  {id:"drinks",title:"Drinks & spirits",tip:"Soft drinks / juice, then alcohol."},
  {id:"house",title:"Household",tip:"Cleaning aisle — foil, washing-up liquid."},
  {id:"frozen",title:"Frozen",tip:"Last stop so nothing thaws."}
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
  try{const raw=JSON.parse(localStorage.getItem(STORE_KEY));if(raw&&Array.isArray(raw.lists)&&raw.lists.length)return raw}catch(e){}
  return{activeId:"christmas",lists:[{id:"christmas",name:"Christmas shop",sections:christmasSections(),done:[]}]}
}
function saveStore(){try{localStorage.setItem(STORE_KEY,JSON.stringify(store))}catch(e){}}
let store=loadStore(),aisleIndex=-1,cameraStream=null;
function activeList(){return store.lists.find(l=>l.id===store.activeId)||store.lists[0]}
function sections(){return activeList().sections}
function doneSet(){const list=activeList();if(!(list._done instanceof Set))list._done=new Set(list.done||[]);return list._done}
function persistDone(){const list=activeList();list.done=[...doneSet()];saveStore()}
const $=s=>document.querySelector(s);
const listNameEl=$("#listName"),countEl=$("#count"),progBar=$("#progBar"),guideEl=$("#guide"),guideText=$("#guideText"),avatar=$("#avatar"),shoutEl=$("#shout");
const secTitle=$("#secTitle"),secMeta=$("#secMeta"),secItems=$("#secItems"),btnNext=$("#btnNext"),btnPrev=$("#btnPrev");
const viewTour=$("#viewTour"),viewList=$("#viewList"),viewLists=$("#viewLists"),fullList=$("#fullList"),newName=$("#newName"),newSection=$("#newSection"),listsContainer=$("#listsContainer");
const pip=$("#pip"),camVideo=$("#camVideo"),hostTip=$("#hostTip");
function itemKey(sid,name){return sid+"::"+name}
function parseInput(raw){
  let s=raw.trim().replace(/×/g,"x"),qty=1,name=s,m;
  m=s.match(/^(\d+)\s*x\s+(.+)$/i)||s.match(/^x\s*(\d+)\s+(.+)$/i);
  if(m){qty=Math.max(1,parseInt(m[1],10)||1);name=m[2].trim()}
  else{m=s.match(/^(.+?)\s+x\s*(\d+)$/i);if(m){name=m[1].trim();qty=Math.max(1,parseInt(m[2],10)||1)}
  else{m=s.match(/^(.+?)\s+(\d+)$/);if(m&&!/\d/.test(m[1].slice(-1))){name=m[1].trim();qty=Math.max(1,parseInt(m[2],10)||1)}}}
  return{name,qty}
}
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
if(selectedVoiceURI===null)selectedVoiceURI="kokoro:bf_emma";
const voiceSelect=$("#voiceSelect"),voiceHelp=$("#voiceHelp");
const KOKORO_MODEL="onnx-community/Kokoro-82M-v1.0-ONNX";
const KOKORO_MODULE="https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm";
let kokoroTts=null,kokoroLoadPromise=null,kokoroLoading=false,audioContext=null,currentAudioSource=null,speechRequest=0;
function syncVoiceBtn(){
 const b=document.querySelector("#btnVoice");
 b.textContent=voiceOn?(selectedVoiceURI.startsWith("kokoro:")?(kokoroLoading?"◌ Loading Kokoro…":"🔊 Kokoro voice"):"🔊 Voice on"):"🔇 Voice off";
 b.classList.toggle("active",voiceOn)
}
function refreshVoiceOptions(){
  const selected=selectedVoiceURI||voiceSelect.value;
  voiceSelect.replaceChildren(new Option("Automatic (best available)",""));
  const kokoroGroup=document.createElement("optgroup");kokoroGroup.label="Kokoro · free on-device voices";
  for(const [id,name] of [["bf_emma","Emma · British"],["bf_alice","Alice · British"],["bm_george","George · British"],["bm_fable","Fable · British"]]){
    kokoroGroup.append(new Option(name,`kokoro:${id}`))
  }
  voiceSelect.add(kokoroGroup);
  const nativeGroup=document.createElement("optgroup");nativeGroup.label="Device voices";
  const voices=window.speechSynthesis?speechSynthesis.getVoices():[];
  const english=voices.filter(v=>/^en([_-]|$)/i.test(v.lang));
  for(const voice of english)nativeGroup.append(new Option(`${voice.lang} — ${voice.name}`,voice.voiceURI));
  if(english.length)voiceSelect.add(nativeGroup);
  voiceSelect.disabled=false;
  const optionExists=[...voiceSelect.options].some(option=>option.value===selected);
  voiceSelect.value=optionExists?selected:"";
  if(selected.startsWith("kokoro:")){
    voiceHelp.textContent=kokoroTts?"Kokoro is ready. Speech is generated on this device.":"Free neural voice. First preview downloads the model once; generation runs on this device."
  }else if(!window.speechSynthesis){
    voiceHelp.textContent="Device speech is unavailable here. Choose a Kokoro voice for local neural speech."
  }else{
    voiceHelp.textContent=english.length
      ?"Automatic prefers a British English device voice when available. Kokoro voices are a free local alternative."
      :"No device voices found. Kokoro provides free British English voices.";
  }
}
function stopKokoroAudio(){
  if(currentAudioSource){try{currentAudioSource.stop()}catch{}currentAudioSource=null}
}
function getAudioContext(){
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)throw new Error("Web Audio is not supported by this browser");
  if(!audioContext)audioContext=new AudioContextClass();
  return audioContext
}
function loadKokoro(){
  if(kokoroTts)return Promise.resolve(kokoroTts);
  if(!kokoroLoadPromise){
    $("#voiceSettings").open=true;
    kokoroLoading=true;syncVoiceBtn();
    voiceHelp.textContent="Loading the free Kokoro voice model… this first download can take a while.";
    kokoroLoadPromise=(async()=>{
      const {KokoroTTS}=await import(KOKORO_MODULE);
      kokoroTts=await KokoroTTS.from_pretrained(KOKORO_MODEL,{
        dtype:"q8",
        device:"wasm",
        progress_callback:event=>{
          if(typeof event?.progress==="number"){
            const percent=Math.round(event.progress<=1?event.progress*100:event.progress);
            voiceHelp.textContent=`Downloading Kokoro voice model… ${percent}%`
          }
        }
      });
      kokoroLoading=false;voiceHelp.textContent="Kokoro is ready. Speech is generated on this device.";syncVoiceBtn();
      return kokoroTts
    })().catch(error=>{kokoroLoading=false;kokoroLoadPromise=null;syncVoiceBtn();throw error})
  }
  return kokoroLoadPromise
}
async function speakKokoro(text,voice,request){
  try{
    const context=getAudioContext();
    if(context.state==="suspended")await context.resume();
    const model=await loadKokoro();
    if(request!==speechRequest)return;
    voiceHelp.textContent="Generating speech on this device…";
    const result=await model.generate(text,{voice});
    if(request!==speechRequest)return;
    const buffer=await context.decodeAudioData(await result.toBlob().arrayBuffer());
    if(request!==speechRequest)return;
    const source=context.createBufferSource();
    source.buffer=buffer;source.connect(context.destination);currentAudioSource=source;
    source.onended=()=>{if(currentAudioSource===source)currentAudioSource=null;if(kokoroTts)voiceHelp.textContent="Kokoro is ready. Speech is generated on this device."};
    source.start()
  }catch(error){
    if(request!==speechRequest)return;
    console.warn("Kokoro voice failed",error);
    voiceHelp.textContent="Kokoro could not start. Check your connection, then preview again.";
  }
}
function speak(text,{force=false}={}){
  if(!voiceOn&&!force)return;
  speechRequest++;stopKokoroAudio();
  if(selectedVoiceURI.startsWith("kokoro:")){
    if(window.speechSynthesis)speechSynthesis.cancel();
    void speakKokoro(text,selectedVoiceURI.slice("kokoro:".length),speechRequest);
    return
  }
  if(!window.speechSynthesis)return;
  if(window.speechSynthesis)speechSynthesis.cancel();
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
  if(it.qty>1){const q=document.createElement("span");q.className="qty";q.textContent="×"+it.qty;nameEl.append(q)}
  body.append(nameEl);
  if(it.note){const note=document.createElement("small");note.className="item-note";note.textContent=it.note;body.append(note)}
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
  fullList.innerHTML="";newSection.innerHTML="";
  for(const sec of sections()){
    const s=document.createElement("section");s.className="section-card";
    const h=document.createElement("h2");h.textContent=sec.title;s.append(h);
    if(!sec.items.length){const p=document.createElement("p");p.className="aisle-meta";p.textContent="No items yet.";s.append(p)}
    for(const it of sec.items)s.append(renderItemRow(sec,it,{allowQty:true,onChange:()=>renderFullList()}));
    fullList.append(s);
    const opt=document.createElement("option");opt.value=sec.id;opt.textContent=sec.title;newSection.append(opt)
  }
}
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
$("#btnAdd").addEventListener("click",()=>{
  const raw=newName.value.trim();if(!raw)return;const{name,qty}=parseInput(raw);const sec=sections().find(s=>s.id===newSection.value);if(!sec)return;
  if(sec.items.some(i=>i.name.toLowerCase()===name.toLowerCase())){setGuide(`“${name}” is already in that aisle.`,{face:"🤔"});return}
  sec.items.push({name,qty});newName.value="";saveStore();updateHeader();renderFullList();setGuide(random(LINES.add)+` “${name}”${qty>1?" ×"+qty:""}.`,{face:"🧭"})
});
newName.addEventListener("keydown",e=>{if(e.key==="Enter")$("#btnAdd").click()});
$("#btnNewList").addEventListener("click",()=>{
  const name=$("#newListName").value.trim()||"New list",id="list-"+Date.now();
  store.lists.push({id,name,sections:emptySections(),done:[]});store.activeId=id;saveStore();$("#newListName").value="";aisleIndex=-1;
  setGuide(`Created “${name}”. Add items on the List tab.`,{face:"🧭"});renderListsManager();updateHeader();showList()
});
$("#newListName").addEventListener("keydown",e=>{if(e.key==="Enter")$("#btnNewList").click()});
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

document.querySelector("#btnVoice").addEventListener("click",()=>{voiceOn=!voiceOn;localStorage.setItem("tesco-voice",voiceOn?"1":"0");if(!voiceOn&&window.speechSynthesis)speechSynthesis.cancel();speechRequest++;stopKokoroAudio();syncVoiceBtn();if(voiceOn)speak("Voice on.")});
voiceSelect.addEventListener("change",()=>{speechRequest++;stopKokoroAudio();if(window.speechSynthesis)speechSynthesis.cancel();selectedVoiceURI=voiceSelect.value;localStorage.setItem("tesco-voice-uri",selectedVoiceURI);refreshVoiceOptions();syncVoiceBtn();if(voiceOn)speak("This is your selected voice.")});
$("#voicePreview").addEventListener("click",()=>speak("Hello! I’ll guide you through your shopping list, one aisle at a time.",{force:true}));
if(window.speechSynthesis)speechSynthesis.addEventListener("voiceschanged",refreshVoiceOptions);
function init(){syncVoiceBtn();refreshVoiceOptions();updateHeader();refreshCurrent();if(window.speechSynthesis)speechSynthesis.getVoices();if(location.protocol==="file:")hostTip.hidden=false;setGuide(`Current list: “${activeList().name}”. Use Lists to create another. Camera floats so you can still see the checklist.`,{face:"🧭"})}
init();
window.addEventListener("pagehide",stopCamera);
window.addEventListener("orientationchange",()=>{if(cameraStream)setTimeout(placePipDefault,300)});
if("serviceWorker" in navigator && location.protocol !== "file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
}
