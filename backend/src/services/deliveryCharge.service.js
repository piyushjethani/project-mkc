import prisma from '../config/prisma.js';
import { computeDiscountedPrice } from '../utils/pricing.js';

export const SHIPPING_CHARGE_MODES = ['PER_UNIT', 'PER_LINE', 'PER_ORDER'];

export const SHIPPING_CHARGE_MODE_LABELS = {
  PER_UNIT: 'Per Product Unit',
  PER_LINE: 'Per Product Line',
  PER_ORDER: 'Per Order',
};

function roundCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

/**
 * Normalize product-level shipping flags so they can never conflict.
 * Rule: if `freeDelivery` is enabled, `applyDeliveryCharge` MUST be false.
 */
export function normalizeProductShippingFlags({
  applyDeliveryCharge,
  freeDelivery,
  existingApplyDeliveryCharge = true,
  existingFreeDelivery = false,
} = {}) {
  const hasFree = freeDelivery !== undefined;
  const hasApply = applyDeliveryCharge !== undefined;

  let nextFree = hasFree ? Boolean(freeDelivery) : Boolean(existingFreeDelivery);
  let nextApply = hasApply ? Boolean(applyDeliveryCharge) : Boolean(existingApplyDeliveryCharge);

  // Conflict protection: Free Delivery always takes precedence over Apply Delivery Charges
  if (nextFree) {
    nextApply = false;
  }

  return {
    applyDeliveryCharge: nextApply,
    freeDelivery: nextFree,
  };
}

/**
 * Normalize shipping mode string safely.
 */
export function normalizeShippingChargeMode(mode) {
  const upper = String(mode || 'PER_UNIT').trim().toUpperCase();
  if (SHIPPING_CHARGE_MODES.includes(upper)) return upper;
  return 'PER_UNIT';
}

/**
 * Normalize raw ShopSettings row into clean customer-facing shipping configuration.
 */
export function normalizeShippingSettings(row) {
  const defaultDeliveryCharge = roundCurrency(
    row?.defaultDeliveryCharge ?? row?.default_delivery_charge ?? 80
  );
  const freeShippingThreshold = roundCurrency(
    row?.freeShippingThreshold ?? 25000
  );
  const rawEnabled =
    row?.freeShippingEnabled ?? row?.free_shipping_enabled;
  const freeShippingEnabled =
    rawEnabled === undefined || rawEnabled === null ? true : Boolean(Number(rawEnabled) || rawEnabled === true);
  const shippingChargeMode = normalizeShippingChargeMode(
    row?.shippingChargeMode ?? row?.shipping_charge_mode ?? 'PER_UNIT'
  );

  return {
    defaultDeliveryCharge: Math.max(0, defaultDeliveryCharge),
    freeShippingEnabled,
    freeShippingThreshold: Math.max(0, freeShippingThreshold),
    shippingChargeMode,
    shippingChargeModeLabel: SHIPPING_CHARGE_MODE_LABELS[shippingChargeMode] || 'Per Product Unit',
    updatedAt: row?.updatedAt || null,
  };
}

/**
 * Load authoritative shipping settings from MySQL `ShopSettings`.
 */
export async function getEffectiveShippingSettings(client = prisma) {
  let row = await client.shopSettings.findUnique({
    where: { id: 'default' },
  });
  if (!row) {
    row = await client.shopSettings.create({
      data: { id: 'default' },
    });
  }
  return normalizeShippingSettings(row);
}

/**
 * Pure, deterministic customer-facing delivery charge calculation.
 *
 * Rules:
 * 1. Only products with `applyDeliveryCharge === true` AND `freeDelivery === false` are chargeable.
 * 2. If `freeDelivery === true`, product contributes ₹0 regardless of `applyDeliveryCharge`.
 * 3. If global `freeShippingEnabled` is true AND eligible cart subtotal >= `freeShippingThreshold`,
 *    delivery is FREE (₹0) for the entire order.
 * 4. Otherwise calculate delivery charge by `shippingChargeMode`:
 *    - PER_UNIT: defaultDeliveryCharge * chargeable quantity per product line
 *    - PER_LINE: defaultDeliveryCharge once per chargeable product line (grouped by productId/variantId line)
 *    - PER_ORDER: defaultDeliveryCharge once for the entire order if >= 1 chargeable line exists
 * 5. Never duplicate delivery charges.
 */
