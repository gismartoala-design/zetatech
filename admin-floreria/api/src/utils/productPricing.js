// Cuando un producto no tiene ninguna oferta real configurada, la tienda
// igual muestra un precio "antes" tachado para que la tarjeta siempre luzca
// con descuento y genere expectativa de compra. Lo que se cobra no cambia:
// solo se infla el precio tachado a partir del precio real. Por eso este
// porcentaje es puramente de presentación y nunca debe usarse para calcular
// el total de un pedido (eso sigue viviendo en discountRules.js).
// El valor por defecto es solo el respaldo si el admin aún no configuró uno
// propio (ver Company.settings.storeDisplayDiscountPercent): el % mostrado
// debe ajustarse según la capacidad real de responder a ese precio en el
// mercado, no quedar fijo para siempre.
const FALLBACK_DISPLAY_DISCOUNT_PERCENT = 20;

// Si todo el catálogo luce el mismo -20%, deja de generar expectativa y resta
// credibilidad: el precio tachado solo va en unos pocos productos.
const FAKE_DISCOUNT_PRODUCT_COUNT = 3;

function hashProductId(id) {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Qué productos muestran el precio de antes/ahora de vitrina. Manda lo que el
 * admin marque en el panel; mientras no marque ninguno, la tienda elige sola
 * unos pocos. La elección sale del id, así que es la misma en el home, en el
 * catálogo y en cada filtro: el precio no puede cambiar de una pantalla a otra.
 */
function resolveFakeDiscountProductIds(catalog, count = FAKE_DISCOUNT_PRODUCT_COUNT) {
  const marcados = catalog.filter((product) => product.fakeDiscountEnabled === true);
  if (marcados.length > 0) return new Set(marcados.map((product) => String(product.id)));

  return new Set(
    catalog
      .filter((product) => product.fakeDiscountEnabled !== false)
      .map((product) => String(product.id))
      .sort((a, b) => hashProductId(a) - hashProductId(b) || (a < b ? -1 : 1))
      .slice(0, count),
  );
}

function getProductOffer(product, now = new Date(), { fakeDisplay = false, displayDiscountPercent } = {}) {
  const variant = product.hasVariants ? product.variants?.find(v => v.isDefault) || product.variants?.[0] : null;
  const originalPrice = Number(variant ? variant.price : product.price || 0);
  const discounts = (product.discounts_products || []).map(row => row.discounts).filter(discount => {
    if (!discount || discount.is_active === false || discount.code) return false;
    if (discount.starts_at && !(new Date(discount.starts_at) <= now)) return false;
    if (discount.ends_at && !(new Date(discount.ends_at) >= now)) return false;
    if (discount.max_uses != null && Number(discount.uses || 0) >= Number(discount.max_uses)) return false;
    const percent = Number(discount.percent_value ?? Number(discount.percent || 0) / 100);
    return Number.isFinite(percent) && percent > 0 && percent < 1;
  }).sort((a,b) => Number(b.priority || 0) - Number(a.priority || 0) || Number(b.percent_value || b.percent / 100) - Number(a.percent_value || a.percent / 100) || Number(a.id) - Number(b.id));
  const applied = discounts.some(d => !d.stackable) ? discounts.slice(0,1) : discounts;
  const currentPrice = Math.round(applied.reduce((price,discount) => price * (1 - Number(discount.percent_value ?? Number(discount.percent || 0) / 100)), originalPrice) * 100) / 100;
  const realOfferActive = currentPrice < originalPrice && currentPrice > 0;

  // El admin puede apagar el descuento fantasma por producto (ej. productos ya
  // posicionados en el precio mínimo) y/o fijar su propio porcentaje, que
  // manda sobre el ajuste general de la tienda.
  const productFakeDisplay = product.fakeDiscountEnabled !== false && fakeDisplay;
  if (realOfferActive || !productFakeDisplay || currentPrice <= 0) {
    return { originalPrice, currentPrice: realOfferActive ? currentPrice : originalPrice, discountPercent: realOfferActive ? Math.round((1 - currentPrice / originalPrice) * 100) : 0, offerActive: realOfferActive };
  }

  const productPercent = Number(product.fakeDiscountPercent);
  const percent = Number.isFinite(productPercent) && productPercent > 0 && productPercent < 100
    ? productPercent
    : Number.isFinite(displayDiscountPercent) && displayDiscountPercent > 0 && displayDiscountPercent < 100
      ? displayDiscountPercent
      : FALLBACK_DISPLAY_DISCOUNT_PERCENT;
  const fakeOriginalPrice = Math.round((currentPrice / (1 - percent / 100)) * 100) / 100;
  return { originalPrice: fakeOriginalPrice, currentPrice, discountPercent: percent, offerActive: true };
}
module.exports = {
  getProductOffer,
  resolveFakeDiscountProductIds,
  FALLBACK_DISPLAY_DISCOUNT_PERCENT,
  FAKE_DISCOUNT_PRODUCT_COUNT,
};
