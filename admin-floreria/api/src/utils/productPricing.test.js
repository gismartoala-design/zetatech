const assert = require('node:assert/strict');
const { getProductOffer, resolveFakeDiscountProductIds } = require('./productPricing');
const { quoteStorefrontOrder } = require('../services/storefrontQuote');
const now = new Date('2026-10-12T12:00:00Z');
const offer = (percent, overrides={}) => ({ discounts: { id:1, percent, percent_value:percent/100, is_active:true, ...overrides } });
const product = { id:'fixture', name:'Audífonos de prueba', price:100, stock:10, discounts_products:[offer(20)] };
assert.deepEqual(getProductOffer(product,now), { originalPrice:100, currentPrice:80, discountPercent:20, offerActive:true });
assert.equal(getProductOffer({...product,discounts_products:[offer(20,{is_active:false})]},now).offerActive,false);
assert.equal(getProductOffer({...product,discounts_products:[offer(20,{ends_at:'2026-10-11'})]},now).offerActive,false);
assert.equal(getProductOffer({...product,discounts_products:[offer(20,{starts_at:'2026-10-13'})]},now).offerActive,false);
assert.equal(getProductOffer({...product,discounts_products:[offer(20,{code:'CUPON'})]},now).offerActive,false);
assert.equal(getProductOffer({...product,discounts_products:[offer(20,{uses:2,max_uses:2})]},now).offerActive,false);
assert.equal(getProductOffer({...product,discounts_products:[offer(20,{stackable:true}),offer(10,{id:2,stackable:true})]},now).currentPrice,72);
assert.equal(getProductOffer({...product,discounts_products:[offer(20,{stackable:false}),offer(10,{id:2,priority:2})]},now).currentPrice,90);
assert.equal(getProductOffer({...product,hasVariants:true,variants:[{price:50,isDefault:true}]},now).currentPrice,40);

// El precio tachado de vitrina solo va en unos pocos productos.
const catalogo = Array.from({ length: 12 }, (_, index) => ({ id: `producto-${index}` }));
const elegidos = resolveFakeDiscountProductIds(catalogo);
assert.equal(elegidos.size, 3, 'sin marcas del admin, la tienda elige exactamente 3');
assert.deepEqual([...resolveFakeDiscountProductIds([...catalogo].reverse())], [...elegidos], 'la elección no depende del orden del catálogo');
assert.deepEqual([...resolveFakeDiscountProductIds(catalogo)], [...elegidos], 'la misma elección en cada petición: el precio no cambia entre pantallas');
assert.equal(resolveFakeDiscountProductIds(catalogo.slice(0, 2)).size, 2, 'con menos productos que el cupo, no inventa ninguno');
assert.deepEqual(
  [...resolveFakeDiscountProductIds(catalogo.map((p, index) => (index === 7 ? { ...p, fakeDiscountEnabled: true } : p)))],
  ['producto-7'],
  'si el admin marca productos, manda su elección y la automática se apaga',
);
assert.equal(
  resolveFakeDiscountProductIds(catalogo.map((p) => ({ ...p, fakeDiscountEnabled: false }))).size,
  0,
  'si el admin los desmarca todos, ninguno muestra precio tachado',
);
assert.equal(getProductOffer({ ...product, discounts_products: [] }, now, { fakeDisplay: false }).offerActive, false, 'un producto fuera de la selección no muestra precio tachado');
assert.equal(getProductOffer({ ...product, discounts_products: [] }, now, { fakeDisplay: true, displayDiscountPercent: 25 }).originalPrice, 133.33, 'uno dentro de la selección sí, con el % configurado');

async function verifyQuote() {
  const db = { company:{findMany:async()=>[{id:'company',settings:{paymentSettings:{shippingSectorRates:[{sector:'Urdesa',cost:3}]}}}]},product:{findMany:async()=>[product]} };
  const quote = await quoteStorefrontOrder(db,{items:[{productId:'fixture',quantity:2,price:1}],sector:'Urdesa'});
  assert.equal(quote.items[0].price,80);
  assert.equal(quote.total,163);
  console.log('PASS: current/previous prices, expired/inactive/future/code-only offers, usage limits, priority, stackable offers, variants, server-calculated sale price in checkout, showcase discount limited to a few stable products. No real database writes.');
}
verifyQuote().catch(error=>{console.error(error);process.exitCode=1;});
