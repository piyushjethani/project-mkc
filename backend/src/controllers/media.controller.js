import { v2 as cloudinary } from 'cloudinary';
import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'muskancollection',
  api_key: process.env.CLOUDINARY_API_KEY || '597181925269528',
  api_secret: process.env.CLOUDINARY_API_SECRET || 'GxUjDLUKwlD9Fx0TOuejxU84P-M',
  secure: true,
});

/**
 * POST /api/admin/media/signature
 * Generates signed parameters for direct, secure client-side uploads to Cloudinary
 */
export const getUploadSignature = async (req, res, next) => {
  try {
    const timestamp = Math.round(new Date().getTime() / 1000);
    const folder = 'muskancollection';

    const paramsToSign = {
      timestamp,
      folder,
    };

    const signature = cloudinary.utils.api_sign_request(
      paramsToSign,
      process.env.CLOUDINARY_API_SECRET || 'GxUjDLUKwlD9Fx0TOuejxU84P-M'
    );

    return sendSuccess(res, {
      message: 'Upload signature generated successfully.',
      data: {
        signature,
        timestamp,
        folder,
        apiKey: process.env.CLOUDINARY_API_KEY || '597181925269528',
        cloudName: process.env.CLOUDINARY_CLOUD_NAME || 'muskancollection',
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/media
 * Lists uploaded media assets from the database with pagination
 */
export const getMediaList = async (req, res, next) => {
  try {
    const { page = 1, limit = 24, type } = req.query;
    const take = Math.min(parseInt(limit, 10) || 24, 100);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = {};
    if (type) where.type = type.toUpperCase();

    const [total, media] = await Promise.all([
      prisma.media.count({ where }),
      prisma.media.findMany({
        where,
        take,
        skip,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return sendSuccess(res, {
      message: 'Media assets retrieved successfully.',
      data: media,
      meta: {
        total,
        page: currentPage,
        limit: take,
        totalPages: Math.ceil(total / take) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/media
 * Records an uploaded media asset into the database
 */
export const saveMediaRecord = async (req, res, next) => {
  try {
    const { publicId, url, type = 'IMAGE', format, size, width, height, folder } = req.body;

    if (!publicId || !url) {
      return sendError(res, {
        message: 'publicId and url are required to save media.',
        statusCode: 400,
      });
    }

    const media = await prisma.media.upsert({
      where: { publicId },
      update: {
        url,
        type: type === 'VIDEO' ? 'VIDEO' : 'IMAGE',
        format,
        size: size ? parseInt(size, 10) : null,
        width: width ? parseInt(width, 10) : null,
        height: height ? parseInt(height, 10) : null,
        folder: folder || 'muskancollection',
      },
      create: {
        publicId,
        url,
        type: type === 'VIDEO' ? 'VIDEO' : 'IMAGE',
        format,
        size: size ? parseInt(size, 10) : null,
        width: width ? parseInt(width, 10) : null,
        height: height ? parseInt(height, 10) : null,
        folder: folder || 'muskancollection',
      },
    });

    return sendSuccess(res, {
      message: 'Media asset saved successfully.',
      statusCode: 201,
      data: media,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/media/:id
 * Removes a media record from the database and deletes from Cloudinary
 */
export const deleteMediaRecord = async (req, res, next) => {
  try {
    const { id } = req.params;

    const media = await prisma.media.findUnique({
      where: { id },
    });

    if (!media) {
      return sendError(res, { message: 'Media record not found.', statusCode: 404 });
    }

    // Try deleting from Cloudinary
    try {
      if (media.publicId) {
        await cloudinary.uploader.destroy(media.publicId, {
          resource_type: media.type === 'VIDEO' ? 'video' : 'image',
        });
      }
    } catch (cldErr) {
      console.warn('[Cloudinary Warning] Cloud asset deletion failed:', cldErr.message);
    }

    await prisma.media.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Media record deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};
