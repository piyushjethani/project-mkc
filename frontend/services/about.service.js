import api from './api';
import { uploadBlogMedia } from './blog.service';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export async function uploadAboutMedia(file, { folder = 'muskancollection/about', onProgress } = {}) {
  return uploadBlogMedia(file, { folder, onProgress });
}

// ==========================================
// PUBLIC STOREFRONT ABOUT APIs
// ==========================================

export async function fetchPublicAboutSSR() {
  try {
    const res = await fetch(`${API_BASE}/about`, { cache: 'no-store' });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data || null;
  } catch {
    return null;
  }
}

export async function getPublicAbout() {
  const res = await api.get('/about');
  return res?.data || null;
}

// ==========================================
// ADMIN ABOUT MANAGEMENT APIs
// ==========================================

export async function getAdminAboutOverview() {
  const res = await api.get('/admin/about/overview');
  return res?.data || null;
}

export async function getAdminAboutSeo() {
  const res = await api.get('/admin/about/seo');
  return res?.data?.seo || null;
}

export async function updateAdminAboutSeo(payload) {
  const res = await api.put('/admin/about/seo', payload);
  return res?.data?.seo || null;
}

// Sections
export async function getAdminAboutSections() {
  const res = await api.get('/admin/about/sections');
  return res?.data?.sections || [];
}

export async function createAdminAboutSection(payload) {
  const res = await api.post('/admin/about/sections', payload);
  return res?.data?.section || res?.data;
}

export async function updateAdminAboutSection(id, payload) {
  const res = await api.put(`/admin/about/sections/${id}`, payload);
  return res?.data?.section || res?.data;
}

export async function publishAdminAboutSection(id, payload) {
  const res = await api.patch(`/admin/about/sections/${id}/publish`, payload);
  return res?.data?.section || res?.data;
}

export async function duplicateAdminAboutSection(id) {
  const res = await api.post(`/admin/about/sections/${id}/duplicate`);
  return res?.data?.section || res?.data;
}

export async function deleteAdminAboutSection(id) {
  const res = await api.delete(`/admin/about/sections/${id}`);
  return res?.data;
}

export async function reorderAdminAboutSections(orderedIds) {
  const res = await api.patch('/admin/about/sections/reorder', { orderedIds });
  return res?.data?.sections || [];
}

// Pillars
export async function getAdminAboutPillars() {
  const res = await api.get('/admin/about/pillars');
  return res?.data?.pillars || [];
}

export async function createAdminAboutPillar(payload) {
  const res = await api.post('/admin/about/pillars', payload);
  return res?.data?.pillar || res?.data;
}

export async function updateAdminAboutPillar(id, payload) {
  const res = await api.put(`/admin/about/pillars/${id}`, payload);
  return res?.data?.pillar || res?.data;
}

export async function deleteAdminAboutPillar(id) {
  const res = await api.delete(`/admin/about/pillars/${id}`);
  return res?.data;
}

export async function reorderAdminAboutPillars(orderedIds) {
  const res = await api.patch('/admin/about/pillars/reorder', { orderedIds });
  return res?.data?.pillars || [];
}

// Journey Milestones
export async function getAdminAboutMilestones() {
  const res = await api.get('/admin/about/milestones');
  return res?.data?.milestones || [];
}

export async function createAdminAboutMilestone(payload) {
  const res = await api.post('/admin/about/milestones', payload);
  return res?.data?.milestone || res?.data;
}

export async function updateAdminAboutMilestone(id, payload) {
  const res = await api.put(`/admin/about/milestones/${id}`, payload);
  return res?.data?.milestone || res?.data;
}

export async function deleteAdminAboutMilestone(id) {
  const res = await api.delete(`/admin/about/milestones/${id}`);
  return res?.data;
}

export async function reorderAdminAboutMilestones(orderedIds) {
  const res = await api.patch('/admin/about/milestones/reorder', { orderedIds });
  return res?.data?.milestones || [];
}

// Brand Values
export async function getAdminAboutValues() {
  const res = await api.get('/admin/about/values');
  return res?.data?.brandValues || [];
}

export async function createAdminAboutValue(payload) {
  const res = await api.post('/admin/about/values', payload);
  return res?.data?.brandValue || res?.data;
}

export async function updateAdminAboutValue(id, payload) {
  const res = await api.put(`/admin/about/values/${id}`, payload);
  return res?.data?.brandValue || res?.data;
}

export async function deleteAdminAboutValue(id) {
  const res = await api.delete(`/admin/about/values/${id}`);
  return res?.data;
}

export async function reorderAdminAboutValues(orderedIds) {
  const res = await api.patch('/admin/about/values/reorder', { orderedIds });
  return res?.data?.brandValues || [];
}

// About Media Manager & Library
export async function getAdminAboutMedia(params = {}) {
  const qs = new URLSearchParams();
  if (params.category) qs.set('category', params.category);
  if (params.mediaType) qs.set('mediaType', params.mediaType);
  const res = await api.get(`/admin/about/media${qs.toString() ? `?${qs.toString()}` : ''}`);
  return res?.data?.media || [];
}

export async function getAdminMediaLibraryChoices() {
  const res = await api.get('/admin/about/media/library');
  return res?.data?.library || [];
}

export async function createAdminAboutMedia(payload) {
  const res = await api.post('/admin/about/media', payload);
  return res?.data?.item || res?.data;
}

export async function updateAdminAboutMedia(id, payload) {
  const res = await api.put(`/admin/about/media/${id}`, payload);
  return res?.data?.item || res?.data;
}

export async function deleteAdminAboutMedia(id) {
  const res = await api.delete(`/admin/about/media/${id}`);
  return res?.data;
}

export async function reorderAdminAboutMedia(orderedIds) {
  const res = await api.patch('/admin/about/media/reorder', { orderedIds });
  return res?.data?.media || [];
}
