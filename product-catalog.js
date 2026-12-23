(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.ProductCatalog=api
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  function normalize(value){
    return String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ")
  }
  function productKey(code){
    const value=String(code||"").trim();
    if(/^(?:\d{8}|\d{12,14})$/.test(value)){
      const digits=value.split("").map(Number),check=digits.pop();
      const sum=digits.reverse().reduce((total,digit,index)=>total+digit*(index%2===0?3:1),0);
      if((10-sum%10)%10===check)return `gtin:${value.padStart(14,"0")}`
    }
    return `code:${value}`
  }
  function distance(a,b){
    let previous=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      const current=[i];
      for(let j=1;j<=b.length;j++)current[j]=Math.min(current[j-1]+1,previous[j]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));
      previous=current
    }
    return previous[b.length]
  }
  function score(product,query){
    const q=normalize(query),name=normalize(product.product_name||product.product_name_en),brand=normalize(product.brands);
    if(!q||!name)return 0;
    const text=`${name} ${brand}`,compact=text.replace(/ /g,""),qcompact=q.replace(/ /g,"");
    if(name===q)return 120;
    if(name.startsWith(q))return 110;
    if(text.includes(q)||compact.includes(qcompact))return 100;
    const words=text.split(" "),tokens=q.split(" ");
    let total=0;
    for(const token of tokens){
      let best=0;
      for(const word of words){
        if(word===token){best=1;break}
        if(word.startsWith(token)&&token.length>=2){best=Math.max(best,.9);continue}
        const maxEdits=token.length>=7?2:token.length>=4?1:0;
        if(maxEdits&&Math.abs(word.length-token.length)<=maxEdits){
          const edits=distance(token,word);
          if(edits<=maxEdits)best=Math.max(best,1-edits/Math.max(token.length,word.length))
        }
      }
      if(!best)return 0;
      total+=best
    }
    return 40+50*total/tokens.length
  }
  function completeness(product){
    let s=0;
    if(String(product.brands||"").trim())s+=2;
    if(String(product.quantity||"").trim())s+=2;
    if(String(product.image_front_small_url||"").startsWith("https://"))s+=2;
    if(Array.isArray(product.categories_tags)&&product.categories_tags.length)s+=1;
    return s;
  }
  function rank(products,query,storeMatches=()=>false){
    const seen=new Set(),seenVariant=new Set();
    return products.map(product=>({product,score:score(product,query),info:completeness(product)}))
      .filter(entry=>entry.score>0)
      .sort((a,b)=>b.score-a.score||Number(storeMatches(b.product))-Number(storeMatches(a.product))||b.info-a.info||String(a.product.product_name||a.product.product_name_en).localeCompare(String(b.product.product_name||b.product.product_name_en)))
      .filter(({product})=>{
        const key=product.code?productKey(product.code):`name:${normalize(product.product_name||product.product_name_en)}:${normalize(product.brands)}:${normalize(product.quantity)}`;
        if(seen.has(key))return false;
        seen.add(key);
        const variant=`${normalize(product.product_name||product.product_name_en)}|${normalize(product.brands)}|${normalize(product.quantity)}`;
        if(product.code&&!String(product.code).startsWith("manual:")&&seenVariant.has(variant))return false;
        seenVariant.add(variant);
        return true
      }).map(entry=>entry.product)
  }
  function open(){
    return new Promise((resolve,reject)=>{
      if(typeof indexedDB==="undefined"){reject(new Error("Product database is unavailable"));return}
      const request=indexedDB.open("shoppinghelper-products",2);
      request.onupgradeneeded=event=>{
        const db=request.result;
        if(event.oldVersion===0){db.createObjectStore("products",{keyPath:"id"});return}
        const store=request.transaction.objectStore("products"),existing=store.getAll();
        existing.onsuccess=()=>{
          store.clear();
          for(const record of existing.result){
            if(record.product?.code)store.put({id:productKey(record.product.code),product:record.product})
          }
        }
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error("Could not open product database"));
      request.onblocked=()=>reject(new Error("Product database upgrade is blocked"))
    })
  }
  async function readAll(){
    const db=await open();
    try{
      return await new Promise((resolve,reject)=>{
        const transaction=db.transaction("products","readonly"),request=transaction.objectStore("products").getAll();
        request.onsuccess=()=>resolve(request.result.map(record=>record.product));
        transaction.onabort=transaction.onerror=()=>reject(transaction.error||new Error("Could not read product database"))
      })
    }finally{db.close()}
  }
  async function save(products){
    const records=products.filter(product=>product&&product.code&&(product.product_name||product.product_name_en))
      .map(product=>({id:productKey(product.code),product}));
    if(!records.length)return;
    const db=await open();
    try{
      await new Promise((resolve,reject)=>{
        const transaction=db.transaction("products","readwrite"),store=transaction.objectStore("products");
        for(const record of records)store.put(record);
        transaction.oncomplete=()=>resolve();
        transaction.onabort=transaction.onerror=()=>reject(transaction.error||new Error("Could not save product database"))
      })
    }finally{db.close()}
  }
  function manualProduct(name,aisleId){
    const clean=String(name||"").trim().replace(/\s+/g," ");
    if(!normalize(clean))throw new Error("Enter a product name.");
    return{code:`manual:${normalize(clean)}`,product_name:clean,manual:true,aisleId}
  }
  return{normalize,productKey,score,rank,readAll,save,manualProduct}
});
