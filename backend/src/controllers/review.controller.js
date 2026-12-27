import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { emitAdminNewReview } from '../services/socket.service.js';
import {
  isCloudinaryConfigured,
  uploadBufferToCloudinary,
} from '../services/cloudinary.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');

const VALID_REVIEW_STATUSES = new Set(['NEW', 'VIEWED', 'RESPONDED', 'ARCHIVED']);

function sanitizeReviewImages(rawImages) {
  if (!Array.isArray(rawImages)) return [];
  const clean = [];
  for (const item of rawImages) {
    const url = String(item || '').trim();
    if (!url || url.length > 1000) continue;
    if (/^https?:\/\//i.test(url) || url.startsWith('/uploads/reviews/')) {
      clean.push(url);
    }
    if (clean.length >= 5) break;
  }
  return clean;
}

/**
 * POST /api/reviews/upload-image
 * Authenticated Customer: Upload an optional review image (JPG/PNG/WebP, max 5 MB)
 */
export const uploadCustomerReviewImage = async (req, res, next) => {
  try {
    if (!req.file?.buffer) {
      return sendError(res, {
        message: 'Please select an image file (JPG, PNG, or WebP) to upload.',
        statusCode: 400,
      });
    }

    const allowedMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    const mime = String(req.file.mimetype || '').toLowerCase();
    if (!allowedMimes.has(mime)) {
      return sendError(res, {
        message: 'Only JPG, PNG, and WebP images are allowed for reviews.',
        statusCode: 400,
      });
    }

    if (isCloudinaryConfigured()) {
      const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
        folder: 'muskancollection/reviews',
        resourceType: 'image',
      });
      return sendSuccess(res, {
        message: 'Review image uploaded.',
        statusCode: 201,
        data: { url: uploaded.secure_url || uploaded.url },
      });
    }

    // Safe local fallback when Cloudinary is not configured
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const filename = `rev_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const targetDir = path.join(REPO_ROOT, 'frontend', 'public', 'uploads', 'reviews');
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, filename), req.file.buffer);

    return sendSuccess(res, {
      message: 'Review image uploaded.',
      statusCode: 201,
      data: { url: `/uploads/reviews/${filename}` },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/reviews
 * Authenticated Customer: Submit private review tied strictly to customer + order + product.
 * Reviews are ALWAYS private (isApproved: false) and NEVER exposed publicly.
 */
export const createReview = async (req, res, next) => {
  try {
    const customer = req.customer;
    if (!customer?.id) {
      return sendError(res, {
        message: 'Please sign in to submit a review.',
        statusCode: 401,
      });
    }

    const { orderId, productId, rating, comment, images } = req.body || {};
    const cleanOrderId = String(orderId || '').trim();
    const cleanProductId = String(productId || '').trim();
    const cleanComment = String(comment || '').trim();
    const parsedRating = Number(rating);

    if (!cleanOrderId || !cleanProductId) {
      return sendError(res, {
        message: 'Order ID and Product ID are required.',
        statusCode: 400,
      });
    }

    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return sendError(res, {
        message: 'Rating must be a whole number between 1 and 5.',
        statusCode: 400,
      });
    }

    if (cleanComment.length < 3 || cleanComment.length > 2000) {
      return sendError(res, {
        message: 'Please write feedback between 3 and 2000 characters.',
        statusCode: 400,
      });
    }

    // Verify order exists AND belongs strictly to the authenticated customer
    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id: cleanOrderId }, { orderNumber: cleanOrderId }],
        customerId: customer.id,
      },
      include: {
        items: {
          where: { productId: cleanProductId },
          take: 1,
        },
      },
    });

    if (!order) {
      return sendError(res, {
        message: 'Order not found or does not belong to your account.',
        statusCode: 403,
      });
    }

    const isDelivered =
      order.status === 'DELIVERED' ||
      String(order.shipmentStatus || '').toUpperCase() === 'DELIVERED';
    if (!isDelivered) {
      return sendError(res, {
        message: 'You can write a review only after your order has been delivered.',
        statusCode: 400,
      });
    }

    const matchedItem = order.items?.[0] || null;
    if (!matchedItem) {
      return sendError(res, {
        message: 'This product was not found in the selected order.',
        statusCode: 400,
      });
    }

    // Prevent duplicate reviews for same customer + order + product
    const existing = await prisma.review.findFirst({
      where: {
        customerId: customer.id,
        orderId: order.id,
        productId: cleanProductId,
      },
      select: { id: true },
    });

    if (existing) {
      return sendError(res, {
        message: 'You have already submitted a review for this product from this order.',
        statusCode: 409,
      });
    }

    const cleanImages = sanitizeReviewImages(images);

    const review = await prisma.review.create({
      data: {
        productId: cleanProductId,
        customerId: customer.id,
        orderId: order.id,
        orderItemId: matchedItem.id,
        customerName: customer.name || order.customerName || 'Valued Customer',
        customerEmail: customer.email || order.customerEmail || null,
        customerPhone: customer.phone || order.customerPhone || null,
        rating: parsedRating,
        comment: cleanComment,
        images: cleanImages.length > 0 ? cleanImages : undefined,
        status: 'NEW',
        isApproved: false, // Strictly private
      },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        order: { select: { id: true, orderNumber: true } },
      },
    });

    emitAdminNewReview({
      id: review.id,
      productName: review.product?.name || matchedItem.productName,
      customerName: review.customerName,
      rating: review.rating,
      orderNumber: review.order?.orderNumber || order.orderNumber,
      createdAt: review.createdAt,
    });

    return sendSuccess(res, {
      message: 'Thank you! Your private feedback has been sent to our team.',
      statusCode: 201,
      data: {
        id: review.id,
        orderId: review.orderId,
        productId: review.productId,
        rating: review.rating,
        status: review.status,
        createdAt: review.createdAt,
      },
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      return sendError(res, {
        message: 'You have already submitted a review for this product from this order.',
        statusCode: 409,
      });
    }
    next(error);
  }
};

/**
 * GET /api/reviews/my
 * Authenticated Customer: List only own submitted review keys so My Orders can mark reviewed items.
 */
export const getMyReviews = async (req, res, next) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { customerId: req.customer.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        orderId: true,
        productId: true,
        rating: true,
        status: true,
        createdAt: true,
      },
    });

    return sendSuccess(res, {
      message: 'Your submitted reviews retrieved.',
      data: { reviews },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/reviews
 * Admin: List, search, filter private customer reviews + summary counts
 */
export const getAdminReviews = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 25,
      status = 'ALL',
      rating = '',
      search = '',
      fromDate = '',
      toDate = '',
    } = req.query;

    const take = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = {};
    const cleanStatus = String(status || 'ALL').toUpperCase();
    if (cleanStatus !== 'ALL' && VALID_REVIEW_STATUSES.has(cleanStatus)) {
      where.status = cleanStatus;
    }

    if (rating !== '' && rating !== undefined) {
      const rNum = parseInt(rating, 10);
      if (rNum >= 1 && rNum <= 5) where.rating = rNum;
    }

    if (fromDate || toDate) {
      where.createdAt = {};
      if (fromDate) {
        const d = new Date(fromDate);
        if (!Number.isNaN(d.getTime())) where.createdAt.gte = d;
      }
      if (toDate) {
        const d = new Date(toDate);
        if (!Number.isNaN(d.getTime())) {
          d.setHours(23, 59, 59, 999);
          where.createdAt.lte = d;
        }
      }
    }

    const q = String(search || '').trim();
    if (q) {
      where.OR = [
        { customerName: { contains: q } },
        { customerEmail: { contains: q } },
        { customerPhone: { contains: q } },
        { comment: { contains: q } },
        { product: { name: { contains: q } } },
        { product: { sku: { contains: q } } },
        { order: { orderNumber: { contains: q } } },
      ];
    }

    const [total, reviews, totalAll, newCount, viewedCount, respondedCount, archivedCount] =
      await Promise.all([
        prisma.review.count({ where }),
        prisma.review.findMany({
          where,
          take,
          skip,
          orderBy: { createdAt: 'desc' },
          include: {
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                sku: true,
                images: {
                  where: { isPrimary: true },
                  take: 1,
                  select: { url: true },
                },
              },
            },
            order: {
              select: { id: true, orderNumber: true, status: true, createdAt: true },
            },
            customer: {
              select: { id: true, name: true, email: true, phone: true },
            },
          },
        }),
        prisma.review.count(),
        prisma.review.count({ where: { status: 'NEW' } }),
        prisma.review.count({ where: { status: 'VIEWED' } }),
        prisma.review.count({ where: { status: 'RESPONDED' } }),
        prisma.review.count({ where: { status: 'ARCHIVED' } }),
      ]);

    return sendSuccess(res, {
      message: 'Reviews retrieved successfully.',
      data: {
        reviews,
        summary: {
          total: totalAll,
          newCount,
          viewedCount,
          respondedCount,
          archivedCount,
        },
      },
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
 * Admin: Mark as viewed, add internal notes/reply, or archive (never publishes publicly)
 */
export const updateAdminReview = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, adminNotes, adminReply } = req.body || {};

    const existing = await prisma.review.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'Review not found.', statusCode: 404 });
    }

    const data = {
      isApproved: false, // Strictly private
    };

    if (adminNotes !== undefined) {
      data.adminNotes = adminNotes ? String(adminNotes).trim() : null;
    }

    if (adminReply !== undefined) {
      const cleanReply = adminReply ? String(adminReply).trim() : null;
      data.adminReply = cleanReply;
      if (cleanReply) {
        data.respondedAt = new Date();
        if (!status) data.status = 'RESPONDED';
      }
    }

    if (status !== undefined) {
      const cleanStatus = String(status).toUpperCase();
      if (!VALID_REVIEW_STATUSES.has(cleanStatus)) {
        return sendError(res, { message: 'Invalid review status.', statusCode: 400 });
      }
      data.status = cleanStatus;
      if (cleanStatus === 'VIEWED' && !existing.viewedAt) {
        data.viewedAt = new Date();
      } else if (cleanStatus === 'RESPONDED' && !existing.respondedAt) {
        data.respondedAt = new Date();
      } else if (cleanStatus === 'ARCHIVED') {
        data.archivedAt = new Date();
      }
    }

    const updated = await prisma.review.update({
      where: { id },
      data,
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            sku: true,
            images: { where: { isPrimary: true }, take: 1, select: { url: true } },
          },
        },
        order: { select: { id: true, orderNumber: true, status: true, createdAt: true } },
        customer: { select: { id: true, name: true, email: true, phone: true } },
      },
    });

    return sendSuccess(res, {
      message: 'Review updated successfully.',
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

    const existing = await prisma.review.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      return sendError(res, { message: 'Review not found.', statusCode: 404 });
    }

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
