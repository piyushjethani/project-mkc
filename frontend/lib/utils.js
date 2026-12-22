import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Serialize data for embedding inside <script> tags.
 * Escapes characters that could terminate the script element or introduce JS.
 */
export function safeJsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Format number into Indian currency format (e.g. ₹1,45,000)
 * @param {number|string} amount
 * @returns {string}
 */
export function formatINR(amount) {
  const numeric = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(numeric);
}

/**
 * Format INR keeping 2 decimal places when fractional (e.g. ₹89.20 for NimbusPost courier rates)
 * @param {number|string} amount
 * @returns {string}
 */
export function formatINRPrecise(amount) {
  const numeric = Number(amount) || 0;
  const hasDecimals = Math.abs(numeric - Math.round(numeric)) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(numeric);
}

/**
 * Append Cloudinary automatic format/quality/size delivery transformations cleanly.
 * Leaves non-Cloudinary URLs untouched.
 */
export function getOptimizedCloudinaryUrl(
  url,
  { width = null, height = null, crop = 'limit', quality = 'auto', format = 'auto' } = {}
) {
  const raw = String(url || '').trim();
  if (!raw || !raw.includes('res.cloudinary.com/') || !raw.includes('/upload/')) {
    return raw;
  }
  const [prefix, rest] = raw.split('/upload/');
  if (!prefix || !rest) return raw;
  // Avoid double-transforming if transformations are already present
  if (/^(f_|q_|w_|h_|c_|so_)/.test(rest)) return raw;

  const parts = [];
  if (format) parts.push(`f_${format}`);
  if (quality) parts.push(`q_${quality}`);
  if (width) parts.push(`w_${Math.round(width)}`);
  if (height) parts.push(`h_${Math.round(height)}`);
  if ((width || height) && crop) parts.push(`c_${crop}`);

  return `${prefix}/upload/${parts.join(',')}/${rest}`;
}

/**
 * Generate a JPG poster thumbnail from a Cloudinary video URL.
 */
export function getCloudinaryVideoThumbnailUrl(url, { width = 640 } = {}) {
  const raw = String(url || '').trim();
  if (!raw || !raw.includes('res.cloudinary.com/') || !raw.includes('/video/upload/')) {
    return '';
  }
  const [prefix, rest] = raw.split('/upload/');
  if (!prefix || !rest) return '';
  const jpgRest = rest.replace(/\.(mp4|mov|webm|m4v)(\?.*)?$/i, '.jpg');
  return `${prefix}/upload/so_1,f_jpg,q_auto,w_${Math.round(width)}/${jpgRest}`;
}
