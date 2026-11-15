import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * POST /api/reviews
 * Public: Customer submits product review (pending admin approval)
 */
export const createReview = async (req, res, next) => {
  try {
    const { productId, customerName, customerPhone, rating, comment } = req.body;

    if (!productId || !customerName || !comment) {
      return sendError(res, {
        message: 'Product ID, customer name, and review comment are required.',
        statusCode: 400,
      });
    }

    const review = await prisma.review.create({
      data: {
        productId,
        customerName: customerName.trim(),
        customerPhone: customerPhone?.trim() || null,
        rating: Math.min(5, Math.max(1, parseInt(rating, 10) || 5)),
        comment: comment.trim(),
        isApproved: false,
      },
    });

    return sendSuccess(res, {
      message: 'Review submitted for moderation. Thank you for your feedback!',
      statusCode: 201,
      data: review,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/reviews
 * Admin: List reviews
 */
export const getAdminReviews = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, isApproved } = req.query;

    const take = Math.min(parseInt(limit, 10) || 20, 50);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = {};
    if (isApproved !== undefined) where.isApproved = isApproved === 'true';

    const [total, reviews] = await Promise.all([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        take,
        skip,
        orderBy: { createdAt: 'desc' },
        include: {
          product: {
            select: { id: true, name: true, slug: true, sku: true },
          },
        },
      }),
    ]);

    return sendSuccess(res, {
      message: 'Reviews retrieved successfully.',
      data: reviews,
      meta: {
        total,
        page: currentPage,
        limit: take,
        totalPages: Math.ceil(total / take) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/admin/reviews/:id
 * Admin: Approve / Reject review
 */
export const updateAdminReview = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { isApproved } = req.body;

    const updated = await prisma.review.update({
      where: { id },
      data: { isApproved: Boolean(isApproved) },
    });

    return sendSuccess(res, {
      message: `Review ${updated.isApproved ? 'approved' : 'rejected'}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/reviews/:id
 * Admin: Delete review
 */
export const deleteAdminReview = async (req, res, next) => {
  try {
    const { id } = req.params;

    await prisma.review.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Review deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};
