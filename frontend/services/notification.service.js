import api from './api';

// =========================================================================
// CUSTOMER / USER NOTIFICATION APIS
// =========================================================================

export async function getMyNotifications({ page = 1, limit = 15, filter = 'all' } = {}) {
  const res = await api.get('/notifications', {
    params: { page, limit, filter },
  });
  return res.data;
}

export async function getMyUnreadNotificationCount() {
  const res = await api.get('/notifications/unread-count');
  return res.data;
}

export async function markNotificationAsRead(id) {
  const res = await api.patch(`/notifications/${id}/read`);
  return res.data;
}

export async function markAllNotificationsAsRead() {
  const res = await api.patch('/notifications/read-all');
  return res.data;
}

export async function trackNotificationClick(id) {
  const res = await api.post(`/notifications/${id}/click`);
  return res.data;
}

export async function dismissNotification(id) {
  const res = await api.delete(`/notifications/${id}`);
  return res.data;
}

export async function clearAllNotifications() {
  const res = await api.delete('/notifications/clear-all');
  return res.data;
}

// =========================================================================
// ADMIN NOTIFICATION MANAGEMENT APIS
// =========================================================================

export async function getAdminNotifications({
  page = 1,
  limit = 15,
  status = 'all',
  type = 'all',
  search = '',
} = {}) {
  return api.get('/admin/notifications', {
    params: { page, limit, status, type, search: search || undefined },
  });
}

export async function getAdminNotificationAnalytics() {
  const res = await api.get('/admin/notifications/analytics');
  return res.data;
}

export async function getAdminNotificationMeta() {
  const res = await api.get('/admin/notifications/meta');
  return res.data;
}

export async function createAdminNotification(payload) {
  return api.post('/admin/notifications', payload);
}

export async function updateAdminNotification(id, payload) {
  return api.put(`/admin/notifications/${id}`, payload);
}

export async function getAdminNotificationById(id) {
  const res = await api.get(`/admin/notifications/${id}`);
  return res.data;
}

export async function publishAdminNotification(id) {
  return api.post(`/admin/notifications/${id}/publish`);
}

export async function updateAdminNotificationStatus(id, status) {
  return api.patch(`/admin/notifications/${id}/status`, { status });
}

export async function deleteAdminNotification(id) {
  return api.delete(`/admin/notifications/${id}`);
}
