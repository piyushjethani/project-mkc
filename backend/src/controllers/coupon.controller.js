import prisma from '../config/prisma.js';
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

// =========================================================================
// ADMIN CONTROLLERS: COUPON MANAGEMENT
// =========================================================================

/**
 * GET /api/admin/coupons
 * Admin: List all coupons with redemption metrics
 */
export const getAdminCoupons = async (req, res, next) => {
  try {
    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { usages: true },
        },
      },
    });

    const formatted = coupons.map((c) => ({
      ...c,
      discountValue: Number(c.discountValue),
      minOrderAmount: Number(c.minOrderAmount),
      maxDiscountAmount: c.maxDiscountAmount ? Number(c.maxDiscountAmount) : null,
      usagesCount: c._count.usages,
    }));

    return sendSuccess(res, {
      message: 'Coupons retrieved successfully.',
      data: formatted,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/coupons
 * Admin: Create a new boutique coupon
 */
export const createAdminCoupon = async (req, res, next) => {
  try {
    const {
      code,
      description,
      discountType = 'PERCENT',
      discountValue,
      minOrderAmount = 0,
      maxDiscountAmount,
      usageLimit,
      perCustomerLimit = 1,
      startsAt,
      expiresAt,
      isActive = true,
    } = req.body;

    if (!code || discountValue === undefined) {
      return sendError(res, {
        message: 'Coupon code and discount value are required.',
        statusCode: 400,
      });
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: code.trim().toUpperCase(),
        description: description || null,
        discountType,
        discountValue: parseFloat(discountValue),
        minOrderAmount: parseFloat(minOrderAmount) || 0,
        maxDiscountAmount: maxDiscountAmount ? parseFloat(maxDiscountAmount) : null,
        usageLimit: usageLimit ? parseInt(usageLimit, 10) : null,
        perCustomerLimit: parseInt(perCustomerLimit, 10) || 1,
        startsAt: startsAt ? new Date(startsAt) : null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        isActive: Boolean(isActive),
      },
    });

    return sendSuccess(res, {
      message: 'Coupon created successfully.',
      statusCode: 201,
      data: coupon,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/coupons/:id
 * Admin: Update coupon details
 */
export const updateAdminCoupon = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      code,
      description,
      discountType,
      discountValue,
      minOrderAmount,
      maxDiscountAmount,
      usageLimit,
      perCustomerLimit,
      startsAt,
      expiresAt,
      isActive,
    } = req.body;

    const updateData = {};
    if (code !== undefined) updateData.code = code.trim().toUpperCase();
    if (description !== undefined) updateData.description = description || null;
    if (discountType !== undefined) updateData.discountType = discountType;
    if (discountValue !== undefined) updateData.discountValue = parseFloat(discountValue);
    if (minOrderAmount !== undefined) updateData.minOrderAmount = parseFloat(minOrderAmount) || 0;
    if (maxDiscountAmount !== undefined) {
      updateData.maxDiscountAmount = maxDiscountAmount ? parseFloat(maxDiscountAmount) : null;
    }
    if (usageLimit !== undefined) {
      updateData.usageLimit = usageLimit ? parseInt(usageLimit, 10) : null;
    }
    if (perCustomerLimit !== undefined) {
      updateData.perCustomerLimit = parseInt(perCustomerLimit, 10) || 1;
    }
    if (startsAt !== undefined) updateData.startsAt = startsAt ? new Date(startsAt) : null;
    if (expiresAt !== undefined) updateData.expiresAt = expiresAt ? new Date(expiresAt) : null;
    if (isActive !== undefined) updateData.isActive = Boolean(isActive);

    const updated = await prisma.coupon.update({
      where: { id },
      data: updateData,
    });

    return sendSuccess(res, {
      message: 'Coupon updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/coupons/:id
 * Admin: Delete coupon
 */
export const deleteAdminCoupon = async (req, res, next) => {
  try {
    const { id } = req.params;

    await prisma.coupon.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Coupon deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};
