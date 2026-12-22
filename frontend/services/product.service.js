import api from './api';

export const getProducts = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      query.append(key, val);
    }
  });
  const res = await api.get(`/products?${query.toString()}`);
  return res;
};

export const getProductBySlug = async (slug) => {
  const res = await api.get(`/products/${slug}`);
  return res.data;
};

export const getProductFacets = async (category) => {
  const query = category ? `?category=${category}` : '';
  const res = await api.get(`/products/facets${query}`);
  return res.data;
};

export const getSearchSuggestions = async (q) => {
  const res = await api.get(`/products/search-suggestions?q=${encodeURIComponent(q)}`);
  return res.data;
};

export const checkDeliveryPincode = async (pincode, { subtotal = 0, paymentMethod = 'ONLINE' } = {}) => {
  const query = new URLSearchParams({ pincode });
  if (subtotal) query.append('subtotal', String(subtotal));
  if (paymentMethod) query.append('paymentMethod', paymentMethod);
  const res = await api.get(`/delivery/check?${query.toString()}`);
  return res.data;
};

export const calculateShippingRate = async ({
  pincode,
  subtotal = 0,
  paymentMethod = 'ONLINE',
  items = null,
  couponCode = null,
  customerPhone = null,
  weightKg = null,
  lengthCm = null,
  breadthCm = null,
  heightCm = null,
  courierId = null,
}) => {
  const res = await api.post('/delivery/calculate-rate', {
    pincode,
    subtotal: Number(subtotal) || 0,
    paymentMethod,
    ...(Array.isArray(items) && items.length > 0 ? { items } : {}),
    ...(couponCode ? { couponCode: String(couponCode).trim() } : {}),
    ...(customerPhone ? { customerPhone: String(customerPhone).trim() } : {}),
    ...(weightKg !== null && weightKg !== undefined ? { weightKg: Number(weightKg) } : {}),
    ...(lengthCm !== null && lengthCm !== undefined ? { lengthCm: Number(lengthCm) } : {}),
    ...(breadthCm !== null && breadthCm !== undefined ? { breadthCm: Number(breadthCm) } : {}),
    ...(heightCm !== null && heightCm !== undefined ? { heightCm: Number(heightCm) } : {}),
    ...(courierId ? { courierId: String(courierId) } : {}),
  });
  return res.data;
};

export const getNewArrivals = async (limit = 8) => {
  const res = await api.get(`/products?isNew=true&limit=${limit}`);
  return res.data;
};

export const getTrendingProducts = async (limit = 8) => {
  const res = await api.get(`/products?isTrending=true&limit=${limit}`);
  return res.data;
};
