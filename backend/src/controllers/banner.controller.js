import prisma from '../config/prisma.js';
import { sendSuccess } from '../utils/response.js';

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
      orderBy: { displayOrder: 'asc' },
    });

    return sendSuccess(res, {
      message: 'Banners retrieved successfully.',
      data: banners,
    });
  } catch (error) {
    next(error);
  }
};
