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

/**
 * POST /api/admin/categories
 */
export const createCategory = async (req, res, next) => {
  try {
    const category = await prisma.category.create({
      data: req.body,
    });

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

    const category = await prisma.category.update({
      where: { id },
      data: req.body,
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
    const subcategory = await prisma.subcategory.create({
      data: req.body,
    });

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

    const subcategory = await prisma.subcategory.update({
      where: { id },
      data: req.body,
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
