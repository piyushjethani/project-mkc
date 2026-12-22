/**
 * Compute final customer unit selling price from comparative basePrice/MRP and discount rules.
 * Matches frontend `computeProductPricing` behavior.
 */
export function computeDiscountedPrice(basePrice, discountType, discountValue) {
  const mrp = Number(basePrice) || 0;
  const val = Number(discountValue) || 0;

  if (discountType === 'PERCENT' && val > 0 && val < 100) {
    return Math.max(0, Math.round(mrp * (1 - val / 100)));
  }

  if ((discountType === 'FLAT' || discountType === 'FIXED') && val > 0 && val < mrp) {
    return Math.max(0, Math.round(mrp - val));
  }

  return mrp;
}
