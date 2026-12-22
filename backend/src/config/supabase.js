import { createClient } from '@supabase/supabase-js';

let cachedAnonClient = null;
let cachedAdminClient = null;

const TRANSIENT_NET_CODES = new Set([
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_SOCKET',
  'ECONNRESET',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH',
]);

async function supabaseFetchWithRetry(input, init = {}) {
  const maxAttempts = 2;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const fetchInit = init?.signal
        ? init
        : { ...init, signal: AbortSignal.timeout(4500) };
      return await fetch(input, fetchInit);
    } catch (err) {
      lastError = err;
      const causeCode = String(err?.cause?.code || err?.code || '').toUpperCase();
      const msg = String(err?.message || '').toLowerCase();
      const isTransient =
        TRANSIENT_NET_CODES.has(causeCode) ||
        err?.name === 'TimeoutError' ||
        msg.includes('fetch failed') ||
        msg.includes('timeout') ||
        msg.includes('econnreset');

      if (!isTransient || attempt === maxAttempts || init?.signal?.aborted) {
        throw err;
      }

      console.warn(`[Supabase Fetch] Transient error (attempt ${attempt}/${maxAttempts}), retrying...`, {
        code: causeCode || err?.name || 'NETWORK_ERROR',
        message: err?.message,
      });
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }

  throw lastError;
}

export function getSupabaseConfig() {
  return {
    url: (process.env.SUPABASE_URL || '').trim(),
    anonKey: (process.env.SUPABASE_ANON_KEY || '').trim(),
    serviceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  };
}

export function isSupabaseConfigured() {
  const { url, anonKey } = getSupabaseConfig();
  return Boolean(url && anonKey && !url.includes('your-project-ref'));
}

export function isSupabaseAdminConfigured() {
  const { url, serviceRoleKey } = getSupabaseConfig();
  return Boolean(url && serviceRoleKey && !url.includes('your-project-ref'));
}

export function getSupabaseAnonClient() {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) {
    throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY must be configured in backend/.env.');
  }
  if (!cachedAnonClient) {
    cachedAnonClient = createClient(url, anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: supabaseFetchWithRetry,
      },
    });
  }
  return cachedAnonClient;
}

export function getSupabaseAdminClient() {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (!url || !serviceRoleKey) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured on the server.'
    );
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: supabaseFetchWithRetry,
      },
    });
  }
  return cachedAdminClient;
}
