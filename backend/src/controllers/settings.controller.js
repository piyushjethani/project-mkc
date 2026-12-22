import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { normalizeShippingChargeMode, normalizeShippingSettings } from '../services/deliveryCharge.service.js';

async function attachCoFounderFields(settings) {
  if (!settings) return settings;
  if (
    Object.prototype.hasOwnProperty.call(settings, 'coFounderName') &&
    Object.prototype.hasOwnProperty.call(settings, 'showCoFounder')
  ) {
    return {
      ...settings,
      coFounderName: settings.coFounderName ?? '',
      showCoFounder: Boolean(settings.showCoFounder),
    };
  }
  const rows = await prisma.$queryRaw`
    SELECT coFounderName, showCoFounder FROM ShopSettings WHERE id = 'default' LIMIT 1
  `;
  const row = Array.isArray(rows) ? rows[0] : null;
  return {
    ...settings,
    coFounderName: row?.coFounderName ?? '',
    showCoFounder: Boolean(row?.showCoFounder),
  };
}

/**
 * GET /api/settings
 * Public: Retrieve store settings, contact details, trust strip, and announcement
 */
export const getSettings = async (req, res, next) => {
  try {
    let settings = await prisma.shopSettings.findUnique({
      where: { id: 'default' },
    });

    if (!settings) {
      // Create fallback if not found
      settings = await prisma.shopSettings.create({
        data: { id: 'default' },
      });
    }

    const hydrated = await attachCoFounderFields(settings);
    const shipping = normalizeShippingSettings(settings);

    return sendSuccess(res, {
      message: 'Settings retrieved successfully.',
      data: {
        ...hydrated,
        defaultDeliveryCharge: shipping.defaultDeliveryCharge,
        freeShippingEnabled: shipping.freeShippingEnabled,
        freeShippingThreshold: shipping.freeShippingThreshold,
        shippingChargeMode: shipping.shippingChargeMode,
        shippingChargeModeLabel: shipping.shippingChargeModeLabel,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT / PATCH /api/admin/settings
 * Admin: Update store configuration (SUPER_ADMIN only)
 */
export const updateSettings = async (req, res, next) => {
  try {
    const { coFounderName, showCoFounder, ...restData } = req.body;
    const hasCoFounderName = coFounderName !== undefined;
    const hasShowCoFounder = showCoFounder !== undefined;
    const cleanCoFounderName = hasCoFounderName
      ? coFounderName === null
        ? ''
        : String(coFounderName).trim()
      : undefined;
    const cleanShowCoFounder = hasShowCoFounder ? Boolean(showCoFounder) : undefined;

    const prismaSupportsCoFounder = Boolean(prisma?.shopSettings?.fields?.coFounderName);
    const normalizedRest = { ...restData };
    if (normalizedRest.shippingChargeMode !== undefined) {
      normalizedRest.shippingChargeMode = normalizeShippingChargeMode(normalizedRest.shippingChargeMode);
    }
    const upsertData = {
      ...normalizedRest,
      ...(prismaSupportsCoFounder && hasCoFounderName ? { coFounderName: cleanCoFounderName } : {}),
      ...(prismaSupportsCoFounder && hasShowCoFounder ? { showCoFounder: cleanShowCoFounder } : {}),
    };

    const settings = await prisma.shopSettings.upsert({
      where: { id: 'default' },
      update: upsertData,
      create: {
        id: 'default',
        ...upsertData,
      },
    });

    if (!prismaSupportsCoFounder) {
      if (hasCoFounderName && hasShowCoFounder) {
        await prisma.$executeRaw`
          UPDATE ShopSettings
          SET coFounderName = ${cleanCoFounderName}, showCoFounder = ${cleanShowCoFounder ? 1 : 0}
          WHERE id = 'default'
        `;
      } else if (hasCoFounderName) {
        await prisma.$executeRaw`
          UPDATE ShopSettings
          SET coFounderName = ${cleanCoFounderName}
          WHERE id = 'default'
        `;
      } else if (hasShowCoFounder) {
        await prisma.$executeRaw`
          UPDATE ShopSettings
          SET showCoFounder = ${cleanShowCoFounder ? 1 : 0}
          WHERE id = 'default'
        `;
      }
    }

    const hydrated = await attachCoFounderFields(settings);
    const shipping = normalizeShippingSettings(settings);

    return sendSuccess(res, {
      message: 'Store settings updated successfully.',
      data: {
        ...hydrated,
        defaultDeliveryCharge: shipping.defaultDeliveryCharge,
        freeShippingEnabled: shipping.freeShippingEnabled,
        freeShippingThreshold: shipping.freeShippingThreshold,
        shippingChargeMode: shipping.shippingChargeMode,
        shippingChargeModeLabel: shipping.shippingChargeModeLabel,
      },
    });
  } catch (error) {
    next(error);
  }
};
