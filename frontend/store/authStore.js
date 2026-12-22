import { create } from 'zustand';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { setApiAccessToken } from '@/services/api';
import {
  getSessionStatus,
  loginUser,
  logoutUser,
  registerUser,
  syncSupabaseSession,
} from '@/services/supabaseAuth.service';
import { useCustomerStore } from './customerStore';
import { useCartStore } from './cartStore';
import { useWishlistStore } from './wishlistStore';

let inFlightAuthHydration = null;

export const useAuthStore = create((set, get) => ({
  user: null,
  role: 'guest', // 'guest' | 'user' | 'admin'
  accessToken: null,
  isAuthenticated: false,
  isGuest: true,
  authState: 'loading', // 'loading' | 'guest' | 'authenticated'
  initialized: false,
  loading: false,

  hydrateAuth: async () => {
    if (inFlightAuthHydration) {
      return inFlightAuthHydration;
    }

    inFlightAuthHydration = (async () => {
      set({ loading: true, authState: get().initialized ? get().authState : 'loading' });

      try {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const { data } = await supabase.auth.getSession();
          let activeSession = data?.session || null;

          if (
            activeSession?.expires_at &&
            activeSession.expires_at * 1000 < Date.now() + 60_000
          ) {
            const refreshed = await supabase.auth.refreshSession().catch(() => null);
            if (refreshed?.data?.session?.access_token) {
              activeSession = refreshed.data.session;
            } else {
              activeSession = null;
            }
          }

          const sessionToken = activeSession?.access_token;
          const refreshToken = activeSession?.refresh_token;
          if (sessionToken) {
            try {
              const res = await syncSupabaseSession(sessionToken, refreshToken);
              const u = res?.data?.user || null;
              const c = res?.data?.customer || null;
              set({
                user: u,
                role: u?.role || 'guest',
                accessToken: sessionToken,
                isAuthenticated: Boolean(u),
                isGuest: !u,
                authState: u ? 'authenticated' : 'guest',
                initialized: true,
                loading: false,
              });
              if (c) {
                useCustomerStore.getState().setCustomerSession(c);
              }
              if (u) {
                await useCustomerStore.getState().hydrateSession();
                await Promise.allSettled([
                  useCartStore.getState().syncCart(),
                  useWishlistStore.getState().syncWithBackend(),
                ]);
              }
              return;
            } catch {
              // Stale sessionStorage token — fall through cleanly to backend HttpOnly cookies
              setApiAccessToken(null);
            }
          }
        }

        // Non-failing backend session inspection (HTTP 200 for both guests and authenticated sessions)
        const statusRes = await getSessionStatus().catch(() => null);
        const payload = statusRes?.data || {};
        const rawUser = payload.user || null;
        const user = rawUser && !rawUser.isLegacyAdmin ? rawUser : null;
        const linkedCustomer = payload.customer || null;
        const hasAuth = Boolean(user || linkedCustomer);

        set({
          user,
          role: user?.role || (linkedCustomer ? 'user' : 'guest'),
          isAuthenticated: Boolean(user),
          isGuest: !hasAuth,
          authState: hasAuth ? 'authenticated' : 'guest',
          initialized: true,
          loading: false,
        });

        if (linkedCustomer) {
          useCustomerStore.getState().setCustomerSession(linkedCustomer);
          await useCustomerStore.getState().hydrateSession();
        } else {
          useCustomerStore.getState().clearCustomerSession();
        }
      } catch {
        setApiAccessToken(null);
        useCustomerStore.getState().clearCustomerSession();
        set({
          user: null,
          role: 'guest',
          accessToken: null,
          isAuthenticated: false,
          isGuest: true,
          authState: 'guest',
          initialized: true,
          loading: false,
        });
      } finally {
        inFlightAuthHydration = null;
      }
    })();

    return inFlightAuthHydration;
  },

  login: async ({ email, password }) => {
    const res = await loginUser({ email, password });
    const { user, customer, accessToken, refreshToken } = res.data || {};

    setApiAccessToken(accessToken || null);
    set({
      user: user || null,
      role: user?.role || 'guest',
      accessToken: accessToken || null,
      isAuthenticated: Boolean(user),
      isGuest: !user,
      authState: user ? 'authenticated' : 'guest',
      initialized: true,
      loading: false,
    });

    const supabase = getSupabaseBrowserClient();
    if (supabase && accessToken && refreshToken) {
      try {
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
      } catch {
        // Backend HttpOnly cookie session still stays active
      }
    }

    if (customer) {
      useCustomerStore.getState().setCustomerSession(customer);
    }
    if (user) {
      await useCustomerStore.getState().hydrateSession();
      await Promise.allSettled([
        useCartStore.getState().syncCart(),
        useWishlistStore.getState().syncWithBackend(),
      ]);
    }

    return res.data;
  },

  completeOtpAuthSession: async (payload = {}) => {
    const { user, customer, accessToken, refreshToken } = payload || {};

    setApiAccessToken(accessToken || null);
    set({
      user: user || null,
      role: user?.role || 'guest',
      accessToken: accessToken || null,
      isAuthenticated: Boolean(user),
      isGuest: !user,
      authState: user ? 'authenticated' : 'guest',
      initialized: true,
      loading: false,
    });

    const supabase = getSupabaseBrowserClient();
    if (supabase && accessToken && refreshToken) {
      try {
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
      } catch {
        // Backend HttpOnly cookies keep session active
      }
    }

    if (customer) {
      useCustomerStore.getState().setCustomerSession(customer);
    }
    if (user) {
      await useCustomerStore.getState().hydrateSession();
      await Promise.allSettled([
        useCartStore.getState().syncCart(),
        useWishlistStore.getState().syncWithBackend(),
      ]);
    }
    return payload;
  },

  register: async ({
    fullName,
    email,
    phone,
    password,
    confirmPassword,
    emailMarketingConsent = false,
    whatsappMarketingConsent = false,
  }) => {
    const res = await registerUser({
      fullName,
      email,
      phone,
      password,
      confirmPassword,
      emailMarketingConsent,
      whatsappMarketingConsent,
    });
    const { user, customer, accessToken, refreshToken, requiresEmailVerification } = res.data || {};

    if (!requiresEmailVerification && accessToken) {
      const supabase = getSupabaseBrowserClient();
      if (supabase && refreshToken) {
        try {
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
        } catch {}
      }

      setApiAccessToken(accessToken);
      set({
        user: user || null,
        role: user?.role || 'guest',
        accessToken,
        isAuthenticated: Boolean(user),
        isGuest: !user,
        authState: user ? 'authenticated' : 'guest',
        initialized: true,
        loading: false,
      });

      if (customer) {
        useCustomerStore.getState().setCustomerSession(customer);
      }
      if (user) {
        await useCustomerStore.getState().hydrateSession();
        await Promise.allSettled([
          useCartStore.getState().syncCart(),
          useWishlistStore.getState().syncWithBackend(),
        ]);
      }
    }

    return res.data;
  },

  setSessionFromToken: async (accessToken, refreshToken) => {
    if (!accessToken) return null;
    const res = await syncSupabaseSession(accessToken, refreshToken);
    const user = res?.data?.user || null;
    const customer = res?.data?.customer || null;
    set({
      user,
      role: user?.role || 'guest',
      accessToken,
      isAuthenticated: Boolean(user),
      isGuest: !user,
      authState: user ? 'authenticated' : 'guest',
      initialized: true,
      loading: false,
    });
    if (customer) {
      useCustomerStore.getState().setCustomerSession(customer);
    }
    if (user) {
      await useCustomerStore.getState().hydrateSession();
      await Promise.allSettled([
        useCartStore.getState().syncCart(),
        useWishlistStore.getState().syncWithBackend(),
      ]);
    }
    return user;
  },

  logout: async () => {
    const supabase = getSupabaseBrowserClient();
    const signOutPromise = supabase
      ? Promise.race([
          supabase.auth.signOut().catch(() => {}),
          new Promise((resolve) => setTimeout(resolve, 1500)),
        ])
      : Promise.resolve();

    await Promise.allSettled([signOutPromise, logoutUser().catch(() => {})]);
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('mc-supabase-auth');
        sessionStorage.removeItem('mc-supabase-auth');
      } catch {}
    }
    useCustomerStore.getState().clearCustomerSession();
    useCartStore.getState().resetCartState();
    useWishlistStore.getState().setItems([]);
    setApiAccessToken(null);
    set({
      user: null,
      role: 'guest',
      accessToken: null,
      isAuthenticated: false,
      isGuest: true,
      authState: 'guest',
      initialized: true,
      loading: false,
    });
  },
}));
