(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.ProductCatalog=api
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  function normalize(value){
    return String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+&\s+/g," and ").replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ")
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
    // Levenshtein plus adjacent transposition as one edit (tae->tea,
    // mlik->milk), the commonest phone-keyboard typo after a wrong letter.
    const rows=Array.from({length:a.length+1},(_,i)=>[i,...Array(b.length).fill(0)]);
    for(let j=1;j<=b.length;j++)rows[0][j]=j;
    for(let i=1;i<=a.length;i++){
      for(let j=1;j<=b.length;j++){
        rows[i][j]=Math.min(rows[i][j-1]+1,rows[i-1][j]+1,rows[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
        if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])rows[i][j]=Math.min(rows[i][j],rows[i-2][j-2]+1)
      }
    }
    return rows[a.length][b.length]
  }
  function isSubsequence(short,long){
    let i=0;
    for(const ch of long)if(ch===short[i])i++;
    return i===short.length
  }
  function shortTypoPlausible(token,word){
    // A 3-letter token one edit from a word is only trusted when it is
    // clearly the same word mistyped: shared first two letters (tes->tea),
    // a dropped letter (mlk->milk), or swapped letters (tae->tea).
    // Without this, short tokens fuzzy-match half the catalogue.
    let prefix=0;
    while(prefix<token.length&&token[prefix]===word[prefix])prefix++;
    if(prefix>=2)return true;
    if(isSubsequence(token,word)||isSubsequence(word,token))return true;
    return token.length===word.length&&[...token].sort().join("")===[...word].sort().join("")
  }
  function isWholeWordMatch(name,query){
    const n=normalize(name),q=normalize(query);
    if(!n||!q)return false;
    if(n===q)return true;
    const words=nameTokens(n),tokens=queryTokens(q);
    return tokens.length>0&&tokens.every(token=>words.includes(token));
  }
  function isUsualProduct(product){
    return Boolean(product&&(product._sourceKind==="usage"||/^your usuals$/i.test(String(product.brands||"").trim())||String(product.code||"").startsWith("usage:")));
  }
  function packRichness(quantity){
    const q=String(quantity||"").trim();
    return q?1+q.length:0;
  }
  function mergeSearchHit(base,extra){
    const out={...base};
    if(isUsualProduct(base)||isUsualProduct(extra)){
      out.brands="Your usuals";
      if(base._sourceKind==="usage"||extra._sourceKind==="usage")out._sourceKind="usage";
    }
    if(packRichness(extra.quantity)>packRichness(out.quantity))out.quantity=String(extra.quantity||"").trim();
    const extraImg=String(extra.image_front_small_url||"");
    const baseImg=String(out.image_front_small_url||"");
    if(extraImg.startsWith("https://")&&!baseImg.startsWith("https://"))out.image_front_small_url=extraImg;
    if(typeof out._estPrice!=="number"&&typeof extra._estPrice==="number")out._estPrice=extra._estPrice;
    if(typeof extra.price==="number"&&typeof out.price!=="number")out.price=extra.price;
    if(!out.aisleId&&extra.aisleId)out.aisleId=extra.aisleId;
    if((!Array.isArray(out.stores_tags)||!out.stores_tags.length)&&Array.isArray(extra.stores_tags)&&extra.stores_tags.length)out.stores_tags=extra.stores_tags;
    const synthetic=/^(?:price-\d+|offline-\d+|essential-\d+|manual:|recipe:|usage:)/;
    if(synthetic.test(String(out.code||""))&&extra.code&&!synthetic.test(String(extra.code)))out.code=extra.code;
    return out;
  }
  function collapseSearchResults(products){
    const map=new Map(),order=[];
    for(const product of Array.isArray(products)?products:[]){
      const name=normalize(product?.product_name||product?.product_name_en||product?.name);
      if(!name)continue;
      const aisle=normalize(product.aisleId||"");
      const key=`${name}|${aisle}`;
      if(!map.has(key)){map.set(key,{...product});order.push(key)}
      else map.set(key,mergeSearchHit(map.get(key),product));
    }
    return order.map(key=>map.get(key));
  }
  function rankCollapsedResults(products,query,storeMatches=()=>false){
    const q=normalize(query);
    return collapseSearchResults(products).slice().sort((a,b)=>{
      const aUsual=isUsualProduct(a)&&normalize(a.product_name||a.product_name_en)===q;
      const bUsual=isUsualProduct(b)&&normalize(b.product_name||b.product_name_en)===q;
      if(aUsual!==bUsual)return aUsual?-1:1;
      return score(b,query)-score(a,query)||Number(storeMatches(b))-Number(storeMatches(a))||completeness(b)-completeness(a)||String(a.product_name||"").localeCompare(String(b.product_name||""));
    });
  }
  const TOKEN_SYNONYMS={yoghurt:"yogurt",yoghurts:"yogurt",yogurts:"yogurt",nappies:"nappy",diapers:"nappy",diaper:"nappy",filo:"filous",paracetomol:"paracetamol",acetaminophen:"paracetamol",tylenol:"paracetamol",formula:"formula",biscuits:"biscuit",crisps:"crisp"};
  function canonToken(token){
    let t=TOKEN_SYNONYMS[token]||token;
    if(t.length>4&&t.endsWith("ies"))t=t.slice(0,-3)+"y";
    else if(t.length>4&&t.endsWith("oes"))t=t.slice(0,-2);
    else if(t.length>3&&t.endsWith("s")&&!/(ss|us|is)$/.test(t))t=t.slice(0,-1);
    return TOKEN_SYNONYMS[t]||t;
  }
  function queryTokens(query){
    return normalize(query).split(" ").filter(t=>t&&t!=="and"&&t!=="the"&&t!=="&").map(canonToken);
  }
  function nameTokens(text){
    return normalize(text).split(" ").filter(t=>t&&t!=="and"&&t!=="the").map(canonToken);
  }
  function score(product,query){
    const q=normalize(query),name=normalize(product.product_name||product.product_name_en),brand=normalize(product.brands);
    if(!q||!name)return 0;
    const qDigits=q.replace(/\s+/g,""),codeDigits=String(product.code||"").replace(/\D/g,"");
    if(/^\d{6,}$/.test(qDigits)&&codeDigits&&(codeDigits===qDigits||codeDigits.replace(/^0+/,"")===qDigits.replace(/^0+/,"")))return 300;
    const tokens=queryTokens(query);
    if(!tokens.length)return 0;
    const words=nameTokens(`${name} ${brand}`);
    const nameWords=nameTokens(name);
    if(nameWords.join(" ")===tokens.join(" "))return 200;
    if(tokens.every(token=>nameWords.includes(token)))return 160;
    if(nameWords.join(" ").startsWith(tokens.join(" ")))return 80;
    let total=0;
    for(const token of tokens){
      let best=0;
      for(const word of words){
        if(word===token){best=1;break}
        if(word.startsWith(token)&&token.length>=2){best=Math.max(best,.9);continue}
        if(token.startsWith(word)&&word.length>=4){best=Math.max(best,.85);continue}
        // One typo allowed from 3 letters up ("tes bags" -> Tea bags);
        // 3-letter tokens need the extra shortTypoPlausible check below.
        const maxEdits=token.length>=7?2:token.length>=3?1:0;
        // Fuzzy only within same initial letter: stops "nappies" matching "apples".
        if(maxEdits&&word[0]===token[0]&&Math.abs(word.length-token.length)<=maxEdits){
          const edits=distance(token,word);
          if(edits<=maxEdits&&(token.length>3||shortTypoPlausible(token,word))){
            // Exact token + typo token ("bags" + "tes") still scores well
            // below an all-exact match, so correct spellings rank first.
            best=Math.max(best,(1-edits/Math.max(token.length,word.length))*(token.length===3?.92:1))
          }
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
    const seen=new Map(),seenVariant=new Map();
    return products.map(product=>({product,score:score(product,query),info:completeness(product)}))
      .filter(entry=>entry.score>0)
      .sort((a,b)=>b.score-a.score||Number(storeMatches(b.product))-Number(storeMatches(a.product))||b.info-a.info||String(a.product.product_name||a.product.product_name_en).localeCompare(String(b.product.product_name||b.product.product_name_en)))
      .filter(({product})=>{
        const key=product.code?productKey(product.code):`name:${normalize(product.product_name||product.product_name_en)}:${normalize(product.brands)}:${normalize(product.quantity)}`;
        const variant=`${normalize(product.product_name||product.product_name_en)}|${normalize(product.brands)}|${normalize(product.quantity)}`;
        // Duplicates merge into the kept entry instead of vanishing, so a
        // price/aisle/image only the duplicate carries (e.g. the Tea bags
        // essential's estimate vs the offline entry) is not lost.
        const kept=seen.get(key)||(product.code&&!String(product.code).startsWith("manual:")?seenVariant.get(variant):null);
        if(kept){Object.assign(kept,mergeSearchHit(kept,product));return false}
        seen.set(key,product);
        seenVariant.set(variant,product);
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
      .map(product=>({id:productKey(product.code),product,savedAt:Date.now()}));
    if(!records.length)return;
    const db=await open();
    try{
      await new Promise((resolve,reject)=>{
        const transaction=db.transaction("products","readwrite"),store=transaction.objectStore("products");
        for(const record of records)store.put(record);
        transaction.oncomplete=()=>resolve();
        transaction.onabort=transaction.onerror=()=>reject(transaction.error||new Error("Could not save product database"))
      });
      const all=await new Promise((resolve,reject)=>{
        const transaction=db.transaction("products","readonly"),request=transaction.objectStore("products").getAll();
        request.onsuccess=()=>resolve(request.result||[]);
        transaction.onabort=transaction.onerror=()=>reject(transaction.error||new Error("Could not read product database"));
      });
      if(all.length>500){
        const ordered=all.slice().sort((a,b)=>(a.savedAt||0)-(b.savedAt||0));
        const drop=ordered.slice(0, all.length-500);
        await new Promise((resolve,reject)=>{
          const transaction=db.transaction("products","readwrite"),store=transaction.objectStore("products");
          for(const rec of drop)store.delete(rec.id);
          transaction.oncomplete=()=>resolve();
          transaction.onabort=transaction.onerror=()=>reject(transaction.error||new Error("Could not trim product database"));
        });
      }
    }finally{db.close()}
  }
  function manualProduct(name,aisleId){
    const clean=String(name||"").trim().replace(/\s+/g," ");
    if(!normalize(clean))throw new Error("Enter a product name.");
    return{code:`manual:${normalize(clean)}`,product_name:clean,manual:true,aisleId}
  }
  const FALLBACK_AISLE_TITLES={
    fruit:"Fruit & veg",
    meat:"Meat & fish",
    dairy:"Cheese, milk & dairy",
    bakery:"Bakery, bread & cakes",
    cupboard:"World foods, tins & pasta",
    breakfast:"Jam, sugar, baking & eggs",
    hotdrinks:"Cereal, tea & coffee",
    treats:"Crisps, biscuits & chocolate",
    drinks:"Soft drinks & juice",
    alcohol:"Beer, wine & spirits",
    frozen:"Frozen",
    chilled:"Deli, ready meals & pizza",
    house:"Household",
    health:"Health & beauty",
    baby:"Baby & toddler",
    pets:"Pets",
    other:"Other"
  };
  function formatTagFallback(tags){
    if(!Array.isArray(tags)||!tags.length)return"";
    const preferred=tags.find(t=>/^en:/i.test(String(t)))||tags[0];
    const clean=String(preferred||"").replace(/^[a-z]{2}:/i,"").replace(/[-_]+/g," ").trim();
    if(!clean||/^(groceries|food|foods|beverages|plant-based-foods-and-beverages)$/i.test(clean))return"";
    return clean.charAt(0).toUpperCase()+clean.slice(1);
  }
  function resolveCategoryLabel(product,options={}){
    if(!product)return"Other";
    const explicitCategory=String(product.category||"").trim();
    if(explicitCategory)return explicitCategory;
    const name=String(product.product_name||product.product_name_en||product.name||"").trim();
    const tags=Array.isArray(product.categories_tags)?product.categories_tags:[];
    const unit=String(product.unit||"");
    let aisleId=String(product.aisleId||"").trim();
    if(!aisleId&&typeof options.assignAisle==="function"){
      try{aisleId=String(options.assignAisle(name,tags,unit)||"").trim()}catch{}
    }
    if(aisleId&&aisleId!=="other"){
      if(typeof options.aisleTitle==="function"){
        const titled=String(options.aisleTitle(aisleId)||"").trim();
        if(titled)return titled;
      }
      if(FALLBACK_AISLE_TITLES[aisleId])return FALLBACK_AISLE_TITLES[aisleId];
    }
    const tagFallback=formatTagFallback(tags);
    if(tagFallback)return tagFallback;
    if(aisleId&&typeof options.aisleTitle==="function"){
      const titled=String(options.aisleTitle(aisleId)||"").trim();
      if(titled)return titled;
    }
    return FALLBACK_AISLE_TITLES[aisleId||"other"]||"Other";
  }
  function buildPriceItems(priceItems){
    if(!priceItems||typeof priceItems!=="object")return[];
    return Object.entries(priceItems).map(([key,info],idx)=>{
      const title=String(key||"").replace(/\b[a-z]/g,c=>c.toUpperCase()).trim();
      if(!title)return null;
      return{
        code:`price-${idx+1}`,
        product_name:title,
        brands:info&&info.count>=2?"UK reported price":"UK guide",
        quantity:"",
        categories_tags:[],
        stores_tags:[],
        offlineExample:true,
        ...(info&&typeof info.price==="number"?{_estPrice:info.price}:{})
      };
    }).filter(Boolean);
  }
  function isDuplicateEntry(candidate,existingEntries,normalizeFn){
    const normFn=typeof normalizeFn==="function"?normalizeFn:normalize;
    const list=Array.isArray(existingEntries)?existingEntries:[];
    if(!candidate||!list.length)return false;
    const rawName=typeof candidate==="string"?candidate:(candidate.product_name||candidate.product_name_en||candidate.name||"");
    const candNorm=normFn(rawName);
    const candClean=normalize(rawName);
    const candCode=typeof candidate==="object"?String(candidate.code||candidate.productCode||"").trim():"";
    const hasRealCode=Boolean(candCode&&!/^(?:price-\d+|offline-\d+|essential-\d+|manual:|recipe:|usage:)/.test(candCode));
    for(const existing of list){
      if(!existing)continue;
      const exCode=typeof existing==="object"?String(existing.productCode||existing.code||"").trim():"";
      if(hasRealCode&&exCode&&productKey(exCode)===productKey(candCode))return true;
      const exName=typeof existing==="string"?existing:(existing.name||existing.product_name||existing.product_name_en||"");
      if(candNorm&&normFn(exName)===candNorm)return true;
      if(candClean&&normalize(exName)===candClean)return true;
    }
    return false;
  }
  function buildCustomAddLabel(query,targetLabel="list"){
    const clean=String(query||"").trim();
    if(!clean)return"";
    const target=String(targetLabel||"list").trim()||"list";
    return`+ Add “${clean}” to ${target}`;
  }
  const RETAILER_PATTERNS={
    tesco:{tags:["tesco"],regex:/\btesco(?:'s|’s|s)?\b/i},
    sainsburys:{tags:["sainsbury-s","sainsburys","sainsbury"],regex:/\bsainsbury/i},
    asda:{tags:["asda"],regex:/\basda\b/i},
    morrisons:{tags:["morrisons","morrison"],regex:/\bmorrisons?\b/i},
    aldi:{tags:["aldi"],regex:/\baldi\b/i},
    lidl:{tags:["lidl"],regex:/\blidl\b/i},
    waitrose:{tags:["waitrose"],regex:/\bwaitrose\b/i},
    "marks-and-spencer":{tags:["marks-and-spencer","marks-spencer","m-s"],regex:/\b(?:marks\s*(?:&|and)\s*spencer|m\s*&\s*s)\b/i},
    coop:{tags:["co-op","coop"],regex:/\bco-?op\b/i},
    iceland:{tags:["iceland"],regex:/\biceland\b/i},
    supervalu:{tags:["supervalu","super-valu"],regex:/\bsuper\s*valu\b/i},
    centra:{tags:["centra"],regex:/\bcentra\b/i},
    ocado:{tags:["ocado"],regex:/\bocado\b/i}
  };
  function normalizeStoreTag(tag){
    return String(tag||"").toLowerCase().replace(/^[a-z]{2}:/i,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  }
  function mentionsCompetingRetailer(product,storeId){
    const cleanId=String(storeId||"").trim().toLowerCase();
    const haystack=`${product?.product_name||product?.product_name_en||product?.name||""} ${product?.brands||""} ${product?.store||""}`.trim();
    if(!haystack)return false;
    for(const[rid,def] of Object.entries(RETAILER_PATTERNS)){
      if(rid!==cleanId&&def.regex.test(haystack))return true;
    }
    return false;
  }
  function matchesStoreFilter(product,storeId,retailersMap){
    if(!product)return false;
    const cleanId=String(storeId||"").trim().toLowerCase();
    if(!cleanId)return true;
    if(mentionsCompetingRetailer(product,cleanId))return false;
    const sourceKind=String(product._sourceKind||"");
    const code=String(product.code||"");
    if(sourceKind==="usage"||sourceKind==="recipe"||sourceKind==="price"||sourceKind==="essential"||sourceKind==="scanned"||product.manual||product.offlineExample||product.storeUnverified||code.startsWith("manual:")||code.startsWith("recipe:")||code.startsWith("usage:")||code.startsWith("price-")||code.startsWith("offline-")||code.startsWith("essential-")){
      return true;
    }
    const allowed=[...(retailersMap?.[cleanId]?.tags||[]),...(RETAILER_PATTERNS[cleanId]?.tags||[])].map(normalizeStoreTag).filter(Boolean);
    const productTags=(Array.isArray(product.stores_tags)?product.stores_tags:[]).map(normalizeStoreTag).filter(Boolean);
    const haystack=`${product.product_name||product.product_name_en||product.name||""} ${product.brands||""}`;
    const textMatchesCurrent=Boolean(RETAILER_PATTERNS[cleanId]?.regex?.test(haystack));
    if(allowed.length){
      if(textMatchesCurrent)return true;
      if(!productTags.length)return false;
      return productTags.some(tag=>allowed.some(a=>tag===a||tag.startsWith(a+"-")));
    }
    if(productTags.length){
      const customSlug=cleanId.replace(/^custom-/,"").replace(/-[a-z0-9]{4}$/,"");
      return customSlug.length>=3&&productTags.some(tag=>tag.includes(customSlug));
    }
    return true;
  }

  // Built-in UK essentials: expected staples that Open Food Facts (food-only,
  // store-tagged) often misses - baby formula, pharmacy basics, branded kids'
  // yoghurts. Always available offline; remote/store matches rank alongside.
  const ESSENTIAL_PRODUCTS=[
    ["Petits Filous yoghurts","Petits Filous","dairy","yogurts"],
    ["Fromage frais","UK staple","dairy","yogurts"],
    // Formula prices are owner-checked UK shelf estimates (31 Dec 2026):
    // Cow & Gate ~£11 medium / ~£13.70 large. Without these the estimator
    // fell back to generic milk (£1.65) / baby-aisle (£3) defaults.
    ["Cow & Gate First Infant Milk","Cow & Gate","baby","infant-formula","Medium",11],
    ["Cow & Gate baby formula","Cow & Gate","baby","infant-formula","Large",13.7],
    ["Aptamil First Infant Milk","Aptamil","baby","infant-formula","Medium",13.5],
    ["SMA First Infant Milk","SMA","baby","infant-formula","Medium",11],
    ["Baby formula","UK staple","baby","infant-formula","Medium",12],
    ["Follow-on milk","UK staple","baby","infant-formula","Medium",12],
    ["Nappies","UK staple","baby","nappies"],
    ["Baby wipes","UK staple","baby","baby"],
    ["Paracetamol","UK staple","health","personal-care"],
    ["Ibuprofen","UK staple","health","personal-care"],
    ["Calpol (paracetamol)","Calpol","health","personal-care"],
    ["Antihistamines","UK staple","health","personal-care"],
    ["Plasters","UK staple","health","personal-care"],
    ["Sanitary towels","UK staple","health","hygiene"],
    ["Tampons","UK staple","health","hygiene"],
    ["Toothpaste","UK staple","health","oral-hygiene"],
    ["Shampoo","UK staple","health","shampoos"],
    ["Deodorant","UK staple","health","deodorants"],
    // Appended last so existing essential-N codes keep their meaning.
    // Tea bags also lives in offline-data; as an essential it survives the
    // remote-results merge and any store filter (Sainsbury's included),
    // and carries the price estimate the offline entry lacks.
    ["Tea bags","UK staple","hotdrinks","teas","80 pack",2]
  ].map(([name,brand,aisleId,cat,quantity,estPrice],i)=>({
    code:`essential-${i+1}`,product_name:name,brands:brand,quantity:quantity||"",
    categories_tags:[`en:${cat}`],stores_tags:[],image_front_small_url:"",
    aisleId,offlineExample:true,_sourceKind:"essential",
    ...(typeof estPrice==="number"?{_estPrice:estPrice}:{})
  }));
  // Real products scanned in-store by the owner (30 Dec 2026), deduped and
  // name-cleaned, barcodes attached so search/scan finds them offline.
  // Short codes (03314500, 03232545, 220634013164) are variable-weight /
  // short in-store codes: kept verbatim, matched exactly (leading zeros
  // ignored), never fuzzy-matched against other codes.
  const SCANNED_PRODUCTS=[
    ["5449000240248","Coca-Cola Cherry Zero","Coca-Cola","drinks","beverages-and-beverages-preparations"],
    ["5900852035500","Cow & Gate Milk","Cow & Gate","baby","baby-foods","Medium",11],
    ["5059697707209","Tesco Finest Triple Cooked Beef Basted Oven Chips","Tesco Finest","frozen","frozen-foods"],
    ["072417143700","Jammie Dodgers Raspberry Flavour Shortcake Biscuits","Jammie Dodgers","treats","snacks"],
    ["7622300315283","Oreo Original","Oreo","treats","snacks"],
    ["3329770051539","Petits Filous Raspberry & Strawberry Fromage Frais","Yoplait","dairy","dairies"],
    ["5000436589341","Milk","Tesco","dairy","dairies"],
    ["5052319996036","Bacon","Tesco","meat","meats-and-their-products"],
    ["5057624360664","Richmond Sausages","Richmond","meat","meats-and-their-products"],
    ["5053947859342","Nice Sausages","Tesco","meat","meats-and-their-products"],
    ["220634013164","Smoked Gammon Joint","","meat","meats-and-their-products"],
    ["03314500","Sweet Potatoes","Tesco","fruit","plant-based-foods-and-beverages"],
    ["03232545","Butternut Squash","Tesco","fruit","plant-based-foods-and-beverages"],
    ["5059697254581","Tesco Pineapple Slices in Juice","Tesco","cupboard","canned-foods"],
    ["5018374888341","Eggs","Tesco","breakfast","eggs-and-their-products"],
    ["5057545745946","Tesco Chopped Tomatoes","Tesco","cupboard","canned-foods"],
    ["5000157024671","Heinz Beans","Heinz","cupboard","canned-foods"],
    ["5057008025165","Golden Vegetable Rice","Tesco","cupboard","plant-based-foods-and-beverages"]
  ].map(([code,name,brand,aisleId,cat,quantity,estPrice])=>({
    code,product_name:name,brands:brand,quantity:quantity||"",
    categories_tags:[`en:${cat}`],stores_tags:[],image_front_small_url:"",
    aisleId,offlineExample:true,_sourceKind:"scanned",
    ...(typeof estPrice==="number"?{_estPrice:estPrice}:{}),
    ...(["03314500","03232545","220634013164"].includes(code)?{shortCode:true}:{})
  }));
  function findByCode(code){
    const clean=String(code||"").replace(/\s+/g,"");
    if(!clean)return null;
    const exact=SCANNED_PRODUCTS.find(p=>p.code===clean);
    if(exact)return{...exact};
    const stripped=clean.replace(/^0+/,"");
    if(!stripped)return null;
    const loose=SCANNED_PRODUCTS.filter(p=>p.code.replace(/^0+/,"")===stripped);
    return loose.length===1?{...loose[0]}:null;
  }
  function mergeCatalogCandidates(sources,query,options={}){
    const cleanQuery=String(query||"").trim();
    if(!cleanQuery)return[];
    const limit=Math.max(1,Number(options.limit)||24);
    const storeId=String(options.storeId||"").trim().toLowerCase();
    const retailersMap=options.retailers||null;
    const storeMatches=typeof options.storeMatches==="function"?options.storeMatches:(p)=>matchesStoreFilter(p,storeId,retailersMap);
    const src=sources||{};
    const pool=[];
    const pushProduct=(item,sourceKind)=>{
      if(!item)return;
      const productName=String(item.product_name||item.product_name_en||item.name||"").trim();
      if(!productName)return;
      const enriched={
        ...item,
        product_name:productName,
        product_name_en:String(item.product_name_en||productName).trim(),
        brands:String(item.brands||"").trim(),
        quantity:String(item.quantity||"").trim(),
        categories_tags:Array.isArray(item.categories_tags)?item.categories_tags:[],
        stores_tags:Array.isArray(item.stores_tags)?item.stores_tags:[],
        _sourceKind:item._sourceKind||sourceKind||"catalog"
      };
      if(storeId&&!matchesStoreFilter(enriched,storeId,retailersMap))return;
      pool.push(enriched);
    };
    if(Array.isArray(src.remote))src.remote.forEach(p=>pushProduct(p,"remote"));
    if(Array.isArray(src.saved))src.saved.forEach(p=>pushProduct(p,"saved"));
    if(Array.isArray(src.offline))src.offline.forEach(p=>pushProduct(p,"offline"));
    if(Array.isArray(src.prices))src.prices.forEach(p=>pushProduct(p,"price"));
    if(Array.isArray(src.usage))src.usage.forEach(p=>pushProduct(p,"usage"));
    if(Array.isArray(src.recipes))src.recipes.forEach(p=>pushProduct(p,"recipe"));
    if(options.includeEssentials!==false)ESSENTIAL_PRODUCTS.forEach(p=>pushProduct(p,"essential"));
    if(options.includeScanned!==false)SCANNED_PRODUCTS.forEach(p=>pushProduct(p,"scanned"));

    const ranked=rank(pool,cleanQuery,storeMatches);
    const prepared=[];
    for(const item of ranked){
      const aisleId=item.aisleId||(typeof options.assignAisle==="function"?options.assignAisle(item.product_name,item.categories_tags,item.unit||""):"other");
      const category=resolveCategoryLabel({...item,aisleId},options);
      prepared.push({...item,aisleId,category});
    }
    const collapsed=rankCollapsedResults(prepared,cleanQuery,storeMatches);
    if(Number.isFinite(limit)&&limit>0&&options.capResults===true)return collapsed.slice(0,limit);
    return collapsed;
  }
  return{normalize,productKey,score,rank,ESSENTIAL_PRODUCTS,SCANNED_PRODUCTS,findByCode,queryTokens,readAll,save,manualProduct,resolveCategoryLabel,buildPriceItems,isDuplicateEntry,buildCustomAddLabel,RETAILER_PATTERNS,mentionsCompetingRetailer,matchesStoreFilter,mergeCatalogCandidates,collapseSearchResults,rankCollapsedResults,isWholeWordMatch}
});
