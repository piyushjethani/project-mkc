import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/videos
 * Public: Retrieve showcase reels and video features
 */
export const getVideos = async (req, res, next) => {
  try {
    const videos = await prisma.video.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            basePrice: true,
            images: { where: { isPrimary: true }, take: 1 },
          },
        },
        category: {
          select: { id: true, name: true, slug: true },
        },
      },
    });

    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');

    return sendSuccess(res, {
      message: 'Showcase videos retrieved successfully.',
      data: videos,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN CONTROLLERS: VIDEO REELS MANAGEMENT
// =========================================================================

/**
 * GET /api/admin/videos
 * Admin: List all videos
 */
export const getAdminVideos = async (req, res, next) => {
  try {
    const videos = await prisma.video.findMany({
      orderBy: { displayOrder: 'asc' },
      include: {
        product: { select: { id: true, name: true, slug: true } },
        category: { select: { id: true, name: true, slug: true } },
      },
    });

    return sendSuccess(res, {
      message: 'Admin videos retrieved successfully.',
      data: videos,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/videos
 * Admin: Create video
 */
export const createAdminVideo = async (req, res, next) => {
  try {
    const {
      title,
      description,
      videoUrl,
      thumbnailUrl,
      displayOrder = 0,
      isActive = true,
      linkedProductId,
      linkedCategoryId,
    } = req.body;

    if (!title || !videoUrl) {
      return sendError(res, {
        message: 'Title and video URL are required.',
        statusCode: 400,
      });
    }

    const video = await prisma.video.create({
      data: {
        title: title.trim(),
        description: description || null,
        videoUrl: videoUrl.trim(),
        thumbnailUrl: thumbnailUrl || null,
        displayOrder: parseInt(displayOrder, 10) || 0,
        isActive: Boolean(isActive),
        linkedProductId: linkedProductId || null,
        linkedCategoryId: linkedCategoryId || null,
      },
    });

    return sendSuccess(res, {
      message: 'Video created successfully.',
      statusCode: 201,
      data: video,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/videos/:id
 * Admin: Update video
 */
export const updateAdminVideo = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      videoUrl,
      thumbnailUrl,
      displayOrder,
      isActive,
      linkedProductId,
      linkedCategoryId,
    } = req.body;

    const updateData = {};
    if (title !== undefined) updateData.title = title.trim();
    if (description !== undefined) updateData.description = description || null;
    if (videoUrl !== undefined) updateData.videoUrl = videoUrl.trim();
    if (thumbnailUrl !== undefined) updateData.thumbnailUrl = thumbnailUrl || null;
    if (displayOrder !== undefined) updateData.displayOrder = parseInt(displayOrder, 10) || 0;
    if (isActive !== undefined) updateData.isActive = Boolean(isActive);
    if (linkedProductId !== undefined) updateData.linkedProductId = linkedProductId || null;
    if (linkedCategoryId !== undefined) updateData.linkedCategoryId = linkedCategoryId || null;

    const updated = await prisma.video.update({
      where: { id },
      data: updateData,
    });

    return sendSuccess(res, {
      message: 'Video updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/videos/:id
 * Admin: Delete video
 */
export const deleteAdminVideo = async (req, res, next) => {
  try {
    const { id } = req.params;

    await prisma.video.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Video deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};
