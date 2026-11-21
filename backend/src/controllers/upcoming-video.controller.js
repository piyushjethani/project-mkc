import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/upcoming-videos
 * Public: Retrieve active upcoming videos for the homepage upcoming section
 */
export const getUpcomingVideos = async (req, res, next) => {
  try {
    const videos = await prisma.upcomingVideo.findMany({
      where: {
        isActive: true,
      },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
    });

    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');

    return sendSuccess(res, {
      message: 'Upcoming videos retrieved successfully.',
      data: videos,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN CONTROLLERS: UPCOMING VIDEO MANAGEMENT
// =========================================================================

/**
 * GET /api/admin/upcoming-videos
 * Admin: List all upcoming videos
 */
export const getAdminUpcomingVideos = async (req, res, next) => {
  try {
    const videos = await prisma.upcomingVideo.findMany({
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
    });

    return sendSuccess(res, {
      message: 'Admin upcoming videos retrieved successfully.',
      data: videos,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/upcoming-videos
 * Admin: Create an upcoming video entry
 */
export const createAdminUpcomingVideo = async (req, res, next) => {
  try {
    const {
      title,
      subtitle,
      badge,
      videoUrl,
      thumbnailUrl,
      ctaText = 'VIEW THE COLLECTION',
      ctaUrl = '/collections',
      displayOrder = 0,
      isActive = true,
    } = req.body;

    if (!title || !videoUrl) {
      return sendError(res, {
        message: 'Title and video URL are required.',
        statusCode: 400,
      });
    }

    const created = await prisma.upcomingVideo.create({
      data: {
        title: title.trim(),
        subtitle: subtitle?.trim() || null,
        badge: badge?.trim() || 'UPCOMING COLLECTION',
        videoUrl: videoUrl.trim(),
        thumbnailUrl: thumbnailUrl?.trim() || null,
        ctaText: ctaText?.trim() || 'VIEW THE COLLECTION',
        ctaUrl: ctaUrl?.trim() || '/collections',
        displayOrder: Number(displayOrder) || 0,
        isActive: Boolean(isActive),
      },
    });

    return sendSuccess(res, {
      message: 'Upcoming video created successfully.',
      statusCode: 201,
      data: created,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/upcoming-videos/:id
 * Admin: Update upcoming video details
 */
export const updateAdminUpcomingVideo = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      title,
      subtitle,
      badge,
      videoUrl,
      thumbnailUrl,
      ctaText,
      ctaUrl,
      displayOrder,
      isActive,
    } = req.body;

    const existing = await prisma.upcomingVideo.findUnique({
      where: { id },
    });

    if (!existing) {
      return sendError(res, {
        message: 'Upcoming video not found.',
        statusCode: 404,
      });
    }

    const data = {};
    if (title !== undefined) data.title = title.trim();
    if (subtitle !== undefined) data.subtitle = subtitle?.trim() || null;
    if (badge !== undefined) data.badge = badge?.trim() || null;
    if (videoUrl !== undefined) data.videoUrl = videoUrl.trim();
    if (thumbnailUrl !== undefined) data.thumbnailUrl = thumbnailUrl?.trim() || null;
    if (ctaText !== undefined) data.ctaText = ctaText?.trim() || null;
    if (ctaUrl !== undefined) data.ctaUrl = ctaUrl?.trim() || null;
    if (displayOrder !== undefined) data.displayOrder = Number(displayOrder);
    if (isActive !== undefined) data.isActive = Boolean(isActive);

    const updated = await prisma.upcomingVideo.update({
      where: { id },
      data,
    });

    return sendSuccess(res, {
      message: 'Upcoming video updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/upcoming-videos/:id
 * Admin: Delete an upcoming video
 */
export const deleteAdminUpcomingVideo = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await prisma.upcomingVideo.findUnique({
      where: { id },
    });

    if (!existing) {
      return sendError(res, {
        message: 'Upcoming video not found.',
        statusCode: 404,
      });
    }

    await prisma.upcomingVideo.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Upcoming video deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
