import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/banners
 * Public: Retrieve active promotional and hero banners
 */
export const getBanners = async (req, res, next) => {
  try {
    const now = new Date();
    const banners = await prisma.banner.findMany({
      where: {
        isActive: true,
        OR: [
          { startsAt: null, endsAt: null },
          { startsAt: { lte: now }, endsAt: { gte: now } },
          { startsAt: { lte: now }, endsAt: null },
        ],
      },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
    });

    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');

    return sendSuccess(res, {
      message: 'Banners retrieved successfully.',
      data: banners,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN CONTROLLERS: BANNER MANAGEMENT
// =========================================================================

/**
 * GET /api/admin/banners
 * Admin: List all banners
 */
export const getAdminBanners = async (req, res, next) => {
  try {
    const banners = await prisma.banner.findMany({
      orderBy: { displayOrder: 'asc' },
    });

    return sendSuccess(res, {
      message: 'Admin banners retrieved successfully.',
      data: banners,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/banners
 * Admin: Create banner
 */
export const createAdminBanner = async (req, res, next) => {
  try {
    const {
      title,
      subtitle,
      ctaText,
      ctaUrl,
      imageUrl,
      mobileImageUrl,
      videoUrl,
      displayOrder = 0,
      startsAt,
      endsAt,
      isActive = true,
      type = 'IMAGE',
    } = req.body;

    if (!title || !imageUrl) {
      return sendError(res, {
        message: 'Title and image URL are required.',
        statusCode: 400,
      });
    }

    const banner = await prisma.banner.create({
      data: {
        title: title.trim(),
        subtitle: subtitle || null,
        ctaText: ctaText || null,
        ctaUrl: ctaUrl || null,
        imageUrl: imageUrl.trim(),
        mobileImageUrl: mobileImageUrl || null,
        videoUrl: videoUrl || null,
        displayOrder: parseInt(displayOrder, 10) || 0,
        startsAt: startsAt ? new Date(startsAt) : null,
        endsAt: endsAt ? new Date(endsAt) : null,
        isActive: Boolean(isActive),
        type,
      },
    });

    if (banner?.isActive) {
      const { triggerBannerPublishedNotification } = await import('../services/notification.service.js');
      await triggerBannerPublishedNotification(banner).catch(() => {});
    }

    return sendSuccess(res, {
      message: 'Banner created successfully.',
      statusCode: 201,
      data: banner,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/banners/:id
 * Admin: Update banner
 */
export const updateAdminBanner = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      title,
      subtitle,
      ctaText,
      ctaUrl,
      imageUrl,
      mobileImageUrl,
      videoUrl,
      displayOrder,
      startsAt,
      endsAt,
      isActive,
      type,
    } = req.body;

    const updateData = {};
    if (title !== undefined) updateData.title = title.trim();
    if (subtitle !== undefined) updateData.subtitle = subtitle || null;
    if (ctaText !== undefined) updateData.ctaText = ctaText || null;
    if (ctaUrl !== undefined) updateData.ctaUrl = ctaUrl || null;
    if (imageUrl !== undefined) updateData.imageUrl = imageUrl.trim();
    if (mobileImageUrl !== undefined) updateData.mobileImageUrl = mobileImageUrl || null;
    if (videoUrl !== undefined) updateData.videoUrl = videoUrl || null;
    if (displayOrder !== undefined) updateData.displayOrder = parseInt(displayOrder, 10) || 0;
    if (startsAt !== undefined) updateData.startsAt = startsAt ? new Date(startsAt) : null;
    if (endsAt !== undefined) updateData.endsAt = endsAt ? new Date(endsAt) : null;
    if (isActive !== undefined) updateData.isActive = Boolean(isActive);
    if (type !== undefined) updateData.type = type;

    const previous = await prisma.banner.findUnique({ where: { id }, select: { isActive: true } });

    const updated = await prisma.banner.update({
      where: { id },
      data: updateData,
    });

    if (!previous?.isActive && updated?.isActive) {
      const { triggerBannerPublishedNotification } = await import('../services/notification.service.js');
      await triggerBannerPublishedNotification(updated).catch(() => {});
    }

    return sendSuccess(res, {
      message: 'Banner updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/banners/:id
 * Admin: Delete banner
 */
export const deleteAdminBanner = async (req, res, next) => {
  try {
    const { id } = req.params;

    await prisma.banner.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Banner deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};
