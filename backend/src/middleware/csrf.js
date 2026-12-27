import { sendError } from '../utils/response.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function normalizeOrigin(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function getAllowedOrigins() {
  return String(process.env.FRONTEND_URL || 'http://localhost:3000')
    .split(',')
    .map((u) => normalizeOrigin(u.trim()))
    .filter(Boolean);
}

function hasAuthCookie(req) {
  const c = req.cookies || {};
  return Boolean(
    c.mc_access_token ||
      c.mc_refresh_token ||
      c.mc_persist_refresh ||
      c.customer_token ||
      c.token ||
      c.mc_role_token ||
      c.mc_customer_session
  );
}

/**
 * CSRF defense for cookie-authenticated API requests.
 * For unsafe methods, require Origin (or Referer origin) to match allowed frontend origins.
 * Requests without auth cookies (e.g. webhooks/server-to-server) are not blocked here.
 */
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const isWebhook = [req.path, req.originalUrl].some((p) =>
    /^\/api\/webhooks(?:\/|$)/.test(String(p || ''))
  );
  const isSystemClient = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';
  if (isWebhook || isSystemClient || !hasAuthCookie(req)) return next();

  const allowed = new Set(getAllowedOrigins());
  const origin = normalizeOrigin(req.headers.origin);
  const refererOrigin = normalizeOrigin(req.headers.referer);

  // In non-production (dev/test), do not block automated/local clients.
  if (process.env.NODE_ENV !== 'production') {
    if (!origin && !refererOrigin) return next();
    if ((origin && allowed.has(origin)) || (refererOrigin && allowed.has(refererOrigin))) return next();
    // Allow localhost/127.0.0.1 dev origins
    const okLocal = (o) => {
      if (!o) return false;
      try {
        const u = new URL(o);
        return u.hostname === 'localhost' || u.hostname === '127.0.0.1';
      } catch {
        return false;
      }
    };
    if (okLocal(origin) || okLocal(refererOrigin)) return next();
    // Fall through to reject unknown origins even in dev if auth cookies present.
  }

  if (!origin && !refererOrigin) {
    return sendError(res, {
      message: 'CSRF validation failed.',
      statusCode: 403,
    });
  }

  if ((origin && allowed.has(origin)) || (refererOrigin && allowed.has(refererOrigin))) {
    return next();
  }

  return sendError(res, {
    message: 'CSRF validation failed.',
    statusCode: 403,
  });
}
