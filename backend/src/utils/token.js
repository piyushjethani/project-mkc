import jwt from 'jsonwebtoken';

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

const getJwtSecret = () => {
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

/**
 * Generate a JWT token
 * @param {object} payload
 * @returns {string} token
 */
export const generateToken = (payload) => {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: JWT_EXPIRES_IN,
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
 * Cookie options for auth/session cookies
 */
export const getCookieOptions = () => {
  const isProd = process.env.NODE_ENV === 'production';
  const sameSite = (process.env.COOKIE_SAMESITE || (isProd ? 'none' : 'lax')).toLowerCase();
  return {
    httpOnly: true,
    secure: isProd || sameSite === 'none',
    sameSite,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
    path: '/',
  };
};
