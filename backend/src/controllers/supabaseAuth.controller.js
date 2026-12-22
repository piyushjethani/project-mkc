import jwt from 'jsonwebtoken';
import prisma from '../config/prisma.js';
import {
  getSupabaseAdminClient,
  getSupabaseAnonClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from '../config/supabase.js';
import { generateToken, getCookieOptions } from '../utils/token.js';
import { buildRegistrationConsentData } from '../utils/consent.js';
import { sendError, sendSuccess } from '../utils/response.js';
import {
  findOrCreateMySqlUserFromSupabase,
  findOrLinkCustomerForUser,
  resolveSupabaseUser,
  resolveSupabaseWithRefresh,
  resolveCustomerFromRequest,
} from '../middleware/auth.js';

const FRONTEND_URL = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');

const getCookieSigningSecret = () => {
  const secret = process.env.AUTH_COOKIE_SECRET || process.env.JWT_SECRET;
  if (secret && String(secret).trim().length >= 32) return String(secret).trim();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_COOKIE_SECRET or JWT_SECRET must be configured with a strong value (32+ chars) in production.');
  }
  return 'dev_only_auth_cookie_secret_change_me_2026_32chars';
};

function signEdgeRoleCookie(user) {
  return jwt.sign(
    {
      sub: String(user.supabaseUid || user.id),
      id: user.id,
      email: user.email,
      role: user.role,
      tokenKind: 'ROLE_COOKIE',
    },
    getCookieSigningSecret(),
    { expiresIn: '7d' }
  );
}

function setSupabaseSessionCookies(res, { accessToken, refreshToken, user, customer } = {}) {
  const opts = getCookieOptions();
  if (accessToken) {
    res.cookie('mc_access_token', accessToken, opts);
  }
  if (refreshToken) {
    res.cookie('mc_refresh_token', refreshToken, opts);
  }
  if (customer?.id) {
    const customerJwt = generateToken({
      id: customer.id,
      phone: customer.phone || null,
      type: 'CUSTOMER',
    });
    res.cookie('customer_token', customerJwt, opts);
  }
  if (user) {
    res.cookie('mc_role_token', signEdgeRoleCookie(user), opts);
    if (typeof res.cookie === 'function') {
      res.cookie('mc_customer_session', '1', {
        ...opts,
        httpOnly: false,
      });
    }
  }
}

function clearStorefrontAuthCookies(res) {
  const baseOpts = { ...getCookieOptions(), maxAge: 0 };
  res.clearCookie('mc_access_token', baseOpts);
  res.clearCookie('mc_refresh_token', baseOpts);
  res.clearCookie('mc_role_token', baseOpts);
  res.clearCookie('customer_token', baseOpts);
  res.clearCookie('mc_customer_session', { ...baseOpts, httpOnly: false });
}

function clearAllAuthCookies(res) {
  const baseOpts = { ...getCookieOptions(), maxAge: 0 };
  clearStorefrontAuthCookies(res);
  res.clearCookie('token', baseOpts);
}

function isTransientSupabaseError(error) {
  if (!error) return false;
  const errName = String(error?.name || '').toLowerCase();
  const errCode = String(error?.code || '').toLowerCase();
  const causeCode = String(error?.cause?.code || '').toLowerCase();
  const errMsg = String(error?.message || '').toLowerCase();
  const errStatus = Number(error?.status || 0);

  return (
    errStatus >= 500 ||
    errName.includes('retryablefetch') ||
    errCode.includes('timeout') ||
    causeCode.includes('timeout') ||
    causeCode.includes('econnreset') ||
    causeCode.includes('eai_again') ||
    errMsg.includes('fetch failed') ||
    errMsg.includes('timeout') ||
    errMsg.includes('enotfound') ||
    errMsg.includes('econnreset') ||
    errMsg.includes('network')
  );
}

function serializeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    supabaseUid: user.supabaseUid,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone || null,
    avatarUrl: user.avatarUrl || null,
    authProvider: user.authProvider || 'email',
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/**
 * POST /api/auth/register
 * Create account in Supabase Auth, then mirror user in MySQL `users` with role = 'user'.
 */
