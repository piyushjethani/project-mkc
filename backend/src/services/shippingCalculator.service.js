import crypto from 'crypto';
import prisma from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  getNimbusPostBaseUrl,
  isNimbusPostConfigured,
  nimbusRequest,
} from './nimbuspost.service.js';

export const DEFAULT_PICKUP_PINCODE = '302001';
export const DEFAULT_TEST_WEIGHT_KG = 1;
export const DEFAULT_TEST_DIMENSIONS = {
  lengthCm: 35,
  breadthCm: 25,
  heightCm: 5,
};
export const DEFAULT_VOLUMETRIC_DIVISOR = 5000;

const RATE_CACHE_TTL_MS = 60 * 1000; // 60 seconds safe cache
const rateCache = new Map();
let lastSuccessfulRateSnapshot = null;

/**
 * Documented volumetric divisor per courier partner (standard domestic Indian couriers use 5000).
 */
export function getCourierVolumetricDivisor(courierName = '') {
  const clean = String(courierName || '').trim().toLowerCase();
  // Documented courier volumetric divisor is 5000 (L x B x H / 5000) across NimbusPost domestic B2C partners
  if (!clean) return DEFAULT_VOLUMETRIC_DIVISOR;
  return DEFAULT_VOLUMETRIC_DIVISOR;
}

export function getConfiguredPickupPincode(explicitOrigin = '') {
  const cleanExplicit = String(explicitOrigin || '').trim();
  if (/^\d{6}$/.test(cleanExplicit)) return cleanExplicit;
  const fromEnv = String(process.env.NIMBUSPOST_PICKUP_PINCODE || '').trim();
  if (/^\d{6}$/.test(fromEnv)) return fromEnv;
  return DEFAULT_PICKUP_PINCODE;
}

export function calculateVolumetricWeightKg({
  lengthCm = DEFAULT_TEST_DIMENSIONS.lengthCm,
  breadthCm = DEFAULT_TEST_DIMENSIONS.breadthCm,
  heightCm = DEFAULT_TEST_DIMENSIONS.heightCm,
  divisor = DEFAULT_VOLUMETRIC_DIVISOR,
} = {}) {
  const l = Math.max(1, Number(lengthCm) || DEFAULT_TEST_DIMENSIONS.lengthCm);
  const b = Math.max(1, Number(breadthCm) || DEFAULT_TEST_DIMENSIONS.breadthCm);
  const h = Math.max(1, Number(heightCm) || DEFAULT_TEST_DIMENSIONS.heightCm);
  const d = Math.max(1, Number(divisor) || DEFAULT_VOLUMETRIC_DIVISOR);
  return Number(((l * b * h) / d).toFixed(3));
}

export function calculateChargeableWeight({
  actualWeightKg = DEFAULT_TEST_WEIGHT_KG,
  lengthCm = DEFAULT_TEST_DIMENSIONS.lengthCm,
  breadthCm = DEFAULT_TEST_DIMENSIONS.breadthCm,
  heightCm = DEFAULT_TEST_DIMENSIONS.heightCm,
  divisor = DEFAULT_VOLUMETRIC_DIVISOR,
} = {}) {
  const actualKg = Number(Math.max(0.05, Number(actualWeightKg) || DEFAULT_TEST_WEIGHT_KG).toFixed(3));
  const actualGrams = Math.max(50, Math.round(actualKg * 1000));
  const l = Math.max(1, Number(lengthCm) || DEFAULT_TEST_DIMENSIONS.lengthCm);
  const b = Math.max(1, Number(breadthCm) || DEFAULT_TEST_DIMENSIONS.breadthCm);
  const h = Math.max(1, Number(heightCm) || DEFAULT_TEST_DIMENSIONS.heightCm);
  const d = Math.max(1, Number(divisor) || DEFAULT_VOLUMETRIC_DIVISOR);

  const volumetricKg = calculateVolumetricWeightKg({
    lengthCm: l,
    breadthCm: b,
    heightCm: h,
    divisor: d,
  });
  const volumetricGrams = Math.max(50, Math.round(volumetricKg * 1000));
  const chargeableKg = Number(Math.max(actualKg, volumetricKg).toFixed(3));
  const chargeableGrams = Math.max(actualGrams, volumetricGrams);

  return {
    actualWeightKg: actualKg,
    actualWeightGrams: actualGrams,
    volumetricWeightKg: volumetricKg,
    volumetricWeightGrams: volumetricGrams,
    chargeableWeightKg: chargeableKg,
    chargeableWeightGrams: chargeableGrams,
    dimensions: {
      lengthCm: Number(l.toFixed(2)),
      breadthCm: Number(b.toFixed(2)),
      heightCm: Number(h.toFixed(2)),
      divisor: d,
    },
  };
}

