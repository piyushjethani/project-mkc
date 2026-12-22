import multer from 'multer';
import path from 'path';
import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  isCloudinaryConfigured,
  getCloudinaryCredentials,
  validateMediaSignatureBytes,
  buildCloudinaryDeliveryUrls,
  uploadBufferToCloudinary,
  deleteFromCloudinary,
  pingCloudinary,
} from '../services/cloudinary.service.js';

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
  'image/avif',
  'image/gif',
]);
const ALLOWED_VIDEO_MIME = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
]);
const ALLOWED_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.avif', '.gif']);
const ALLOWED_VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.m4v']);

// Multer memory storage (images validated at <= 25 MB, videos validated at <= 100 MB)
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VIDEO_BYTES },
  fileFilter: (_req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    const validMime = ALLOWED_IMAGE_MIME.has(mime) || ALLOWED_VIDEO_MIME.has(mime);
    const validExt = ALLOWED_IMAGE_EXT.has(ext) || ALLOWED_VIDEO_EXT.has(ext);
    if (validMime || ((mime === '' || mime === 'application/octet-stream') && validExt)) {
      return cb(null, true);
    }
    return cb(
      new AppError(
        'Unsupported file format. Allowed images: JPG, JPEG, PNG, WebP. Allowed videos: MP4, MOV, WebM.',
        400
      )
    );
  },
});

export async function deleteCloudinaryAsset(publicId, resourceType = 'image') {
  try {
    const res = await deleteFromCloudinary(publicId, resourceType);
    return Boolean(res?.deleted);
  } catch (cldErr) {
    console.warn('[Cloudinary Warning] Cloud asset deletion failed:', cldErr.message);
    return false;
  }
}

function validateUploadedFileOrError(file) {
  if (!file) {
    return { ok: false, status: 400, message: 'No file provided for upload.' };
  }
  if (!file.buffer || file.buffer.length === 0 || file.size === 0) {
    return { ok: false, status: 400, message: 'Uploaded file is empty.' };
  }

  const extLower = path.extname(String(file.originalname || '')).toLowerCase();
  const sig = validateMediaSignatureBytes(file.buffer, file.mimetype, extLower);
  if (!sig.valid) {
    return { ok: false, status: 400, message: sig.reason };
  }

  const isVideo = sig.resourceType === 'video';
  if (!isVideo && file.size > MAX_IMAGE_BYTES) {
    return { ok: false, status: 400, message: 'Image file size must not exceed 25 MB.' };
  }
  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    return { ok: false, status: 400, message: 'Video file size must not exceed 100 MB.' };
  }

  return { ok: true, isVideo, resourceType: sig.resourceType, extLower };
}

function enrichMediaItem(item) {
  const type = item.type === 'VIDEO' ? 'video' : 'image';
  const delivery = buildCloudinaryDeliveryUrls(item.url, item.publicId, type);
  return {
    ...item,
    optimizedUrl: delivery.optimizedUrl,
    thumbnailUrl: delivery.thumbnailUrl,
  };
}

/**
 * Inspect database references so assets in use are protected from accidental deletion
 */
