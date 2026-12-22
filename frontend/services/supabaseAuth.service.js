import api, { setApiAccessToken } from './api';

export async function registerUser({
  fullName,
  email,
  phone,
  password,
  confirmPassword,
  emailMarketingConsent = false,
  whatsappMarketingConsent = false,
}) {
  const res = await api.post('/auth/register', {
    fullName,
    email,
    phone,
    password,
    confirmPassword,
    emailMarketingConsent: Boolean(emailMarketingConsent),
    whatsappMarketingConsent: Boolean(whatsappMarketingConsent),
  });
  if (res.data?.accessToken) {
    setApiAccessToken(res.data.accessToken);
  }
  return res;
}

export async function loginUser({ email, password }) {
  const res = await api.post('/auth/login', { email, password });
  if (res.data?.accessToken) {
    setApiAccessToken(res.data.accessToken);
  }
  return res;
}

export async function forgotPasswordRequest(email) {
  return api.post('/auth/forgot-password', { email });
}

export async function resetPasswordRequest({ password, confirmPassword, accessToken }) {
  return api.post('/auth/reset-password', {
    password,
    confirmPassword,
    accessToken,
  });
}

export async function syncSupabaseSession(accessToken, refreshToken) {
  setApiAccessToken(accessToken);
  const res = await api.post('/auth/session', {
    accessToken,
    ...(refreshToken ? { refreshToken } : {}),
  });
  return res;
}

export async function getAuthMe() {
  return api.get('/auth/me');
}

export async function getSessionStatus() {
  return api.get('/auth/session-status');
}

export async function logoutUser() {
  setApiAccessToken(null);
  return api.post('/auth/logout');
}

// Unified WhatsApp OTP & Email OTP Authentication
export async function sendAuthOtp({ channel = 'WHATSAPP', purpose = 'LOGIN', phone, email, fullName }) {
  return api.post('/auth/whatsapp/send-otp', {
    channel,
    purpose,
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
    ...(fullName ? { fullName } : {}),
  });
}

export async function verifyAuthOtp({ channel = 'WHATSAPP', purpose = 'LOGIN', phone, email, otp, fullName, password }) {
  const res = await api.post('/auth/whatsapp/verify-otp', {
    channel,
    purpose,
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
    otp,
    ...(fullName ? { fullName } : {}),
    ...(password ? { password } : {}),
  });
  if (res.data?.accessToken) {
    setApiAccessToken(res.data.accessToken);
  }
  return res;
}

export async function registerWithOtpApi({ channel = 'WHATSAPP', fullName, phone, email, otp, password }) {
  const res = await api.post('/auth/whatsapp/register', {
    channel,
    fullName,
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
    ...(otp ? { otp } : {}),
    ...(password ? { password } : {}),
  });
  if (res.data?.accessToken) {
    setApiAccessToken(res.data.accessToken);
  }
  return res;
}

export async function forgotPasswordSendOtpApi({ channel = 'WHATSAPP', phone, email }) {
  return api.post('/auth/whatsapp/forgot-password/send-otp', {
    channel,
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
  });
}

export async function forgotPasswordVerifyOtpApi({ channel = 'WHATSAPP', phone, email, otp }) {
  return api.post('/auth/whatsapp/forgot-password/verify-otp', {
    channel,
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
    otp,
  });
}

export async function resetPasswordWithOtpApi({ resetToken, password, confirmPassword }) {
  return api.post('/auth/whatsapp/reset-password', {
    resetToken,
    password,
    confirmPassword,
  });
}

// Admin-only Users Directory
export async function getAdminUsers(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, v);
  });
  return api.get(`/admin/users?${qs.toString()}`);
}

export async function updateAdminUserRole(userId, role) {
  return api.patch(`/admin/users/${userId}/role`, { role });
}