export function calculateCustomerDeliveryCharge({
  items = [],
  settings,
  discountAmount = 0,
} = {}) {
  const normalized = normalizeShippingSettings(settings);
  const safeItems = Array.isArray(items) ? items : [];
  const cleanDiscount = Math.max(0, roundCurrency(discountAmount));

  if (safeItems.length === 0) {
    return {
      subtotal: 0,
      discountAmount: 0,
      deliveryCharge: 0,
      totalPayable: 0,
      rawDeliveryChargeBeforeThreshold: 0,
      isFreeShipping: true,
      freeShippingReason: 'EMPTY_CART',
      freeShippingEnabled: normalized.freeShippingEnabled,
      freeShippingThreshold: normalized.freeShippingThreshold,
      amountRemainingForFreeShipping: normalized.freeShippingEnabled
        ? normalized.freeShippingThreshold
        : 0,
      defaultDeliveryCharge: normalized.defaultDeliveryCharge,
      shippingChargeMode: normalized.shippingChargeMode,
      shippingChargeModeLabel: normalized.shippingChargeModeLabel,
      chargeableUnits: 0,
      chargeableLines: 0,
      items: [],
      snapshot: {
        defaultDeliveryCharge: normalized.defaultDeliveryCharge,
        freeShippingEnabled: normalized.freeShippingEnabled,
        freeShippingThreshold: normalized.freeShippingThreshold,
        shippingChargeMode: normalized.shippingChargeMode,
        calculatedDeliveryCharge: 0,
        rawDeliveryChargeBeforeThreshold: 0,
        freeDeliveryReason: 'EMPTY_CART',
        chargeableUnits: 0,
        chargeableLines: 0,
        itemsBreakdown: [],
        calculatedAt: new Date().toISOString(),
      },
    };
  }

  let subtotal = 0;
  let chargeableUnits = 0;
  let chargeableLines = 0;
  let rawDeliveryChargeBeforeThreshold = 0;
  const lineBreakdowns = [];

  for (const item of safeItems) {
    const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
    const unitPrice = Math.max(0, roundCurrency(item.unitPrice ?? item.price ?? 0));
    const lineSubtotal = roundCurrency(
      item.lineSubtotal !== undefined ? item.lineSubtotal : unitPrice * qty
    );
    subtotal = roundCurrency(subtotal + lineSubtotal);

    const flags = normalizeProductShippingFlags({
      applyDeliveryCharge:
        item.applyDeliveryCharge !== undefined ? item.applyDeliveryCharge : true,
      freeDelivery: item.freeDelivery !== undefined ? item.freeDelivery : false,
    });

    const isChargeable = !flags.freeDelivery && flags.applyDeliveryCharge;
    let lineDeliveryCharge = 0;
    let reason = 'CHARGEABLE';

    if (flags.freeDelivery) {
      reason = 'PRODUCT_FREE_DELIVERY';
    } else if (!flags.applyDeliveryCharge) {
      reason = 'DELIVERY_CHARGE_DISABLED';
    } else {
      chargeableUnits += qty;
      chargeableLines += 1;
      if (normalized.shippingChargeMode === 'PER_UNIT') {
        lineDeliveryCharge = roundCurrency(normalized.defaultDeliveryCharge * qty);
      } else if (normalized.shippingChargeMode === 'PER_LINE') {
        lineDeliveryCharge = roundCurrency(normalized.defaultDeliveryCharge);
      } else {
        // PER_ORDER is applied once across the entire order below
        lineDeliveryCharge = 0;
      }
      rawDeliveryChargeBeforeThreshold = roundCurrency(
        rawDeliveryChargeBeforeThreshold + lineDeliveryCharge
      );
    }

    lineBreakdowns.push({
      productId: item.productId || null,
      variantId: item.variantId || null,
      productName: item.productName || item.name || item.title || 'Product',
      unitPrice,
      quantity: qty,
      lineSubtotal,
      applyDeliveryCharge: flags.applyDeliveryCharge,
      freeDelivery: flags.freeDelivery,
      isChargeable,
      deliveryCharge: lineDeliveryCharge,
      reason,
    });
  }

  if (normalized.shippingChargeMode === 'PER_ORDER' && chargeableLines > 0) {
    rawDeliveryChargeBeforeThreshold = roundCurrency(normalized.defaultDeliveryCharge);
  }

  // Note: For PER_ORDER mode, avoid implying per-line charge sum exceeds order charge
  const thresholdMet =
    normalized.freeShippingEnabled &&
    normalized.freeShippingThreshold >= 0 &&
    subtotal >= normalized.freeShippingThreshold;

  let deliveryCharge = rawDeliveryChargeBeforeThreshold;
  let freeShippingReason = null;

  if (chargeableLines === 0) {
    deliveryCharge = 0;
    freeShippingReason = 'ALL_ITEMS_FREE';
  } else if (thresholdMet) {
    deliveryCharge = 0;
    freeShippingReason = 'THRESHOLD';
  } else if (rawDeliveryChargeBeforeThreshold <= 0) {
    deliveryCharge = 0;
    freeShippingReason = 'ZERO_DEFAULT_CHARGE';
  }

  const isFreeShipping = deliveryCharge === 0;
  const effectiveLineBreakdowns = lineBreakdowns.map((line) => ({
    ...line,
    effectiveDeliveryCharge: isFreeShipping ? 0 : line.deliveryCharge,
  }));

  const effectiveDiscount = Math.min(subtotal, cleanDiscount);
  const totalPayable = roundCurrency(Math.max(0, subtotal - effectiveDiscount + deliveryCharge));
  const amountRemainingForFreeShipping =
    normalized.freeShippingEnabled && !thresholdMet
      ? roundCurrency(Math.max(0, normalized.freeShippingThreshold - subtotal))
      : 0;

  const calculatedAt = new Date().toISOString();

  return {
    subtotal,
    discountAmount: effectiveDiscount,
    deliveryCharge,
    totalPayable,
    rawDeliveryChargeBeforeThreshold,
    isFreeShipping,
    freeShippingReason,
    freeShippingEnabled: normalized.freeShippingEnabled,
    freeShippingThreshold: normalized.freeShippingThreshold,
    amountRemainingForFreeShipping,
    defaultDeliveryCharge: normalized.defaultDeliveryCharge,
    shippingChargeMode: normalized.shippingChargeMode,
    shippingChargeModeLabel: normalized.shippingChargeModeLabel,
    chargeableUnits,
    chargeableLines,
    items: effectiveLineBreakdowns,
    snapshot: {
      defaultDeliveryCharge: normalized.defaultDeliveryCharge,
      freeShippingEnabled: normalized.freeShippingEnabled,
      freeShippingThreshold: normalized.freeShippingThreshold,
      shippingChargeMode: normalized.shippingChargeMode,
      shippingChargeModeLabel: normalized.shippingChargeModeLabel,
      calculatedDeliveryCharge: deliveryCharge,
      rawDeliveryChargeBeforeThreshold,
      freeDeliveryReason: freeShippingReason,
      chargeableUnits,
      chargeableLines,
      itemsBreakdown: effectiveLineBreakdowns,
      calculatedAt,
    },
  };
}

