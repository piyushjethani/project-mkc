import api from './api';

// =========================================================================
// PUBLIC MARKETING UNSUBSCRIBE
// =========================================================================

export async function getUnsubscribeDetails(token) {
  const res = await api.get('/marketing/unsubscribe', { params: { token } });
  return res.data;
}

export async function confirmMarketingUnsubscribe(token) {
  return api.post('/marketing/unsubscribe', { token });
}

// =========================================================================
// ADMIN CUSTOMER NOTIFICATION & MARKETING AUTOMATION APIS
// =========================================================================

export async function getMarketingOverview() {
  const res = await api.get('/admin/marketing/overview');
  return res.data;
}

export async function getMarketingSettings() {
  const res = await api.get('/admin/marketing/settings');
  return res.data;
}

export async function updateMarketingSettings(payload) {
  return api.put('/admin/marketing/settings', payload);
}

export async function updateNotificationTemplate(eventKey, payload) {
  return api.put(`/admin/marketing/templates/${encodeURIComponent(eventKey)}`, payload);
}

export async function getMarketingCustomers({ search = '', filter = 'all', page = 1, limit = 25 } = {}) {
  const res = await api.get('/admin/marketing/customers', {
    params: { search: search || undefined, filter, page, limit },
  });
  return res.data;
}

export async function updateAdminCustomerConsent(customerId, payload) {
  return api.patch(`/admin/marketing/customers/${customerId}/consent`, payload);
}

export async function bulkUpdateAdminCustomerConsent(payload) {
  return api.post('/admin/marketing/customers/bulk-consent', payload);
}

export async function previewMarketingAudience(payload) {
  const res = await api.post('/admin/marketing/campaigns/preview-audience', payload);
  return res.data;
}

export async function previewMarketingMessage(payload) {
  const res = await api.post('/admin/marketing/campaigns/preview-message', payload);
  return res.data;
}

export async function sendTestMarketingMessage(payload) {
  return api.post('/admin/marketing/campaigns/test', payload);
}

export async function createOrSendManualCampaign(payload) {
  return api.post('/admin/marketing/campaigns', payload);
}

export async function getMarketingCampaigns({
  page = 1,
  limit = 15,
  channel = 'all',
  status = 'all',
  triggerSource = 'all',
  period = 'all',
  search = '',
} = {}) {
  return api.get('/admin/marketing/campaigns', {
    params: { page, limit, channel, status, triggerSource, period, search: search || undefined },
  });
}

export async function getMarketingCampaignDetail(id) {
  const res = await api.get(`/admin/marketing/campaigns/${id}`);
  return res.data;
}

export async function retryFailedCampaign(id) {
  return api.post(`/admin/marketing/campaigns/${id}/retry-failed`);
}

export async function deleteMarketingCampaign(id) {
  return api.delete(`/admin/marketing/campaigns/${id}`);
}

export async function getMarketingAnalytics(period = 'monthly') {
  const res = await api.get('/admin/marketing/analytics', { params: { period } });
  return res.data;
}
