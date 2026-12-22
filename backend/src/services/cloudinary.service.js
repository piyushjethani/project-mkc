import { v2 as cloudinary } from 'cloudinary';
import crypto from 'crypto';

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

const VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
]);

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.avif', '.gif']);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.webm', '.m4v']);

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

export function getCloudinaryCredentials() {
  return {
    cloudName: String(process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: String(process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: String(process.env.CLOUDINARY_API_SECRET || '').trim(),
  };
}

export function isCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return Boolean(cloudName && apiKey && apiSecret);
}

export function getConfiguredCloudinary() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      'Cloudinary credentials are missing. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env.'
    );
  }
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  return cloudinary;
}

/**
 * Inspect magic bytes of uploaded media buffer to reject disguised non-media payloads.
 */
export function validateMediaSignatureBytes(buffer, mimetype, extLower) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return { valid: false, reason: 'Uploaded file is empty or corrupted.' };
  }

  const mime = String(mimetype || '').toLowerCase();
  const ext = String(extLower || '').toLowerCase();
  const isVideoCandidate = mime.startsWith('video/') || VIDEO_EXTENSIONS.has(ext);
  const isImageCandidate = mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext);

  if (!isVideoCandidate && !isImageCandidate) {
    return {
      valid: false,
      reason: 'Unsupported file format. Allowed images: JPG, JPEG, PNG, WebP. Allowed videos: MP4, MOV, WebM.',
    };
  }

  const b0 = buffer[0];
  const b1 = buffer[1];
  const b2 = buffer[2];
  const b3 = buffer[3];
  const headAscii = buffer.subarray(0, 12).toString('ascii');

  if (isImageCandidate) {
    if (!IMAGE_MIME_TYPES.has(mime) && !IMAGE_EXTENSIONS.has(ext)) {
      return { valid: false, reason: 'Unsupported image format. Allowed: JPG, JPEG, PNG, WebP.' };
    }
    const isJpeg = b0 === 0xff && b1 === 0xd8 && b2 === 0xff;
    const isPng = b0 === 0x89 && b1 === 0x50 && b2 === 0x4e && b3 === 0x47;
    const isWebp = headAscii.startsWith('RIFF') && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    const isGif = headAscii.startsWith('GIF87a') || headAscii.startsWith('GIF89a');
    const isIsoBmff = buffer.subarray(4, 8).toString('ascii') === 'ftyp'; // avif/heic

    if (!isJpeg && !isPng && !isWebp && !isGif && !isIsoBmff) {
      return {
        valid: false,
        reason: 'File content does not match a valid image signature (JPG, PNG, or WebP).',
      };
    }
    return { valid: true, resourceType: 'image' };
  }

  if (!VIDEO_MIME_TYPES.has(mime) && !VIDEO_EXTENSIONS.has(ext)) {
    return { valid: false, reason: 'Unsupported video format. Allowed: MP4, MOV, WebM.' };
  }

  // MP4 / MOV start with ISO BMFF box [size][ftyp], WebM/MKV start with EBML 0x1A 0x45 0xDF 0xA3
  const isFtypVideo = buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  const isEbml = b0 === 0x1a && b1 === 0x45 && b2 === 0xdf && b3 === 0xa3;
  // Also allow QuickTime atoms (`moov`, `mdat`, `wide`, `free`) at offset 4
  const atomType = buffer.subarray(4, 8).toString('ascii');
  const isQuickTimeAtom = ['moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(atomType);

  if (!isFtypVideo && !isEbml && !isQuickTimeAtom) {
    return {
      valid: false,
      reason: 'File content does not match a valid video signature (MP4, MOV, or WebM).',
    };
  }

  return { valid: true, resourceType: 'video' };
}

