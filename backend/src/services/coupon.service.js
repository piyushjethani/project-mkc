import prisma from '../config/prisma.js';

/**
 * Validate and calculate discount for a coupon code
 * @param {object} params
 * @param {string} params.code - Coupon code
 * @param {number} params.subtotal - Cart subtotal
 * @param {string} [params.customerPhone] - Customer phone number for limit checks
 * @returns {Promise<{ valid: boolean, coupon?: object, discountAmount: number, message?: string }>}
 */
export async function calculateCouponDiscount({ code, subtotal, customerPhone }) {
  if (!code || typeof code !== 'string') {
    return { valid: false, discountAmount: 0, message: 'Please provide a coupon code.' };
  }

  const cleanCode = code.trim().toUpperCase();

  const coupon = await prisma.coupon.findUnique({
    where: { code: cleanCode },
  });

  if (!coupon || !coupon.isActive) {
    return { valid: false, discountAmount: 0, message: 'Invalid or inactive coupon code.' };
  }

  const now = new Date();
  if (coupon.startsAt && coupon.startsAt > now) {
    return { valid: false, discountAmount: 0, message: 'This coupon is not active yet.' };
  }

  if (coupon.expiresAt && coupon.expiresAt < now) {
    return { valid: false, discountAmount: 0, message: 'This coupon has expired.' };
  }

  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, discountAmount: 0, message: 'Coupon usage limit has been reached.' };
  }

  const minOrder = Number(coupon.minOrderAmount) || 0;
  if (subtotal < minOrder) {
    return {
      valid: false,
      discountAmount: 0,
      message: `Minimum order amount of ₹${minOrder.toLocaleString('en-IN')} required for this coupon.`,
    };
  }

  // Check per customer limit if customer phone is provided
  if (customerPhone && coupon.perCustomerLimit) {
    const usageCount = await prisma.couponUsage.count({
      where: {
        couponId: coupon.id,
        customerPhone: customerPhone.trim(),
      },
    });

    if (usageCount >= coupon.perCustomerLimit) {
      return {
        valid: false,
        discountAmount: 0,
        message: 'You have already reached the maximum redemption limit for this coupon.',
      };
    }
  }

  // Calculate discount amount
  let discount = 0;
  const val = Number(coupon.discountValue);

  if (coupon.discountType === 'PERCENT') {
    discount = (subtotal * val) / 100;
    if (coupon.maxDiscountAmount) {
      const maxCap = Number(coupon.maxDiscountAmount);
      if (discount > maxCap) {
        discount = maxCap;
      }
    }
  } else if (coupon.discountType === 'FIXED') {
    discount = Math.min(val, subtotal);
  }

  discount = Math.round(discount * 100) / 100;

  return {
    valid: true,
    coupon,
    discountAmount: discount,
    message: 'Coupon applied successfully.',
  };
}
