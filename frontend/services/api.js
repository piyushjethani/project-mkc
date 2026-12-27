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

let inFlightRefresh = null;

async function refreshPersistentSession() {
  if (!inFlightRefresh) {
    inFlightRefresh = axios
      .post(
        `${api.defaults.baseURL}/auth/refresh`,
        {},
        { withCredentials: true }
      )
      .then((res) => {
        const nextToken = res?.data?.data?.accessToken;
        if (nextToken) {
          setApiAccessToken(nextToken);
        } else {
          setApiAccessToken(null);
        }
        return res;
      })
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}

// Response interceptor to unwrap data, silently renew expired access tokens, and normalize errors
api.interceptors.response.use(
  (response) => {
    if (response.data && response.data.success !== undefined) {
      return response.data;
    }
    return response.data;
  },
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const reqUrl = String(originalRequest?.url || '');
    const skipRefresh =
      !originalRequest ||
      originalRequest._retry ||
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/register') ||
      reqUrl.includes('/auth/refresh') ||
      reqUrl.includes('/auth/logout') ||
      reqUrl.includes('/admin-auth/');

    if (status === 401 && !skipRefresh) {
      originalRequest._retry = true;
      try {
        await refreshPersistentSession();
        if (originalRequest.headers?.Authorization) {
          delete originalRequest.headers.Authorization;
        }
        return api(originalRequest);
      } catch {
        // Refresh failed or session revoked — fall through to normalized error
      }
    }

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
