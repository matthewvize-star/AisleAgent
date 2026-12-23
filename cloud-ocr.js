(function(root){
"use strict";
if(!root.PhotoOCR)return;
const KEY="aislemate-vision-key",MODEL_KEY="aislemate-vision-model";
const MODELS=["gemini-flash-latest","gemini-3.8-flash","gemini-3.5-flash-lite"];
const ENDPOINT="https://generativelanguage.googleapis.com/v1beta/models/";
const RETRYABLE=new Set([400,404,429,500,502,503,504]);
const onDevice=root.PhotoOCR.recognize;
const PROMPT="This is a photo of a handwritten UK supermarket shopping list. Transcribe it as one item per line. Keep quantities as 'x2' after the item. Use normal supermarket spellings (for example 'Tenderstem broccoli', 'Cheesecake', 'Black Forest gateau'). Include items written separately in a corner. Skip scribbled-out lines, and ignore names in brackets that are not products. Output only the list, with no numbering, bullets or commentary.";
const sourceNote=(message,tone)=>{
  const dialog=document.querySelector("#photoDialog");if(!dialog)return;
  let el=dialog.querySelector("#readerSource");
  if(!el){el=document.createElement("p");el.id="readerSource";el.className="catalog-status";el.style.fontWeight="700";const area=dialog.querySelector("#photoText");dialog.insertBefore(el,area)}
  el.textContent=message;el.style.color=tone==="good"?"#1f6b45":tone==="bad"?"#b3261e":"";
};
async function toJpegBase64(file){
  const bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
  const k=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(bitmap.width*k));canvas.height=Math.max(1,Math.round(bitmap.height*k));
  canvas.getContext("2d",{alpha:false}).drawImage(bitmap,0,0,canvas.width,canvas.height);
  if(bitmap.close)bitmap.close();
  return canvas.toDataURL("image/jpeg",.85).split(",")[1]
}
async function callModel(model,key,body,signal){
  const response=await fetch(ENDPOINT+encodeURIComponent(model)+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},body,signal});
  if(!response.ok){
    let detail="";try{detail=(await response.json())?.error?.message||""}catch(e){}
    const error=new Error(`HTTP ${response.status}${detail?": "+detail.slice(0,140):""}`);error.status=response.status;throw error
  }
  return response.json()
}
async function cloudRead(file,key,progress){
  progress("Reading your handwriting with Gemini…");
  const body=JSON.stringify({contents:[{parts:[{inline_data:{mime_type:"image/jpeg",data:await toJpegBase64(file)}},{text:PROMPT}]}],generationConfig:{temperature:0}});
  const saved=localStorage.getItem(MODEL_KEY),models=saved?[saved,...MODELS.filter(m=>m!==saved)]:MODELS;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
  let lastError;
  try{
    const attempts=[];for(const model of models)attempts.push(model,model);
    for(let i=0;i<attempts.length;i++){
      const model=attempts[i];
      if(i>0&&attempts[i-1]===model){progress("Gemini is busy. Retrying…");await new Promise(r=>setTimeout(r,2500))}
      try{
        const data=await callModel(model,key,body,controller.signal);
        const block=data.promptFeedback?.blockReason;if(block)throw new Error(`Blocked: ${block}`);
        const text=(data.candidates?.[0]?.content?.parts||[]).map(part=>part.text||"").join("\n");
        const lines=text.split(/\r?\n/).map(line=>line.replace(/^\s*(?:[-*•]+|\d+[.)])\s*/,"").trim()).filter(Boolean);
        if(!lines.length)throw new Error("Gemini returned no text");
        return{text:lines.join("\n"),model}
      }catch(error){
        lastError=error;
        if(error.name==="AbortError")throw new Error("Timed out after 45 seconds");
        if(!RETRYABLE.has(error.status))throw error
      }
    }
    throw lastError
  }finally{clearTimeout(timer)}
}
root.PhotoOCR.recognize=async(file,options={})=>{
  const progress=options.progress||(()=>{}),key=localStorage.getItem(KEY);
  if(!key){sourceNote("On-device reader (low accuracy). Smart reader is off: tap “Set up smart handwriting reader” on the More tab.","bad");return onDevice(file,options)}
  try{
    const result=await cloudRead(file,key,progress);
    sourceNote(`Read by Gemini (${result.model}). Check each line.`,"good");
    return result.text
  }catch(error){
    console.warn("Smart reader failed",error);
    const offline=typeof navigator!=="undefined"&&navigator.onLine===false;
    sourceNote(`Gemini failed (${offline?"no internet":error.message}). Showing the low-accuracy on-device reading instead.`,"bad");
    progress("Smart reader failed. Using the on-device reader…");
    return onDevice(file,options)
  }
};
function setup(){
  const anchor=document.querySelector("#btnHandwriting");
  if(!anchor||document.querySelector("#btnSmartReader"))return;
  const button=document.createElement("button");
  button.type="button";button.id="btnSmartReader";button.className="list-btn";button.style.marginTop=".65rem";
  const refresh=()=>{button.textContent=localStorage.getItem(KEY)?"Smart handwriting reader: on":"Set up smart handwriting reader"};
  refresh();anchor.after(button);
  const dialog=document.createElement("dialog");dialog.id="smartReaderDialog";
  dialog.innerHTML='<h3>Smart handwriting reader</h3><p class="catalog-note">Much more accurate than the on-device reader. When on, the photo of your list is sent to Google\'s Gemini service. Paste a free API key from Google AI Studio. The key is stored only on this device.</p><input type="password" id="smartReaderKey" placeholder="Gemini API key" autocomplete="off" aria-label="Gemini API key" style="width:100%;box-sizing:border-box"><p class="catalog-status" id="smartReaderStatus" aria-live="polite"></p><div class="photo-actions" style="margin-top:.7rem"><button type="button" class="list-btn" id="smartReaderCancel">Close</button><button type="button" class="list-btn" id="smartReaderOff">Turn off</button><button type="button" class="list-btn" id="smartReaderTest">Test key</button><button type="button" class="list-btn primary" id="smartReaderSave">Save</button></div>';
  document.body.append(dialog);
  const status=dialog.querySelector("#smartReaderStatus"),input=dialog.querySelector("#smartReaderKey");
  button.addEventListener("click",()=>{input.value=localStorage.getItem(KEY)||"";status.textContent=localStorage.getItem(KEY)?"A key is saved.":"No key saved.";dialog.showModal()});
  dialog.querySelector("#smartReaderCancel").addEventListener("click",()=>dialog.close());
  dialog.querySelector("#smartReaderOff").addEventListener("click",()=>{localStorage.removeItem(KEY);refresh();status.textContent="Smart reader turned off.";input.value=""});
  dialog.querySelector("#smartReaderSave").addEventListener("click",()=>{
    const value=input.value.trim();
    if(value)localStorage.setItem(KEY,value);else localStorage.removeItem(KEY);
    refresh();status.textContent=value?"Saved. Use Test key to check it works.":"Key removed."
  });
  dialog.querySelector("#smartReaderTest").addEventListener("click",async()=>{
    const value=input.value.trim();if(!value){status.textContent="Paste a key first.";return}
    status.textContent="Testing…";
    try{
      const body=JSON.stringify({contents:[{parts:[{text:"Reply with the single word OK."}]}]});
      let ok=null,err;
      for(const model of MODELS){
        try{await callModel(model,value,body);ok=model;break}catch(e){err=e;if(e.status!==404&&e.status!==400)break}
      }
      status.textContent=ok?`Key works (${ok}).`:`Key test failed: ${err?.message||"unknown error"}`
    }catch(e){status.textContent=`Key test failed: ${e.message}`}
  })
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup);else setup()
})(typeof globalThis!=="undefined"?globalThis:this);
