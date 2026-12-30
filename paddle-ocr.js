// Offline handwriting reader: PP-OCRv5 mobile (Apache-2.0) on ONNX Runtime Web
(function(root){
"use strict";
function tensor(ort,img,box,w,h,mean,std){
  const out=new Float32Array(3*w*h),{data,width,height}=img,bw=box.right-box.left,bh=box.bottom-box.top;
  for(let y=0;y<h;y++){
    const sy=Math.max(0,Math.min(height-1,box.top+(y+.5)*bh/h-.5)),y0=sy|0,y1=Math.min(height-1,y0+1),fy=sy-y0;
    for(let x=0;x<w;x++){
      const sx=Math.max(0,Math.min(width-1,box.left+(x+.5)*bw/w-.5)),x0=sx|0,x1=Math.min(width-1,x0+1),fx=sx-x0;
      for(let c=0;c<3;c++){
        const at=(px,py)=>data[(py*width+px)*4+2-c]; // models expect BGR
        const v=(at(x0,y0)*(1-fx)+at(x1,y0)*fx)*(1-fy)+(at(x0,y1)*(1-fx)+at(x1,y1)*fx)*fy;
        out[c*w*h+y*w+x]=(v/255-mean[c])/std[c]
      }
    }
  }
  return new ort.Tensor("float32",out,[1,3,h,w])
}
function boxes(map,w,h){
  const seen=new Uint8Array(w*h),found=[];
  for(let s=0;s<w*h;s++){
    if(seen[s]||map[s]<.3)continue;
    let l=w,t=h,r=0,b=0,sum=0,n=0;const stack=[s];seen[s]=1;
    while(stack.length){
      const p=stack.pop(),x=p%w,y=p/w|0;l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1);sum+=map[p];n++;
      for(const q of[x>0?p-1:-1,x<w-1?p+1:-1,p-w,p+w])if(q>=0&&q<w*h&&!seen[q]&&map[q]>=.3){seen[q]=1;stack.push(q)}
    }
    if(n<20||sum/n<.5||b-t<5)continue;
    const grow=(r-l)*(b-t)*1.5/(2*(r-l+b-t));
    found.push({left:l-grow,right:r+grow,top:t-grow,bottom:b+grow})
  }
  // join words that sit on the same written line
  const rows=[];
  for(const box of found.sort((a,b)=>a.top+a.bottom-b.top-b.bottom)){
    const mid=(box.top+box.bottom)/2,row=rows.find(o=>mid>o.top&&mid<o.bottom);
    if(row){row.left=Math.min(row.left,box.left);row.right=Math.max(row.right,box.right);row.top=Math.min(row.top,box.top);row.bottom=Math.max(row.bottom,box.bottom)}
    else rows.push({...box})
  }
  return rows
}
async function read(ort,models,img,progress=()=>{},cancelled=()=>false){
  const scale=Math.min(1,960/Math.max(img.width,img.height)),round=v=>Math.max(32,Math.round(v*scale/32)*32);
  const w=round(img.width),h=round(img.height),full={left:0,top:0,right:img.width,bottom:img.height};
  const det=await models.det.run({[models.det.inputNames[0]]:tensor(ort,img,full,w,h,[.485,.456,.406],[.229,.224,.225])});
  const found=boxes(det[models.det.outputNames[0]].data,w,h),lines=[];
  for(const [i,b] of found.entries()){
    if(cancelled())break;
    progress(`Reading line ${i+1} of ${found.length}…`);
    const box={left:Math.max(0,b.left*img.width/w),right:Math.min(img.width,b.right*img.width/w),top:Math.max(0,b.top*img.height/h),bottom:Math.min(img.height,b.bottom*img.height/h)};
    const rw=Math.max(48,Math.min(1600,Math.ceil(48*(box.right-box.left)/(box.bottom-box.top))));
    const out=(await models.rec.run({[models.rec.inputNames[0]]:tensor(ort,img,box,rw,48,[.5,.5,.5],[.5,.5,.5])}))[models.rec.outputNames[0]];
    const [,steps,classes]=out.dims;let text="",last=0,score=0,count=0;
    for(let s=0;s<steps;s++){
      let best=0;for(let c=1;c<classes;c++)if(out.data[s*classes+c]>out.data[s*classes+best])best=c;
      if(best&&best!==last){text+=models.dict[best]??" ";score+=out.data[s*classes+best];count++}
      last=best
    }
    if(text.trim())lines.push({text:text.trim(),confidence:score/count})
  }
  return lines
}
if(typeof module==="object"&&module.exports){module.exports={read,boxes};return}
const photoRecognize=root.PhotoOCR&&typeof root.PhotoOCR.recognize==="function"?root.PhotoOCR.recognize.bind(root.PhotoOCR):null;
let loading=null;
async function load(){
  if(!root.ort)await new Promise((ok,fail)=>{const s=document.createElement("script");s.src="./ocr/ort.wasm.min.js";s.onload=ok;s.onerror=()=>fail(new Error("Reader files missing from this build"));document.head.append(s)});
  root.ort.env.wasm.wasmPaths="./ocr/";root.ort.env.wasm.numThreads=1;
  const get=async name=>{const res=await fetch(`./ocr/${name}`);if(!res.ok)throw new Error("Reader files missing from this build");return res};
  const session=async name=>root.ort.InferenceSession.create(new Uint8Array(await(await get(name)).arrayBuffer()));
  const dict=(await(await get("dict.txt")).text()).split("\n").map(c=>c.replace("\r",""));
  if(dict[dict.length-1]==="")dict.pop();
  return{det:await session("det.ort"),rec:await session("rec.onnx"),dict}
}
root.PhotoOCR.recognize=async(file,{progress=()=>{},cancelled=()=>false}={})=>{
  try{
    progress("Starting the reader…");
    if(!loading)loading=load().catch(error=>{loading=null;throw error});
    const models=await loading;
    const bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
    const k=Math.min(1,2000/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");
    canvas.width=Math.round(bitmap.width*k);canvas.height=Math.round(bitmap.height*k);
    const g=canvas.getContext("2d");g.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const lines=await read(root.ort,models,g.getImageData(0,0,canvas.width,canvas.height),progress,cancelled);
    const unsure=lines.filter(l=>l.confidence<.85).map(l=>l.text);
    if(unsure.length)setTimeout(()=>{const el=document.querySelector("#photoProgress");if(el)el.textContent=`Please check: ${unsure.join(", ")}`},0);
    return lines.map(l=>l.text.replace(/×/g,"x")).join("\n")
  }catch(error){
    if(photoRecognize)return photoRecognize(file,{progress,cancelled});
    throw error;
  }
}
})(typeof globalThis!=="undefined"?globalThis:this);