/**
 * Resolve real shipment weight & box dimensions from cart/order items in MySQL.
 * Falls back to standardized 1 KG / 30 x 25 x 15 CM defaults when no items are supplied.
 */
export async function resolveShipmentPackageMetrics({
  items = null,
  weightKg = null,
  lengthCm = null,
  breadthCm = null,
  heightCm = null,
} = {}) {
  // Explicit weight/dimension inputs take precedence (used by Admin Tester & /calculate-rate overrides)
  if (
    weightKg !== null &&
    weightKg !== undefined &&
    Number(weightKg) > 0 &&
    (!Array.isArray(items) || items.length === 0)
  ) {
    return calculateChargeableWeight({
      actualWeightKg: Number(weightKg),
      lengthCm: lengthCm ?? DEFAULT_TEST_DIMENSIONS.lengthCm,
      breadthCm: breadthCm ?? DEFAULT_TEST_DIMENSIONS.breadthCm,
      heightCm: heightCm ?? DEFAULT_TEST_DIMENSIONS.heightCm,
    });
  }

  if (Array.isArray(items) && items.length > 0) {
    const variantIds = [...new Set(items.map((i) => i.variantId).filter(Boolean))];
    const productIds = [...new Set(items.map((i) => i.productId).filter(Boolean))];

    const [variants, directProducts] = await Promise.all([
      variantIds.length > 0
        ? prisma.productVariant.findMany({
            where: { id: { in: variantIds } },
            select: {
              id: true,
              product: {
                select: {
                  id: true,
                  weightGrams: true,
                  lengthCm: true,
                  breadthCm: true,
                  heightCm: true,
                },
              },
            },
          })
        : [],
      productIds.length > 0
        ? prisma.product.findMany({
            where: { id: { in: productIds } },
            select: {
              id: true,
              weightGrams: true,
              lengthCm: true,
              breadthCm: true,
              heightCm: true,
            },
          })
        : [],
    ]);

    const variantProdMap = new Map(variants.map((v) => [v.id, v.product]));
    const prodMap = new Map(directProducts.map((p) => [p.id, p]));

    let totalWeightGrams = 0;
    let maxLen = 0;
    let maxBrd = 0;
    let totalHgt = 0;
    let matchedAny = false;

    for (const item of items) {
      const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
      const prod = variantProdMap.get(item.variantId) || prodMap.get(item.productId) || null;
      if (prod) matchedAny = true;

      const unitGrams = Number(prod?.weightGrams) || 800;
      const len = Number(prod?.lengthCm) || DEFAULT_TEST_DIMENSIONS.lengthCm;
      const brd = Number(prod?.breadthCm) || DEFAULT_TEST_DIMENSIONS.breadthCm;
      const hgt = Number(prod?.heightCm) || DEFAULT_TEST_DIMENSIONS.heightCm;

      totalWeightGrams += unitGrams * qty;
      if (len > maxLen) maxLen = len;
      if (brd > maxBrd) maxBrd = brd;
      totalHgt += Math.max(3, hgt) * Math.min(qty, 3);
    }

    if (matchedAny) {
      return calculateChargeableWeight({
        actualWeightKg: totalWeightGrams / 1000,
        lengthCm: lengthCm ?? Math.max(10, maxLen),
        breadthCm: breadthCm ?? Math.max(10, maxBrd),
        heightCm: heightCm ?? Math.max(4, Math.min(45, totalHgt)),
      });
    }
  }

  return calculateChargeableWeight({
    actualWeightKg: weightKg ?? DEFAULT_TEST_WEIGHT_KG,
    lengthCm: lengthCm ?? DEFAULT_TEST_DIMENSIONS.lengthCm,
    breadthCm: breadthCm ?? DEFAULT_TEST_DIMENSIONS.breadthCm,
    heightCm: heightCm ?? DEFAULT_TEST_DIMENSIONS.heightCm,
  });
}

function inferServiceMode(name = '') {
  return /\bair\b|ndd|express\s*air/i.test(String(name)) ? 'AIR' : 'SURFACE';
}

