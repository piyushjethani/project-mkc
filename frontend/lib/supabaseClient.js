import { createClient } from '@supabase/supabase-js';

let supabaseInstance = null;

export function isFrontendSupabaseConfigured() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  return Boolean(url && key && !url.includes('your-project-ref'));
}

export function getSupabaseBrowserClient() {
  if (typeof window === 'undefined') return null;
  if (!isFrontendSupabaseConfigured()) return null;

  if (!supabaseInstance) {
    // Clean up any legacy localStorage token entries — HttpOnly cookies manage persistent auth
    try {
      window.localStorage.removeItem('mc-supabase-auth');
    } catch {}

    supabaseInstance = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL.trim(),
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY.trim(),
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'mc-supabase-auth',
          storage: window.sessionStorage,
        },
      }
    );
  }

  return supabaseInstance;
}
