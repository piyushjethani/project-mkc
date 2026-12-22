import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/categories
 * Public: Get all active categories with subcategories
 */
export const getCategories = async (req, res, next) => {
  try {
    const isAdmin = Boolean(req.query.all);

    const categories = await prisma.category.findMany({
      where: isAdmin ? {} : { isActive: true },
      orderBy: { displayOrder: 'asc' },
      include: {
        subcategories: {
          where: isAdmin ? {} : { isActive: true },
          orderBy: { displayOrder: 'asc' },
        },
        _count: {
          select: {
            products: {
              where: {
                status: 'PUBLISHED',
                deletedAt: null,
              },
            },
          },
        },
      },
    });

    return sendSuccess(res, {
      message: 'Categories retrieved successfully.',
      data: categories,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/categories/:slug
 * Public: Get a category by its slug
 */
export const getCategoryBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;

    const category = await prisma.category.findUnique({
      where: { slug },
      include: {
        subcategories: {
          where: { isActive: true },
          orderBy: { displayOrder: 'asc' },
        },
        _count: {
          select: {
            products: {
              where: { status: 'PUBLISHED', deletedAt: null },
            },
          },
        },
      },
    });

    if (!category) {
      return sendError(res, { message: 'Category not found.', statusCode: 404 });
    }

    return sendSuccess(res, {
      message: 'Category retrieved successfully.',
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/subcategories
 * Public: Get subcategories with optional ?categoryId= filter
 */
export const getSubcategories = async (req, res, next) => {
  try {
    const { categoryId, all } = req.query;

    const where = {};
    if (!all) where.isActive = true;
    if (categoryId) where.categoryId = categoryId;

    const subcategories = await prisma.subcategory.findMany({
      where,
      orderBy: { displayOrder: 'asc' },
      include: {
        category: {
          select: { id: true, name: true, slug: true },
        },
        _count: {
          select: {
            products: {
              where: { status: 'PUBLISHED', deletedAt: null },
            },
          },
        },
      },
    });

    return sendSuccess(res, {
      message: 'Subcategories retrieved successfully.',
      data: subcategories,
    });
  } catch (error) {
    next(error);
  }
};

// ================= ADMIN CONTROLLERS =================

function toSlug(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/(^-|-$)+/g, '');
}

function unwrapImageUrl(rawUrl) {
  if (rawUrl === undefined || rawUrl === null) return rawUrl;
  const trimmed = String(rawUrl).trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const imgUrlParam = parsed.searchParams.get('imgurl') || parsed.searchParams.get('url');
    if (imgUrlParam && /^https?:\/\//i.test(imgUrlParam)) {
      return imgUrlParam.trim();
    }
  } catch {
    // Keep non-URL strings (e.g. /uploads/...) as-is
  }
  return trimmed;
}

function buildCatalogWriteData(body = {}, { requireSlugFromName = false } = {}) {
  const { imageUrl, image, slug, name, ...rest } = body;
  const rawImage = image !== undefined ? image : imageUrl;
  const resolvedImage = rawImage !== undefined ? unwrapImageUrl(rawImage) : undefined;
  const resolvedSlug = slug ? toSlug(slug) : requireSlugFromName && name ? toSlug(name) : undefined;

  return {
    ...rest,
    ...(name !== undefined ? { name } : {}),
    ...(resolvedSlug !== undefined ? { slug: resolvedSlug } : {}),
    ...(resolvedImage !== undefined ? { image: resolvedImage } : {}),
  };
}

/**
 * POST /api/admin/categories
 */
export const createCategory = async (req, res, next) => {
  try {
    const data = buildCatalogWriteData(req.body, { requireSlugFromName: true });
    if (!data.slug || data.slug.length < 2) {
      return sendError(res, {
        message: 'A valid category slug (at least 2 characters) is required.',
        statusCode: 422,
      });
    }

    const existing = await prisma.category.findUnique({ where: { slug: data.slug } });
    if (existing) {
      return sendError(res, {
        message: `A category with slug "${data.slug}" already exists.`,
        statusCode: 409,
      });
    }

    const category = await prisma.category.create({ data });

    return sendSuccess(res, {
      message: 'Category created successfully.',
      data: category,
      statusCode: 201,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/categories/:id
 */
export const updateCategory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const data = buildCatalogWriteData(req.body);

    if (data.slug) {
      const conflict = await prisma.category.findFirst({
        where: { slug: data.slug, NOT: { id } },
      });
      if (conflict) {
        return sendError(res, {
          message: `A category with slug "${data.slug}" already exists.`,
          statusCode: 409,
        });
      }
    }

    const category = await prisma.category.update({
      where: { id },
      data,
    });

    return sendSuccess(res, {
      message: 'Category updated successfully.',
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/categories/:id
 */
export const deleteCategory = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if category has active products
    const productCount = await prisma.product.count({
      where: { categoryId: id, deletedAt: null },
    });

    if (productCount > 0) {
      return sendError(res, {
        message: `Cannot delete category with ${productCount} active products. Please reassign or delete them first.`,
        statusCode: 400,
      });
    }

    await prisma.category.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Category deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/subcategories
 */
export const createSubcategory = async (req, res, next) => {
  try {
    const data = buildCatalogWriteData(req.body, { requireSlugFromName: true });
    if (!data.slug || data.slug.length < 2) {
      return sendError(res, {
        message: 'A valid subcategory slug (at least 2 characters) is required.',
        statusCode: 422,
      });
    }

    const parent = await prisma.category.findUnique({ where: { id: data.categoryId } });
    if (!parent) {
      return sendError(res, { message: 'Parent category not found.', statusCode: 404 });
    }

    const existing = await prisma.subcategory.findUnique({ where: { slug: data.slug } });
    if (existing) {
      return sendError(res, {
        message: `A subcategory with slug "${data.slug}" already exists.`,
        statusCode: 409,
      });
    }

    const subcategory = await prisma.subcategory.create({ data });

    return sendSuccess(res, {
      message: 'Subcategory created successfully.',
      data: subcategory,
      statusCode: 201,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/subcategories/:id
 */
export const updateSubcategory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const data = buildCatalogWriteData(req.body);

    if (data.slug) {
      const conflict = await prisma.subcategory.findFirst({
        where: { slug: data.slug, NOT: { id } },
      });
      if (conflict) {
        return sendError(res, {
          message: `A subcategory with slug "${data.slug}" already exists.`,
          statusCode: 409,
        });
      }
    }

    const subcategory = await prisma.subcategory.update({
      where: { id },
      data,
    });

    return sendSuccess(res, {
      message: 'Subcategory updated successfully.',
      data: subcategory,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/subcategories/:id
 */
export const deleteSubcategory = async (req, res, next) => {
  try {
    const { id } = req.params;

    await prisma.subcategory.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Subcategory deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};
