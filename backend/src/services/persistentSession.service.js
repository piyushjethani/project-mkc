import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import prisma from '../config/prisma.js';
import {
  generateToken,
  getCookieOptions,
  getCookieSigningSecret,
} from '../utils/token.js';

export const PERSIST_REFRESH_COOKIE = 'mc_persist_refresh';
const CONCURRENT_ROTATION_GRACE_MS = 15 * 1000; // 15s grace for parallel tab/API requests

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function generateOpaqueToken() {
  return crypto.randomBytes(48).toString('hex');
}

function generateId() {
  return `sess_${crypto.randomBytes(16).toString('hex')}`;
}

function extractClientMeta(req) {
  const userAgent = String(req?.headers?.['user-agent'] || '').slice(0, 500) || null;
  const forwarded = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const ipAddress = (forwarded || req?.ip || '').slice(0, 64) || null;
  return { userAgent, ipAddress };
}

export function signEdgeRoleCookie(user) {
  return jwt.sign(
    {
      sub: String(user.supabaseUid || user.id),
      id: user.id,
      email: user.email,
      role: user.role,
      tokenKind: 'ROLE_COOKIE',
    },
    getCookieSigningSecret(),
    { expiresIn: '400d' }
  );
}

/**
 * Create a new lifetime persistent session in MySQL `user_sessions`.
 */
export async function createPersistentSession({ userId = null, customerId = null, req = null }) {
  if (!userId && !customerId) return null;
  const id = generateId();
  const familyId = `fam_${crypto.randomBytes(16).toString('hex')}`;
  const rawRefreshToken = generateOpaqueToken();
  const tokenHash = hashToken(rawRefreshToken);
  const { userAgent, ipAddress } = extractClientMeta(req);

  await prisma.$executeRaw`
    INSERT INTO user_sessions (
      id, user_id, customer_id, token_hash, previous_token_hash, family_id,
      user_agent, ip_address, rotated_at, revoked_at, revoked_reason, last_used_at, created_at
    ) VALUES (
      ${id}, ${userId || null}, ${customerId || null}, ${tokenHash}, NULL, ${familyId},
      ${userAgent}, ${ipAddress}, NULL, NULL, NULL, NOW(3), NOW(3)
    )
  `;

  return { id, familyId, rawRefreshToken };
}

/**
 * Hydrate user and customer records for an active session.
 */
async function loadSessionActors(session) {
  let user = null;
  let customer = null;

  if (session.user_id) {
    const rows = await prisma.$queryRaw`
      SELECT id, supabase_uid AS supabaseUid, email, full_name AS fullName,
             phone, phone_verified AS phoneVerified, avatar_url AS avatarUrl,
             auth_provider AS authProvider, role, is_disabled AS isDisabled,
             created_at AS createdAt, updated_at AS updatedAt
      FROM users WHERE id = ${session.user_id} LIMIT 1
    `.catch(() => []);
    user = Array.isArray(rows) && rows[0] ? rows[0] : null;
  }

  if (session.customer_id) {
    customer = await prisma.customer.findUnique({
      where: { id: session.customer_id },
    });
  } else if (user?.email) {
    customer = await prisma.customer.findFirst({
      where: { email: user.email },
    });
  }

  return { user, customer };
}

/**
 * Verify and rotate an opaque persistent refresh token with reuse detection.
 * Never expires by time; only fails if missing, disabled, or revoked.
 */
