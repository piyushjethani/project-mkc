import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

const VALID_TEMPLATES = new Set([
  'CINEMATIC_CENTER',
  'SPLIT_SHOWCASE',
  'LOOKBOOK_GALLERY',
  'MINIMAL_POSTER',
]);

const VALID_MEDIA_TYPES = new Set(['VIDEO', 'PHOTO']);

const normalizeGallery = (galleryUrls) => {
  if (!Array.isArray(galleryUrls)) return null;
  const cleaned = galleryUrls
    .filter((item) => item && typeof item.url === 'string' && item.url.trim())
    .map((item) => ({
      type: item.type === 'VIDEO' ? 'VIDEO' : 'PHOTO',
      url: item.url.trim(),
      thumbnailUrl: item.thumbnailUrl?.trim() || null,
      caption: item.caption?.trim() || null,
    }));
  return cleaned.length > 0 ? cleaned : null;
};

/**
 * GET /api/upcoming-videos
 * Public: Retrieve active Becoming Films / Upcoming media & template configs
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
// ADMIN CONTROLLERS: BECOMING FILMS / UPCOMING CAMPAIGN MANAGEMENT
// =========================================================================

/**
 * GET /api/admin/upcoming-videos
 * Admin: List all Becoming Films campaigns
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
 * Admin: Create a Becoming Films entry (Video / Photo / Multi-media & Template)
 */
export const createAdminUpcomingVideo = async (req, res, next) => {
  try {
    const {
      title,
      subtitle,
      badge,
      mediaType = 'VIDEO',
      template = 'CINEMATIC_CENTER',
      videoUrl,
      thumbnailUrl,
      galleryUrls,
      ctaText = 'VIEW THE COLLECTION',
      ctaUrl = '/collections',
      displayOrder = 0,
      isActive = true,
    } = req.body;

    const cleanMediaType = VALID_MEDIA_TYPES.has(mediaType) ? mediaType : 'VIDEO';
    const cleanTemplate = VALID_TEMPLATES.has(template) ? template : 'CINEMATIC_CENTER';
    const normalizedGallery = normalizeGallery(galleryUrls);

    if (!title?.trim()) {
      return sendError(res, {
        message: 'Title is required.',
        statusCode: 400,
      });
    }

    const hasPrimaryMedia =
      cleanMediaType === 'VIDEO'
        ? Boolean(videoUrl?.trim() || normalizedGallery?.some((g) => g.type === 'VIDEO'))
        : Boolean(thumbnailUrl?.trim() || normalizedGallery?.length);

    if (!hasPrimaryMedia) {
      return sendError(res, {
        message:
          cleanMediaType === 'VIDEO'
            ? 'Please upload or provide a video URL.'
            : 'Please upload or provide a photo URL.',
        statusCode: 400,
      });
    }

    const created = await prisma.upcomingVideo.create({
      data: {
        title: title.trim(),
        subtitle: subtitle?.trim() || null,
        badge: badge?.trim() || 'UPCOMING COLLECTION',
        mediaType: cleanMediaType,
        template: cleanTemplate,
        videoUrl: videoUrl?.trim() || null,
        thumbnailUrl: thumbnailUrl?.trim() || null,
        galleryUrls: normalizedGallery,
        ctaText: ctaText?.trim() || 'VIEW THE COLLECTION',
        ctaUrl: ctaUrl?.trim() || '/collections',
        displayOrder: Number(displayOrder) || 0,
        isActive: Boolean(isActive),
      },
    });

    return sendSuccess(res, {
      message: 'Upcoming campaign item created successfully.',
      statusCode: 201,
      data: created,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/upcoming-videos/:id
 * Admin: Update Becoming Films campaign details, media, or template
 */
export const updateAdminUpcomingVideo = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      title,
      subtitle,
      badge,
      mediaType,
      template,
      videoUrl,
      thumbnailUrl,
      galleryUrls,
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
        message: 'Upcoming campaign item not found.',
        statusCode: 404,
      });
    }

    const data = {};
    if (title !== undefined) data.title = title.trim();
    if (subtitle !== undefined) data.subtitle = subtitle?.trim() || null;
    if (badge !== undefined) data.badge = badge?.trim() || null;
    if (mediaType !== undefined && VALID_MEDIA_TYPES.has(mediaType)) data.mediaType = mediaType;
    if (template !== undefined && VALID_TEMPLATES.has(template)) data.template = template;
    if (videoUrl !== undefined) data.videoUrl = videoUrl?.trim() || null;
    if (thumbnailUrl !== undefined) data.thumbnailUrl = thumbnailUrl?.trim() || null;
    if (galleryUrls !== undefined) data.galleryUrls = normalizeGallery(galleryUrls);
    if (ctaText !== undefined) data.ctaText = ctaText?.trim() || null;
    if (ctaUrl !== undefined) data.ctaUrl = ctaUrl?.trim() || null;
    if (displayOrder !== undefined) data.displayOrder = Number(displayOrder);
    if (isActive !== undefined) data.isActive = Boolean(isActive);

    const updated = await prisma.upcomingVideo.update({
      where: { id },
      data,
    });

    return sendSuccess(res, {
      message: 'Upcoming campaign item updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/upcoming-videos/:id
 * Admin: Delete an upcoming campaign item
 */
export const deleteAdminUpcomingVideo = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await prisma.upcomingVideo.findUnique({
      where: { id },
    });

    if (!existing) {
      return sendError(res, {
        message: 'Upcoming campaign item not found.',
        statusCode: 404,
      });
    }

    await prisma.upcomingVideo.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Upcoming campaign item deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
