import prisma from '../config/prisma.js';
import { calculateCouponDiscount } from '../services/coupon.service.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/coupons/active
 * Public: Return currently active promotional coupon(s) for storefront offer strips
 * (only safe public display fields — never private usage logs or customer details).
 */
export const getActivePublicCoupons = async (_req, res, next) => {
  try {
    const now = new Date();
    const coupons = await prisma.coupon.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        ],
      },
      orderBy: [{ discountValue: 'desc' }, { createdAt: 'desc' }],
      select: {
        code: true,
        description: true,
        discountType: true,
        discountValue: true,
        minOrderAmount: true,
        maxDiscountAmount: true,
        usageLimit: true,
        usedCount: true,
      },
    });

    const available = coupons
      .filter((c) => c.usageLimit === null || c.usedCount < c.usageLimit)
      .slice(0, 5)
      .map((c) => ({
        code: c.code,
        description: c.description || null,
        discountType: c.discountType,
        discountValue: Number(c.discountValue),
        minOrderAmount: Number(c.minOrderAmount) || 0,
        maxDiscountAmount: c.maxDiscountAmount ? Number(c.maxDiscountAmount) : null,
      }));

    return sendSuccess(res, {
      message: 'Active coupons retrieved successfully.',
      data: available,
    });
  } catch (error) {
    next(error);
  }
};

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

function normalizeDiscountType(rawType) {
  const upper = String(rawType || 'PERCENT').trim().toUpperCase();
  if (upper === 'FLAT' || upper === 'FIXED') return 'FIXED';
  if (upper === 'PERCENT' || upper === 'PERCENTAGE') return 'PERCENT';
  return null;
}

function formatCoupon(c) {
  if (!c) return c;
  return {
    ...c,
    discountValue: Number(c.discountValue),
    minOrderAmount: Number(c.minOrderAmount),
    maxDiscountAmount: c.maxDiscountAmount ? Number(c.maxDiscountAmount) : null,
  };
}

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

    const cleanCode = String(code || '').trim().toUpperCase();
    const numericValue = Number(discountValue);
    const normalizedType = normalizeDiscountType(discountType);

    if (!cleanCode || discountValue === undefined || discountValue === '' || !Number.isFinite(numericValue) || numericValue <= 0) {
      return sendError(res, {
        message: 'A valid coupon code and positive discount value are required.',
        statusCode: 400,
      });
    }

    if (!normalizedType) {
      return sendError(res, {
        message: 'Discount type must be PERCENT or FIXED.',
        statusCode: 400,
      });
    }

    if (normalizedType === 'PERCENT' && numericValue > 100) {
      return sendError(res, {
        message: 'Percentage discount cannot exceed 100%.',
        statusCode: 400,
      });
    }

    const existing = await prisma.coupon.findUnique({ where: { code: cleanCode } });
    if (existing) {
      return sendError(res, {
        message: `Coupon code "${cleanCode}" already exists.`,
        statusCode: 409,
      });
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: cleanCode,
        description: description ? String(description).trim() : null,
        discountType: normalizedType,
        discountValue: numericValue,
        minOrderAmount: minOrderAmount ? Math.max(0, parseFloat(minOrderAmount) || 0) : 0,
        maxDiscountAmount: maxDiscountAmount ? Math.max(0, parseFloat(maxDiscountAmount) || 0) || null : null,
        usageLimit: usageLimit ? Math.max(1, parseInt(usageLimit, 10) || 0) || null : null,
        perCustomerLimit: Math.max(1, parseInt(perCustomerLimit, 10) || 1),
        startsAt: startsAt ? new Date(startsAt) : null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        isActive: Boolean(isActive),
      },
    });

    if (coupon?.isActive) {
      const [{ triggerCouponActivatedNotification }, { triggerAutoOfferMarketing }] = await Promise.all([
        import('../services/notification.service.js'),
        import('../services/marketing.service.js'),
      ]);
      await Promise.allSettled([
        triggerCouponActivatedNotification(coupon),
        triggerAutoOfferMarketing(coupon),
      ]);
    }

    return sendSuccess(res, {
      message: 'Coupon created successfully.',
      statusCode: 201,
      data: formatCoupon(coupon),
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      return sendError(res, {
        message: 'A coupon with this code already exists.',
        statusCode: 409,
      });
    }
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
    if (code !== undefined) {
      const cleanCode = String(code || '').trim().toUpperCase();
      if (!cleanCode) {
        return sendError(res, { message: 'Coupon code cannot be empty.', statusCode: 400 });
      }
      updateData.code = cleanCode;
    }
    if (description !== undefined) updateData.description = description ? String(description).trim() : null;
    if (discountType !== undefined) {
      const normalizedType = normalizeDiscountType(discountType);
      if (!normalizedType) {
        return sendError(res, { message: 'Discount type must be PERCENT or FIXED.', statusCode: 400 });
      }
      updateData.discountType = normalizedType;
    }
    if (discountValue !== undefined) {
      const numericValue = Number(discountValue);
      if (!Number.isFinite(numericValue) || numericValue <= 0) {
        return sendError(res, { message: 'Discount value must be greater than zero.', statusCode: 400 });
      }
      updateData.discountValue = numericValue;
    }
    if (minOrderAmount !== undefined) updateData.minOrderAmount = Math.max(0, parseFloat(minOrderAmount) || 0);
    if (maxDiscountAmount !== undefined) {
      updateData.maxDiscountAmount = maxDiscountAmount ? Math.max(0, parseFloat(maxDiscountAmount) || 0) || null : null;
    }
    if (usageLimit !== undefined) {
      updateData.usageLimit = usageLimit ? Math.max(1, parseInt(usageLimit, 10) || 0) || null : null;
    }
    if (perCustomerLimit !== undefined) {
      updateData.perCustomerLimit = Math.max(1, parseInt(perCustomerLimit, 10) || 1);
    }
    if (startsAt !== undefined) updateData.startsAt = startsAt ? new Date(startsAt) : null;
    if (expiresAt !== undefined) updateData.expiresAt = expiresAt ? new Date(expiresAt) : null;
    if (isActive !== undefined) updateData.isActive = Boolean(isActive);

    const previous = await prisma.coupon.findUnique({ where: { id }, select: { isActive: true } });

    const updated = await prisma.coupon.update({
      where: { id },
      data: updateData,
    });

    if (!previous?.isActive && updated?.isActive) {
      const [{ triggerCouponActivatedNotification }, { triggerAutoOfferMarketing }] = await Promise.all([
        import('../services/notification.service.js'),
        import('../services/marketing.service.js'),
      ]);
      await Promise.allSettled([
        triggerCouponActivatedNotification(updated),
        triggerAutoOfferMarketing(updated),
      ]);
    }

    return sendSuccess(res, {
      message: 'Coupon updated successfully.',
      data: formatCoupon(updated),
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      return sendError(res, {
        message: 'A coupon with this code already exists.',
        statusCode: 409,
      });
    }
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
