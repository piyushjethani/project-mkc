import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/delivery/check?pincode=
 * Public: Check shipping serviceability, estimated delivery days, and charges
 */
export const checkDelivery = async (req, res, next) => {
  try {
    const { pincode } = req.query;

    if (!pincode || !/^\d{6}$/.test(pincode.trim())) {
      return sendError(res, {
        message: 'Please provide a valid 6-digit Indian PIN code.',
        statusCode: 400,
      });
    }

    const pin = pincode.trim();

    const settings = await prisma.shopSettings.findUnique({
      where: { id: 'default' },
    });

    const blocked = Array.isArray(settings?.blockedPincodes) ? settings.blockedPincodes : [];
    if (blocked.includes(pin)) {
      return sendSuccess(res, {
        data: {
          serviceable: false,
          pincode: pin,
          message: 'Currently, delivery is not available to this PIN code.',
        },
      });
    }

    // Check extra charge pincodes
    const extraPincodes = Array.isArray(settings?.extraChargePincodes)
      ? settings.extraChargePincodes
      : [];
    let extraCharge = 0;
    for (const rule of extraPincodes) {
      if (rule.prefix && pin.startsWith(rule.prefix)) {
        extraCharge = Number(rule.charge) || 0;
        break;
      }
    }

    const standardCharge = Number(settings?.standardShippingCharge) || 250;
    const freeThreshold = Number(settings?.freeShippingThreshold) || 25000;

    return sendSuccess(res, {
      message: 'PIN code is serviceable.',
      data: {
        serviceable: true,
        pincode: pin,
        estimatedDays: '3 to 5 Business Days',
        standardShippingCharge: standardCharge + extraCharge,
        freeShippingThreshold: freeThreshold,
        courierPartner: 'BlueDart Air / Delhivery Express',
        message: 'Pan-India Insured Express Delivery Available',
      },
    });
  } catch (error) {
    next(error);
  }
};