export function normalizeCourierRate(
  rawCourier,
  { paymentMode = 'PREPAID', localMetrics, extraRuleCharge = 0 } = {}
) {
  const isCod = String(paymentMode || 'PREPAID').toUpperCase() === 'COD';
  const courierName = String(rawCourier?.name || rawCourier?.courier_name || 'Express Courier');
  const divisor = getCourierVolumetricDivisor(courierName);

  const freightCharges = Number(
    Number(rawCourier?.freight_charges ?? rawCourier?.rate ?? 0).toFixed(2)
  );
  // Enforce: Never add COD charges to prepaid shipments
  const codCharges = isCod ? Number(Number(rawCourier?.cod_charges ?? 0).toFixed(2)) : 0;

  const fuelSurcharge =
    rawCourier?.fuel_surcharge !== undefined && rawCourier?.fuel_surcharge !== null
      ? Number(Number(rawCourier.fuel_surcharge).toFixed(2))
      : null;

  const rawOther =
    rawCourier?.other_charges !== undefined && rawCourier?.other_charges !== null
      ? Number(rawCourier.other_charges)
      : 0;
  const otherCharges = Number((rawOther + (Number(extraRuleCharge) || 0)).toFixed(2));

  const rtoCharges =
    rawCourier?.rto_charges !== undefined && rawCourier?.rto_charges !== null
      ? Number(Number(rawCourier.rto_charges).toFixed(2))
      : null;

  const apiTotal = Number(
    rawCourier?.total_charges ??
      freightCharges + codCharges + (fuelSurcharge || 0) + rawOther
  );
  const totalCharges = Number((apiTotal + (Number(extraRuleCharge) || 0)).toFixed(2));

  // NimbusPost courier rates are already GST-inclusive ("All the courier rate are inclusive of the GST*").
  // Expose the inclusive GST component cleanly without adding GST twice.
  const gstAmount =
    rawCourier?.gst !== undefined && rawCourier?.gst !== null
      ? Number(Number(rawCourier.gst).toFixed(2))
      : Number((totalCharges - totalCharges / 1.18).toFixed(2));

  const minWeightGrams = rawCourier?.min_weight ? Number(rawCourier.min_weight) : null;
  const apiChargeableGrams = rawCourier?.chargeable_weight
    ? Number(rawCourier.chargeable_weight)
    : localMetrics?.chargeableWeightGrams || 1000;

  return {
    courierId: String(rawCourier?.id || rawCourier?.courier_id || ''),
    courierName,
    name: courierName,
    serviceType: inferServiceMode(courierName),
    freightCharges,
    codCharges,
    fuelSurcharge,
    otherCharges,
    rtoCharges,
    gstAmount,
    gstIncluded: true,
    totalCharges,
    minWeightGrams,
    minWeightKg: minWeightGrams ? Number((minWeightGrams / 1000).toFixed(3)) : null,
    slabLabel: minWeightGrams
      ? minWeightGrams >= 1000
        ? `${Number((minWeightGrams / 1000).toFixed(2))} KG`
        : `${minWeightGrams}g`
      : 'Standard',
    isOneKgPartner:
      (minWeightGrams !== null && minWeightGrams <= 1000) ||
      /(\b1\s*k\.?g\b|500\s*g|0\.5\s*k\.?g)/i.test(courierName),
    chargeableWeightGrams: apiChargeableGrams,
    chargeableWeightKg: Number((apiChargeableGrams / 1000).toFixed(3)),
    volumetricDivisor: divisor,
    estimatedDays: String(
      rawCourier?.edd || rawCourier?.estimated_delivery_days || rawCourier?.etd || '3-5 Business Days'
    ),
    codAvailable:
      rawCourier?.cod === undefined
        ? true
        : Boolean(Number(rawCourier.cod) || rawCourier.cod === true),
    prepaidAvailable: true,
    rating: rawCourier?.rating ? Number(rawCourier.rating) : null,
  };
}

function buildRateSummaryBreakdown(courier, { isFreeShipping = false } = {}) {
  if (!courier) {
    return {
      baseFreight: 0,
      codCharge: 0,
      fuelSurcharge: null,
      otherCharges: 0,
      rtoCharges: null,
      gstAmount: 0,
      gstIncluded: true,
      totalEstimatedCharge: 0,
      customerPayableShipping: 0,
      isFreeShipping,
    };
  }
  return {
    baseFreight: courier.freightCharges,
    codCharge: courier.codCharges,
    fuelSurcharge: courier.fuelSurcharge,
    otherCharges: courier.otherCharges,
    rtoCharges: courier.rtoCharges,
    gstAmount: courier.gstAmount,
    gstIncluded: true,
    totalEstimatedCharge: courier.totalCharges,
    customerPayableShipping: isFreeShipping ? 0 : courier.totalCharges,
    isFreeShipping,
  };
}