export async function rotatePersistentSession({ rawRefreshToken, req = null }) {
  if (!rawRefreshToken || typeof rawRefreshToken !== 'string') {
    return { valid: false, reason: 'MISSING_TOKEN' };
  }

  const presentedHash = hashToken(rawRefreshToken);

  const currentRows = await prisma.$queryRaw`
    SELECT *, TIMESTAMPDIFF(SECOND, rotated_at, NOW(3)) AS rotatedAgeSeconds
    FROM user_sessions WHERE token_hash = ${presentedHash} LIMIT 1
  `;
  let session = Array.isArray(currentRows) && currentRows[0] ? currentRows[0] : null;
  let matchedPrevious = false;

  if (!session) {
    const prevRows = await prisma.$queryRaw`
      SELECT *, TIMESTAMPDIFF(SECOND, rotated_at, NOW(3)) AS rotatedAgeSeconds
      FROM user_sessions WHERE previous_token_hash = ${presentedHash} LIMIT 1
    `;
    session = Array.isArray(prevRows) && prevRows[0] ? prevRows[0] : null;
    matchedPrevious = Boolean(session);
  }

  if (!session) {
    return { valid: false, reason: 'SESSION_NOT_FOUND' };
  }

  // If session was already revoked, reject (and ensure entire family is revoked)
  if (session.revoked_at) {
    await prisma.$executeRaw`
      UPDATE user_sessions
      SET revoked_at = COALESCE(revoked_at, NOW(3)),
          revoked_reason = COALESCE(revoked_reason, 'REVOKED_TOKEN_REUSE')
      WHERE family_id = ${session.family_id} AND revoked_at IS NULL
    `;
    return { valid: false, reused: true, reason: 'SESSION_REVOKED' };
  }

  // Handle previous token reuse
  if (matchedPrevious) {
    const ageSec = session.rotatedAgeSeconds !== null && session.rotatedAgeSeconds !== undefined
      ? Number(session.rotatedAgeSeconds)
      : 999999;
    const withinGrace = ageSec >= 0 && ageSec <= Math.floor(CONCURRENT_ROTATION_GRACE_MS / 1000);

    if (!withinGrace) {
      // Replay attack detected -> revoke entire token family immediately
      await prisma.$executeRaw`
        UPDATE user_sessions
        SET revoked_at = NOW(3), revoked_reason = 'REFRESH_TOKEN_REUSE_DETECTED'
        WHERE family_id = ${session.family_id} AND revoked_at IS NULL
      `;
      return { valid: false, reused: true, reason: 'REFRESH_TOKEN_REUSE_DETECTED' };
    }

    const { user, customer } = await loadSessionActors(session);
    if (user?.isDisabled) {
      await revokeAllUserSessions({
        userId: user.id,
        customerId: customer?.id || null,
        reason: 'USER_DISABLED',
      });
      return { valid: false, disabled: true, reason: 'USER_DISABLED' };
    }
    if (!user && !customer) {
      return { valid: false, reason: 'ACCOUNT_NOT_FOUND' };
    }

    return {
      valid: true,
      grace: true,
      sessionId: session.id,
      rawRefreshToken: null, // Don't overwrite the newer rotated cookie from parallel request
      user,
      customer,
    };
  }

  const { user, customer } = await loadSessionActors(session);

  if (user?.isDisabled) {
    await revokeAllUserSessions({
      userId: user.id,
      customerId: customer?.id || null,
      reason: 'USER_DISABLED',
    });
    return { valid: false, disabled: true, reason: 'USER_DISABLED' };
  }

  if (!user && !customer) {
    await revokeSessionById({ sessionId: session.id, reason: 'ACCOUNT_DELETED' });
    return { valid: false, reason: 'ACCOUNT_NOT_FOUND' };
  }

  // Rotate refresh token
  const nextRawRefreshToken = generateOpaqueToken();
  const nextHash = hashToken(nextRawRefreshToken);
  const { userAgent, ipAddress } = extractClientMeta(req);

  await prisma.$executeRaw`
    UPDATE user_sessions
    SET previous_token_hash = ${session.token_hash},
        token_hash = ${nextHash},
        rotated_at = NOW(3),
        last_used_at = NOW(3),
        user_agent = COALESCE(${userAgent}, user_agent),
        ip_address = COALESCE(${ipAddress}, ip_address)
    WHERE id = ${session.id}
  `;

  return {
    valid: true,
    grace: false,
    sessionId: session.id,
    rawRefreshToken: nextRawRefreshToken,
    user,
    customer,
  };
}

export async function revokeSessionByToken({ rawRefreshToken, reason = 'USER_LOGOUT' }) {
  if (!rawRefreshToken) return 0;
  const presentedHash = hashToken(rawRefreshToken);
  return prisma.$executeRaw`
    UPDATE user_sessions
    SET revoked_at = NOW(3), revoked_reason = ${reason}
    WHERE (token_hash = ${presentedHash} OR previous_token_hash = ${presentedHash})
      AND revoked_at IS NULL
  `;
}

