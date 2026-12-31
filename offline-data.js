(function(root,factory){
  const data=factory();
  if(typeof module==="object"&&module.exports)module.exports=data;
  if(root)root.OfflineData=data
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const retailers=["tesco","sainsbury-s","asda","morrisons","aldi","lidl","waitrose"];
  const fallbackProducts=[
    ["Red onions","vegetables","3 pack"],["White onions","vegetables","3 pack"],["Carrots","vegetables","1kg"],["Apples","fruits","6 pack"],["Bananas","fruits","5 pack"],["Potatoes","vegetables","2kg"],
    ["Tomatoes","tomatoes","6 pack"],["Cherry tomatoes","tomatoes","250g"],["Cucumber","cucumbers","1 each"],["Peppers","peppers","3 pack"],["Mushrooms","mushrooms","250g"],["Broccoli","broccoli","350g"],
    ["Cauliflower","vegetables","1 each"],["Spinach","spinach","200g"],["Garlic","garlic","4 pack"],["Ginger","ginger","150g"],["Lemons","lemons","4 pack"],["Oranges","oranges","5 pack"],
    ["Grapes","grapes","500g"],["Strawberries","strawberries","400g"],["Blueberries","blueberries","150g"],["Avocados","avocados","2 pack"],
    ["Chicken breast","poultry","500g"],["Chicken thighs","poultry","650g"],["Salmon fillets","fish","2 pack"],["Cod fillets","fish","2 pack"],["Beef mince","meats","500g"],["Pork sausages","sausages","400g"],
    ["Smoked back bacon","bacon","300g"],["Cooked ham","ham","120g"],["Tuna chunks","canned-tunas","4x145g"],
    ["Semi-skimmed milk","dairy-products","2.27L"],["Whole milk","dairy-products","2.27L"],["Oat milk","plant-milks","1L"],["Cheddar cheese","cheeses","400g"],["Mozzarella","cheeses","125g"],
    ["Butter","dairy-products","250g"],["Free range eggs","eggs","6 pack"],["Free range eggs","eggs","12 pack"],["Natural yogurt","yogurts","500g"],["Double cream","creams","300ml"],
    ["Bread","breads","800g"],["Wholemeal bread","breads","800g"],["Brioche burger buns","breads","4 pack"],["Tortilla wraps","breads","8 pack"],["Croissants","pastries","4 pack"],
    ["Baked beans","baked-beans-in-tomato-sauce","415g"],["Baked beans","baked-beans-in-tomato-sauce","4x415g"],["Red kidney beans","legumes","400g"],["Black beans","legumes","400g"],["Butter beans","legumes","400g"],["Cannellini beans","legumes","400g"],["Green beans","vegetables","220g"],["Chickpeas","legumes","400g"],["Red lentils","legumes","500g"],
    ["Pasta","pastas","500g"],["Spaghetti","pastas","500g"],["Penne pasta","pastas","500g"],["Basmati rice","rice","1kg"],["Long grain rice","rice","1kg"],["Chopped tomatoes","canned-foods","400g"],
    ["Tomato passata","tomato-sauces","500g"],["Tomato puree","tomato-pastes","200g"],["Pasta sauce","pasta-sauces","500g"],["Curry sauce","curry-sauces","500g"],["Coconut milk","coconut-milks","400ml"],
    ["Olive oil","oils","500ml"],["Sunflower oil","oils","1L"],["Soy sauce","soy-sauces","150ml"],["Tomato ketchup","ketchup","460g"],["Mayonnaise","mayonnaise","400ml"],
    ["Peanut butter","peanut-butters","340g"],["Strawberry jam","jams","454g"],["Clear honey","honeys","340g"],["Plain flour","flours","1.5kg"],["Granulated sugar","sugars","1kg"],
    ["Instant coffee","coffees","100g"],["Roasted coffee beans","coffees","200g"],["Tea bags","teas","80 pack"],["Porridge oats","oats","1kg"],["Cornflakes","cereals","500g"],
    ["Chocolate biscuits","chocolate-biscuits","200g"],["Digestive biscuits","biscuits","400g"],["Salted crisps","crisps","6 pack"],["Milk chocolate","chocolates","180g"],
    ["Orange juice","fruit-juices","1L"],["Apple juice","fruit-juices","1L"],["Sparkling water","waters","6x500ml"],["Cola","sodas","6x330ml"],
    ["Frozen peas","frozen-foods","900g"],["Frozen oven chips","frozen-foods","1kg"],["Fish fingers","frozen-foods","10 pack"],["Pepperoni pizza","pizzas","350g"],["Vanilla ice cream","ice-creams","900ml"],
    ["Washing up liquid","cleaning-products","500ml"],["Toilet roll","toilet-papers","9 pack"],["Kitchen roll","paper-towels","2 pack"],["Laundry capsules","laundry-detergents","30 pack"],["Bin liners","household","20 pack"],["Toothpaste","toothpastes","75ml"],
    ["Cow & Gate First Infant Milk","infant-formula","Medium","Cow & Gate","baby",11],
    ["Cow & Gate baby formula","infant-formula","Large","Cow & Gate","baby",13.7],
    ["Aptamil First Infant Milk","infant-formula","Medium","Aptamil","baby",13.5],
    ["SMA First Infant Milk","infant-formula","Medium","SMA","baby",11],
    ["Baby formula","infant-formula","Medium","UK staple","baby",12],
    ["Follow-on milk","infant-formula","Medium","UK staple","baby",12]
  ].map(([name,category,quantity,brand,aisleId,estPrice],index)=>({
    code:`offline-${index+1}`,product_name:name,brands:brand||"UK staple",quantity,
    categories_tags:[`en:${category}`],stores_tags:[],image_front_small_url:"",offlineExample:true,
    ...(aisleId?{aisleId}:{}),
    ...(typeof estPrice==="number"?{_estPrice:estPrice}:{})
  }));
  return{fallbackProducts}
});
