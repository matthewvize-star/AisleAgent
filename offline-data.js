(function(root,factory){
  const data=factory();
  if(typeof module==="object"&&module.exports)module.exports=data;
  if(root)root.OfflineData=data
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const retailers=["tesco","sainsbury-s","asda","morrisons","aldi","lidl","waitrose"];
  const fallbackProducts=[
    ["Red onions","vegetables","3 pack"],["Carrots","vegetables","1kg"],["Apples","fruits","6 pack"],["Bananas","fruits","5 pack"],["Potatoes","vegetables","2kg"],
    ["Chicken breast","poultry","500g"],["Salmon fillets","fish","2 pack"],["Beef mince","meats","500g"],["Milk","dairy-products","2L"],["Cheddar cheese","cheeses","400g"],
    ["Butter","dairy-products","250g"],["Eggs","eggs","6 pack"],["Pasta","pastas","500g"],["Rice","rice","1kg"],["Chopped tomatoes","canned-foods","400g"],
    ["Olive oil","oils","500ml"],["Chocolate biscuits","chocolate-biscuits","200g"],["Orange juice","fruit-juices","1L"],["Washing up liquid","cleaning-products","500ml"],
    ["Frozen peas","frozen-foods","900g"],["Bread","breads","800g"],["Natural yogurt","yogurts","500g"]
  ].map(([name,category,quantity],index)=>({
    code:`offline-${index+1}`,product_name:name,brands:"Offline example",quantity,
    categories_tags:[`en:${category}`],stores_tags:retailers,image_front_small_url:"",offlineExample:true
  }));
  return{fallbackProducts}
});