export function buildCloudinaryDeliveryUrls(secureUrl, publicId = '', resourceType = 'image') {
  const url = String(secureUrl || '').trim();
  if (!url) {
    return { url: '', optimizedUrl: '', thumbnailUrl: '' };
  }

  const isCloudinaryUrl = url.includes('res.cloudinary.com/') && url.includes('/upload/');
  if (!isCloudinaryUrl) {
    return {
      url,
      optimizedUrl: url,
      thumbnailUrl: resourceType === 'video' ? '' : url,
    };
  }

  const [prefix, rest] = url.split('/upload/');
  if (!prefix || !rest) {
    return { url, optimizedUrl: url, thumbnailUrl: resourceType === 'video' ? '' : url };
  }

  if (resourceType === 'video') {
    const thumbRest = rest.replace(/\.(mp4|mov|webm|m4v)(\?.*)?$/i, '.jpg');
    return {
      url,
      optimizedUrl: `${prefix}/upload/f_auto,q_auto/${rest}`,
      thumbnailUrl: `${prefix}/upload/so_1,f_jpg,q_auto,w_640/${thumbRest}`,
    };
  }

  return {
    url,
    optimizedUrl: `${prefix}/upload/f_auto,q_auto/${rest}`,
    thumbnailUrl: `${prefix}/upload/f_auto,q_auto,w_600,c_limit/${rest}`,
  };
}

export function computeContentSha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export async function pingCloudinary() {
  if (!isCloudinaryConfigured()) {
    return {
      configured: false,
      ok: false,
      cloudName: '',
      message:
        'Cloudinary environment variables (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are missing in backend/.env.',
    };
  }

  const { cloudName } = getCloudinaryCredentials();
  try {
    const cld = getConfiguredCloudinary();
    await cld.api.ping();
    return {
      configured: true,
      ok: true,
      cloudName,
      message: 'Cloudinary connection verified.',
    };
  } catch (err) {
    const detail = err?.error?.message || err?.message || 'Unknown Cloudinary error';
    return {
      configured: true,
      ok: false,
      cloudName,
      message: `Cloudinary rejected configuration for cloud "${cloudName}": ${detail}. Check CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env.`,
    };
  }
}

export async function uploadBufferToCloudinary(
  buffer,
  { folder = 'muskancollection', resourceType = 'image', originalname = '' } = {}
) {
  const cld = getConfiguredCloudinary();
  const safeFolder = /^[a-zA-Z0-9/_-]+$/.test(String(folder || '').trim())
    ? String(folder).trim()
    : 'muskancollection';
  const type = resourceType === 'video' ? 'video' : 'image';

  const result = await new Promise((resolve, reject) => {
    const stream = cld.uploader.upload_stream(
      {
        folder: safeFolder,
        resource_type: type,
        use_filename: Boolean(originalname),
        unique_filename: true,
        overwrite: false,
        timeout: 60000,
      },
      (err, uploadRes) => {
        if (err) return reject(err);
        resolve(uploadRes);
      }
    );
    stream.on('error', reject);
    stream.end(buffer);
  });

  const secureUrl = result.secure_url || result.url;
  const delivery = buildCloudinaryDeliveryUrls(secureUrl, result.public_id, type);

  return {
    url: secureUrl,
    optimizedUrl: delivery.optimizedUrl,
    thumbnailUrl: delivery.thumbnailUrl,
    publicId: result.public_id,
    format: result.format || null,
    width: result.width ? Number(result.width) : null,
    height: result.height ? Number(result.height) : null,
    bytes: result.bytes ? Number(result.bytes) : buffer.length,
    duration: result.duration ? Number(result.duration) : null,
    folder: result.folder || safeFolder,
    resourceType: type,
  };
}

export async function deleteFromCloudinary(publicId, resourceType = 'image') {
  if (
    !publicId ||
    String(publicId).startsWith('local_') ||
    String(publicId).startsWith('sb:') ||
    !isCloudinaryConfigured()
  ) {
    return { deleted: false, skipped: true };
  }

  const cld = getConfiguredCloudinary();
  const res = await cld.uploader.destroy(String(publicId).trim(), {
    resource_type: resourceType === 'video' ? 'video' : 'image',
    invalidate: true,
  });

  return {
    deleted: res?.result === 'ok' || res?.result === 'not found',
    result: res?.result || 'unknown',
  };
}
