'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useCustomerStore } from '@/store/customerStore';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useNotificationStore } from '@/store/notificationStore';
import { claimPendingCartAction } from '@/lib/pendingCartAction';
import { toast } from 'sonner';

export default function CustomerSessionProvider() {
  const pathname = usePathname();
  const initialized = useCustomerStore((state) => state.initialized);
  const isCustomerAuth = useCustomerStore((state) => state.isAuthenticated);
  const hydrateSession = useCustomerStore((state) => state.hydrateSession);
  const authInitialized = useAuthStore((state) => state.initialized);
  const isSupabaseAuth = useAuthStore((state) => state.isAuthenticated);
  const customer = useCustomerStore((state) => state.customer);
  const hydrateNotifications = useNotificationStore((state) => state.hydrateNotifications);
  const resetNotifications = useNotificationStore((state) => state.resetNotifications);
  const addItemToCart = useCartStore((state) => state.addItem);

  useEffect(() => {
    if (!authInitialized) return;
    if (!initialized) {
      hydrateSession();
    }
  }, [authInitialized, initialized, hydrateSession]);

  useEffect(() => {
    if (!initialized) return;
    if (isCustomerAuth || isSupabaseAuth) {
      hydrateNotifications(customer?.id || null);
    } else {
      resetNotifications();
    }
  }, [initialized, isCustomerAuth, isSupabaseAuth, customer?.id, hydrateNotifications, resetNotifications]);

  // Complete any pending Add to Cart triggered from a non-product page (e.g. Quick Add or Wishlist or Book Now)
  useEffect(() => {
    const isSignedIn = isCustomerAuth || isSupabaseAuth;
    if (!isSignedIn || (!authInitialized && !initialized)) return;
    if (pathname?.startsWith('/product/')) return; // ProductDetailView handles restoring variant + adding

    const claimed = claimPendingCartAction((p) => !p.returnPath?.startsWith('/product/'));
    if (!claimed) return;

    let active = true;
    (async () => {
      try {
        const res = await addItemToCart({
          productId: claimed.productId,
          variantId: claimed.variantId,
          quantity: claimed.quantity || 1,
        });
        if (!active || !res) return;
        toast.success('Product added to your cart successfully.');
      } catch (err) {
        if (active) {
          toast.error(err?.message || 'Unable to add pending product to cart.');
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isCustomerAuth, isSupabaseAuth, authInitialized, initialized, pathname, addItemToCart]);

  return null;
}
