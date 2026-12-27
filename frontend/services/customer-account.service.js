import api from './api';
import { setSessionFlagCookie } from './customer-auth.service';

// Addresses
export const getAddresses = async () => {
  const res = await api.get('/customer-account/addresses');
  return res.data;
};

export const createAddress = async (payload) => {
  const res = await api.post('/customer-account/addresses', payload);
  return res.data;
};

export const updateAddress = async (id, payload) => {
  const res = await api.patch(`/customer-account/addresses/${id}`, payload);
  return res.data;
};

export const deleteAddress = async (id) => {
  return api.delete(`/customer-account/addresses/${id}`);
};

// Orders, Tracking, Reorder & Cancellations
export const getAccountOrders = async (params = {}) => {
  const query = new URLSearchParams();
  if (params.filter) query.set('filter', params.filter);
  if (params.status) query.set('status', params.status);
  if (params.search) query.set('search', params.search);
  if (params.dateFilter) query.set('dateFilter', params.dateFilter);
  if (params.fromDate) query.set('fromDate', params.fromDate);
  if (params.toDate) query.set('toDate', params.toDate);
  if (params.sort) query.set('sort', params.sort);
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  const res = await api.get(`/orders/my-orders${qs ? `?${qs}` : ''}`);
  return res.data;
};

export const getAccountOrderDetail = async (orderIdOrNumber) => {
  const res = await api.get(`/orders/${encodeURIComponent(orderIdOrNumber)}`);
  return res.data;
};

export const getOrderLiveTracking = async (orderIdOrNumber, refresh = true) => {
  const res = await api.get(
    `/orders/${encodeURIComponent(orderIdOrNumber)}/tracking?refresh=${refresh ? '1' : '0'}`
  );
  return res.data;
};

export const cancelAccountOrder = async (orderIdOrNumber, payload) => {
  const res = await api.post(`/orders/${encodeURIComponent(orderIdOrNumber)}/cancel`, payload);
  return res.data;
};

export const reorderAccountOrder = async (orderIdOrNumber) => {
  const res = await api.post(`/orders/${encodeURIComponent(orderIdOrNumber)}/reorder`);
  return res;
};

// Wishlist
export const getAccountWishlist = async () => {
  const res = await api.get('/customer-account/wishlist');
  return res.data;
};

export const addWishlistItemApi = async (productId) => {
  const res = await api.post('/customer-account/wishlist', { productId });
  return res.data;
};

export const syncWishlistApi = async (productIds = []) => {
  const res = await api.post('/customer-account/wishlist/sync', { productIds });
  return res.data;
};

export const removeWishlistItemApi = async (productId) => {
  const res = await api.delete(`/customer-account/wishlist/${productId}`);
  return res.data;
};

// COD Refund Account
export const getRefundAccount = async () => {
  const res = await api.get('/customer-account/refund-account');
  return res.data;
};

export const saveRefundAccount = async (payload) => {
  const res = await api.put('/customer-account/refund-account', payload);
  return res.data;
};

export const removeRefundAccount = async () => {
  return api.delete('/customer-account/refund-account');
};

export const lookupBankByIfsc = async (ifscCode) => {
  const res = await api.get(`/customer-account/ifsc/${encodeURIComponent(ifscCode)}`);
  return res.data;
};

// Settings & Account Deletion
export const updateAccountSettings = async (payload) => {
  const res = await api.patch('/customer-account/settings', payload);
  return res.data;
};

export const deleteCustomerAccountApi = async (payload) => {
  const res = await api.delete('/customer-account/account', { data: payload });
  setSessionFlagCookie(false);
  return res;
};

// Private Customer Reviews (My Orders -> Admin Only)
export const getMyReviews = async () => {
  const res = await api.get('/reviews/my');
  return res.data?.reviews || res.reviews || [];
};

export const uploadReviewImage = async (file) => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.post('/reviews/upload-image', formData);
  return res.data;
};

export const submitPrivateReview = async (payload) => {
  const res = await api.post('/reviews', payload);
  return res.data;
};
