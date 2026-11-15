import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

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

    return sendSuccess(res, {
      message: 'Settings retrieved successfully.',
      data: settings,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/settings
 * Admin: Update store configuration (SUPER_ADMIN only)
 */
export const updateSettings = async (req, res, next) => {
  try {
    const updateData = { ...req.body };

    const settings = await prisma.shopSettings.upsert({
      where: { id: 'default' },
      update: updateData,
      create: {
        id: 'default',
        ...updateData,
      },
    });

    return sendSuccess(res, {
      message: 'Store settings updated successfully.',
      data: settings,
    });
  } catch (error) {
    next(error);
  }
};
