import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/celebrity-looks
 * Public: Retrieve active celebrity looks for "In MC" homepage carousel
 */
export const getCelebrityLooks = async (req, res, next) => {
  try {
    const looks = await prisma.celebrityLook.findMany({
      where: {
        isActive: true,
      },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
    });

    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');

    return sendSuccess(res, {
      message: 'Celebrity looks retrieved successfully.',
      data: looks,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN CONTROLLERS: CELEBRITY LOOKS MANAGEMENT
// =========================================================================

/**
 * GET /api/admin/celebrity-looks
 * Admin: List all celebrity looks (active and inactive)
 */
export const getAdminCelebrityLooks = async (req, res, next) => {
  try {
    const looks = await prisma.celebrityLook.findMany({
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
    });

    return sendSuccess(res, {
      message: 'Admin celebrity looks retrieved successfully.',
      data: looks,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/celebrity-looks
 * Admin: Create a new celebrity look
 */
export const createAdminCelebrityLook = async (req, res, next) => {
  try {
    const {
      celebrity,
      caption,
      tag,
      imageUrl,
      publicId,
      displayOrder = 0,
      isActive = true,
    } = req.body;

    if (!celebrity || !imageUrl) {
      return sendError(res, {
        message: 'Celebrity name and image URL are required.',
        statusCode: 400,
      });
    }

    const look = await prisma.celebrityLook.create({
      data: {
        celebrity: celebrity.trim(),
        caption: caption?.trim() || null,
        tag: tag?.trim() || null,
        imageUrl: imageUrl.trim(),
        publicId: publicId || null,
        displayOrder: Number(displayOrder) || 0,
        isActive: Boolean(isActive),
      },
    });

    return sendSuccess(res, {
      message: 'Celebrity look created successfully.',
      statusCode: 201,
      data: look,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/celebrity-looks/:id
 * Admin: Update an existing celebrity look
 */
export const updateAdminCelebrityLook = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      celebrity,
      caption,
      tag,
      imageUrl,
      publicId,
      displayOrder,
      isActive,
    } = req.body;

    const existing = await prisma.celebrityLook.findUnique({
      where: { id },
    });

    if (!existing) {
      return sendError(res, {
        message: 'Celebrity look not found.',
        statusCode: 404,
      });
    }

    const data = {};
    if (celebrity !== undefined) data.celebrity = celebrity.trim();
    if (caption !== undefined) data.caption = caption?.trim() || null;
    if (tag !== undefined) data.tag = tag?.trim() || null;
    if (imageUrl !== undefined) data.imageUrl = imageUrl.trim();
    if (publicId !== undefined) data.publicId = publicId || null;
    if (displayOrder !== undefined) data.displayOrder = Number(displayOrder);
    if (isActive !== undefined) data.isActive = Boolean(isActive);

    const updated = await prisma.celebrityLook.update({
      where: { id },
      data,
    });

    return sendSuccess(res, {
      message: 'Celebrity look updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/celebrity-looks/:id
 * Admin: Delete a celebrity look
 */
export const deleteAdminCelebrityLook = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await prisma.celebrityLook.findUnique({
      where: { id },
    });

    if (!existing) {
      return sendError(res, {
        message: 'Celebrity look not found.',
        statusCode: 404,
      });
    }

    await prisma.celebrityLook.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Celebrity look deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