async function persistShippingRateLog(entry) {
  try {
    if (prisma?.shippingRateLog) {
      await prisma.shippingRateLog.create({
        data: {
          source: entry.source,
          pickupPincode: entry.pickupPincode,
          deliveryPincode: entry.deliveryPincode,
          paymentMode: entry.paymentMode,
          actualWeightKg: entry.actualWeightKg,
          volumetricWeightKg: entry.volumetricWeightKg,
          chargeableWeightKg: entry.chargeableWeightKg,
          packageDimensions: entry.packageDimensions,
          selectedCourier: entry.selectedCourier,
          estimatedTotal: entry.estimatedTotal,
          apiStatus: entry.apiStatus,
          errorMessage: entry.errorMessage || null,
          durationMs: entry.durationMs ?? null,
          requestPayload: entry.requestPayload || null,
          responseSummary: entry.responseSummary || null,
        },
      });
    } else {
      const id = `srl_${crypto.randomBytes(10).toString('hex')}`;
      await prisma.$executeRaw`
        INSERT INTO shipping_rate_logs (
          id, source, pickup_pincode, delivery_pincode, payment_mode,
          actual_weight_kg, volumetric_weight_kg, chargeable_weight_kg,
          package_dimensions, selected_courier, estimated_total,
          api_status, error_message, duration_ms, request_payload, response_summary, created_at
        ) VALUES (
          ${id}, ${entry.source}, ${entry.pickupPincode}, ${entry.deliveryPincode}, ${entry.paymentMode},
          ${entry.actualWeightKg}, ${entry.volumetricWeightKg}, ${entry.chargeableWeightKg},
          ${JSON.stringify(entry.packageDimensions || null)}, ${entry.selectedCourier || null},
          ${entry.estimatedTotal ?? null}, ${entry.apiStatus}, ${entry.errorMessage || null},
          ${entry.durationMs ?? null}, ${JSON.stringify(entry.requestPayload || null)},
          ${JSON.stringify(entry.responseSummary || null)}, NOW(3)
        )
      `;
    }
  } catch (logErr) {
    console.warn('[ShippingRateLog] Could not persist calculation log:', logErr.message);
  }
}

export async function getRecentShippingRateLogs(limit = 25) {
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  let logs = [];
  try {
    if (prisma?.shippingRateLog) {
      const rows = await prisma.shippingRateLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: safeLimit,
      });
      logs = rows.map((r) => ({
        ...r,
        actualWeightKg: Number(r.actualWeightKg),
        volumetricWeightKg: Number(r.volumetricWeightKg),
        chargeableWeightKg: Number(r.chargeableWeightKg),
        estimatedTotal: r.estimatedTotal !== null ? Number(r.estimatedTotal) : null,
      }));
    } else {
      const rows = await prisma.$queryRaw`
        SELECT id, source, pickup_pincode AS pickupPincode, delivery_pincode AS deliveryPincode,
               payment_mode AS paymentMode, actual_weight_kg AS actualWeightKg,
               volumetric_weight_kg AS volumetricWeightKg, chargeable_weight_kg AS chargeableWeightKg,
               package_dimensions AS packageDimensions, selected_courier AS selectedCourier,
               estimated_total AS estimatedTotal, api_status AS apiStatus,
               error_message AS errorMessage, duration_ms AS durationMs,
               request_payload AS requestPayload, response_summary AS responseSummary,
               created_at AS createdAt
        FROM shipping_rate_logs
        ORDER BY created_at DESC
        LIMIT ${safeLimit}
      `;
      logs = (rows || []).map((r) => ({
        ...r,
        actualWeightKg: Number(r.actualWeightKg),
        volumetricWeightKg: Number(r.volumetricWeightKg),
        chargeableWeightKg: Number(r.chargeableWeightKg),
        estimatedTotal: r.estimatedTotal !== null ? Number(r.estimatedTotal) : null,
      }));
    }
  } catch (err) {
    console.warn('[ShippingRateLog] Fetch failed:', err.message);
  }

  return {
    logs,
    lastSuccessfulApiResponse: lastSuccessfulRateSnapshot,
  };
}

