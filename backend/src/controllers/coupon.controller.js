import { calculateCouponDiscount } from '../services/coupon.service.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * POST /api/coupons/validate
 * Public: Validate coupon code against subtotal and return discount
 */
export const validateCoupon = async (req, res, next) => {
  try {
    const { code, subtotal, customerPhone } = req.body;

    const numericSubtotal = parseFloat(subtotal) || 0;

    const result = await calculateCouponDiscount({
      code,
      subtotal: numericSubtotal,
      customerPhone,
    });

    if (!result.valid) {
      return sendError(res, {
        message: result.message,
        statusCode: 400,
      });
    }

    const finalTotal = Math.max(0, numericSubtotal - result.discountAmount);

    return sendSuccess(res, {
      message: result.message,
      data: {
        code: result.coupon.code,
        discountType: result.coupon.discountType,
        discountValue: Number(result.coupon.discountValue),
        discountAmount: result.discountAmount,
        subtotal: numericSubtotal,
        finalTotal,
      },
    });
  } catch (error) {
    next(error);
  }
};
