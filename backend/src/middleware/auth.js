import jwt from 'jsonwebtoken';
import prisma from '../config/prisma.js';
import { verifyToken, generateToken, getCookieOptions } from '../utils/token.js';
import { sendError } from '../utils/response.js';
import { AppError } from './errorHandler.js';
import { getSupabaseAnonClient, isSupabaseConfigured } from '../config/supabase.js';
import {
  ensureDefaultNotificationPreferences,
  getDefaultNotificationPreferences,
} from '../utils/consent.js';
import {
  PERSIST_REFRESH_COOKIE,
  clearStorefrontAuthCookies,
  rotatePersistentSession,
  setPersistentAuthCookies,
} from '../services/persistentSession.service.js';

function extractBearerToken(req) {
  if (!req.headers?.authorization) return null;
  const parts = req.headers.authorization.split(' ');
  if (parts.length === 2 && parts[0] === 'Bearer') {
    return parts[1].trim();
  }
  return null;
}

function sanitizeAvatarUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean || clean.length > 1000) return null;
  if (!/^https?:\/\//i.test(clean)) return null;
  return clean;
}

function resolveSupabaseProvider(sbUser) {
  const raw =
    sbUser?.app_metadata?.provider ||
    (Array.isArray(sbUser?.app_metadata?.providers) ? sbUser.app_metadata.providers[0] : null) ||
    (Array.isArray(sbUser?.identities) ? sbUser.identities[0]?.provider : null) ||
    'email';
  const clean = String(raw || 'email')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40);
  return clean || 'email';
}

/**
 * Ensure a corresponding row exists in MySQL `users` for a verified Supabase user.
 * Never trusts role metadata from client; defaults strictly to 'user'.
 * Never upgrades an existing user's role based on email or OAuth provider.
 */
export async function findOrCreateMySqlUserFromSupabase(sbUser, explicitFullName = null) {
  const email = String(sbUser?.email || '').trim().toLowerCase();
  if (!email) {
    throw new AppError(
      'Your account did not provide a verified email address. Please sign in with email and password.',
      400
    );
  }

  const fullName =
    explicitFullName ||
    sbUser?.user_metadata?.full_name ||
    sbUser?.user_metadata?.name ||
    email.split('@')[0] ||
    'Patron';
  const avatarUrl = sanitizeAvatarUrl(
    sbUser?.user_metadata?.avatar_url || sbUser?.user_metadata?.picture
  );
  const authProvider = resolveSupabaseProvider(sbUser);
  const rawPhone = String(sbUser?.user_metadata?.phone || '').replace(/\D/g, '').slice(-10);
  const phone = /^[6-9]\d{9}$/.test(rawPhone) ? rawPhone : null;

  let user = await prisma.user.findUnique({
    where: { supabaseUid: sbUser.id },
  });
  const supportsOAuthCols = Boolean(prisma?.user?.fields?.avatarUrl);

  async function hydrateOAuthMeta(targetUser) {
    if (!targetUser || supportsOAuthCols) return targetUser;
    const rows = await prisma.$queryRaw`
      SELECT avatar_url AS avatarUrl, auth_provider AS authProvider
      FROM users WHERE id = ${targetUser.id} LIMIT 1
    `.catch(() => []);
    const meta = Array.isArray(rows) ? rows[0] : null;
    return {
      ...targetUser,
      avatarUrl: meta?.avatarUrl ?? null,
      authProvider: meta?.authProvider ?? 'email',
    };
  }

  async function saveOAuthMetaRaw(targetUserId, { nextAvatar, nextProvider, onlyIfEmpty = true }) {
    if (supportsOAuthCols) return;
    if (onlyIfEmpty) {
      if (nextAvatar) {
        await prisma.$executeRaw`
          UPDATE users SET avatar_url = COALESCE(NULLIF(avatar_url, ''), ${nextAvatar})
          WHERE id = ${targetUserId}
        `.catch(() => {});
      }
      if (nextProvider) {
        await prisma.$executeRaw`
          UPDATE users SET auth_provider = ${nextProvider}
          WHERE id = ${targetUserId} AND (auth_provider IS NULL OR auth_provider = '')
        `.catch(() => {});
      }
    } else {
      await prisma.$executeRaw`
        UPDATE users SET avatar_url = ${nextAvatar || null}, auth_provider = ${nextProvider || 'email'}
        WHERE id = ${targetUserId}
      `.catch(() => {});
    }
  }

  if (user) {
    user = await hydrateOAuthMeta(user);
    const updateData = {};
    if (supportsOAuthCols && !user.avatarUrl && avatarUrl) updateData.avatarUrl = avatarUrl;
    if (!user.fullName && fullName) updateData.fullName = String(fullName).slice(0, 190);
    if (phone && !user.phone) updateData.phone = phone;
    if (Object.keys(updateData).length > 0) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: updateData,
      });
    }
    if (!supportsOAuthCols && !user.avatarUrl && avatarUrl) {
      await saveOAuthMetaRaw(user.id, { nextAvatar: avatarUrl, nextProvider: authProvider, onlyIfEmpty: true });
      user = await hydrateOAuthMeta(user);
    }
  } else {
    // Re-link if same verified email already existed in MySQL (never changes role)
    const byEmail = await prisma.user.findUnique({ where: { email } });
    if (byEmail) {
      const hydrated = await hydrateOAuthMeta(byEmail);
      user = await prisma.user.update({
        where: { id: byEmail.id },
        data: {
          supabaseUid: sbUser.id,
          ...(phone && !byEmail.phone ? { phone } : {}),
          ...(supportsOAuthCols && !hydrated.avatarUrl && avatarUrl ? { avatarUrl } : {}),
          ...(!byEmail.fullName && fullName ? { fullName: String(fullName).slice(0, 190) } : {}),
        },
      });
      if (!supportsOAuthCols && !hydrated.avatarUrl && avatarUrl) {
        await saveOAuthMetaRaw(user.id, { nextAvatar: avatarUrl, nextProvider: authProvider, onlyIfEmpty: true });
      }
      user = await hydrateOAuthMeta(user);
    }
  }

  if (!user) {
    try {
      user = await prisma.user.create({
        data: {
          supabaseUid: sbUser.id,
          email,
          fullName: String(fullName).slice(0, 190),
          phone,
          ...(supportsOAuthCols ? { avatarUrl, authProvider } : {}),
          role: 'user', // Strictly forced to customer role
        },
      });
      if (!supportsOAuthCols) {
        await saveOAuthMetaRaw(user.id, { nextAvatar: avatarUrl, nextProvider: authProvider, onlyIfEmpty: false });
        user = await hydrateOAuthMeta(user);
      }
    } catch (createErr) {
      // Idempotency guard against concurrent OAuth callback requests for the same new user
      if (createErr?.code === 'P2002') {
        const found =
          (await prisma.user.findUnique({ where: { supabaseUid: sbUser.id } })) ||
          (await prisma.user.findUnique({ where: { email } }));
        user = found ? await hydrateOAuthMeta(found) : null;
      }
      if (!user) throw createErr;
    }
  }

  return user;
}