export async function findMediaReferences(media) {
  const urls = Array.from(new Set([media?.url].filter(Boolean)));
  const publicIds = Array.from(new Set([media?.publicId].filter(Boolean)));

  const matchUrlOrPid = (urlField, pidField) => {
    const clauses = [];
    if (urls.length > 0 && urlField) clauses.push({ [urlField]: { in: urls } });
    if (publicIds.length > 0 && pidField) clauses.push({ [pidField]: { in: publicIds } });
    return clauses.length > 0 ? { OR: clauses } : { id: '__never__' };
  };

  const [
    productImages,
    productVideos,
    banners,
    videos,
    upcomingVideos,
    celebrityLooks,
    categories,
    subcategories,
    festivals,
    occasions,
    blogs,
    blogMedia,
    aboutMedia,
  ] = await Promise.all([
    prisma.productImage.count({ where: matchUrlOrPid('url', 'publicId') }),
    prisma.productVideo.count({ where: matchUrlOrPid('url', 'publicId') }),
    prisma.banner.count({
      where: {
        OR: [
          { imageUrl: { in: urls } },
          { mobileImageUrl: { in: urls } },
          { videoUrl: { in: urls } },
        ],
      },
    }),
    prisma.video.count({
      where: { OR: [{ videoUrl: { in: urls } }, { thumbnailUrl: { in: urls } }] },
    }),
    prisma.upcomingVideo.count({
      where: { OR: [{ videoUrl: { in: urls } }, { thumbnailUrl: { in: urls } }] },
    }),
    prisma.celebrityLook.count({ where: matchUrlOrPid('imageUrl', 'publicId') }),
    prisma.category.count({ where: { image: { in: urls } } }),
    prisma.subcategory.count({ where: { image: { in: urls } } }),
    prisma.festival.count({ where: { banner: { in: urls } } }),
    prisma.occasion.count({ where: { image: { in: urls } } }),
    prisma.blog.count({
      where: {
        OR: [
          { heroBannerUrl: { in: urls } },
          { heroBannerPublicId: { in: publicIds } },
          { featuredMediaUrl: { in: urls } },
          { featuredMediaPublicId: { in: publicIds } },
        ],
      },
    }),
    prisma.blogMedia.count({
      where: {
        OR: [
          { cloudinaryUrl: { in: urls } },
          { cloudinaryPublicId: { in: publicIds } },
          { thumbnailUrl: { in: urls } },
        ],
      },
    }),
    prisma.aboutSectionMedia.count({
      where: {
        OR: [
          { mediaUrl: { in: urls } },
          { cloudinaryPublicId: { in: publicIds } },
          { thumbnailUrl: { in: urls } },
        ],
      },
    }),
  ]);

  const breakdown = {
    productImages,
    productVideos,
    banners,
    videos,
    upcomingVideos,
    celebrityLooks,
    categories,
    subcategories,
    festivals,
    occasions,
    blogs,
    blogMedia,
    aboutMedia,
  };

  const totalReferences = Object.values(breakdown).reduce((sum, n) => sum + n, 0);
  const usedIn = Object.entries(breakdown)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => `${key} (${count})`);

  return { totalReferences, breakdown, usedIn };
}

/**
 * GET /api/admin/media/status
 * Reports Cloudinary configuration/connectivity status safely (without exposing secrets)
 */
