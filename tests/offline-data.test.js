const test=require("node:test");
const assert=require("node:assert/strict");
const offlineData=require("../offline-data.js");
const {fallbackProducts}=offlineData;

test("bundled product examples are tagged for each supported supermarket",()=>{
  assert.equal(Object.hasOwn(offlineData,"fallbackMeals"),false);
  for(const product of fallbackProducts){
    assert.ok(product.offlineExample);
    for(const store of ["tesco","sainsbury-s","asda","morrisons","aldi","lidl","waitrose"]){
      assert.ok(product.stores_tags.includes(store),`${product.product_name} missing ${store}`)
    }
  }
});
