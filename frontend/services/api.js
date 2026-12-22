import axios from 'axios';

let runtimeAccessToken = null;

export function setApiAccessToken(token) {
  runtimeAccessToken = token || null;
}

export function getApiAccessToken() {
  return runtimeAccessToken;
}

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach Supabase Bearer token automatically and strip JSON Content-Type for FormData
api.interceptors.request.use((config) => {
  if (runtimeAccessToken && !config.headers?.Authorization) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${runtimeAccessToken}`;
  }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData && config.headers) {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
    } else {
      delete config.headers['Content-Type'];
    }
  }
  return config;
});

// Response interceptor to unwrap data and normalize errors
api.interceptors.response.use(
  (response) => {
    if (response.data && response.data.success !== undefined) {
      return response.data;
    }
    return response.data;
  },
  (error) => {
    const errorMsg =
      error.response?.data?.message ||
      error.message ||
      'An unexpected network error occurred.';

    return Promise.reject({
      message: errorMsg,
      errors: error.response?.data?.errors,
      status: error.response?.status,
      code: error.code,
      name: error.name,
      isCanceled: error.name === 'CanceledError' || error.code === 'ERR_CANCELED',
    });
  }
);

export default api;
