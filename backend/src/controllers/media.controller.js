import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'muskancollection',
  api_key: process.env.CLOUDINARY_API_KEY || '597181925269528',
  api_secret: process.env.CLOUDINARY_API_SECRET || 'GxUjDLUKwlD9Fx0TOuejxU84P-M',
  secure: true,
});

// Multer memory storage for direct upload endpoint
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max
});

/**
 * POST /api/admin/media/upload
 * Direct multipart upload handler: Uploads to Cloudinary (or local storage fallback)
 */
export const uploadMediaDirect = async (req, res, next) => {
  try {
    if (!req.file) {
      return sendError(res, { message: 'No file provided for upload.', statusCode: 400 });
    }

    const file = req.file;
    const isVideo = file.mimetype.startsWith('video/');
    const resourceType = isVideo ? 'video' : 'image';

    // 1. Try uploading to Cloudinary via server-side stream
    try {
      const uploadPromise = new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: 'muskancollection',
            resource_type: resourceType,
          },
          (err, result) => {
            if (err) return reject(err);
            resolve(result);
          }
        );
        stream.end(file.buffer);
      });

      const cldResult = await uploadPromise;

      // Save media record in DB
      const media = await prisma.media.create({
        data: {
          publicId: cldResult.public_id,
          url: cldResult.secure_url || cldResult.url,
          type: isVideo ? 'VIDEO' : 'IMAGE',
          format: cldResult.format,
          size: cldResult.bytes,
          width: cldResult.width,
          height: cldResult.height,
          folder: cldResult.folder || 'muskancollection',
        },
      });

      return sendSuccess(res, {
        message: 'File uploaded to Cloudinary successfully.',
        statusCode: 201,
        data: {
          url: cldResult.secure_url || cldResult.url,
          publicId: cldResult.public_id,
          width: cldResult.width,
          height: cldResult.height,
          id: media.id,
          provider: 'cloudinary',
        },
      });
    } catch (cldError) {
      console.warn('[Cloudinary Warning] Cloudinary stream upload failed:', cldError.message);

      // 2. Safe local fallback so admin upload is 100% resilient
      const frontendUploadsDir = path.resolve(__dirname, '../../../frontend/public/uploads');
      if (!fs.existsSync(frontendUploadsDir)) {
        fs.mkdirSync(frontendUploadsDir, { recursive: true });
      }

      const ext = path.extname(file.originalname) || (isVideo ? '.mp4' : '.jpg');
      const filename = `mc_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`;
      const filePath = path.join(frontendUploadsDir, filename);

      fs.writeFileSync(filePath, file.buffer);
      const fileUrl = `/uploads/${filename}`;

      const media = await prisma.media.create({
        data: {
          publicId: `local_${filename}`,
          url: fileUrl,
          type: isVideo ? 'VIDEO' : 'IMAGE',
          format: ext.replace('.', ''),
          size: file.size,
          folder: 'local_fallback',
        },
      });

      return sendSuccess(res, {
        message: 'Media asset uploaded to local fallback storage.',
        statusCode: 201,
        data: {
          url: fileUrl,
          publicId: `local_${filename}`,
          id: media.id,
          provider: 'local',
          warning: `Cloudinary rejected upload: ${cldError.message}. File saved locally. Check CLOUDINARY_CLOUD_NAME in .env.`,
        },
      });
    }
  } catch (error) {
    next(error);
  }
};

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
