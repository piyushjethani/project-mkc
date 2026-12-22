const BLOCKED_CUSTOMER_PREFIXES = ['/admin', '/login', '/register', '/logout'];

/**
 * Validate redirect targets strictly against trusted internal customer paths.
 * Prevents open redirects (protocol-relative, absolute URLs, backslashes, javascript:)
 * and prevents customer redirects from targeting /admin routes.
 */
export function getSafeCustomerRedirect(rawPath, fallback = '/') {
  if (!rawPath || typeof rawPath !== 'string') return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return fallback;
  if (/[\r\n\t\0]/.test(trimmed)) return fallback;

  let pathnameOnly = trimmed;
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return fallback;
    pathnameOnly = parsed.pathname.toLowerCase();
  } catch {
    return fallback;
  }

  for (const blocked of BLOCKED_CUSTOMER_PREFIXES) {
    if (pathnameOnly === blocked || pathnameOnly.startsWith(`${blocked}/`)) {
      return fallback;
    }
  }

  return trimmed;
}