export async function findOrLinkCustomerForUser(user) {
  if (!user?.email) return null;
  const cleanPhone =
    user.phone && /^[6-9]\d{9}$/.test(String(user.phone).replace(/\D/g, '').slice(-10))
      ? String(user.phone).replace(/\D/g, '').slice(-10)
      : null;

  let customer = await prisma.customer.findFirst({
    where: { email: user.email },
  });

  if (!customer && cleanPhone) {
    const byPhone = await prisma.customer.findUnique({ where: { phone: cleanPhone } });
    // Only link by phone when the existing customer record has no conflicting email owner
    const hasDifferentEmailOwner =
      Boolean(byPhone?.email) &&
      byPhone.email.trim().toLowerCase() !== user.email.trim().toLowerCase();
    if (byPhone && !hasDifferentEmailOwner) {
      customer = await prisma.customer.update({
        where: { id: byPhone.id },
        data: {
          email: byPhone.email || user.email,
          name: byPhone.name || user.fullName || user.email.split('@')[0],
          ...(!byPhone.profilePhoto && user.avatarUrl ? { profilePhoto: user.avatarUrl } : {}),
        },
      });
    }
  }

  if (customer) {
    const patch = {};
    if (cleanPhone && !customer.phone) {
      const taken = await prisma.customer.findUnique({ where: { phone: cleanPhone } });
      if (!taken) patch.phone = cleanPhone;
    }
    if (!customer.profilePhoto && user.avatarUrl) {
      patch.profilePhoto = user.avatarUrl;
    }
    if (!customer.name && user.fullName) {
      patch.name = user.fullName;
    }
    if (Object.keys(patch).length > 0) {
      customer = await prisma.customer.update({
        where: { id: customer.id },
        data: patch,
      });
    }
    customer = await ensureDefaultNotificationPreferences(customer, {
      phone: cleanPhone || customer.phone,
    });
  }

  if (!customer) {
    let safePhone = cleanPhone;
    if (safePhone) {
      const taken = await prisma.customer.findUnique({ where: { phone: safePhone } });
      if (taken) safePhone = null;
    }
    try {
      customer = await prisma.customer.create({
        data: {
          name: user.fullName || user.email.split('@')[0],
          email: user.email,
          phone: safePhone,
          profilePhoto: user.avatarUrl || null,
          ...getDefaultNotificationPreferences({ phone: safePhone }),
        },
      });
    } catch (createErr) {
      // Idempotency guard against concurrent requests
      if (createErr?.code === 'P2002') {
        customer = await prisma.customer.findFirst({ where: { email: user.email } });
      }
      if (!customer) throw createErr;
    }
  }
  return customer;
}

