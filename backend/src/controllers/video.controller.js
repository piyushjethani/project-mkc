import prisma from '../config/prisma.js';
import { sendSuccess } from '../utils/response.js';

/**
 * GET /api/videos
 * Public: Retrieve showcase reels and video features
 */
export const getVideos = async (req, res, next) => {
  try {
    const videos = await prisma.video.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
      include: {
        product: {
          select: { id: true, name: true, slug: true, basePrice: true },
        },
        category: {
          select: { id: true, name: true, slug: true },
        },
      },
    });

    return sendSuccess(res, {
      message: 'Showcase videos retrieved successfully.',
      data: videos,
    });
  } catch (error) {
    next(error);
  }
};
