(function(root){
"use strict";
if(!root.PhotoOCR)return;
const KEY="aislemate-vision-key",MODEL_KEY="aislemate-vision-model",DEFAULT_MODEL="gemini-flash-latest";
const onDevice=root.PhotoOCR.recognize;
const PROMPT="This is a photo of a handwritten UK supermarket shopping list. Transcribe it exactly as one item per line. Keep quantities written as 'x2' after the item. Use normal supermarket spellings for products. Skip scribbled-out lines, names in brackets that are not products, and anything that is not an item. Output only the list, with no numbering, bullets or commentary.";
async function toJpegBase64(file){
  const bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
  const k=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(bitmap.width*k));canvas.height=Math.max(1,Math.round(bitmap.height*k));
  canvas.getContext("2d",{alpha:false}).drawImage(bitmap,0,0,canvas.width,canvas.height);
  if(bitmap.close)bitmap.close();
  return canvas.toDataURL("image/jpeg",.85).split(",")[1]
}
async function cloudRead(file,key,progress){
  progress("Reading your handwriting with the smart reader…");
  const model=localStorage.getItem(MODEL_KEY)||DEFAULT_MODEL;
  const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{
    method:"POST",
    headers:{"Content-Type":"application/json","x-goog-api-key":key},
    body:JSON.stringify({
      contents:[{parts:[{inline_data:{mime_type:"image/jpeg",data:await toJpegBase64(file)}},{text:PROMPT}]}],
      generationConfig:{temperature:0}
    })
  });
  if(!response.ok)throw new Error(`Smart reader returned HTTP ${response.status}`);
  const data=await response.json();
  const text=(data.candidates?.[0]?.content?.parts||[]).map(part=>part.text||"").join("\n");
  const lines=text.split(/\r?\n/).map(line=>line.replace(/^\s*(?:[-*•]+|\d+[.)])\s*/,"").trim()).filter(Boolean);
  if(!lines.length)throw new Error("Smart reader found no text");
  return lines.join("\n")
}
root.PhotoOCR.recognize=async(file,options={})=>{
  const progress=options.progress||(()=>{}),key=localStorage.getItem(KEY);
  if(key){
    try{return await cloudRead(file,key,progress)}
    catch(error){console.warn("Smart reader failed, using on-device reader",error);progress("Smart reader unavailable. Using the on-device reader…")}
  }
  return onDevice(file,options)
};
function setup(){
  const anchor=document.querySelector("#btnHandwriting");
  if(!anchor||document.querySelector("#btnSmartReader"))return;
  const button=document.createElement("button");
  button.type="button";button.id="btnSmartReader";button.className="list-btn";button.style.marginTop=".65rem";
  const refresh=()=>{button.textContent=localStorage.getItem(KEY)?"Smart handwriting reader: on":"Set up smart handwriting reader"};
  refresh();anchor.after(button);
  const dialog=document.createElement("dialog");dialog.id="smartReaderDialog";
  dialog.innerHTML='<h3>Smart handwriting reader</h3><p class="catalog-note">Much more accurate than the on-device reader. When on, the photo of your list is sent to Google\'s Gemini service to be read. Paste a free API key from Google AI Studio. The key is stored only on this device.</p><input type="password" id="smartReaderKey" placeholder="Gemini API key" autocomplete="off" aria-label="Gemini API key" style="width:100%;box-sizing:border-box"><div class="photo-actions" style="margin-top:.7rem"><button type="button" class="list-btn" id="smartReaderCancel">Cancel</button><button type="button" class="list-btn" id="smartReaderOff">Turn off</button><button type="button" class="list-btn primary" id="smartReaderSave">Save</button></div>';
  document.body.append(dialog);
  button.addEventListener("click",()=>{dialog.querySelector("#smartReaderKey").value=localStorage.getItem(KEY)||"";dialog.showModal()});
  dialog.querySelector("#smartReaderCancel").addEventListener("click",()=>dialog.close());
  dialog.querySelector("#smartReaderOff").addEventListener("click",()=>{localStorage.removeItem(KEY);refresh();dialog.close()});
  dialog.querySelector("#smartReaderSave").addEventListener("click",()=>{
    const value=dialog.querySelector("#smartReaderKey").value.trim();
    if(value)localStorage.setItem(KEY,value);else localStorage.removeItem(KEY);
    refresh();dialog.close()
  })
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup);else setup()
})(typeof globalThis!=="undefined"?globalThis:this);
