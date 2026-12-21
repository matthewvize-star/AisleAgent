(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.PhotoOCR=api
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  function lineBounds(image){
    const {data,width,height}=image,gray=new Uint8Array(width*height);
    const integral=new Float64Array((width+1)*(height+1)),stride=width+1;
    for(let y=0;y<height;y++){
      let sum=0;
      for(let x=0;x<width;x++){
        const i=(y*width+x)*4;
        const value=Math.round(data[i]*.299+data[i+1]*.587+data[i+2]*.114);
        gray[y*width+x]=value;sum+=value;
        integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+sum
      }
    }
    const rows=new Uint32Array(height),inkPixels=new Uint8Array(width*height),radius=Math.max(8,Math.round(width/80));
    for(let y=0;y<height;y++){
      const top=Math.max(0,y-radius),bottom=Math.min(height,y+radius+1);
      for(let x=0;x<width;x++){
        const left=Math.max(0,x-radius),right=Math.min(width,x+radius+1);
        const mean=(integral[bottom*stride+right]-integral[top*stride+right]-integral[bottom*stride+left]+integral[top*stride+left])/((right-left)*(bottom-top));
        if(gray[y*width+x]<Math.min(220,mean-14)){rows[y]++;inkPixels[y*width+x]=1}
      }
    }
    const minInk=Math.max(2,Math.floor(width*.0015)),gap=Math.max(4,Math.round(height*.006));
    const bands=[];let start=-1,last=-1;
    for(let y=0;y<height;y++){
      const ink=rows[y]>=minInk&&rows[y]<width*.8;
      if(ink){if(start<0)start=y;last=y}
      else if(start>=0&&y-last>gap){
        if(last-start>=2)bands.push({top:start,bottom:last+1});
        start=-1
      }
    }
    if(start>=0&&last-start>=2)bands.push({top:start,bottom:last+1});
    return bands.map(band=>{
      let left=width,right=0;
      for(let y=band.top;y<band.bottom;y++){
        if(rows[y]>=width*.8)continue;
        for(let x=0;x<width;x++)if(inkPixels[y*width+x]){left=Math.min(left,x);right=Math.max(right,x+1)}
      }
      const padding=Math.max(4,Math.round((band.bottom-band.top)*.3));
      return{left:Math.max(0,left-padding),right:Math.min(width,right+padding),top:Math.max(0,band.top-gap),bottom:Math.min(height,band.bottom+gap)}
    })
  }
  function prepareImage(file){
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(file),image=new Image();
      image.onload=()=>{URL.revokeObjectURL(url);resolve(image)};
      image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("The selected image could not be opened"))};
      image.src=url
    })
  }
  async function makeCanvas(file){
    const image=await prepareImage(file);
    const scale=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const context=canvas.getContext("2d",{alpha:false});
    if(!context)throw new Error("Image processing is unavailable on this device");
    context.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas
  }
  let pipelinePromise;
  async function getPipeline(progress){
    if(!pipelinePromise){
      pipelinePromise=(async()=>{
        const {pipeline,env}=await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js");
        env.allowLocalModels=false;
        return pipeline("image-to-text","Xenova/trocr-small-handwritten",{
          dtype:"q8",
          progress_callback:event=>progress(event)
        })
      })().catch(error=>{pipelinePromise=null;throw error})
    }
    return pipelinePromise
  }
  async function recognize(file,{progress=()=>{},cancelled=()=>false}={}){
    progress("Preparing photo…");
    const canvas=await makeCanvas(file);
    if(cancelled())return null;
    const context=canvas.getContext("2d"),bounds=lineBounds(context.getImageData(0,0,canvas.width,canvas.height));
    if(!bounds.length)throw new Error("No handwriting lines found. Use a straight, well-lit photo with one item per line.");
    if(bounds.length>40)throw new Error("Too many lines detected. Crop the photo to the list and try again.");
    progress("Loading handwriting reader. The first download may be large…");
    const reader=await getPipeline(event=>{
      if(!cancelled()&&event.status==="progress")progress(`Downloading handwriting reader… ${Math.round(event.progress||0)}%`)
    });
    if(cancelled())return null;
    const lines=[];
    for(let i=0;i<bounds.length;i++){
      if(cancelled())return null;
      progress(`Reading line ${i+1} of ${bounds.length}…`);
      const {left,right,top,bottom}=bounds[i],crop=document.createElement("canvas");
      crop.width=right-left;crop.height=bottom-top;
      crop.getContext("2d",{alpha:false}).drawImage(canvas,left,top,crop.width,crop.height,0,0,crop.width,crop.height);
      const result=await reader(crop);
      if(cancelled())return null;
      const text=String(result?.[0]?.generated_text||"").trim();
      if(text)lines.push(text)
    }
    return lines.join("\n")
  }
  return{lineBounds,recognize}
});
