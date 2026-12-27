import api from './api';

// Dashboard
export const getDashboardStats = async () => {
  const res = await api.get('/admin/dashboard/stats');
  return res.data;
};

export const getSalesAnalytics = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      query.append(key, String(val));
    }
  });
  const res = await api.get(`/admin/dashboard/sales-analytics?${query.toString()}`);
  return res.data;
};

// Products
export const getAdminProducts = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      query.append(key, val);
    }
  });
  const res = await api.get(`/admin/products?${query.toString()}`);
  return res;
};

export const getAdminProductById = async (id) => {
  const res = await api.get(`/admin/products/${id}`);
  return res.data;
};

export const createAdminProduct = async (payload) => {
  const res = await api.post('/admin/products', payload);
  return res.data;
};

export const updateAdminProduct = async (id, payload) => {
  const res = await api.put(`/admin/products/${id}`, payload);
  return res.data;
};

export const deleteAdminProduct = async (id) => {
  const res = await api.delete(`/admin/products/${id}`);
  return res.data;
};

// Inventory
export const getAdminInventory = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      query.append(key, String(val));
    }
  });
  const res = await api.get(`/admin/inventory?${query.toString()}`);
  return res.data;
};

export const updateInventory = async (variantId, stock) => {
  const res = await api.patch(`/admin/inventory/${variantId}`, { stock });
  return res.data;
};

// Centralized Server-Side Cloudinary Uploads (keeps API keys & secrets strictly on the backend)
export const getUploadSignature = async (options = {}) => {
  const res = await api.post('/admin/media/signature', undefined, {
    signal: options?.signal,
  });
  return res.data?.data || res.data;
};

export const getMediaStatus = async () => {
  const res = await api.get('/admin/media/status');
  return res.data?.data || res.data;
};

export const uploadToCloudinary = async (file, onProgress = null, options = {}) => {
  const signal = options?.signal;
  const folder = options?.folder || 'muskancollection';
  const reportProgress = (evt) => {
    if (typeof onProgress !== 'function' || !evt) return;
    if (evt.total && evt.total > 0) {
      onProgress(Math.min(95, Math.round((evt.loaded * 100) / evt.total)));
    }
  };

  const backendFormData = new FormData();
  backendFormData.append('file', file);
  backendFormData.append('folder', folder);

  try {
    const backendRes = await api.post('/admin/media/upload', backendFormData, {
      signal,
      timeout: 180000,
      onUploadProgress: reportProgress,
    });

    const resData = backendRes.data?.data || backendRes.data;
    if (!resData?.url) {
      throw new Error(backendRes?.message || 'Cloudinary upload failed without returning a URL.');
    }
    if (typeof onProgress === 'function') onProgress(100);
    return {
      id: resData.id,
      url: resData.url,
      optimizedUrl: resData.optimizedUrl || resData.url,
      thumbnailUrl: resData.thumbnailUrl || '',
      publicId: resData.publicId,
      format: resData.format,
      width: resData.width,
      height: resData.height,
      size: resData.size,
      duration: resData.duration,
      type: resData.type,
      provider: resData.provider || 'cloudinary',
    };
  } catch (uploadErr) {
    if (
      uploadErr?.isCanceled ||
      uploadErr?.name === 'CanceledError' ||
      uploadErr?.code === 'ERR_CANCELED' ||
      uploadErr?.name === 'AbortError'
    ) {
      throw Object.assign(new Error('Upload cancelled.'), { isCanceled: true });
    }
    throw new Error(uploadErr?.message || 'Cloudinary upload failed. Please try again.');
  }
};

// Media Library
export const getCloudinaryStatus = async () => {
  const res = await api.get('/admin/media/status');
  return res.data?.data || res.data;
};

export const getMediaList = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      query.append(key, String(val));
    }
  });
  const res = await api.get(`/admin/media?${query.toString()}`);
  return res;
};

export const getMediaUsage = async (id) => {
  const res = await api.get(`/admin/media/${id}/usage`);
  return res.data?.data || res.data;
};

export const saveMediaRecord = async (record) => {
  const res = await api.post('/admin/media', record);
  return res.data;
};

export const replaceMediaAsset = async (id, file, onProgress = null, options = {}) => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.put(`/admin/media/${id}/replace`, formData, {
    signal: options?.signal,
    timeout: 180000,
    onUploadProgress: (evt) => {
      if (typeof onProgress === 'function' && evt?.total > 0) {
        onProgress(Math.min(95, Math.round((evt.loaded * 100) / evt.total)));
      }
    },
  });
  if (typeof onProgress === 'function') onProgress(100);
  return res.data?.data || res.data;
};

