import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

// ================= COLOR CONTROLLERS =================

/**
 * GET /api/colors
 */
export const getColors = async (req, res, next) => {
  try {
    const colors = await prisma.color.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { variants: true },
        },
      },
    });

    return sendSuccess(res, {
      message: 'Colors retrieved successfully.',
      data: colors,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/colors
 */
export const createColor = async (req, res, next) => {
  try {
    const cleanName = String(req.body.name || '').trim();
    const existing = await prisma.color.findFirst({
      where: { name: cleanName },
    });
    if (existing) {
      return sendSuccess(res, {
        message: 'Color already exists and was selected.',
        data: existing,
        statusCode: 200,
      });
    }

    const color = await prisma.color.create({
      data: {
        name: cleanName,
        hex: String(req.body.hex || '#000000').toUpperCase(),
      },
    });

    return sendSuccess(res, {
      message: 'Color created successfully.',
      data: color,
      statusCode: 201,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/colors/:id
 */
export const updateColor = async (req, res, next) => {
  try {
    const { id } = req.params;

    const color = await prisma.color.update({
      where: { id },
      data: req.body,
    });

    return sendSuccess(res, {
      message: 'Color updated successfully.',
      data: color,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/colors/:id
 */
export const deleteColor = async (req, res, next) => {
  try {
    const { id } = req.params;

    const variantCount = await prisma.productVariant.count({
      where: { colorId: id },
    });

    if (variantCount > 0) {
      return sendError(res, {
        message: `Cannot delete color assigned to ${variantCount} product variants.`,
        statusCode: 400,
      });
    }

    await prisma.color.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Color deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

// ================= SIZE CONTROLLERS =================

/**
 * GET /api/sizes
 */
export const getSizes = async (req, res, next) => {
  try {
    const sizes = await prisma.size.findMany({
      orderBy: { displayOrder: 'asc' },
      include: {
        _count: {
          select: { variants: true },
        },
      },
    });

    return sendSuccess(res, {
      message: 'Sizes retrieved successfully.',
      data: sizes,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/sizes
 */
export const createSize = async (req, res, next) => {
  try {
    const cleanName = String(req.body.name || '').trim();
    const existing = await prisma.size.findFirst({
      where: { name: cleanName },
    });
    if (existing) {
      return sendSuccess(res, {
        message: 'Size already exists and was selected.',
        data: existing,
        statusCode: 200,
      });
    }

    let displayOrder = req.body.displayOrder;
    if (displayOrder === undefined || displayOrder === null) {
      const agg = await prisma.size.aggregate({ _max: { displayOrder: true } });
      displayOrder = Number(agg._max?.displayOrder ?? -1) + 1;
    }

    const size = await prisma.size.create({
      data: {
        name: cleanName,
        displayOrder,
      },
    });

    return sendSuccess(res, {
      message: 'Size created successfully.',
      data: size,
      statusCode: 201,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/sizes/:id
 */
export const updateSize = async (req, res, next) => {
  try {
    const { id } = req.params;

    const size = await prisma.size.update({
      where: { id },
      data: req.body,
    });

    return sendSuccess(res, {
      message: 'Size updated successfully.',
      data: size,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/sizes/:id
 */
export const deleteSize = async (req, res, next) => {
  try {
    const { id } = req.params;

    const variantCount = await prisma.productVariant.count({
      where: { sizeId: id },
    });

    if (variantCount > 0) {
      return sendError(res, {
        message: `Cannot delete size assigned to ${variantCount} product variants.`,
        statusCode: 400,
      });
    }

    await prisma.size.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Size deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};
