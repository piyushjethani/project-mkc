'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import api from '@/services/api';
import { useAuthStore } from '@/store/authStore';

export default function AuthSessionProvider() {
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const hydrateAuth = useAuthStore((s) => s.hydrateAuth);
  const setSessionFromToken = useAuthStore((s) => s.setSessionFromToken);
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    hydrateAuth();
  }, [hydrateAuth]);

  // Background silent renewal so short-lived access tokens & 400-day sliding cookies stay active indefinitely
  useEffect(() => {
    const renewIfAuthenticated = () => {
      if (useAuthStore.getState().isAuthenticated) {
        api.post('/auth/refresh').catch(() => {});
      }
    };

    const intervalId = setInterval(renewIfAuthenticated, 10 * 60 * 1000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        renewIfAuthenticated();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return undefined;

    const { data: listener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        try {
          sessionStorage.setItem('mc_password_recovery', '1');
        } catch {}
        if (pathnameRef.current !== '/reset-password') {
          router.replace('/reset-password');
        }
        return;
      }

      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.access_token) {
        const state = useAuthStore.getState();
        if (event === 'SIGNED_IN' && state.isAuthenticated && state.accessToken === session.access_token) {
          return;
        }
        await setSessionFromToken(session.access_token, session.refresh_token).catch(() => {});
      } else if (event === 'SIGNED_OUT') {
        try {
          sessionStorage.removeItem('mc_password_recovery');
        } catch {}
        const isAuth = useAuthStore.getState().isAuthenticated;
        if (isAuth) {
          await logout();
        }
      }
    });

    return () => {
      listener?.subscription?.unsubscribe();
    };
  }, [setSessionFromToken, logout, router]);

  return null;
}
