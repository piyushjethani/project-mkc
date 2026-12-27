import { NextResponse } from 'next/server';
import {
  ADMIN_BASE_PATH,
  ADMIN_DASHBOARD_PATH,
  ADMIN_LOGIN_PATH,
} from './lib/adminRoutes';

function base64UrlToUint8Array(str) {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const json = new TextDecoder().decode(base64UrlToUint8Array(parts[1]));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

async function verifySignedEdgeToken(token, explicitSecret = null) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;

  const payload = decodeJwtPayload(token);
  if (!payload) return null;
  if (payload.exp && payload.exp * 1000 < Date.now()) return null;

  const secret = explicitSecret || process.env.AUTH_COOKIE_SECRET || process.env.JWT_SECRET;
  // Fail closed: do not trust role or admin cookies when signature cannot be verified.
  if (!secret || typeof crypto === 'undefined' || !crypto.subtle) {
    return null;
  }

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const sig = base64UrlToUint8Array(parts[2]);
    const valid = await crypto.subtle.verify('HMAC', key, sig, signingInput);
    if (!valid) return null;
  } catch {
    return null;
  }

  return payload;
}

function withNoStoreAdminHeaders(response) {
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  return response;
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;

  const supabaseToken = request.cookies.get('mc_access_token')?.value;
  const supabaseRefreshToken = request.cookies.get('mc_refresh_token')?.value;
  const persistRefreshToken = request.cookies.get('mc_persist_refresh')?.value;
  const signedRoleCookie = request.cookies.get('mc_role_token')?.value;
  const legacyAdminToken = request.cookies.get('token')?.value;
  const customerJwt = request.cookies.get('customer_token')?.value;

  const verifiedRolePayload = signedRoleCookie
    ? await verifySignedEdgeToken(signedRoleCookie)
    : null;

  // Verify legacy admin JWT signature with JWT_SECRET (never trust unsigned payloads)
  const verifiedLegacyAdminPayload = legacyAdminToken
    ? await verifySignedEdgeToken(
      legacyAdminToken,
      process.env.JWT_SECRET || process.env.AUTH_COOKIE_SECRET
    )
    : null;
  const hasValidLegacyAdminToken = Boolean(
    verifiedLegacyAdminPayload?.id &&
    verifiedLegacyAdminPayload?.type !== 'CUSTOMER' &&
    verifiedLegacyAdminPayload?.tokenKind !== 'ROLE_COOKIE'
  );

  const supabaseTokenPayload = supabaseToken ? decodeJwtPayload(supabaseToken) : null;
  const hasFreshSupabaseJwt = Boolean(
    supabaseTokenPayload?.exp && supabaseTokenPayload.exp * 1000 > Date.now()
  );
  const hasSupabaseAuth = Boolean(
    verifiedRolePayload &&
    (hasFreshSupabaseJwt || Boolean(supabaseRefreshToken) || Boolean(persistRefreshToken))
  );

  const verifiedCustomerPayload = customerJwt
    ? await verifySignedEdgeToken(
      customerJwt,
      process.env.JWT_SECRET || process.env.AUTH_COOKIE_SECRET
    )
    : null;
  const hasValidCustomerJwt = Boolean(
    verifiedCustomerPayload?.type === 'CUSTOMER' && verifiedCustomerPayload?.id
  );

  const isAdmin =
    (hasSupabaseAuth && verifiedRolePayload?.role === 'admin') || hasValidLegacyAdminToken;
  const isAuthenticatedUser =
    hasSupabaseAuth || hasValidCustomerJwt || Boolean(persistRefreshToken);

  // 1. Block all legacy /admin/* URLs (must return 404 and never leak secret admin path)
  const isSecretAdminPath =
    pathname === ADMIN_BASE_PATH || pathname.startsWith(`${ADMIN_BASE_PATH}/`);

  if ((pathname === '/admin' || pathname.startsWith('/admin/')) && !isSecretAdminPath) {
    return NextResponse.rewrite(new URL('/not-found', request.url), { status: 404 });
  }

  // 2. Protect ALL /admin/secure-panel-19x08/* routes
  if (isSecretAdminPath) {
    if (pathname === ADMIN_LOGIN_PATH) {
      if (isAdmin) {
        return withNoStoreAdminHeaders(
          NextResponse.redirect(new URL(ADMIN_DASHBOARD_PATH, request.url))
        );
      }
      return withNoStoreAdminHeaders(NextResponse.next());
    }

    if (!isAdmin) {
      // Authenticated regular customer attempting to open admin URL -> 403 Unauthorized page
      if (isAuthenticatedUser) {
        return NextResponse.redirect(new URL('/unauthorized', request.url));
      }
      const adminLoginUrl = new URL(ADMIN_LOGIN_PATH, request.url);
      adminLoginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(adminLoginUrl);
    }

    return withNoStoreAdminHeaders(NextResponse.next());
  }

  // 3. Protect customer /account/* and /checkout/* routes
  if (pathname.startsWith('/account') || pathname.startsWith('/checkout')) {
    if (!isAuthenticatedUser) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/admin',
    '/admin/:path*',
    '/account',
    '/account/:path*',
    '/checkout',
    '/checkout/:path*',
  ],
};
