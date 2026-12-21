const test=require("node:test");
const assert=require("node:assert/strict");
const catalog=require("../product-catalog.js");

const products=[
  {code:"1",product_name:"Coca-Cola Original Taste",brands:"Coca-Cola",quantity:"330ml"},
  {code:"2",product_name:"Cola Bottles",brands:"Sweet Shop"},
  {code:"3",product_name:"Orange juice",brands:"Example"},
  {code:"4",product_name:"Diet Coca Cola",brands:"Coca Cola"}
];

test("matches punctuation, joined names, brands and spelling mistakes",()=>{
  for(const query of ["coca cola","coca-cola","cocacola","coca colaa","coka cola"]){
    const matches=catalog.rank(products,query);
    assert.ok(matches.some(product=>product.code==="1"),query);
    assert.ok(!matches.some(product=>product.code==="3"),query)
  }
  assert.equal(catalog.rank(products,"sweet shop")[0].code,"2");
  assert.equal(catalog.rank(products,"coca cola")[0].code,"1")
});

test("deduplicates barcodes but preserves different pack sizes and does not require store tags",()=>{
  const variants=[
    ...products,
    {...products[0]},
    {...products[0],code:"5",quantity:"2L"},
    {product_name:"Coca Cola",quantity:"2L"},
    {product_name:"Coca Cola",quantity:"330ml"}
  ];
  const results=catalog.rank(variants,"coca cola");
  assert.equal(results.filter(product=>product.code==="1").length,1);
  assert.ok(results.some(product=>product.code==="5"));
  assert.equal(results.filter(product=>!product.code).length,2)
});

test("manual products have a stable identity and preserve the chosen aisle",()=>{
  const product=catalog.manualProduct("  Coca-Cola   Zero  ","drinks");
  assert.equal(product.product_name,"Coca-Cola Zero");
  assert.equal(product.code,catalog.manualProduct("coca cola zero","drinks").code);
  assert.equal(product.aisleId,"drinks");
  assert.equal(catalog.rank([product],"coca colaa")[0],product);
  assert.throws(()=>catalog.manualProduct(" !!! ","other"),/product name/i)
});

test("database errors are surfaced",async()=>{
  await assert.rejects(catalog.readAll(),/database is unavailable/i);
  await assert.rejects(catalog.save([products[0]]),/database is unavailable/i)
});

test("normalizes equivalent valid UPC and EAN barcodes without merging unrelated codes",()=>{
  assert.equal(catalog.productKey("036000291452"),catalog.productKey("0036000291452"));
  assert.notEqual(catalog.productKey("036000291453"),catalog.productKey("0036000291453"));
  assert.notEqual(catalog.productKey("036000291452"),catalog.productKey("036000291453"));
  assert.equal(catalog.rank([
    {code:"036000291452",product_name:"Milk"},
    {code:"0036000291452",product_name:"Milk"}
  ],"milk").length,1)
});
