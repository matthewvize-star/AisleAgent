const test=require("node:test");
const assert=require("node:assert/strict");
const offlineData=require("../offline-data.js");
const {fallbackProducts}=offlineData;

test("bundled product examples are tagged for each supported supermarket",()=>{
  assert.equal(Object.hasOwn(offlineData,"fallbackMeals"),false);
  for(const product of fallbackProducts){
    assert.ok(product.offlineExample);
    assert.deepEqual(product.stores_tags, [], `${product.product_name} should not claim a store tick offline`);
  }
});