/**
 * Verify a Supabase JWT using Supabase Auth and load user + role from MySQL `users`.
 */
export async function resolveSupabaseUser(token) {
  if (!token || !isSupabaseConfigured()) return null;
  try {
    const supabase = getSupabaseAnonClient();
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) return null;
    const mysqlUser = await findOrCreateMySqlUserFromSupabase(data.user);
    if (mysqlUser?.isDisabled) return null;
    return mysqlUser;
  } catch {
    return null;
  }
}

export async function resolvePersistentSessionFallback(req, res = null) {
  if (req?._persistentSessionChecked) {
    return req._persistentSessionResult || null;
  }
  const rawRefresh = req?.cookies?.[PERSIST_REFRESH_COOKIE];
  if (!rawRefresh) {
    req._persistentSessionChecked = true;
    req._persistentSessionResult = null;
    return null;
  }

  const rotated = await rotatePersistentSession({ rawRefreshToken: rawRefresh, req });
  req._persistentSessionChecked = true;

  if (!rotated?.valid) {
    if (res) {
      clearStorefrontAuthCookies(res);
    }
    req._persistentSessionResult = null;
    return null;
  }

  if (res) {
    setPersistentAuthCookies(res, {
      persistentRefreshToken: rotated.rawRefreshToken || null,
      user: rotated.user || null,
      customer: rotated.customer || null,
    });
  }

  req._persistentSessionResult = rotated;
  return rotated;
}

export async function resolveSupabaseWithRefresh(req, res) {
  const refreshToken = req?.cookies?.mc_refresh_token;
  if (!refreshToken || !isSupabaseConfigured()) return null;
  try {
    const supabase = getSupabaseAnonClient();
    if (typeof supabase.auth.refreshSession !== 'function') return null;
    const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data?.user || !data?.session?.access_token) return null;

    const mysqlUser = await findOrCreateMySqlUserFromSupabase(data.user);
    if (mysqlUser?.isDisabled) return null;
    if (res && typeof res.cookie === 'function') {
      const opts = getCookieOptions();
      res.cookie('mc_access_token', data.session.access_token, opts);
      if (data.session.refresh_token) {
        res.cookie('mc_refresh_token', data.session.refresh_token, opts);
      }
    }
    return mysqlUser;
  } catch {
    return null;
  }
}

export async function resolveLegacyAdmin(token) {
  if (!token) return null;
  try {
    const decoded = verifyToken(token);
    if (!decoded?.id || decoded.type === 'CUSTOMER' || decoded.tokenKind === 'ROLE_COOKIE') {
      return null;
    }
    const admin = await prisma.admin.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
      },
    });
    if (!admin || !admin.isActive) return null;
    return admin;
  } catch {
    return null;
  }
}

const CUSTOMER_PUBLIC_SELECT = {
  id: true,
  name: true,
  phone: true,
  email: true,
  gender: true,
  profilePhoto: true,
  notifyEmailOrders: true,
  notifySmsOrders: true,
  notifyOffers: true,
  whatsappNumber: true,
  notifyEmailNewProduct: true,
  notifyEmailNewOffer: true,
  notifyEmailPromo: true,
  notifyWhatsappNewProduct: true,
  notifyWhatsappNewOffer: true,
  notifyWhatsappPromo: true,
  emailUnsubscribedAt: true,
  whatsappOptOutAt: true,
  address: true,
  city: true,
  state: true,
  pincode: true,
  lastLoginAt: true,
};

/**
 * Verify either a Supabase JWT (loads user & role from MySQL `users`)
 * or a legacy local Admin JWT (sets req.admin & req.user).
 */
