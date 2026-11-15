import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/festivals
 * Public: Retrieve active festive collections
 */
export const getFestivals = async (req, res, next) => {
  try {
    const festivals = await prisma.festival.findMany({
      where: { isActive: true },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    return sendSuccess(res, {
      message: 'Festivals retrieved successfully.',
      data: festivals,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/festivals/:slug
 */
export const getFestivalBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;
    const festival = await prisma.festival.findUnique({
      where: { slug },
      include: {
        products: {
          include: {
            product: {
              include: {
                images: { where: { isPrimary: true }, take: 1 },
                category: { select: { id: true, name: true, slug: true } },
              },
            },
          },
        },
      },
    });

    if (!festival) {
      return sendError(res, { message: 'Festival collection not found.', statusCode: 404 });
    }

    return sendSuccess(res, {
      message: 'Festival retrieved successfully.',
      data: festival,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/occasions
 * Public: Retrieve occasions
 */
export const getOccasions = async (req, res, next) => {
  try {
    const occasions = await prisma.occasion.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    return sendSuccess(res, {
      message: 'Occasions retrieved successfully.',
      data: occasions,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/occasions/:slug
 */
export const getOccasionBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;
    const occasion = await prisma.occasion.findUnique({
      where: { slug },
      include: {
        products: {
          include: {
            product: {
              include: {
                images: { where: { isPrimary: true }, take: 1 },
                category: { select: { id: true, name: true, slug: true } },
              },
            },
          },
        },
      },
    });

    if (!occasion) {
      return sendError(res, { message: 'Occasion not found.', statusCode: 404 });
    }

    return sendSuccess(res, {
      message: 'Occasion retrieved successfully.',
      data: occasion,
    });
  } catch (error) {
    next(error);
  }
};
