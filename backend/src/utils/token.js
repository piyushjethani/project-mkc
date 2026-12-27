import jwt from 'jsonwebtoken';

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '30m';
// Browser-capped maximum cookie lifetime (400 days), renewed slidingly on every activity/refresh
export const PERSISTENT_COOKIE_MAX_AGE_MS = 400 * 24 * 60 * 60 * 1000;

export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (secret && String(secret).trim().length >= 32) {
    return String(secret).trim();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be configured with a strong value (32+ chars) in production.');
  }
  // Development/test fallback only. Never use in production.
  return 'dev_only_muskan_jwt_secret_change_me_2026_32chars';
};

export const getCookieSigningSecret = () => {
  const secret = process.env.AUTH_COOKIE_SECRET || process.env.JWT_SECRET;
  if (secret && String(secret).trim().length >= 32) {
    return String(secret).trim();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'AUTH_COOKIE_SECRET or JWT_SECRET must be configured with a strong value (32+ chars) in production.'
    );
  }
  return 'dev_only_auth_cookie_secret_change_me_2026_32chars';
};

/**
 * Generate a short-lived JWT access token
 * @param {object} payload
 * @param {string} [expiresIn]
 * @returns {string} token
 */
export const generateToken = (payload, expiresIn = JWT_EXPIRES_IN) => {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn,
  });
};

/**
 * Verify a JWT token
 * @param {string} token
 * @returns {object} decoded payload
 */
export const verifyToken = (token) => {
  return jwt.verify(token, getJwtSecret());
};

/**
 * Cookie options for auth/session cookies (400-day sliding persistence)
 */
export const getCookieOptions = (overrides = {}) => {
  const isProd = process.env.NODE_ENV === 'production';
  const sameSite = (process.env.COOKIE_SAMESITE || (isProd ? 'none' : 'lax')).toLowerCase();
  return {
    httpOnly: true,
    secure: isProd || sameSite === 'none',
    sameSite,
    maxAge: PERSISTENT_COOKIE_MAX_AGE_MS,
    path: '/',
    ...overrides,
  };
};