export async function revokeSessionById({ sessionId, reason = 'ADMIN_REVOKED' }) {
  if (!sessionId) return 0;
  return prisma.$executeRaw`
    UPDATE user_sessions
    SET revoked_at = NOW(3), revoked_reason = ${reason}
    WHERE id = ${sessionId} AND revoked_at IS NULL
  `;
}

export async function revokeAllUserSessions({
  userId = null,
  customerId = null,
  reason = 'SECURITY_REVOCATION',
}) {
  if (!userId && !customerId) return 0;
  if (userId && customerId) {
    return prisma.$executeRaw`
      UPDATE user_sessions
      SET revoked_at = NOW(3), revoked_reason = ${reason}
      WHERE (user_id = ${userId} OR customer_id = ${customerId}) AND revoked_at IS NULL
    `;
  }
  if (userId) {
    return prisma.$executeRaw`
      UPDATE user_sessions
      SET revoked_at = NOW(3), revoked_reason = ${reason}
      WHERE user_id = ${userId} AND revoked_at IS NULL
    `;
  }
  return prisma.$executeRaw`
    UPDATE user_sessions
    SET revoked_at = NOW(3), revoked_reason = ${reason}
    WHERE customer_id = ${customerId} AND revoked_at IS NULL
  `;
}

export async function listUserSessions({ userId = null, customerId = null }) {
  if (!userId && !customerId) return [];
  if (userId && customerId) {
    return prisma.$queryRaw`
      SELECT id, user_id AS userId, customer_id AS customerId, user_agent AS userAgent,
             ip_address AS ipAddress, rotated_at AS rotatedAt, revoked_at AS revokedAt,
             revoked_reason AS revokedReason, last_used_at AS lastUsedAt, created_at AS createdAt
      FROM user_sessions
      WHERE user_id = ${userId} OR customer_id = ${customerId}
      ORDER BY last_used_at DESC
      LIMIT 50
    `;
  }
  return prisma.$queryRaw`
    SELECT id, user_id AS userId, customer_id AS customerId, user_agent AS userAgent,
           ip_address AS ipAddress, rotated_at AS rotatedAt, revoked_at AS revokedAt,
           revoked_reason AS revokedReason, last_used_at AS lastUsedAt, created_at AS createdAt
    FROM user_sessions
    WHERE user_id = ${userId}
    ORDER BY last_used_at DESC
    LIMIT 50
  `;
}

/**
 * Set all persistent & short-lived access cookies on response.
 */
export function setPersistentAuthCookies(
  res,
  { accessToken = null, refreshToken = null, persistentRefreshToken = null, user = null, customer = null } = {}
) {
  if (!res || typeof res.cookie !== 'function') return;
  const opts = getCookieOptions();

  if (accessToken) {
    res.cookie('mc_access_token', accessToken, opts);
  }
  if (refreshToken) {
    res.cookie('mc_refresh_token', refreshToken, opts);
  }
  if (persistentRefreshToken) {
    res.cookie(PERSIST_REFRESH_COOKIE, persistentRefreshToken, opts);
  }
  if (customer?.id) {
    const customerJwt = generateToken(
      {
        id: customer.id,
        phone: customer.phone || null,
        type: 'CUSTOMER',
      },
      '30m'
    );
    res.cookie('customer_token', customerJwt, opts);
  }
  if (user) {
    res.cookie('mc_role_token', signEdgeRoleCookie(user), opts);
  }
  if (user || customer) {
    res.cookie('mc_customer_session', '1', {
      ...opts,
      httpOnly: false,
    });
  }
}

export function clearStorefrontAuthCookies(res) {
  if (!res || typeof res.clearCookie !== 'function') return;
  const baseOpts = { ...getCookieOptions(), maxAge: 0 };
  res.clearCookie('mc_access_token', baseOpts);
  res.clearCookie('mc_refresh_token', baseOpts);
  res.clearCookie(PERSIST_REFRESH_COOKIE, baseOpts);
  res.clearCookie('mc_role_token', baseOpts);
  res.clearCookie('customer_token', baseOpts);
  res.clearCookie('mc_customer_session', { ...baseOpts, httpOnly: false });
}

export function clearAllAuthCookies(res) {
  if (!res || typeof res.clearCookie !== 'function') return;
  const baseOpts = { ...getCookieOptions(), maxAge: 0 };
  clearStorefrontAuthCookies(res);
  res.clearCookie('token', baseOpts);
}