export const deleteMediaRecord = async (id, force = false) => {
  const suffix = force ? '?force=true' : '';
  const res = await api.delete(`/admin/media/${id}${suffix}`);
  return res.data;
};

// Categories & Subcategories
export const getAdminCategories = async () => {
  const res = await api.get('/categories?all=true');
  return res.data;
};

export const createAdminCategory = async (payload) => {
  const res = await api.post('/admin/categories', payload);
  return res.data;
};

export const updateAdminCategory = async (id, payload) => {
  const res = await api.put(`/admin/categories/${id}`, payload);
  return res.data;
};

export const deleteAdminCategory = async (id) => {
  const res = await api.delete(`/admin/categories/${id}`);
  return res.data;
};

export const createAdminSubcategory = async (payload) => {
  const res = await api.post('/admin/subcategories', payload);
  return res.data;
};

export const updateAdminSubcategory = async (id, payload) => {
  const res = await api.put(`/admin/subcategories/${id}`, payload);
  return res.data;
};

export const deleteAdminSubcategory = async (id) => {
  const res = await api.delete(`/admin/subcategories/${id}`);
  return res.data;
};

// Colors, Sizes, Festivals, Occasions metadata
export const getAdminColors = async () => {
  const res = await api.get('/colors');
  return res.data;
};

export const createAdminColor = async (payload) => {
  const res = await api.post('/admin/colors', payload);
  return res.data?.data || res.data;
};

export const getAdminSizes = async () => {
  const res = await api.get('/sizes');
  return res.data;
};

export const createAdminSize = async (payload) => {
  const res = await api.post('/admin/sizes', payload);
  return res.data?.data || res.data;
};

export const getAdminFestivals = async () => {
  const res = await api.get('/admin/festivals');
  return res.data;
};

export const createAdminFestival = async (payload) => {
  const res = await api.post('/admin/festivals', payload);
  return res.data;
};

export const updateAdminFestival = async (id, payload) => {
  const res = await api.put(`/admin/festivals/${id}`, payload);
  return res.data;
};

export const updateAdminFestivalProducts = async (id, productIds) => {
  const res = await api.put(`/admin/festivals/${id}/products`, { productIds });
  return res.data;
};

export const deleteAdminFestival = async (id) => {
  const res = await api.delete(`/admin/festivals/${id}`);
  return res.data;
};

export const getAdminOccasions = async () => {
  const res = await api.get('/admin/occasions');
  return res.data;
};

export const createAdminOccasion = async (payload) => {
  const res = await api.post('/admin/occasions', payload);
  return res.data;
};

export const updateAdminOccasion = async (id, payload) => {
  const res = await api.put(`/admin/occasions/${id}`, payload);
  return res.data;
};

export const deleteAdminOccasion = async (id) => {
  const res = await api.delete(`/admin/occasions/${id}`);
  return res.data;
};

// Orders
export const getAdminOrders = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      query.append(key, val);
    }
  });
  const res = await api.get(`/admin/orders?${query.toString()}`);
  return res;
};

export const getAdminOrderById = async (id) => {
  const res = await api.get(`/admin/orders/${id}`);
  return res.data;
};

export const updateOrderStatus = async (id, status, notes) => {
  const res = await api.patch(`/admin/orders/${id}/status`, { status, notes });
  return res.data;
};

export const updateOrderTracking = async (id, trackingData) => {
  const res = await api.patch(`/admin/orders/${id}/tracking`, trackingData);
  return res.data;
};

export const updateOrderNotes = async (id, internalNotes) => {
  const res = await api.patch(`/admin/orders/${id}/notes`, { internalNotes });
  return res.data;
};

export const createAdminOrderShipment = async (id, force = false) => {
  const res = await api.post(`/admin/orders/${id}/shipment`, { force });
  return res.data;
};

export const simulateAdminCourierWebhook = async (id, payload) => {
  const res = await api.post(`/admin/orders/${id}/simulate-webhook`, payload);
  return res.data;
};

// Customers
export const getAdminCustomers = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      query.append(key, val);
    }
  });
  const res = await api.get(`/admin/customers?${query.toString()}`);
  return res;
};

export const getAdminCustomerById = async (id) => {
  const res = await api.get(`/admin/customers/${id}`);
  return res.data;
};

// Enquiries
export const getAdminEnquiries = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      query.append(key, val);
    }
  });
  const res = await api.get(`/admin/enquiries?${query.toString()}`);
  return res;
};

export const updateEnquiryStatus = async (id, status, internalNotes) => {
  const res = await api.patch(`/admin/enquiries/${id}`, { status, internalNotes });
  return res.data;
};

