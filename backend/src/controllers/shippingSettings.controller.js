import prisma from '../config/prisma.js';
import { sendSuccess } from '../utils/response.js';
import {
  getEffectiveShippingSettings,
  normalizeShippingChargeMode,
  normalizeShippingSettings,
} from '../services/deliveryCharge.service.js';

/**
 * GET /api/admin/shipping-settings
 * Admin: Fetch current customer-facing shipping & delivery charge rules
 */
export const getAdminShippingSettings = async (req, res, next) => {
  try {
    const settings = await getEffectiveShippingSettings(prisma);
    return sendSuccess(res, {
      message: 'Shipping settings retrieved successfully.',
      data: settings,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/shipping-settings
 * Admin: Update customer-facing shipping & delivery charge rules (does not affect existing orders)
 */
export const updateAdminShippingSettings = async (req, res, next) => {
  try {
    const {
      defaultDeliveryCharge,
      freeShippingEnabled,
      freeShippingThreshold,
      shippingChargeMode,
    } = req.body;

    const cleanCharge = Math.round(Math.max(0, Number(defaultDeliveryCharge) || 0) * 100) / 100;
    const cleanThreshold = Math.round(Math.max(0, Number(freeShippingThreshold) || 0) * 100) / 100;
    const cleanEnabled = Boolean(freeShippingEnabled);
    const cleanMode = normalizeShippingChargeMode(shippingChargeMode);

    const updated = await prisma.shopSettings.upsert({
      where: { id: 'default' },
      update: {
        defaultDeliveryCharge: cleanCharge,
        freeShippingEnabled: cleanEnabled,
        freeShippingThreshold: cleanThreshold,
        shippingChargeMode: cleanMode,
      },
      create: {
        id: 'default',
        defaultDeliveryCharge: cleanCharge,
        freeShippingEnabled: cleanEnabled,
        freeShippingThreshold: cleanThreshold,
        shippingChargeMode: cleanMode,
      },
    });

    return sendSuccess(res, {
      message: 'Shipping & delivery settings updated successfully.',
      data: normalizeShippingSettings(updated),
    });
  } catch (error) {
    next(error);
  }
};