export const requireAuth = async (req, res, next) => {
  try {
    const bearerToken = extractBearerToken(req);
    const supabaseCookieToken = req.cookies?.mc_access_token;
    const legacyAdminCookieToken = req.cookies?.token;

    const primaryToken =
      bearerToken ||
      supabaseCookieToken ||
      req.cookies?.mc_refresh_token ||
      req.cookies?.[PERSIST_REFRESH_COOKIE] ||
      legacyAdminCookieToken;

    if (!primaryToken) {
      return sendError(res, {
        message: 'Authentication required. Please log in.',
        statusCode: 401,
      });
    }

    // 1. Fast-path local Admin JWT when present so admin uploads/APIs never stall waiting on Supabase
    const localBearerAdmin = await resolveLegacyAdmin(bearerToken);
    if (localBearerAdmin) {
      req.admin = localBearerAdmin;
      req.user = {
        id: localBearerAdmin.id,
        supabaseUid: null,
        email: localBearerAdmin.email,
        fullName: localBearerAdmin.name,
        role: 'admin',
        isLegacyAdmin: true,
      };
      return next();
    }

    // 2. Try Supabase JWT + MySQL `users` table (with transparent refresh fallback)
    const sbTokenCandidate = bearerToken || supabaseCookieToken;
    const refreshCookie = req.cookies?.mc_refresh_token;
    if (sbTokenCandidate || refreshCookie) {
      let mysqlUser = sbTokenCandidate ? await resolveSupabaseUser(sbTokenCandidate) : null;
      if (!mysqlUser && !bearerToken && refreshCookie) {
        mysqlUser = await resolveSupabaseWithRefresh(req, res);
      }
      if (mysqlUser) {
        req.user = mysqlUser;
        if (mysqlUser.role === 'admin') {
          req.admin = {
            id: String(mysqlUser.id),
            email: mysqlUser.email,
            name: mysqlUser.fullName,
            role: 'SUPER_ADMIN',
            isActive: true,
          };
        } else if (legacyAdminCookieToken) {
          // Honor verified Admin Portal session cookie when storefront user session co-exists
          const legacyAdmin = await resolveLegacyAdmin(legacyAdminCookieToken);
          if (legacyAdmin) {
            req.admin = legacyAdmin;
          }
        }
        return next();
      }
    }

    // 3. Lifetime persistent MySQL session fallback (rotates opaque refresh token)
    if (!bearerToken && req.cookies?.[PERSIST_REFRESH_COOKIE]) {
      const persistent = await resolvePersistentSessionFallback(req, res);
      if (persistent?.user) {
        req.user = persistent.user;
        if (persistent.user.role === 'admin') {
          req.admin = {
            id: String(persistent.user.id),
            email: persistent.user.email,
            name: persistent.user.fullName,
            role: 'SUPER_ADMIN',
            isActive: true,
          };
        } else if (legacyAdminCookieToken) {
          const legacyAdmin = await resolveLegacyAdmin(legacyAdminCookieToken);
          if (legacyAdmin) {
            req.admin = legacyAdmin;
          }
        }
        return next();
      }
      // If a persistent cookie was present and invalid/revoked, do not fall back to role cookie
      return sendError(res, {
        message: 'Invalid or revoked session. Please log in again.',
        statusCode: 401,
      });
    }

    // 4. Fallback: signed customer role cookie (when no persistent refresh cookie is present)
    const roleCookieToken = req.cookies?.mc_role_token;
    if (roleCookieToken) {
      try {
        const roleSecret =
          (process.env.AUTH_COOKIE_SECRET || process.env.JWT_SECRET || '').trim().length >= 32
            ? (process.env.AUTH_COOKIE_SECRET || process.env.JWT_SECRET).trim()
            : 'dev_only_auth_cookie_secret_change_me_2026_32chars';
        const decodedRole = jwt.verify(roleCookieToken, roleSecret);
        if (decodedRole?.tokenKind === 'ROLE_COOKIE' && decodedRole?.id && decodedRole?.role === 'user') {
          const mysqlUser = await prisma.user.findUnique({ where: { id: decodedRole.id } });
          if (mysqlUser && !mysqlUser.isDisabled && mysqlUser.role === 'user') {
            req.user = mysqlUser;
            return next();
          }
        }
      } catch {
        // Invalid or expired role cookie
      }
    }

    // 4. Fallback: legacy local Admin JWT cookie
    const admin = await resolveLegacyAdmin(legacyAdminCookieToken);
    if (admin) {
      req.admin = admin;
      req.user = {
        id: admin.id,
        supabaseUid: null,
        email: admin.email,
        fullName: admin.name,
        role: 'admin',
        isLegacyAdmin: true,
      };
      return next();
    }

    return sendError(res, {
      message: 'Invalid or expired session. Please log in again.',
      statusCode: 401,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Require verified MySQL role === 'admin' (blocks regular 'user' accounts with 403).
 */
export const requireAdmin = (req, res, next) => {
  const isAdmin =
    req.user?.role === 'admin' ||
    (req.admin && ['SUPER_ADMIN', 'STAFF'].includes(req.admin.role));

  if (!req.user && !req.admin) {
    return sendError(res, {
      message: 'Authentication required.',
      statusCode: 401,
    });
  }

  if (!isAdmin) {
    return sendError(res, {
      message: 'Forbidden. Admin privileges are required to access this resource.',
      statusCode: 403,
    });
  }

  return next();
};

export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.admin && !req.user) {
      return sendError(res, {
        message: 'Authentication required.',
        statusCode: 401,
      });
    }

    if (req.user?.role === 'admin') {
      return next();
    }

    if (!req.admin || !allowedRoles.includes(req.admin.role)) {
      return sendError(res, {
        message: 'Forbidden. You do not have permission to access this resource.',
        statusCode: 403,
      });
    }

    return next();
  };
};

export async function resolveCustomerFromRequest(req, res = null) {
  const bearerToken = extractBearerToken(req);
  const customerCookie = req.cookies?.customer_token;
  const supabaseCookie = req.cookies?.mc_access_token;

  // 1. Short-lived local customer access JWT
  const localCandidate = customerCookie || bearerToken;
  if (localCandidate) {
    try {
      const decoded = verifyToken(localCandidate);
      if (decoded?.type === 'CUSTOMER' && decoded?.id) {
        const customer = await prisma.customer.findUnique({
          where: { id: decoded.id },
          select: CUSTOMER_PUBLIC_SELECT,
        });
        if (customer) {
          // Verify user is not disabled if a linked user exists
          if (customer.email) {
            const linkedUser = await prisma.user.findUnique({
              where: { email: customer.email },
              select: { isDisabled: true },
            }).catch(() => null);
            if (linkedUser?.isDisabled) {
              if (res) clearStorefrontAuthCookies(res);
              return null;
            }
          }
          return customer;
        }
      }
    } catch {
      // Short-lived customer_token expired or invalid; fall through to persistent refresh
    }
  }

  // 2. Lifetime persistent MySQL session (rotates opaque refresh token & issues fresh 30m customer_token)
  if (!bearerToken && req.cookies?.[PERSIST_REFRESH_COOKIE]) {
    const persistent = await resolvePersistentSessionFallback(req, res);
    if (persistent?.customer?.id) {
      return prisma.customer.findUnique({
        where: { id: persistent.customer.id },
        select: CUSTOMER_PUBLIC_SELECT,
      });
    }
    if (persistent?.user) {
      const linked = await findOrLinkCustomerForUser(persistent.user);
      if (linked) {
        return prisma.customer.findUnique({
          where: { id: linked.id },
          select: CUSTOMER_PUBLIC_SELECT,
        });
      }
    }
    return null;
  }

  // 3. Supabase authenticated user linked to a Customer profile (with refresh fallback)
  const sbCandidate = bearerToken || supabaseCookie;
  let mysqlUser = sbCandidate ? await resolveSupabaseUser(sbCandidate) : null;
  if (!mysqlUser && !bearerToken && req.cookies?.mc_refresh_token) {
    mysqlUser = await resolveSupabaseWithRefresh(req, res);
  }
  if (mysqlUser && !mysqlUser.isDisabled) {
    const linked = await findOrLinkCustomerForUser(mysqlUser);
    if (linked) {
      if (res && typeof res.cookie === 'function' && !customerCookie) {
        const customerJwt = generateToken(
          {
            id: linked.id,
            phone: linked.phone || null,
            type: 'CUSTOMER',
          },
          '30m'
        );
        res.cookie('customer_token', customerJwt, getCookieOptions());
      }
      return prisma.customer.findUnique({
        where: { id: linked.id },
        select: CUSTOMER_PUBLIC_SELECT,
      });
    }
  }

  return null;
}

export const requireCustomerAuth = async (req, res, next) => {
  try {
    const customer = await resolveCustomerFromRequest(req, res);
    if (!customer) {
      return sendError(res, {
        message: 'Please sign in to your account to continue.',
        statusCode: 401,
      });
    }

    req.customer = customer;
    return next();
  } catch (error) {
    return next(error);
  }
};

export const optionalCustomerAuth = async (req, res, next) => {
  try {
    const customer = await resolveCustomerFromRequest(req, res);
    if (customer) {
      req.customer = customer;
    }
    return next();
  } catch (error) {
    return next(error);
  }
};