/**
 * Call NimbusPost `/courier/serviceability` with controlled single retry on transient errors.
 */
async function callNimbusServiceabilityWithRetry(payload) {
  let attempt = 0;
  let lastErr = null;
  while (attempt < 2) {
    attempt += 1;
    try {
      return await nimbusRequest('/courier/serviceability', {
        method: 'POST',
        body: payload,
      });
    } catch (err) {
      lastErr = err;
      const status = Number(err?.status || err?.statusCode || 0);
      const isTransient = !status || status >= 500 || status === 504;
      if (!isTransient || attempt >= 2) break;
      await new Promise((r) => setTimeout(r, 350));
    }
  }
  throw lastErr;
}

/**
 * Standardized shipping rate calculator used across Checkout, Order Creation, and Admin Shipping.
 */
export async function calculateStandardizedShipping({
  originPincode = '',
  destinationPincode,
  subtotal = 0,
  paymentMethod = 'ONLINE',
  items = null,
  weightKg = null,
  lengthCm = null,
  breadthCm = null,
  heightCm = null,
  courierId = null,
  source = 'CHECKOUT',
  bypassCache = false,
  skipLog = false,
} = {}) {
  const cleanDest = String(destinationPincode || '').trim();
  if (!/^\d{6}$/.test(cleanDest)) {
    throw new AppError('Please provide a valid 6-digit delivery PIN code.', 400);
  }

  const pickupPincode = getConfiguredPickupPincode(originPincode);
  const paymentMode =
    String(paymentMethod || 'ONLINE').toUpperCase() === 'COD' ? 'COD' : 'PREPAID';
  const metrics = await resolveShipmentPackageMetrics({
    items,
    weightKg,
    lengthCm,
    breadthCm,
    heightCm,
  });

  const shopSettings = await prisma.shopSettings
    .findUnique({ where: { id: 'default' } })
    .catch(() => null);

  const blocked = Array.isArray(shopSettings?.blockedPincodes)
    ? shopSettings.blockedPincodes
    : [];
  const freeThreshold = Number(shopSettings?.freeShippingThreshold) || 25000;
  const baseStandard = Number(shopSettings?.standardShippingCharge) || 250;
  const computedSubtotal = Number(subtotal) || 0;
  const isFreeShipping = computedSubtotal >= freeThreshold;
  const rateCalculatedAt = new Date();

  if (blocked.includes(cleanDest)) {
    return {
      provider: 'NIMBUSPOST',
      nimbuspostConfigured: isNimbusPostConfigured(),
      liveRatesAvailable: false,
      serviceable: false,
      pincode: cleanDest,
      pickupPincode,
      paymentMode,
      weightDetails: metrics,
      codAvailable: false,
      prepaidAvailable: false,
      shippingCharge: 0,
      standardShippingCharge: 0,
      freeShippingThreshold: freeThreshold,
      isFreeShipping: false,
      availableCouriers: [],
      selectedCourier: null,
      chargeBreakdown: buildRateSummaryBreakdown(null),
      rateCalculatedAt,
      message: 'Currently, delivery is not available to this PIN code.',
    };
  }

  const extraPincodes = Array.isArray(shopSettings?.extraChargePincodes)
    ? shopSettings.extraChargePincodes
    : [];
  let extraRuleCharge = 0;
  for (const rule of extraPincodes) {
    if (rule?.prefix && cleanDest.startsWith(rule.prefix)) {
      extraRuleCharge = Number(rule.charge) || 0;
      break;
    }
  }

  if (!isNimbusPostConfigured()) {
    const standardShippingCharge = baseStandard + extraRuleCharge;
    return {
      provider: 'NIMBUSPOST',
      nimbuspostConfigured: false,
      liveRatesAvailable: false,
      serviceable: true,
      pincode: cleanDest,
      pickupPincode,
      paymentMode,
      weightDetails: metrics,
      codAvailable: paymentMode === 'COD',
      prepaidAvailable: true,
      courierPartner: 'Standard Insured Courier',
      estimatedDays: '3 to 5 Business Days',
      estimatedDelivery: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      standardShippingCharge,
      shippingCharge: isFreeShipping ? 0 : standardShippingCharge,
      isFreeShipping,
      freeShippingThreshold: freeThreshold,
      availableCouriers: [],
      selectedCourier: null,
      chargeBreakdown: {
        baseFreight: standardShippingCharge,
        codCharge: 0,
        fuelSurcharge: null,
        otherCharges: 0,
        rtoCharges: null,
        gstAmount: Number((standardShippingCharge - standardShippingCharge / 1.18).toFixed(2)),
        gstIncluded: true,
        totalEstimatedCharge: standardShippingCharge,
        customerPayableShipping: isFreeShipping ? 0 : standardShippingCharge,
        isFreeShipping,
      },
      rateCalculatedAt,
      message: isFreeShipping
        ? 'Complimentary Insured Delivery (live NimbusPost rates activate once credentials are configured).'
        : 'Standard Insured Delivery available.',
    };
  }

  // Pass exact package weight in grams + dimensions to match NimbusPost Dashboard rate calculator
  const apiPayload = {
    origin: pickupPincode,
    destination: cleanDest,
    payment_type: paymentMode === 'COD' ? 'cod' : 'prepaid',
    order_amount: Math.max(1, computedSubtotal || 1000),
    weight: metrics.actualWeightGrams,
    length: metrics.dimensions.lengthCm,
    breadth: metrics.dimensions.breadthCm,
    height: metrics.dimensions.heightCm,
  };

  const cacheKey = `${apiPayload.origin}|${apiPayload.destination}|${apiPayload.payment_type}|${apiPayload.weight}|${apiPayload.length}x${apiPayload.breadth}x${apiPayload.height}|${Math.round(
    apiPayload.order_amount
  )}|${extraRuleCharge}`;

  const startedAt = Date.now();
  let npRes = null;
  let fromCache = false;

  try {
    if (!bypassCache && rateCache.has(cacheKey)) {
      const cached = rateCache.get(cacheKey);
      if (Date.now() < cached.expiresAt) {
        npRes = cached.data;
        fromCache = true;
      } else {
        rateCache.delete(cacheKey);
      }
    }

    if (!npRes) {
      npRes = await callNimbusServiceabilityWithRetry(apiPayload);
      rateCache.set(cacheKey, {
        data: npRes,
        expiresAt: Date.now() + RATE_CACHE_TTL_MS,
      });
    }

    const durationMs = Date.now() - startedAt;
    const rawCouriers = Array.isArray(npRes?.data)
      ? npRes.data
      : Array.isArray(npRes?.data?.couriers)
      ? npRes.data.couriers
      : [];

    const mappedCouriers = rawCouriers
      .map((c) => normalizeCourierRate(c, { paymentMode, localMetrics: metrics, extraRuleCharge }))
      .sort((a, b) => a.totalCharges - b.totalCharges);

    if (mappedCouriers.length === 0) {
      if (!skipLog) {
        await persistShippingRateLog({
          source,
          pickupPincode,
          deliveryPincode: cleanDest,
          paymentMode,
          actualWeightKg: metrics.actualWeightKg,
          volumetricWeightKg: metrics.volumetricWeightKg,
          chargeableWeightKg: metrics.chargeableWeightKg,
          packageDimensions: metrics.dimensions,
          selectedCourier: null,
          estimatedTotal: 0,
          apiStatus: 'UNSERVICEABLE',
          durationMs,
          requestPayload: apiPayload,
          responseSummary: { count: 0 },
        });
      }

      return {
        provider: 'NIMBUSPOST',
        nimbuspostConfigured: true,
        liveRatesAvailable: true,
        serviceable: false,
        pincode: cleanDest,
        pickupPincode,
        paymentMode,
        weightDetails: metrics,
        codAvailable: false,
        prepaidAvailable: false,
        shippingCharge: 0,
        standardShippingCharge: 0,
        freeShippingThreshold: freeThreshold,
        isFreeShipping: false,
        availableCouriers: [],
        selectedCourier: null,
        chargeBreakdown: buildRateSummaryBreakdown(null),
        rateCalculatedAt,
        requestPayload: apiPayload,
        durationMs,
        message: `Delivery is currently unavailable to PIN ${cleanDest} via NimbusPost couriers.`,
      };
    }

    const matchedRequested = courierId
      ? mappedCouriers.find((c) => String(c.courierId) === String(courierId))
      : null;
    const selected = matchedRequested || mappedCouriers[0];
    const codSupported = mappedCouriers.some((c) => c.codAvailable);
    const liveRate = Number(selected.totalCharges.toFixed(2));
    const chargeBreakdown = buildRateSummaryBreakdown(selected, { isFreeShipping });

    lastSuccessfulRateSnapshot = {
      timestamp: rateCalculatedAt.toISOString(),
      endpoint: `${getNimbusPostBaseUrl()}/courier/serviceability`,
      fromCache,
      durationMs,
      requestPayload: apiPayload,
      couriersCount: mappedCouriers.length,
      selectedCourier: selected.courierName,
      selectedTotal: liveRate,
      topCouriers: mappedCouriers.slice(0, 5),
    };

    if (!skipLog && !fromCache) {
      await persistShippingRateLog({
        source,
        pickupPincode,
        deliveryPincode: cleanDest,
        paymentMode,
        actualWeightKg: metrics.actualWeightKg,
        volumetricWeightKg: metrics.volumetricWeightKg,
        chargeableWeightKg: metrics.chargeableWeightKg,
        packageDimensions: metrics.dimensions,
        selectedCourier: selected.courierName,
        estimatedTotal: liveRate,
        apiStatus: 'SUCCESS',
        durationMs,
        requestPayload: apiPayload,
        responseSummary: {
          couriersCount: mappedCouriers.length,
          topCouriers: mappedCouriers.slice(0, 5).map((c) => ({
            courierId: c.courierId,
            courierName: c.courierName,
            freightCharges: c.freightCharges,
            codCharges: c.codCharges,
            totalCharges: c.totalCharges,
            minWeightGrams: c.minWeightGrams,
            chargeableWeightGrams: c.chargeableWeightGrams,
          })),
        },
      });
    }

    return {
      provider: 'NIMBUSPOST',
      nimbuspostConfigured: true,
      liveRatesAvailable: true,
      serviceable: true,
      pincode: cleanDest,
      pickupPincode,
      paymentMode,
      weightDetails: metrics,
      courierId: selected.courierId,
      courierPartner: selected.courierName,
      estimatedDays: String(selected.estimatedDays),
      estimatedDelivery: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      codAvailable: codSupported,
      prepaidAvailable: true,
      standardShippingCharge: liveRate,
      shippingCharge: isFreeShipping ? 0 : liveRate,
      isFreeShipping,
      freeShippingThreshold: freeThreshold,
      selectedCourier: selected,
      chargeBreakdown,
      availableCouriers: mappedCouriers.map((c) => ({
        ...c,
        recommended: c.courierId === mappedCouriers[0].courierId,
        selected: c.courierId === selected.courierId,
      })),
      requestPayload: apiPayload,
      durationMs,
      fromCache,
      rateCalculatedAt,
      message: isFreeShipping
        ? `Complimentary Insured Express Delivery via ${selected.courierName}`
        : `NimbusPost Express Delivery via ${selected.courierName} (${selected.estimatedDays})`,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    console.warn('[ShippingCalculator] NimbusPost serviceability failed:', err.message);

    if (!skipLog) {
      await persistShippingRateLog({
        source,
        pickupPincode,
        deliveryPincode: cleanDest,
        paymentMode,
        actualWeightKg: metrics.actualWeightKg,
        volumetricWeightKg: metrics.volumetricWeightKg,
        chargeableWeightKg: metrics.chargeableWeightKg,
        packageDimensions: metrics.dimensions,
        selectedCourier: null,
        estimatedTotal: null,
        apiStatus: 'ERROR',
        errorMessage: err.message,
        durationMs,
        requestPayload: apiPayload,
        responseSummary: null,
      });
    }

    const fallbackCharge = baseStandard + extraRuleCharge;
    return {
      provider: 'NIMBUSPOST',
      nimbuspostConfigured: true,
      liveRatesAvailable: false,
      serviceable: true,
      pincode: cleanDest,
      pickupPincode,
      paymentMode,
      weightDetails: metrics,
      codAvailable: paymentMode === 'COD',
      prepaidAvailable: true,
      courierPartner: 'Standard Insured Courier',
      estimatedDays: '3 to 5 Business Days',
      estimatedDelivery: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      standardShippingCharge: fallbackCharge,
      shippingCharge: isFreeShipping ? 0 : fallbackCharge,
      isFreeShipping,
      freeShippingThreshold: freeThreshold,
      selectedCourier: null,
      availableCouriers: [],
      chargeBreakdown: {
        baseFreight: fallbackCharge,
        codCharge: 0,
        fuelSurcharge: null,
        otherCharges: 0,
        rtoCharges: null,
        gstAmount: Number((fallbackCharge - fallbackCharge / 1.18).toFixed(2)),
        gstIncluded: true,
        totalEstimatedCharge: fallbackCharge,
        customerPayableShipping: isFreeShipping ? 0 : fallbackCharge,
        isFreeShipping,
      },
      rateCalculatedAt,
      requestPayload: apiPayload,
      durationMs,
      apiError: err.message,
      warning: 'Live NimbusPost courier check unavailable; applied fallback standard rate.',
      message: isFreeShipping
        ? 'Complimentary Insured Delivery'
        : `Standard Insured Delivery (${fallbackCharge} INR)`,
    };
  }
}

/**
 * Admin rate comparison tool: compares a Dashboard rate against the live Website API rate
 * using identical shipment inputs, courier partner, and payment mode.
 */
export async function compareDashboardVsApiRate({
  originPincode = DEFAULT_PICKUP_PINCODE,
  destinationPincode,
  weightKg = DEFAULT_TEST_WEIGHT_KG,
  lengthCm = DEFAULT_TEST_DIMENSIONS.lengthCm,
  breadthCm = DEFAULT_TEST_DIMENSIONS.breadthCm,
  heightCm = DEFAULT_TEST_DIMENSIONS.heightCm,
  paymentMethod = 'PREPAID',
  orderAmount = 1000,
  courierId = null,
  courierName = '',
  dashboardRate = null,
} = {}) {
  const result = await calculateStandardizedShipping({
    originPincode,
    destinationPincode,
    subtotal: Number(orderAmount) || 1000,
    paymentMethod,
    weightKg,
    lengthCm,
    breadthCm,
    heightCm,
    courierId,
    source: 'ADMIN_COMPARE',
    bypassCache: true,
  });

  const cleanTargetName = String(courierName || '').trim().toLowerCase();
  let matchedCourier = result.selectedCourier;
  if (!courierId && cleanTargetName && Array.isArray(result.availableCouriers)) {
    const byName = result.availableCouriers.find(
      (c) => c.courierName.toLowerCase() === cleanTargetName
    ) || result.availableCouriers.find((c) => c.courierName.toLowerCase().includes(cleanTargetName));
    if (byName) matchedCourier = byName;
  }

  const parsedDash =
    dashboardRate !== null && dashboardRate !== undefined && dashboardRate !== ''
      ? Number(dashboardRate)
      : null;
  const apiRate = matchedCourier ? matchedCourier.totalCharges : result.standardShippingCharge;
  const difference =
    parsedDash !== null && !Number.isNaN(parsedDash)
      ? Number((apiRate - parsedDash).toFixed(2))
      : null;

  const diagnosticReasons = [];
  if (!result.liveRatesAvailable) {
    diagnosticReasons.push(
      `Live NimbusPost API was not reached (${result.apiError || 'credentials or network error'}); fallback rate was used.`
    );
  }
  if (matchedCourier && matchedCourier.chargeableWeightGrams !== result.weightDetails.chargeableWeightGrams) {
    diagnosticReasons.push(
      `Courier applied minimum/slab chargeable weight of ${matchedCourier.chargeableWeightGrams}g vs package ${result.weightDetails.chargeableWeightGrams}g.`
    );
  }
  if (difference !== null && Math.abs(difference) >= 0.01 && result.liveRatesAvailable) {
    diagnosticReasons.push(
      'Check pickup pincode, courier slab plan name (e.g. 1 KG vs 3 KG vs Surface), volumetric dimensions, COD inclusion, and whether Dashboard shows base vs GST-inclusive rate.'
    );
  }

  return {
    ...result,
    matchedCourier,
    comparison: {
      dashboardRate: parsedDash,
      websiteApiRate: apiRate,
      difference,
      matchedExact: difference !== null ? Math.abs(difference) < 0.05 : null,
      courierName: matchedCourier?.courierName || result.courierPartner || 'N/A',
      paymentMode: result.paymentMode,
      localChargeableWeightKg: result.weightDetails.chargeableWeightKg,
      apiChargeableWeightKg: matchedCourier?.chargeableWeightKg ?? result.weightDetails.chargeableWeightKg,
      minWeightSlabKg: matchedCourier?.minWeightGrams ? Number((matchedCourier.minWeightGrams / 1000).toFixed(3)) : null,
      diagnosticReasons,
    },
  };
}
