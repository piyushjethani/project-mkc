import axios from 'axios';
import api from './api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50MB

export function slugifyBlogTitle(value = '') {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function validateBlogMediaFile(file) {
  if (!file) {
    throw new Error('Please choose a media file to upload.');
  }

  const mime = (file.type || '').toLowerCase();
  const isImage = ALLOWED_IMAGE_TYPES.includes(mime);
  const isVideo = ALLOWED_VIDEO_TYPES.includes(mime);

  if (!isImage && !isVideo) {
    throw new Error('Unsupported file format. Allowed: JPG, JPEG, PNG, WebP, MP4, WebM.');
  }

  if (isImage && file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds the 10MB upload limit.');
  }

  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    throw new Error('Video exceeds the 50MB upload limit.');
  }

  return isVideo ? 'video' : 'image';
}

/**
 * Upload an image or video to Cloudinary using signed params (no secrets in frontend)
 * with automatic progress reporting and server-side upload fallback.
 */
export async function uploadBlogMedia(file, { folder = 'muskancollection/blogs', onProgress } = {}) {
  const mediaType = validateBlogMediaFile(file);

  const reportProgress = (evt) => {
    if (!onProgress || !evt) return;
    if (evt.total && evt.total > 0) {
      const percent = Math.min(99, Math.round((evt.loaded * 100) / evt.total));
      onProgress(percent);
    }
  };

  try {
    const sigRes = await api.post('/admin/media/signature', { folder });
    const sig = sigRes?.data || sigRes;

    if (sig?.signature && sig?.apiKey && sig?.cloudName) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('api_key', sig.apiKey);
      formData.append('timestamp', String(sig.timestamp));
      formData.append('signature', sig.signature);
      formData.append('folder', sig.folder || folder);

      const uploadRes = await axios.post(
        `https://api.cloudinary.com/v1_1/${sig.cloudName}/${mediaType}/upload`,
        formData,
        {
          onUploadProgress: reportProgress,
          headers: { 'Content-Type': 'multipart/form-data' },
        }
      );

      if (onProgress) onProgress(100);

      const cloud = uploadRes.data;
      return {
        url: cloud.secure_url,
        publicId: cloud.public_id,
        width: cloud.width || null,
        height: cloud.height || null,
        duration: cloud.duration || null,
        mediaType,
      };
    }
  } catch (err) {
    console.warn('Signed Cloudinary upload unavailable, falling back to server proxy:', err?.message || err);
  }

  // Fallback: Upload cleanly through authenticated backend route
  const proxyForm = new FormData();
  proxyForm.append('file', file);
  proxyForm.append('folder', folder);

  const proxyRes = await api.post('/admin/media/upload', proxyForm, {
    onUploadProgress: reportProgress,
  });

  if (onProgress) onProgress(100);

  const data = proxyRes?.data || proxyRes;
  return {
    url: data.url,
    publicId: data.publicId,
    width: data.width || null,
    height: data.height || null,
    duration: null,
    mediaType,
  };
}

// ==========================================
// PUBLIC BLOG APIs (Client & SSR)
// ==========================================

export async function getPublicBlogs(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.append(key, String(value));
    }
  });
  const res = await api.get(`/blogs?${query.toString()}`);
  return {
    blogs: res?.data?.blogs || [],
    featuredBlog: res?.data?.featuredBlog || null,
    meta: res?.meta || { total: 0, page: 1, limit: 9, totalPages: 1 },
  };
}

export async function getPublicBlogCategories() {
  const res = await api.get('/blogs/categories');
  return res?.data?.categories || [];
}

export async function getPublicBlogBySlug(slug) {
  const res = await api.get(`/blogs/${encodeURIComponent(slug)}`);
  return {
    blog: res?.data?.blog || null,
    relatedBlogs: res?.data?.relatedBlogs || [],
  };
}

export async function fetchPublicBlogsSSR(params = {}) {
  try {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, String(value));
      }
    });
    const res = await fetch(`${API_BASE}/blogs?${query.toString()}`, { cache: 'no-store' });
    if (!res.ok) return { blogs: [], featuredBlog: null, meta: { total: 0, page: 1, limit: 9, totalPages: 1 } };
    const json = await res.json();
    return {
      blogs: json?.data?.blogs || [],
      featuredBlog: json?.data?.featuredBlog || null,
      meta: json?.meta || { total: 0, page: 1, limit: 9, totalPages: 1 },
    };
  } catch {
    return { blogs: [], featuredBlog: null, meta: { total: 0, page: 1, limit: 9, totalPages: 1 } };
  }
}

export async function fetchPublicBlogCategoriesSSR() {
  try {
    const res = await fetch(`${API_BASE}/blogs/categories`, { cache: 'no-store' });
    if (!res.ok) return [];
    const json = await res.json();
    return json?.data?.categories || [];
  } catch {
    return [];
  }
}

export async function fetchPublicBlogBySlugSSR(slug) {
  try {
    const res = await fetch(`${API_BASE}/blogs/${encodeURIComponent(slug)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.data?.blog) return null;
    return {
      blog: json.data.blog,
      relatedBlogs: json.data.relatedBlogs || [],
    };
  } catch {
    return null;
  }
}

// ==========================================
// ADMIN BLOG MANAGEMENT APIs
// ==========================================

export async function getAdminBlogs(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.append(key, String(value));
    }
  });
  const res = await api.get(`/admin/blogs?${query.toString()}`);
  return {
    blogs: res?.data?.blogs || [],
    counts: res?.data?.counts || { all: 0, published: 0, draft: 0, scheduled: 0 },
    meta: res?.meta || { total: 0, page: 1, limit: 15, totalPages: 1 },
  };
}

export async function getAdminBlogById(id) {
  const res = await api.get(`/admin/blogs/${id}`);
  return res?.data?.blog || null;
}

export async function createAdminBlog(payload) {
  const res = await api.post('/admin/blogs', payload);
  return res?.data?.blog || res?.data;
}

export async function updateAdminBlog(id, payload) {
  const res = await api.put(`/admin/blogs/${id}`, payload);
  return res?.data?.blog || res?.data;
}

export async function updateAdminBlogStatus(id, payload) {
  const res = await api.patch(`/admin/blogs/${id}/status`, payload);
  return res?.data?.blog || res?.data;
}

export async function deleteAdminBlog(id) {
  const res = await api.delete(`/admin/blogs/${id}`);
  return res?.data;
}

export async function getAdminBlogCategories() {
  const res = await api.get('/admin/blogs/categories/all');
  return res?.data?.categories || [];
}

export async function createAdminBlogCategory(payload) {
  const res = await api.post('/admin/blogs/categories', payload);
  return res?.data?.category || res?.data;
}

export async function deleteAdminBlogCategory(id) {
  const res = await api.delete(`/admin/blogs/categories/${id}`);
  return res?.data;
}
