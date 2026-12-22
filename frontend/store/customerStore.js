import { create } from 'zustand';
import { getCustomerMe, logoutCustomer as logoutCustomerApi, setSessionFlagCookie } from '@/services/customer-auth.service';
import { getSessionStatus } from '@/services/supabaseAuth.service';
import { useCartStore } from './cartStore';
import { useWishlistStore } from './wishlistStore';
import { useNotificationStore } from './notificationStore';

let inFlightCustomerHydration = null;

export const useCustomerStore = create((set, get) => ({
  customer: null,
  orders: [],
  isAuthenticated: false,
  isGuest: true,
  initialized: false,
  loading: false,

  hydrateSession: async () => {
    if (inFlightCustomerHydration) {
      return inFlightCustomerHydration;
    }

    inFlightCustomerHydration = (async () => {
      set({ loading: true });
      try {
        // Non-failing check first so guest visitors never trigger 401 errors on page load
        const statusRes = await getSessionStatus().catch(() => null);
        const isSignedIn = Boolean(statusRes?.data?.authenticated && statusRes?.data?.customer);

        if (!isSignedIn) {
          setSessionFlagCookie(false);
          useCartStore.getState().resetCartState();
          set({
            customer: null,
            orders: [],
            isAuthenticated: false,
            isGuest: true,
            initialized: true,
            loading: false,
          });
          return null;
        }

        const res = await getCustomerMe();
        const customer = res?.customer || statusRes?.data?.customer || null;
        set({
          customer,
          orders: res?.orders || [],
          isAuthenticated: Boolean(customer),
          isGuest: !customer,
          initialized: true,
          loading: false,
        });

        if (customer) {
          setSessionFlagCookie(true);
          await Promise.allSettled([
            useCartStore.getState().syncCart(),
            useWishlistStore.getState().syncWithBackend(),
          ]);
        } else {
          setSessionFlagCookie(false);
          useCartStore.getState().resetCartState();
        }
        return customer;
      } catch {
        setSessionFlagCookie(false);
        useCartStore.getState().resetCartState();
        set({
          customer: null,
          orders: [],
          isAuthenticated: false,
          isGuest: true,
          initialized: true,
          loading: false,
        });
        return null;
      } finally {
        inFlightCustomerHydration = null;
      }
    })();

    return inFlightCustomerHydration;
  },

  setCustomerSession: (customer) => {
    setSessionFlagCookie(Boolean(customer));
    set({
      customer: customer || null,
      isAuthenticated: Boolean(customer),
      isGuest: !customer,
      initialized: true,
      loading: false,
    });
    if (customer) {
      Promise.allSettled([
        useCartStore.getState().syncCart(),
        useWishlistStore.getState().syncWithBackend(),
      ]);
    }
  },

  updateCustomerState: (partialCustomer) => {
    set((state) => ({
      customer: state.customer ? { ...state.customer, ...partialCustomer } : partialCustomer,
    }));
  },

  setOrders: (orders) => {
    set({ orders: Array.isArray(orders) ? orders : [] });
  },

  clearCustomerSession: () => {
    setSessionFlagCookie(false);
    useCartStore.getState().resetCartState();
    useWishlistStore.getState().setItems([]);
    useNotificationStore.getState().resetNotifications();
    set({
      customer: null,
      orders: [],
      isAuthenticated: false,
      isGuest: true,
      initialized: true,
      loading: false,
    });
  },

  logout: async () => {
    try {
      await logoutCustomerApi();
    } catch {
      // ignore error on logout cleanup
    }
    get().clearCustomerSession();
  },
}));
