import { sendSuccess, sendError } from '../utils/response.js';
import { checkPincodeServiceability } from '../services/courier.service.js';
import {
  getEffectiveShippingSettings,
  resolveItemsAndCalculateDelivery,
} from '../services/deliveryCharge.service.js';
import { calculateCouponDiscount } from '../services/coupon.service.js';

function sanitizePublicDeliveryResponse(result, shippingSettings) {
  if (!result) return null;
  const freeThreshold = Number(
    shippingSettings?.freeShippingThreshold ?? result.freeShippingThreshold ?? 0
  );
  const freeEnabled =
    shippingSettings?.freeShippingEnabled !== undefined
      ? Boolean(shippingSettings.freeShippingEnabled)
      : true;
  const defaultCharge = Number(
    shippingSettings?.defaultDeliveryCharge ?? result.standardShippingCharge ?? 0
  );
  const isFree = Boolean(
    freeEnabled && (result.isFreeShipping || Number(result.subtotal ?? 0) >= freeThreshold)
  );
  return {
    serviceable: Boolean(result.serviceable),
    pincode: result.pincode,
    city: result.city || null,
    state: result.state || null,
    zone: result.zone || 'REST_OF_INDIA',
    estimatedDays: result.estimatedDays || '3 to 5 Business Days',
    estimatedDelivery: result.estimatedDelivery || null,
    shippingCharge: isFree ? 0 : defaultCharge,
    standardShippingCharge: defaultCharge,
    defaultDeliveryCharge: defaultCharge,
    freeShippingEnabled: freeEnabled,
    freeShippingThreshold: freeThreshold,
    shippingChargeMode: shippingSettings?.shippingChargeMode || 'PER_UNIT',
    isFreeShipping: isFree,
    message: result.message || null,
  };
}

/**
 * GET /api/delivery/check?pincode=&subtotal=
 * Public: Check shipping serviceability, estimated delivery days, and charges
 * (Strips internal courier partner names and rate breakdown from customer-facing responses)
 */
