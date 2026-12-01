import { sendSuccess, sendError } from '../utils/response.js';
import { checkPincodeServiceability } from '../services/courier.service.js';

/**
 * GET /api/delivery/check?pincode=&subtotal=&paymentMethod=
 * Public: Check shipping serviceability, estimated delivery days, COD availability, and charges
 */
export const checkDelivery = async (req, res, next) => {
  try {
    const { pincode, subtotal = 0, paymentMethod = 'ONLINE' } = req.query;

    if (!pincode || !/^\d{6}$/.test(pincode.trim())) {
      return sendError(res, {
        message: 'Please provide a valid 6-digit Indian PIN code.',
        statusCode: 400,
      });
    }

    const result = await checkPincodeServiceability({
      pincode: pincode.trim(),
      subtotal: Number(subtotal) || 0,
      paymentMethod,
    });

    return sendSuccess(res, {
      message: result.serviceable
        ? 'PIN code is serviceable.'
        : 'PIN code is currently unserviceable.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/delivery/calculate-rate
 * Public: Explicit shipping rate calculator given PIN code, subtotal, weight, and paymentMethod
 */
export const calculateRate = async (req, res, next) => {
  try {
    const { pincode, subtotal = 0, paymentMethod = 'ONLINE', weightKg = 1.2 } = req.body;

    if (!pincode || !/^\d{6}$/.test(String(pincode).trim())) {
      return sendError(res, {
        message: 'Please provide a valid 6-digit Indian PIN code.',
        statusCode: 400,
      });
    }

    const result = await checkPincodeServiceability({
      pincode: String(pincode).trim(),
      subtotal: Number(subtotal) || 0,
      paymentMethod,
      weightKg: Number(weightKg) || 1.2,
    });

    return sendSuccess(res, {
      message: 'Shipping rate calculated successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