export const register = async (req, res, next) => {
  try {
    if (!isSupabaseConfigured()) {
      return sendError(res, {
        message:
          'Authentication service is not configured yet. Please add SUPABASE_URL and SUPABASE_ANON_KEY.',
        statusCode: 503,
      });
    }

    const {
      fullName,
      email,
      phone,
      password,
      emailMarketingConsent = false,
      whatsappMarketingConsent = false,
    } = req.body;
    const supabase = getSupabaseAnonClient();

    let sbUser = null;
    let sbSession = null;

    const signUpRes = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, phone },
        emailRedirectTo: `${FRONTEND_URL}/login`,
      },
    });

    if (signUpRes.error) {
      const errCode = signUpRes.error.code || '';
      const errMsg = String(signUpRes.error.message || '');
      console.warn('[Supabase Register]', {
        status: signUpRes.error.status,
        code: errCode,
        message: errMsg,
      });

      const isRateLimited =
        errCode === 'over_email_send_rate_limit' || signUpRes.error.status === 429;

      if (isRateLimited && isSupabaseAdminConfigured()) {
        const supabaseAdmin = getSupabaseAdminClient();
        const adminCreateRes = await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName, phone },
        });

        if (adminCreateRes.error) {
          const adminErrMsg = String(adminCreateRes.error.message || '').toLowerCase();
          if (
            adminErrMsg.includes('already') ||
            adminErrMsg.includes('exists') ||
            adminCreateRes.error.code === 'email_exists'
          ) {
            return sendError(res, {
              message:
                'Unable to complete registration. If you already have an account, please log in or reset your password.',
              statusCode: 409,
            });
          }
          return sendError(res, {
            message:
              adminCreateRes.error.message ||
              'Unable to complete registration. Please try again.',
            statusCode: 400,
          });
        }

        sbUser = adminCreateRes.data?.user || null;
        const signInRes = await supabase.auth.signInWithPassword({ email, password });
        if (!signInRes.error && signInRes.data?.session) {
          sbSession = signInRes.data.session;
        }
      } else if (isRateLimited) {
        return sendError(res, {
          message:
            'Too many verification emails sent right now. Please wait a few minutes and try again.',
          statusCode: 429,
        });
      } else if (errMsg.toLowerCase().includes('already registered')) {
        return sendError(res, {
          message:
            'Unable to complete registration. If you already have an account, please log in or reset your password.',
          statusCode: 409,
        });
      } else {
        return sendError(res, {
          message: 'Unable to complete registration. Please check your details and try again.',
          statusCode: 400,
        });
      }
    } else {
      sbUser = signUpRes.data?.user || null;
      sbSession = signUpRes.data?.session || null;

      // If Supabase returned an unconfirmed user (no session), auto-confirm via Admin API
      // so the customer can sign in immediately without being blocked by confirmation links.
      if (
        !sbSession &&
        sbUser?.id &&
        (!Array.isArray(sbUser.identities) || sbUser.identities.length > 0) &&
        isSupabaseAdminConfigured()
      ) {
        try {
          const supabaseAdmin = getSupabaseAdminClient();
          await supabaseAdmin.auth.admin.updateUserById(sbUser.id, {
            email_confirm: true,
          });
          const signInRes = await supabase.auth.signInWithPassword({ email, password });
          if (!signInRes.error && signInRes.data?.session) {
            sbSession = signInRes.data.session;
          }
        } catch (confirmErr) {
          console.warn('[Supabase Register] Auto-confirm fallback failed:', confirmErr?.message);
        }
      }
    }

    // Supabase returns empty identities when email is already registered under email-confirmation mode
    if (!sbUser || (Array.isArray(sbUser.identities) && sbUser.identities.length === 0)) {
      return sendError(res, {
        message:
          'Unable to complete registration. If you already have an account, please log in or reset your password.',
        statusCode: 409,
      });
    }

    let mysqlUser;
    try {
      const existingByEmail = await prisma.user.findUnique({ where: { email } });
      if (existingByEmail && existingByEmail.supabaseUid !== sbUser.id && isSupabaseAdminConfigured()) {
        // Re-link only if old Supabase user no longer exists in Supabase Auth
        const oldCheck = await getSupabaseAdminClient()
          .auth.admin.getUserById(existingByEmail.supabaseUid)
          .catch(() => ({ data: { user: null } }));
        if (!oldCheck?.data?.user) {
          mysqlUser = await prisma.user.update({
            where: { id: existingByEmail.id },
            data: {
              supabaseUid: sbUser.id,
              fullName,
              phone,
              role: 'user',
            },
          });
        }
      }

      if (!mysqlUser) {
        mysqlUser = await prisma.user.create({
          data: {
            supabaseUid: sbUser.id,
            email,
            fullName,
            phone,
            role: 'user', // Strictly forced server-side
          },
        });
      }
      const customer = await findOrLinkCustomerForUser(mysqlUser);
    } catch (dbErr) {
      // Roll back newly created Supabase auth account if MySQL sync fails
      if (isSupabaseAdminConfigured()) {
        try {
          await getSupabaseAdminClient().auth.admin.deleteUser(sbUser.id);
        } catch (rollbackErr) {
          console.error('[Supabase Rollback Failed]', rollbackErr.message);
        }
      }
      if (dbErr?.code === 'P2002') {
        return sendError(res, {
          message:
            'Unable to complete registration. If you already have an account, please log in.',
          statusCode: 409,
        });
      }
      throw dbErr;
    }

    let linkedCustomer = await findOrLinkCustomerForUser(mysqlUser);
    if (linkedCustomer?.id && (emailMarketingConsent || whatsappMarketingConsent)) {
      const consentData = buildRegistrationConsentData({
        emailMarketingConsent,
        whatsappMarketingConsent,
        whatsappNumber: phone || linkedCustomer.phone || null,
        hasEmail: Boolean(email || linkedCustomer.email),
        source: 'REGISTRATION',
      });
      if (Object.keys(consentData).length > 0) {
        linkedCustomer = await prisma.customer.update({
          where: { id: linkedCustomer.id },
          data: consentData,
        });
      }
    }
    const accessToken = sbSession?.access_token || null;
    const refreshToken = sbSession?.refresh_token || null;
    if (accessToken) {
      setSupabaseSessionCookies(res, {
        accessToken,
        refreshToken,
        user: mysqlUser,
        customer: linkedCustomer,
      });
    }

    return sendSuccess(res, {
      statusCode: 201,
      message: accessToken
        ? 'Account created successfully.'
        : 'Account created. Please verify your email address before signing in.',
      data: {
        user: serializeUser(mysqlUser),
        customer: linkedCustomer || null,
        role: mysqlUser.role,
        accessToken,
        refreshToken,
        requiresEmailVerification: !accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/login
 * Authenticate via Supabase Auth, then load authoritative role from MySQL `users`.
 */
export const login = async (req, res, next) => {
  try {
    if (!isSupabaseConfigured()) {
      return sendError(res, {
        message:
          'Authentication service is not configured yet. Please add SUPABASE_URL and SUPABASE_ANON_KEY.',
        statusCode: 503,
      });
    }

    const { email, password } = req.body;
    const supabase = getSupabaseAnonClient();

    let { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    // If user was created earlier without email confirmation, auto-confirm and retry password verification
    if (error) {
      const preCode = String(error?.code || '').toLowerCase();
      const preMsg = String(error?.message || '').toLowerCase();
      if (
        (preCode === 'email_not_confirmed' ||
          preMsg.includes('email not confirmed') ||
          preMsg.includes('confirm your email')) &&
        isSupabaseAdminConfigured()
      ) {
        try {
          const cleanEmail = String(email || '').trim().toLowerCase();
          const existingMysqlUser = await prisma.user.findUnique({
            where: { email: cleanEmail },
            select: { supabaseUid: true, role: true },
          });
          if (existingMysqlUser?.supabaseUid && existingMysqlUser.role !== 'admin') {
            await getSupabaseAdminClient().auth.admin.updateUserById(
              existingMysqlUser.supabaseUid,
              { email_confirm: true }
            );
            const retryRes = await supabase.auth.signInWithPassword({ email, password });
            data = retryRes.data;
            error = retryRes.error;
          }
        } catch (confirmErr) {
          console.warn('[Supabase Login] Auto-confirm retry failed:', confirmErr?.message);
        }
      }
    }

    if (error || !data?.user || !data?.session?.access_token) {
      const errCode = String(error?.code || '').toLowerCase();
      const errMsg = String(error?.message || '').toLowerCase();
      const errStatus = Number(error?.status || 0);

      console.warn('[Supabase Login]', {
        status: errStatus,
        code: errCode,
        name: error?.name || null,
        causeCode: error?.cause?.code || null,
        message: error?.message || 'Missing user/session',
      });

      if (
        errCode === 'email_not_confirmed' ||
        errMsg.includes('email not confirmed') ||
        errMsg.includes('confirm your email')
      ) {
        return sendError(res, {
          message:
            'Please verify your email address before signing in. Check your inbox (and spam folder) for the confirmation link.',
          statusCode: 403,
        });
      }

      if (errStatus === 429 || errCode === 'over_request_rate_limit' || errMsg.includes('rate limit')) {
        return sendError(res, {
          message: 'Too many login attempts. Please wait a minute and try again.',
          statusCode: 429,
        });
      }

      if (isTransientSupabaseError(error)) {
        return sendError(res, {
          message:
            'Unable to reach the authentication service right now. Please check your internet connection and try again.',
          statusCode: 503,
        });
      }

      return sendError(res, {
        message: 'Invalid email or password.',
        statusCode: 401,
      });
    }

    const mysqlUser = await findOrCreateMySqlUserFromSupabase(data.user);
    let linkedCustomer = await findOrLinkCustomerForUser(mysqlUser);
    if (linkedCustomer?.id && (emailMarketingConsent || whatsappMarketingConsent)) {
      const consentData = buildRegistrationConsentData({
        emailMarketingConsent,
        whatsappMarketingConsent,
        whatsappNumber: phone || linkedCustomer.phone || null,
        hasEmail: Boolean(email || linkedCustomer.email),
        source: 'REGISTRATION',
      });
      if (Object.keys(consentData).length > 0) {
        linkedCustomer = await prisma.customer.update({
          where: { id: linkedCustomer.id },
          data: consentData,
        });
      }
    }

    setSupabaseSessionCookies(res, {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      user: mysqlUser,
      customer: linkedCustomer,
    });

    const redirectTo = mysqlUser.role === 'admin' ? '/admin' : '/';

    return sendSuccess(res, {
      message: 'Signed in successfully.',
      data: {
        user: serializeUser(mysqlUser),
        customer: linkedCustomer || null,
        role: mysqlUser.role,
        redirectTo,
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/forgot-password
 * Trigger Supabase password reset email with redirect to /reset-password.
 * Always returns generic success so account existence is never leaked.
 */
export const forgotPassword = async (req, res, next) => {
  try {
    if (!isSupabaseConfigured()) {
      return sendError(res, {
        message:
          'Authentication service is not configured yet. Please add SUPABASE_URL and SUPABASE_ANON_KEY.',
        statusCode: 503,
      });
    }

    const { email } = req.body;
    const supabase = getSupabaseAnonClient();

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${FRONTEND_URL}/reset-password`,
    });

    if (error) {
      console.warn('[Supabase ForgotPassword]', error.message);
    }

    return sendSuccess(res, {
      message:
        'If an account exists for that email address, we have sent a password reset link.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/reset-password
 * Verify Supabase recovery access token and update user password safely.
 */
export const resetPassword = async (req, res, next) => {
  try {
    if (!isSupabaseConfigured()) {
      return sendError(res, {
        message:
          'Authentication service is not configured yet. Please add SUPABASE_URL and SUPABASE_ANON_KEY.',
        statusCode: 503,
      });
    }

    const authHeader = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : null;
    const recoveryToken = req.body.accessToken || authHeader || req.cookies?.mc_access_token;

    if (!recoveryToken) {
      return sendError(res, {
        message: 'Recovery session expired or missing. Please request a new reset link.',
        statusCode: 401,
      });
    }

    const supabaseAnon = getSupabaseAnonClient();
    const { data: userRes, error: verifyErr } = await supabaseAnon.auth.getUser(recoveryToken);
    if (verifyErr || !userRes?.user) {
      return sendError(res, {
        message: 'Invalid or expired password reset link. Please request a new one.',
        statusCode: 401,
      });
    }

    const { password } = req.body;

    if (isSupabaseAdminConfigured()) {
      const supabaseAdmin = getSupabaseAdminClient();
      const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(userRes.user.id, {
        password,
      });
      if (updErr) {
        return sendError(res, {
          message: updErr.message || 'Unable to reset password. Please try again.',
          statusCode: 400,
        });
      }
    } else {
      return sendError(res, {
        message:
          'Server admin credentials missing (SUPABASE_SERVICE_ROLE_KEY). Please configure backend/.env.',
        statusCode: 503,
      });
    }

    clearAllAuthCookies(res);
    return sendSuccess(res, {
      message: 'Your password has been updated cleanly. Please log in with your new password.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/session
 * Exchange/sync a browser Supabase access token for HttpOnly role + session cookies.
 */
export const syncSession = async (req, res, next) => {
  try {
    if (!isSupabaseConfigured()) {
      return sendError(res, {
        message: 'Supabase authentication is not configured.',
        statusCode: 503,
      });
    }

    const { accessToken, refreshToken: bodyRefreshToken } = req.body;
    const supabase = getSupabaseAnonClient();
    let effectiveAccessToken = accessToken;
    let effectiveRefreshToken = bodyRefreshToken || req.cookies?.mc_refresh_token || null;

    let { data, error } = await supabase.auth.getUser(effectiveAccessToken);

    if ((error || !data?.user) && effectiveRefreshToken && typeof supabase.auth.refreshSession === 'function') {
      const refreshed = await supabase.auth
        .refreshSession({ refresh_token: effectiveRefreshToken })
        .catch(() => null);
      if (refreshed?.data?.user && refreshed?.data?.session?.access_token) {
        data = refreshed.data;
        error = null;
        effectiveAccessToken = refreshed.data.session.access_token;
        effectiveRefreshToken = refreshed.data.session.refresh_token || effectiveRefreshToken;
      }
    }

    if (error || !data?.user) {
      if (isTransientSupabaseError(error)) {
        console.warn('[Supabase SyncSession] Transient error; preserving existing cookies.', {
          status: error?.status || 0,
          code: error?.code || null,
          causeCode: error?.cause?.code || null,
          message: error?.message || null,
        });
        return sendError(res, {
          message:
            'Unable to reach the authentication service right now. Please try again in a moment.',
          statusCode: 503,
        });
      }
      clearStorefrontAuthCookies(res);
      return sendError(res, {
        message: 'Invalid or expired session.',
        statusCode: 401,
      });
    }

    const mysqlUser = await findOrCreateMySqlUserFromSupabase(data.user);
    let linkedCustomer = await findOrLinkCustomerForUser(mysqlUser);
    if (linkedCustomer?.id && (emailMarketingConsent || whatsappMarketingConsent)) {
      const consentData = buildRegistrationConsentData({
        emailMarketingConsent,
        whatsappMarketingConsent,
        whatsappNumber: phone || linkedCustomer.phone || null,
        hasEmail: Boolean(email || linkedCustomer.email),
        source: 'REGISTRATION',
      });
      if (Object.keys(consentData).length > 0) {
        linkedCustomer = await prisma.customer.update({
          where: { id: linkedCustomer.id },
          data: consentData,
        });
      }
    }
    setSupabaseSessionCookies(res, {
      accessToken: effectiveAccessToken,
      refreshToken: effectiveRefreshToken,
      user: mysqlUser,
      customer: linkedCustomer,
    });

    return sendSuccess(res, {
      message: 'Session synchronized.',
      data: {
        user: serializeUser(mysqlUser),
        customer: linkedCustomer || null,
        role: mysqlUser.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/auth/session-status
 * Non-failing session check for storefront UI initialization (never returns 401 for guests).
 */
export const sessionStatus = async (req, res, next) => {
  try {
    const authHeader = req.headers?.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const supabaseCookieToken = req.cookies?.mc_access_token || null;

    let mysqlUser = null;
    const sbCandidate = bearerToken || supabaseCookieToken;
    if (sbCandidate) {
      mysqlUser = await resolveSupabaseUser(sbCandidate);
    }
    if (!mysqlUser && !bearerToken && req.cookies?.mc_refresh_token) {
      mysqlUser = await resolveSupabaseWithRefresh(req, res);
    }

    const customer = await resolveCustomerFromRequest(req, res);

    if (!mysqlUser && !customer) {
      if (req.cookies?.mc_customer_session) {
        res.clearCookie('mc_customer_session', {
          ...getCookieOptions(),
          maxAge: 0,
          httpOnly: false,
        });
      }
      return sendSuccess(res, {
        message: 'Guest visitor session.',
        data: {
          authenticated: false,
          isGuest: true,
          authState: 'guest',
          user: null,
          role: 'guest',
          customer: null,
        },
      });
    }

    if (mysqlUser && !req.cookies?.mc_role_token) {
      res.cookie('mc_role_token', signEdgeRoleCookie(mysqlUser), getCookieOptions());
    }
    if (customer && req.cookies?.mc_customer_session !== '1') {
      res.cookie('mc_customer_session', '1', { ...getCookieOptions(), httpOnly: false });
    }

    return sendSuccess(res, {
      message: 'Session verified.',
      data: {
        authenticated: true,
        isGuest: false,
        authState: 'authenticated',
        user: mysqlUser ? serializeUser(mysqlUser) : null,
        role: mysqlUser?.role || 'user',
        customer: customer || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/auth/me
 * Return authenticated user + authoritative MySQL role.
 */
export const me = async (req, res) => {
  return sendSuccess(res, {
    message: 'Session verified.',
    data: {
      user: serializeUser(req.user),
      role: req.user?.role || 'user',
    },
  });
};

/**
 * POST /api/auth/logout
 * Clear all session cookies cleanly.
 */
export const logout = async (req, res) => {
  clearAllAuthCookies(res);
  return sendSuccess(res, {
    message: 'Logged out successfully.',
    data: null,
  });
};

/**
 * GET /api/admin/users
 * Admin-only paginated directory of all users stored in MySQL.
 */
export const listAdminUsers = async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const roleFilter = String(req.query.role || '').trim();
    const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || '20', 10) || 20));
    const skip = (page - 1) * limit;

    const where = {};
    if (roleFilter === 'user' || roleFilter === 'admin') {
      where.role = roleFilter;
    }
    if (search) {
      where.OR = [
        { email: { contains: search } },
        { fullName: { contains: search } },
        { phone: { contains: search } },
      ];
    }

    const supportsOAuthCols = Boolean(prisma?.user?.fields?.avatarUrl);
    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          supabaseUid: true,
          email: true,
          fullName: true,
          phone: true,
          ...(supportsOAuthCols ? { avatarUrl: true, authProvider: true } : {}),
          role: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    return sendSuccess(res, {
      data: { users },
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/admin/users/:id/role
 * Admin-only role promotion/demotion in MySQL.
 */
export const updateAdminUserRole = async (req, res, next) => {
  try {
    const targetId = parseInt(req.params.id, 10);
    if (Number.isNaN(targetId)) {
      return sendError(res, { message: 'Invalid user ID.', statusCode: 400 });
    }

    if (String(req.user?.id) === String(targetId) && req.body.role !== 'admin') {
      return sendError(res, {
        message: 'You cannot remove your own admin privileges.',
        statusCode: 400,
      });
    }

    const existing = await prisma.user.findUnique({ where: { id: targetId } });
    if (!existing) {
      return sendError(res, { message: 'User not found.', statusCode: 404 });
    }

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { role: req.body.role },
      select: {
        id: true,
        supabaseUid: true,
        email: true,
        fullName: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return sendSuccess(res, {
      message: `Updated ${updated.email} role to ${updated.role}.`,
      data: { user: updated },
    });
  } catch (error) {
    next(error);
  }
};