export const getCloudinaryStatus = async (_req, res, next) => {
  try {
    const status = await pingCloudinary();
    return sendSuccess(res, {
      message: status.message,
      data: status,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/media/upload
 * Server-side Cloudinary upload handler with strict MIME + magic-byte validation & DB persistence
 */
export const uploadMediaDirect = async (req, res, next) => {
  try {
    const validation = validateUploadedFileOrError(req.file);
    if (!validation.ok) {
      return sendError(res, { message: validation.message, statusCode: validation.status });
    }

    if (!isCloudinaryConfigured()) {
      return sendError(res, {
        message:
          'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env.',
        statusCode: 503,
      });
    }

    const file = req.file;
    const rawFolder = String(req.body?.folder || 'muskancollection').trim();
    const targetFolder = /^[a-zA-Z0-9/_-]+$/.test(rawFolder) ? rawFolder : 'muskancollection';

    let uploaded;
    try {
      uploaded = await uploadBufferToCloudinary(file.buffer, {
        folder: targetFolder,
        resourceType: validation.resourceType,
        originalname: file.originalname,
      });
    } catch (cldErr) {
      const detail = cldErr?.error?.message || cldErr?.message || 'Cloudinary upload rejected.';
      const httpCode = cldErr?.http_code || cldErr?.error?.http_code || 502;
      const { cloudName } = getCloudinaryCredentials();
      console.error('[Cloudinary Upload Error]', {
        cloudName,
        httpCode,
        detail,
        error: cldErr,
      });
      const mismatchHint = detail.toLowerCase().includes('cloud_name mismatch')
        ? ` Note: "${cloudName}" appears to be an API Key Name rather than your actual Cloudinary Cloud Name shown in Dashboard -> Product Environments / API Keys.`
        : '';
      return sendError(res, {
        message: `Cloudinary upload failed: ${detail}.${mismatchHint} Check CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env.`,
        statusCode: 502,
      });
    }

    const media = await prisma.media.upsert({
      where: { publicId: uploaded.publicId },
      update: {
        url: uploaded.url,
        type: validation.isVideo ? 'VIDEO' : 'IMAGE',
        format: uploaded.format,
        size: uploaded.bytes,
        width: uploaded.width,
        height: uploaded.height,
        folder: uploaded.folder,
      },
      create: {
        publicId: uploaded.publicId,
        url: uploaded.url,
        type: validation.isVideo ? 'VIDEO' : 'IMAGE',
        format: uploaded.format,
        size: uploaded.bytes,
        width: uploaded.width,
        height: uploaded.height,
        folder: uploaded.folder,
      },
    });

    return sendSuccess(res, {
      message: `File uploaded to Cloudinary successfully.`,
      statusCode: 201,
      data: {
        id: media.id,
        url: uploaded.url,
        secure_url: uploaded.url,
        optimizedUrl: uploaded.optimizedUrl,
        thumbnailUrl: uploaded.thumbnailUrl,
        publicId: uploaded.publicId,
        public_id: uploaded.publicId,
        format: uploaded.format,
        width: uploaded.width,
        height: uploaded.height,
        size: uploaded.bytes,
        duration: uploaded.duration,
        folder: uploaded.folder,
        type: media.type,
        provider: 'cloudinary',
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/media/signature
 * Server-managed Cloudinary configuration check (keeps credentials strictly server-side)
 */
export const getUploadSignature = async (req, res, next) => {
  try {
    const rawFolder = String(req.body?.folder || 'muskancollection').trim();
    const folder = /^[a-zA-Z0-9/_-]+$/.test(rawFolder) ? rawFolder : 'muskancollection';
    const { cloudName } = getCloudinaryCredentials();

    return sendSuccess(res, {
      message: 'Cloudinary server-managed upload endpoint active.',
      data: {
        directUploadEnabled: false,
        provider: 'cloudinary',
        configured: isCloudinaryConfigured(),
        cloudName,
        folder,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/media
 * Lists uploaded Cloudinary media assets from DB with search, type filter & pagination
 */
export const getMediaList = async (req, res, next) => {
  try {
    const { page = 1, limit = 24, type, search = '' } = req.query;
    const take = Math.min(parseInt(limit, 10) || 24, 100);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = {};
    if (type && ['IMAGE', 'VIDEO'].includes(String(type).toUpperCase())) {
      where.type = String(type).toUpperCase();
    }
    const q = String(search || '').trim();
    if (q) {
      where.OR = [
        { publicId: { contains: q } },
        { url: { contains: q } },
        { format: { contains: q } },
        { folder: { contains: q } },
      ];
    }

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
      data: media.map(enrichMediaItem),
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
 * GET /api/admin/media/:id/usage
 * Returns where a media asset is referenced across products, banners, videos, blogs & categories
 */
export const getMediaUsage = async (req, res, next) => {
  try {
    const media = await prisma.media.findUnique({ where: { id: req.params.id } });
    if (!media) {
      return sendError(res, { message: 'Media record not found.', statusCode: 404 });
    }
    const usage = await findMediaReferences(media);
    return sendSuccess(res, {
      message: 'Media reference usage retrieved.',
      data: usage,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/media
 * Records an uploaded media asset into the database (validating URL/publicId)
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

    const cleanUrl = String(url).trim();
    const cleanPublicId = String(publicId).trim();
    if (!/^https:\/\/res\.cloudinary\.com\/[a-zA-Z0-9/_.\-+]+\/[^?#\s]+$/i.test(cleanUrl)) {
      return sendError(res, {
        message: 'Only valid HTTPS Cloudinary URLs are accepted.',
        statusCode: 400,
      });
    }
    if (!/^[a-zA-Z0-9/_\-.]+$/.test(cleanPublicId)) {
      return sendError(res, {
        message: 'Invalid Cloudinary public ID.',
        statusCode: 400,
      });
    }

    const media = await prisma.media.upsert({
      where: { publicId: cleanPublicId },
      update: {
        url: cleanUrl,
        type: String(type).toUpperCase() === 'VIDEO' ? 'VIDEO' : 'IMAGE',
        format: format || null,
        size: size ? parseInt(size, 10) : null,
        width: width ? parseInt(width, 10) : null,
        height: height ? parseInt(height, 10) : null,
        folder: folder || 'muskancollection',
      },
      create: {
        publicId: cleanPublicId,
        url: cleanUrl,
        type: String(type).toUpperCase() === 'VIDEO' ? 'VIDEO' : 'IMAGE',
        format: format || null,
        size: size ? parseInt(size, 10) : null,
        width: width ? parseInt(width, 10) : null,
        height: height ? parseInt(height, 10) : null,
        folder: folder || 'muskancollection',
      },
    });

    return sendSuccess(res, {
      message: 'Media asset saved successfully.',
      statusCode: 201,
      data: enrichMediaItem(media),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/media/:id/replace
 * Replaces a media asset in Cloudinary and updates all database references atomically
 */
export const replaceMediaAsset = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.media.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'Media record not found.', statusCode: 404 });
    }

    const validation = validateUploadedFileOrError(req.file);
    if (!validation.ok) {
      return sendError(res, { message: validation.message, statusCode: validation.status });
    }

    if (!isCloudinaryConfigured()) {
      return sendError(res, {
        message: 'Cloudinary is not configured in backend/.env.',
        statusCode: 503,
      });
    }

    const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
      folder: existing.folder || 'muskancollection',
      resourceType: validation.resourceType,
      originalname: req.file.originalname,
    });

    const oldUrl = existing.url;
    const oldPublicId = existing.publicId;
    const oldType = existing.type === 'VIDEO' ? 'video' : 'image';

    const updatedMedia = await prisma.$transaction(async (tx) => {
      const m = await tx.media.update({
        where: { id },
        data: {
          publicId: uploaded.publicId,
          url: uploaded.url,
          type: validation.isVideo ? 'VIDEO' : 'IMAGE',
          format: uploaded.format,
          size: uploaded.bytes,
          width: uploaded.width,
          height: uploaded.height,
          folder: uploaded.folder,
        },
      });

      // Propagate replacement cleanly across all referencing tables so no broken URLs remain
      await Promise.all([
        tx.productImage.updateMany({
          where: { OR: [{ url: oldUrl }, { publicId: oldPublicId }] },
          data: { url: uploaded.url, publicId: uploaded.publicId },
        }),
        tx.productVideo.updateMany({
          where: { OR: [{ url: oldUrl }, { publicId: oldPublicId }] },
          data: {
            url: uploaded.url,
            publicId: uploaded.publicId,
            ...(uploaded.thumbnailUrl ? { thumbnail: uploaded.thumbnailUrl } : {}),
          },
        }),
        tx.banner.updateMany({ where: { imageUrl: oldUrl }, data: { imageUrl: uploaded.url } }),
        tx.banner.updateMany({ where: { mobileImageUrl: oldUrl }, data: { mobileImageUrl: uploaded.url } }),
        tx.banner.updateMany({ where: { videoUrl: oldUrl }, data: { videoUrl: uploaded.url } }),
        tx.video.updateMany({
          where: { videoUrl: oldUrl },
          data: {
            videoUrl: uploaded.url,
            ...(uploaded.thumbnailUrl ? { thumbnailUrl: uploaded.thumbnailUrl } : {}),
          },
        }),
        tx.video.updateMany({ where: { thumbnailUrl: oldUrl }, data: { thumbnailUrl: uploaded.url } }),
        tx.upcomingVideo.updateMany({ where: { videoUrl: oldUrl }, data: { videoUrl: uploaded.url } }),
        tx.upcomingVideo.updateMany({ where: { thumbnailUrl: oldUrl }, data: { thumbnailUrl: uploaded.url } }),
        tx.celebrityLook.updateMany({
          where: { OR: [{ imageUrl: oldUrl }, { publicId: oldPublicId }] },
          data: { imageUrl: uploaded.url, publicId: uploaded.publicId },
        }),
        tx.category.updateMany({ where: { image: oldUrl }, data: { image: uploaded.url } }),
        tx.subcategory.updateMany({ where: { image: oldUrl }, data: { image: uploaded.url } }),
        tx.festival.updateMany({ where: { banner: oldUrl }, data: { banner: uploaded.url } }),
        tx.occasion.updateMany({ where: { image: oldUrl }, data: { image: uploaded.url } }),
        tx.blog.updateMany({
          where: { OR: [{ heroBannerUrl: oldUrl }, { heroBannerPublicId: oldPublicId }] },
          data: { heroBannerUrl: uploaded.url, heroBannerPublicId: uploaded.publicId },
        }),
        tx.blog.updateMany({
          where: { OR: [{ featuredMediaUrl: oldUrl }, { featuredMediaPublicId: oldPublicId }] },
          data: { featuredMediaUrl: uploaded.url, featuredMediaPublicId: uploaded.publicId },
        }),
        tx.blogMedia.updateMany({
          where: { OR: [{ cloudinaryUrl: oldUrl }, { cloudinaryPublicId: oldPublicId }] },
          data: {
            cloudinaryUrl: uploaded.url,
            cloudinaryPublicId: uploaded.publicId,
            ...(uploaded.thumbnailUrl ? { thumbnailUrl: uploaded.thumbnailUrl } : {}),
          },
        }),
        tx.aboutSectionMedia.updateMany({
          where: { OR: [{ mediaUrl: oldUrl }, { cloudinaryPublicId: oldPublicId }] },
          data: {
            mediaUrl: uploaded.url,
            cloudinaryPublicId: uploaded.publicId,
            ...(uploaded.thumbnailUrl ? { thumbnailUrl: uploaded.thumbnailUrl } : {}),
          },
        }),
      ]);

      return m;
    });

    // Safely remove previous Cloudinary asset now that all DB references point to the new one
    if (oldPublicId && oldPublicId !== uploaded.publicId) {
      await deleteCloudinaryAsset(oldPublicId, oldType);
    }

    return sendSuccess(res, {
      message: 'Media asset replaced in Cloudinary and updated across all references.',
      data: enrichMediaItem(updatedMedia),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/media/:id
 * Verifies reference usage before deleting Cloudinary asset + DB record
 */
export const deleteMediaRecord = async (req, res, next) => {
  try {
    const { id } = req.params;
    const force = req.query.force === 'true';

    const media = await prisma.media.findUnique({
      where: { id },
    });

    if (!media) {
      return sendError(res, { message: 'Media record not found.', statusCode: 404 });
    }

    const usage = await findMediaReferences(media);
    if (usage.totalReferences > 0 && !force) {
      return sendError(res, {
        message: `Cannot delete: asset is currently referenced by ${usage.usedIn.join(', ')}. Replace it or detach references first.`,
        statusCode: 409,
        errors: usage,
      });
    }

    // Delete asset from Cloudinary
    if (media.publicId) {
      await deleteCloudinaryAsset(media.publicId, media.type === 'VIDEO' ? 'video' : 'image');
    }

    await prisma.$transaction(async (tx) => {
      if (usage.totalReferences > 0 && force) {
        const urls = [media.url];
        const pids = [media.publicId];
        await Promise.all([
          tx.productImage.deleteMany({ where: { OR: [{ url: { in: urls } }, { publicId: { in: pids } }] } }),
          tx.productVideo.deleteMany({ where: { OR: [{ url: { in: urls } }, { publicId: { in: pids } }] } }),
          tx.banner.updateMany({ where: { mobileImageUrl: media.url }, data: { mobileImageUrl: null } }),
          tx.banner.updateMany({ where: { videoUrl: media.url }, data: { videoUrl: null } }),
          tx.video.updateMany({ where: { thumbnailUrl: media.url }, data: { thumbnailUrl: null } }),
          tx.upcomingVideo.updateMany({ where: { videoUrl: media.url }, data: { videoUrl: null } }),
          tx.upcomingVideo.updateMany({ where: { thumbnailUrl: media.url }, data: { thumbnailUrl: null } }),
          tx.category.updateMany({ where: { image: media.url }, data: { image: null } }),
          tx.subcategory.updateMany({ where: { image: media.url }, data: { image: null } }),
          tx.festival.updateMany({ where: { banner: media.url }, data: { banner: null } }),
          tx.occasion.updateMany({ where: { image: media.url }, data: { image: null } }),
        ]);
      }
      await tx.media.delete({ where: { id } });
    });

    return sendSuccess(res, {
      message: 'Media record deleted cleanly.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};
