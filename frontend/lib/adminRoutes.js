export const ADMIN_SECRET_SEGMENT = 'secure-panel-19x08';
export const ADMIN_BASE_PATH = `/admin/${ADMIN_SECRET_SEGMENT}`;
export const ADMIN_LOGIN_PATH = `${ADMIN_BASE_PATH}/login`;
export const ADMIN_DASHBOARD_PATH = `${ADMIN_BASE_PATH}/dashboard`;

/**
 * Validate admin post-login redirect targets to prevent open redirects
 * and ensure redirects stay strictly inside the secret admin namespace.
 */
export function getSafeAdminRedirect(rawRedirect, fallback = ADMIN_DASHBOARD_PATH) {
  if (typeof rawRedirect !== 'string') return fallback;
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith(`${ADMIN_BASE_PATH}`) || trimmed.startsWith('//')) {
    return fallback;
  }
  if (trimmed === ADMIN_LOGIN_PATH || trimmed.startsWith(`${ADMIN_LOGIN_PATH}?`)) {
    return fallback;
  }
  return trimmed;
}