export const checkDelivery = async (req, res, next) => {
  try {
    const { pincode, subtotal = 0 } = req.query;

    if (!pincode || !/^\d{6}$/.test(pincode.trim())) {
      return sendError(res, {
        message: 'Please provide a valid 6-digit Indian PIN code.',
        statusCode: 400,
      });
    }

    const numericSubtotal = Number(subtotal) || 0;
    const [result, shippingSettings] = await Promise.all([
      checkPincodeServiceability({
        pincode: pincode.trim(),
        subtotal: numericSubtotal,
        paymentMethod: 'ONLINE',
      }),
      getEffectiveShippingSettings(),
    ]);

    return sendSuccess(res, {
      message: result.serviceable
        ? 'PIN code is serviceable.'
        : 'PIN code is currently unserviceable.',
      data: sanitizePublicDeliveryResponse(
        {
          ...result,
          subtotal: numericSubtotal,
          isFreeShipping:
            shippingSettings.freeShippingEnabled &&
            numericSubtotal >= shippingSettings.freeShippingThreshold,
        },
        shippingSettings
      ),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/delivery/calculate-rate
 * Public: Authoritative checkout shipping & price breakdown calculator.
 * - Preserves live NimbusPost courier serviceability, weight metrics, and actual courier cost breakdown.
 * - Computes customer-facing delivery charge strictly from MySQL product flags & admin Shipping Settings.
 */
export const calculateRate = async (req, res, next) => {
  try {
    const {
      pincode,
      subtotal = 0,
      paymentMethod = 'ONLINE',
      items = null,
      couponCode = null,
      customerPhone = null,
      weightKg = null,
      lengthCm = null,
      breadthCm = null,
      heightCm = null,
      courierId = null,
    } = req.body || {};

    if (!pincode || !/^\d{6}$/.test(String(pincode).trim())) {
      return sendError(res, {
        message: 'Please provide a valid 6-digit Indian PIN code.',
        statusCode: 400,
      });
    }

    const cleanItems = Array.isArray(items) && items.length > 0 ? items : null;
    const shippingSettings = await getEffectiveShippingSettings();

    // Calculate authoritative customer-facing delivery charge from MySQL when cart items are provided
    let deliveryBreakdown = null;
    let authoritativeSubtotal = Number(subtotal) || 0;
    let appliedDiscount = 0;

    if (cleanItems) {
      const preResult = await resolveItemsAndCalculateDelivery({
        items: cleanItems,
        discountAmount: 0,
        settings: shippingSettings,
      });
      authoritativeSubtotal = preResult.subtotal;

      if (couponCode) {
        const couponRes = await calculateCouponDiscount({
          code: couponCode,
          subtotal: authoritativeSubtotal,
          customerPhone: customerPhone || undefined,
        });
        if (couponRes.valid) {
          appliedDiscount = couponRes.discountAmount;
        }
      }

      deliveryBreakdown =
        appliedDiscount > 0
          ? await resolveItemsAndCalculateDelivery({
              items: cleanItems,
              discountAmount: appliedDiscount,
              settings: shippingSettings,
            })
          : preResult;
    }

    const result = await checkPincodeServiceability({
      pincode: String(pincode).trim(),
      subtotal: authoritativeSubtotal,
      paymentMethod: String(paymentMethod || 'ONLINE').toUpperCase() === 'COD' ? 'COD' : 'ONLINE',
      items: cleanItems,
      weightKg: weightKg !== null && weightKg !== undefined ? Number(weightKg) : null,
      lengthCm: lengthCm !== null && lengthCm !== undefined ? Number(lengthCm) : null,
      breadthCm: breadthCm !== null && breadthCm !== undefined ? Number(breadthCm) : null,
      heightCm: heightCm !== null && heightCm !== undefined ? Number(heightCm) : null,
      courierId: courierId ? String(courierId) : null,
      source: 'CHECKOUT',
    });

    // Separate actual NimbusPost courier cost from customer-facing delivery charge
    const fallbackFreeShipping =
      shippingSettings.freeShippingEnabled &&
      authoritativeSubtotal >= shippingSettings.freeShippingThreshold;
    const customerDeliveryCharge = deliveryBreakdown
      ? deliveryBreakdown.deliveryCharge
      : fallbackFreeShipping
      ? 0
      : shippingSettings.defaultDeliveryCharge;
    const customerIsFreeShipping = deliveryBreakdown
      ? deliveryBreakdown.isFreeShipping
      : fallbackFreeShipping;
    const totalPayable = deliveryBreakdown
      ? deliveryBreakdown.totalPayable
      : Math.max(0, authoritativeSubtotal - appliedDiscount + customerDeliveryCharge);

    return sendSuccess(res, {
      message: result.serviceable
        ? 'Shipping rate calculated successfully.'
        : result.message || 'PIN code is currently unserviceable.',
      data: {
        serviceable: Boolean(result.serviceable),
        pincode: result.pincode,
        pickupPincode: result.pickupPincode,
        city: result.city || null,
        state: result.state || null,
        zone: result.zone || 'REST_OF_INDIA',
        paymentMode: result.paymentMode || 'PREPAID',
        liveRatesAvailable: Boolean(result.liveRatesAvailable),
        nimbuspostConfigured: Boolean(result.nimbuspostConfigured),
        estimatedDays: result.estimatedDays || '3 to 5 Business Days',
        estimatedDelivery: result.estimatedDelivery || null,
        // Customer-facing shipping charge (controlled strictly by Admin Shipping Settings + Product flags)
        shippingCharge: Number(customerDeliveryCharge),
        deliveryCharge: Number(customerDeliveryCharge),
        standardShippingCharge: Number(shippingSettings.defaultDeliveryCharge),
        defaultDeliveryCharge: Number(shippingSettings.defaultDeliveryCharge),
        freeShippingEnabled: Boolean(shippingSettings.freeShippingEnabled),
        freeShippingThreshold: Number(shippingSettings.freeShippingThreshold),
        shippingChargeMode: shippingSettings.shippingChargeMode,
        shippingChargeModeLabel: shippingSettings.shippingChargeModeLabel,
        isFreeShipping: Boolean(customerIsFreeShipping),
        freeShippingReason: deliveryBreakdown?.freeShippingReason || (customerIsFreeShipping ? 'THRESHOLD' : null),
        subtotal: Number(authoritativeSubtotal),
        discountAmount: Number(appliedDiscount),
        totalPayable: Number(totalPayable),
        deliveryBreakdown,
        // Actual courier shipping data (NimbusPost) kept separate for logistics & admin visibility
        courierEstimatedCharge: Number(result.selectedCourier?.totalCharges ?? result.standardShippingCharge ?? 0),
        courierId: result.courierId || null,
        courierPartner: result.courierPartner || null,
        weightDetails: result.weightDetails || null,
        chargeBreakdown: result.chargeBreakdown || null,
        selectedCourier: result.selectedCourier || null,
        availableCouriers: Array.isArray(result.availableCouriers)
          ? result.availableCouriers
          : [],
        rateCalculatedAt: result.rateCalculatedAt || new Date(),
        message: result.message || null,
        warning: result.warning || null,
      },
    });
  } catch (error) {
    next(error);
  }
};
