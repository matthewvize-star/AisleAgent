const test=require("node:test");
const assert=require("node:assert/strict");
const {lineBounds}=require("../photo-ocr.js");

function image(width,height){
  return{width,height,data:new Uint8ClampedArray(width*height*4).fill(255)}
}
function rectangle(photo,left,top,right,bottom){
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const index=(y*photo.width+x)*4;
    photo.data[index]=photo.data[index+1]=photo.data[index+2]=20
  }
}
test("finds separate line crops and ignores a full-width ruled line",()=>{
  const photo=image(240,150);
  rectangle(photo,20,20,32,31);rectangle(photo,40,20,55,31);
  rectangle(photo,0,60,240,61);
  rectangle(photo,35,90,50,102);rectangle(photo,60,90,85,102);
  const lines=lineBounds(photo);
  assert.equal(lines.length,2);
  assert.ok(lines[0].top<=20&&lines[0].bottom>=31);
  assert.ok(lines[0].left<=20&&lines[0].right>=55);
  assert.ok(lines[1].top<=90&&lines[1].bottom>=102);
  assert.ok(lines[1].left<=35&&lines[1].right>=85)
});
test("does not invent lines on a blank image",()=>{
  assert.deepEqual(lineBounds(image(100,80)),[])
});
