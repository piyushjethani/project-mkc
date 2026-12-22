export const SHIPPING_CHARGE_MODE_LABELS = {
  PER_UNIT: 'Per Product Unit',
  PER_LINE: 'Per Product Line',
  PER_ORDER: 'Per Order',
};

export function normalizeShippingChargeMode(mode) {
  const upper = String(mode || 'PER_UNIT').trim().toUpperCase();
  return ['PER_UNIT', 'PER_LINE', 'PER_ORDER'].includes(upper) ? upper : 'PER_UNIT';
}

/**
 * Pure frontend preview calculator mirroring backend `deliveryCharge.service.js`.
 * Backend always remains the single source of truth during checkout & order creation.
 */
export function previewDeliveryCharge({ items = [], settings = null } = {}) {
  const defaultDeliveryCharge = Math.max(0, Number(settings?.defaultDeliveryCharge ?? 0));
  const freeShippingEnabled =
    settings?.freeShippingEnabled !== undefined ? Boolean(settings.freeShippingEnabled) : true;
  const freeShippingThreshold = Math.max(0, Number(settings?.freeShippingThreshold ?? 0));
  const shippingChargeMode = normalizeShippingChargeMode(settings?.shippingChargeMode);

  if (!Array.isArray(items) || items.length === 0) {
    return {
      subtotal: 0,
      deliveryCharge: 0,
      rawDeliveryChargeBeforeThreshold: 0,
      isFreeShipping: true,
      freeShippingReason: 'EMPTY_CART',
      freeShippingEnabled,
      freeShippingThreshold,
      amountRemainingForFreeShipping: freeShippingEnabled ? freeShippingThreshold : 0,
      defaultDeliveryCharge,
      shippingChargeMode,
      shippingChargeModeLabel: SHIPPING_CHARGE_MODE_LABELS[shippingChargeMode],
      chargeableUnits: 0,
      chargeableLines: 0,
      items: [],
    };
  }

  let subtotal = 0;
  let chargeableUnits = 0;
  let chargeableLines = 0;
  let rawDelivery = 0;

  const lineBreakdowns = items.map((item) => {
    const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
    const unitPrice = Math.max(0, Number(item.price ?? item.unitPrice ?? 0));
    const lineSubtotal = Math.round(unitPrice * qty * 100) / 100;
    subtotal = Math.round((subtotal + lineSubtotal) * 100) / 100;

    const freeDelivery = Boolean(item.freeDelivery);
    const applyDeliveryCharge = freeDelivery ? false : item.applyDeliveryCharge !== false;
    const isChargeable = !freeDelivery && applyDeliveryCharge;

    let lineDelivery = 0;
    let reason = 'CHARGEABLE';

    if (freeDelivery) {
      reason = 'PRODUCT_FREE_DELIVERY';
    } else if (!applyDeliveryCharge) {
      reason = 'DELIVERY_CHARGE_DISABLED';
    } else {
      chargeableUnits += qty;
      chargeableLines += 1;
      if (shippingChargeMode === 'PER_UNIT') {
        lineDelivery = Math.round(defaultDeliveryCharge * qty * 100) / 100;
      } else if (shippingChargeMode === 'PER_LINE') {
        lineDelivery = Math.round(defaultDeliveryCharge * 100) / 100;
      } else {
        lineDelivery = 0;
      }
      rawDelivery = Math.round((rawDelivery + lineDelivery) * 100) / 100;
    }

    return {
      productId: item.productId || null,
      variantId: item.variantId || null,
      productName: item.title || item.name || item.productName || 'Product',
      unitPrice,
      quantity: qty,
      lineSubtotal,
      applyDeliveryCharge,
      freeDelivery,
      isChargeable,
      deliveryCharge: lineDelivery,
      reason,
    };
  });

  if (shippingChargeMode === 'PER_ORDER' && chargeableLines > 0) {
    rawDelivery = Math.round(defaultDeliveryCharge * 100) / 100;
  }

  const thresholdMet = freeShippingEnabled && subtotal >= freeShippingThreshold;
  let deliveryCharge = rawDelivery;
  let freeShippingReason = null;

  if (chargeableLines === 0) {
    deliveryCharge = 0;
    freeShippingReason = 'ALL_ITEMS_FREE';
  } else if (thresholdMet) {
    deliveryCharge = 0;
    freeShippingReason = 'THRESHOLD';
  } else if (rawDelivery <= 0) {
    deliveryCharge = 0;
    freeShippingReason = 'ZERO_DEFAULT_CHARGE';
  }

  const isFreeShipping = deliveryCharge === 0;
  return {
    subtotal,
    deliveryCharge,
    rawDeliveryChargeBeforeThreshold: rawDelivery,
    isFreeShipping,
    freeShippingReason,
    freeShippingEnabled,
    freeShippingThreshold,
    amountRemainingForFreeShipping:
      freeShippingEnabled && !thresholdMet
        ? Math.round(Math.max(0, freeShippingThreshold - subtotal) * 100) / 100
        : 0,
    defaultDeliveryCharge,
    shippingChargeMode,
    shippingChargeModeLabel: SHIPPING_CHARGE_MODE_LABELS[shippingChargeMode],
    chargeableUnits,
    chargeableLines,
    items: lineBreakdowns.map((l) => ({
      ...l,
      effectiveDeliveryCharge: isFreeShipping ? 0 : l.deliveryCharge,
    })),
  };
}

export function formatDeliveryLabel(deliveryCharge) {
  const amt = Number(deliveryCharge || 0);
  if (amt <= 0) return 'FREE (₹0)';
  return `₹${amt.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(amt) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