export const deleteEnquiry = async (id) => {
  const res = await api.delete(`/admin/enquiries/${id}`);
  return res.data;
};

// Coupons
export const getAdminCoupons = async () => {
  const res = await api.get('/admin/coupons');
  return res.data;
};

export const createAdminCoupon = async (payload) => {
  const res = await api.post('/admin/coupons', payload);
  return res.data;
};

export const updateAdminCoupon = async (id, payload) => {
  const res = await api.put(`/admin/coupons/${id}`, payload);
  return res.data;
};

export const deleteAdminCoupon = async (id) => {
  const res = await api.delete(`/admin/coupons/${id}`);
  return res.data;
};

// Banners
export const getAdminBanners = async () => {
  const res = await api.get('/admin/banners');
  return res.data;
};

export const createAdminBanner = async (payload) => {
  const res = await api.post('/admin/banners', payload);
  return res.data;
};

export const updateAdminBanner = async (id, payload) => {
  const res = await api.put(`/admin/banners/${id}`, payload);
  return res.data;
};

export const deleteAdminBanner = async (id) => {
  const res = await api.delete(`/admin/banners/${id}`);
  return res.data;
};

// Videos
export const getAdminVideos = async () => {
  const res = await api.get('/admin/videos');
  return res.data;
};

export const createAdminVideo = async (payload) => {
  const res = await api.post('/admin/videos', payload);
  return res.data;
};

export const updateAdminVideo = async (id, payload) => {
  const res = await api.put(`/admin/videos/${id}`, payload);
  return res.data;
};

export const deleteAdminVideo = async (id) => {
  const res = await api.delete(`/admin/videos/${id}`);
  return res.data;
};

// Reviews
export const getAdminReviews = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      query.append(key, val);
    }
  });
  const res = await api.get(`/admin/reviews?${query.toString()}`);
  return res;
};

export const updateAdminReview = async (id, payload) => {
  const body = typeof payload === 'object' && payload !== null ? payload : { status: payload };
  const res = await api.patch(`/admin/reviews/${id}`, body);
  return res.data;
};

export const deleteAdminReview = async (id) => {
  const res = await api.delete(`/admin/reviews/${id}`);
  return res.data;
};

// Shop Settings
export const getShopSettings = async () => {
  const res = await api.get('/settings');
  return res.data;
};

export const updateShopSettings = async (payload) => {
  const res = await api.put('/admin/settings', payload);
  return res.data;
};

// In MC (Celebrity Looks & Seen on Icons)
export const getAdminCelebrityLooks = async () => {
  const res = await api.get('/admin/celebrity-looks');
  return res.data;
};

export const createAdminCelebrityLook = async (payload) => {
  const res = await api.post('/admin/celebrity-looks', payload);
  return res.data;
};

export const updateAdminCelebrityLook = async (id, payload) => {
  const res = await api.put(`/admin/celebrity-looks/${id}`, payload);
  return res.data;
};

export const deleteAdminCelebrityLook = async (id) => {
  const res = await api.delete(`/admin/celebrity-looks/${id}`);
  return res.data;
};

// Upcoming Collection Videos
export const getAdminUpcomingVideos = async () => {
  const res = await api.get('/admin/upcoming-videos');
  return res.data;
};

export const createAdminUpcomingVideo = async (payload) => {
  const res = await api.post('/admin/upcoming-videos', payload);
  return res.data;
};

export const updateAdminUpcomingVideo = async (id, payload) => {
  const res = await api.put(`/admin/upcoming-videos/${id}`, payload);
  return res.data;
};

export const deleteAdminUpcomingVideo = async (id) => {
  const res = await api.delete(`/admin/upcoming-videos/${id}`);
  return res.data;
};

// Admin Low-Stock Notifications
export const getAdminLowStockNotifications = async (params = {}) => {
  const query = new URLSearchParams();
  if (params.limit) query.append('limit', String(params.limit));
  if (params.unreadOnly) query.append('unreadOnly', 'true');
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const res = await api.get(`/admin/notifications/low-stock${suffix}`);
  return res.data;
};

export const getAdminLowStockUnreadCount = async () => {
  const res = await api.get('/admin/notifications/low-stock/unread-count');
  return res.data;
};

export const markAdminLowStockRead = async (id) => {
  const res = await api.patch(`/admin/notifications/low-stock/${id}/read`);
  return res.data;
};

export const markAllAdminLowStockRead = async () => {
  const res = await api.patch('/admin/notifications/low-stock/read-all');
  return res.data;
};


