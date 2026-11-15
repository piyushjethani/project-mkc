import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/products
 * Public: Filterable product listing with facet/query support
 */
export const getProducts = async (req, res, next) => {
  try {
    const {
      category,
      subcategory,
      minPrice,
      maxPrice,
      color,
      size,
      occasion,
      festival,
      isNew,
      isTrending,
      isFeatured,
      inStock,
      discount,
      sort = 'newest',
      search,
      page = 1,
      limit = 12,
    } = req.query;

    const take = Math.min(parseInt(limit, 10) || 12, 60);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = {
      status: 'PUBLISHED',
      deletedAt: null,
    };

    // Category & Subcategory filter
    if (category) {
      where.category = { slug: category };
    }
    if (subcategory) {
      where.subcategory = { slug: subcategory };
    }

    // Price range filter
    if (minPrice || maxPrice) {
      where.basePrice = {};
      if (minPrice) where.basePrice.gte = parseFloat(minPrice);
      if (maxPrice) where.basePrice.lte = parseFloat(maxPrice);
    }

    // Color filter (via variants or images)
    if (color) {
      where.variants = {
        some: {
          color: {
            OR: [
              { name: { equals: color } },
              { hex: { equals: color } },
            ],
          },
        },
      };
    }

    // Size filter
    if (size) {
      where.variants = {
        ...(where.variants || {}),
        some: {
          ...(where.variants?.some || {}),
          size: { name: { equals: size } },
        },
      };
    }

    // Stock availability filter
    if (inStock === 'true') {
      where.variants = {
        ...(where.variants || {}),
        some: {
          ...(where.variants?.some || {}),
          stock: { gt: 0 },
        },
      };
    }

    // Occasion filter
    if (occasion) {
      where.occasions = {
        some: {
          occasion: { slug: occasion },
        },
      };
    }

    // Festival filter
    if (festival) {
      where.festivals = {
        some: {
          festival: { slug: festival },
        },
      };
    }

    // Boolean flags
    if (isNew === 'true') {
      where.isNewArrival = true;
    }
    if (isTrending === 'true') {
      where.isTrending = true;
    }
    if (isFeatured === 'true') {
      where.isFeatured = true;
    }
    if (discount === 'true') {
      where.discountType = { not: 'NONE' };
    }

    // Search query across name, sku, fabric, description
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q } },
        { sku: { contains: q } },
        { shortDescription: { contains: q } },
        { fabric: { contains: q } },
        { embroidery: { contains: q } },
      ];
    }

    // Sorting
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
        page: currentPage,
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/products/facets
 * Public: Returns filter facets (category counts, price range, colors, sizes, occasions)
 */
export const getProductFacets = async (req, res, next) => {
  try {
    const { category } = req.query;

    const baseWhere = {
      status: 'PUBLISHED',
      deletedAt: null,
    };

    if (category) {
      baseWhere.category = { slug: category };
    }

    const [categories, colors, sizes, occasions, priceAgg] = await Promise.all([
      prisma.category.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          slug: true,
          _count: {
            select: {
              products: { where: { status: 'PUBLISHED', deletedAt: null } },
            },
          },
        },
      }),
      prisma.color.findMany({
        select: {
          id: true,
          name: true,
          hex: true,
          _count: {
            select: {
              variants: {
                where: { product: baseWhere },
              },
            },
          },
        },
      }),
      prisma.size.findMany({
        orderBy: { displayOrder: 'asc' },
        select: {
          id: true,
          name: true,
          _count: {
            select: {
              variants: {
                where: { product: baseWhere },
              },
            },
          },
        },
      }),
      prisma.occasion.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          slug: true,
          _count: {
            select: {
              products: { where: { product: baseWhere } },
            },
          },
        },
      }),
      prisma.product.aggregate({
        where: baseWhere,
        _min: { basePrice: true },
        _max: { basePrice: true },
      }),
    ]);

    return sendSuccess(res, {
      message: 'Product facets retrieved successfully.',
      data: {
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          count: c._count.products,
        })),
        colors: colors
          .filter((col) => col._count.variants > 0)
          .map((col) => ({
            id: col.id,
            name: col.name,
            hex: col.hex,
            count: col._count.variants,
          })),
        sizes: sizes.map((s) => ({
          id: s.id,
          name: s.name,
          count: s._count.variants,
        })),
        occasions: occasions.map((o) => ({
          id: o.id,
          name: o.name,
          slug: o.slug,
          count: o._count.products,
        })),
        priceRange: {
          min: Number(priceAgg._min.basePrice) || 5000,
          max: Number(priceAgg._max.basePrice) || 200000,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/products/search-suggestions?q=
 * Public: Fast debounced search suggestions
 */
export const getSearchSuggestions = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) {
      return sendSuccess(res, { data: { products: [], categories: [] } });
    }

    const query = q.trim();

    const [products, categories] = await Promise.all([
      prisma.product.findMany({
        where: {
          status: 'PUBLISHED',
          deletedAt: null,
          OR: [
            { name: { contains: query } },
            { fabric: { contains: query } },
          ],
        },
        take: 6,
        select: {
          id: true,
          name: true,
          slug: true,
          basePrice: true,
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { url: true },
          },
          category: { select: { name: true, slug: true } },
        },
      }),
      prisma.category.findMany({
        where: {
          isActive: true,
          name: { contains: query },
        },
        take: 3,
        select: { id: true, name: true, slug: true },
      }),
    ]);

    return sendSuccess(res, {
      message: 'Search suggestions retrieved.',
      data: { products, categories },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/products/:slug
 * Public: Product Detail Page with variants, stock, colors, sizes, and related products
 */
export const getProductBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;

    const product = await prisma.product.findUnique({
      where: { slug },
      include: {
        category: true,
        subcategory: true,
        images: {
          orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
          include: { color: true },
        },
        videos: {
          orderBy: { displayOrder: 'asc' },
        },
        variants: {
          include: {
            color: true,
            size: true,
          },
        },
        festivals: {
          include: { festival: true },
        },
        occasions: {
          include: { occasion: true },
        },
      },
    });

    if (!product || product.deletedAt || product.status !== 'PUBLISHED') {
      return sendError(res, { message: 'Product not found.', statusCode: 404 });
    }

    // Increment view count asynchronously
    prisma.product.update({
      where: { id: product.id },
      data: { viewCount: { increment: 1 } },
    }).catch((err) => console.error('Failed to increment viewCount:', err));

    // Fetch related products (same category or occasion, excluding this product)
    const relatedProducts = await prisma.product.findMany({
      where: {
        status: 'PUBLISHED',
        deletedAt: null,
        categoryId: product.categoryId,
        id: { not: product.id },
      },
      take: 4,
      include: {
        images: {
          orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
          take: 2,
        },
        category: { select: { name: true, slug: true } },
      },
    });

    // Extract unique available colors and sizes
    const colorsMap = new Map();
    const sizesMap = new Map();

    product.variants.forEach((v) => {
      if (v.color && !colorsMap.has(v.color.id)) {
        colorsMap.set(v.color.id, v.color);
      }
      if (v.size && !sizesMap.has(v.size.id)) {
        sizesMap.set(v.size.id, v.size);
      }
    });

    return sendSuccess(res, {
      message: 'Product retrieved successfully.',
      data: {
        ...product,
        availableColors: Array.from(colorsMap.values()),
        availableSizes: Array.from(sizesMap.values()).sort(
          (a, b) => a.displayOrder - b.displayOrder
        ),
        relatedProducts,
      },
    });
  } catch (error) {
    next(error);
  }
};
