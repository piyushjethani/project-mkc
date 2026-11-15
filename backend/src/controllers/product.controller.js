import prisma from '../config/prisma.js';
import { sendSuccess } from '../utils/response.js';

/**
 * GET /api/products
 * Public: Filterable product listing
 */
export const getProducts = async (req, res, next) => {
  try {
    const {
      category,
      subcategory,
      isNew,
      isTrending,
      isFeatured,
      limit = 12,
      page = 1,
      sort = 'newest',
    } = req.query;

    const take = Math.min(parseInt(limit, 10) || 12, 50);
    const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * take;

    const where = {
      status: 'PUBLISHED',
      deletedAt: null,
    };

    if (category) {
      where.category = { slug: category };
    }
    if (subcategory) {
      where.subcategory = { slug: subcategory };
    }
    if (isNew === 'true') {
      where.isNewArrival = true;
    }
    if (isTrending === 'true') {
      where.isTrending = true;
    }
    if (isFeatured === 'true') {
      where.isFeatured = true;
    }

    let orderBy = { createdAt: 'desc' };
    if (sort === 'oldest') orderBy = { createdAt: 'asc' };
    if (sort === 'price_asc') orderBy = { basePrice: 'asc' };
    if (sort === 'price_desc') orderBy = { basePrice: 'desc' };
    if (sort === 'popular') orderBy = { soldCount: 'desc' };

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        take,
        skip,
        orderBy,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          subcategory: { select: { id: true, name: true, slug: true } },
          images: {
            orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
          },
          variants: {
            include: {
              color: true,
              size: true,
            },
          },
        },
      }),
      prisma.product.count({ where }),
    ]);

    return sendSuccess(res, {
      message: 'Products retrieved successfully.',
      data: products,
      meta: {
        total,
        page: parseInt(page, 10) || 1,
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    next(error);
  }
};
