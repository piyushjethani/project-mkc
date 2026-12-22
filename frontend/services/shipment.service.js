import api from './api';

export const getAdminShipments = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.set(k, v);
  });
  const res = await api.get(`/admin/shipments?${query.toString()}`);
  return res.data;
};

export const getAdminShipmentDetail = async (orderId) => {
  const res = await api.get(`/admin/shipments/${encodeURIComponent(orderId)}`);
  return res.data;
};

export const checkAdminOrderServiceability = async (orderId) => {
  const res = await api.post(`/admin/shipments/${encodeURIComponent(orderId)}/serviceability`);
  return res.data;
};

export const createAdminNimbusShipment = async (orderId, { courierId = null, force = false } = {}) => {
  const res = await api.post(`/admin/shipments/${encodeURIComponent(orderId)}/create`, {
    courierId,
    force,
  });
  return res;
};

export const requestAdminShipmentPickup = async (orderId) => {
  const res = await api.post(`/admin/shipments/${encodeURIComponent(orderId)}/pickup`);
  return res;
};

export const generateAdminShipmentManifest = async (orderId) => {
  const res = await api.post(`/admin/shipments/${encodeURIComponent(orderId)}/manifest`);
  return res.data;
};

export const getAdminShipmentLabel = async (orderId) => {
  const res = await api.get(`/admin/shipments/${encodeURIComponent(orderId)}/label`);
  return res.data;
};

export const syncAdminShipmentTracking = async (orderId) => {
  const res = await api.post(`/admin/shipments/${encodeURIComponent(orderId)}/track`);
  return res.data;
};

export const cancelAdminNimbusShipment = async (orderId, reason) => {
  const res = await api.post(`/admin/shipments/${encodeURIComponent(orderId)}/cancel`, { reason });
  return res;
};

export const getAdminNdrList = async () => {
  const res = await api.get('/admin/shipments/ndr');
  return res.data;
};

export const submitAdminNdrAction = async (orderId, payload) => {
  const res = await api.post(`/admin/shipments/${encodeURIComponent(orderId)}/ndr-action`, payload);
  return res;
};

export const testAdminShippingRate = async (payload) => {
  const res = await api.post('/admin/shipments/test-rate', payload);
  return res.data;
};

export const getAdminShippingRateLogs = async (limit = 25) => {
  const res = await api.get(`/admin/shipments/rate-logs?limit=${limit}`);
  return res.data;
};

export const getAdminShippingSettings = async () => {
  const res = await api.get('/admin/shipping-settings');
  return res.data;
};

export const updateAdminShippingSettings = async (payload) => {
  const res = await api.put('/admin/shipping-settings', payload);
  return res;
};