/**
 * Resolve cart items strictly from MySQL (`ProductVariant` / `Product`) and compute
 * authoritative subtotal & customer-facing delivery charge breakdown.
 * Never trusts prices or shipping flags sent from the frontend.
 */
export async function resolveItemsAndCalculateDelivery({
  items = [],
  discountAmount = 0,
  settings = null,
  client = prisma,
} = {}) {
  const effectiveSettings = settings
    ? normalizeShippingSettings(settings)
    : await getEffectiveShippingSettings(client);

  if (!Array.isArray(items) || items.length === 0) {
    return calculateCustomerDeliveryCharge({
      items: [],
      settings: effectiveSettings,
      discountAmount,
    });
  }

  const variantIds = [...new Set(items.map((i) => i.variantId).filter(Boolean))];
  const productIds = [...new Set(items.map((i) => i.productId).filter(Boolean))];

  const [variants, directProducts] = await Promise.all([
    variantIds.length > 0
      ? client.productVariant.findMany({
          where: { id: { in: variantIds } },
          include: {
            product: {
              select: {
                id: true,
                name: true,
                basePrice: true,
                discountType: true,
                discountValue: true,
                applyDeliveryCharge: true,
                freeDelivery: true,
                deletedAt: true,
                status: true,
              },
            },
          },
        })
      : [],
    productIds.length > 0
      ? client.product.findMany({
          where: { id: { in: productIds } },
          select: {
            id: true,
            name: true,
            basePrice: true,
            discountType: true,
            discountValue: true,
            applyDeliveryCharge: true,
            freeDelivery: true,
            deletedAt: true,
            status: true,
          },
        })
      : [],
  ]);

  const variantMap = new Map(variants.map((v) => [v.id, v]));
  const productMap = new Map(directProducts.map((p) => [p.id, p]));

  const resolvedItems = [];
  for (const rawItem of items) {
    const qty = Math.max(1, parseInt(rawItem.quantity, 10) || 1);
    const variant = rawItem.variantId ? variantMap.get(rawItem.variantId) : null;
    const product = variant?.product || (rawItem.productId ? productMap.get(rawItem.productId) : null);

    if (!product || product.deletedAt || product.status !== 'PUBLISHED') {
      continue;
    }

    const rawPrice = variant?.priceOverride
      ? Number(variant.priceOverride)
      : Number(product.basePrice);
    const unitPrice = computeDiscountedPrice(
      rawPrice,
      product.discountType,
      product.discountValue
    );

    resolvedItems.push({
      productId: product.id,
      variantId: variant?.id || rawItem.variantId || null,
      productName: product.name,
      unitPrice,
      quantity: qty,
      lineSubtotal: roundCurrency(unitPrice * qty),
      applyDeliveryCharge: product.applyDeliveryCharge,
      freeDelivery: product.freeDelivery,
    });
  }

  return calculateCustomerDeliveryCharge({
    items: resolvedItems,
    settings: effectiveSettings,
    discountAmount,
  });
}
