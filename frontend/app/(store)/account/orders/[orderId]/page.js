'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, PackageX, X } from 'lucide-react';
import {
  getAccountOrderDetail,
  getOrderLiveTracking,
  reorderAccountOrder,
} from '@/services/customer-account.service';
import { useCustomerStore } from '@/store/customerStore';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import OrderDetailsView from '@/components/account/OrderDetailsView';
import { toast } from 'sonner';

export default function OrderDetailPage() {
  const { orderId } = useParams();
  const router = useRouter();

  const initialized = useCustomerStore((s) => s.initialized);
  const isAuthenticated = useCustomerStore((s) => s.isAuthenticated);
  const customerLoading = useCustomerStore((s) => s.loading);
  const hydrateSession = useCustomerStore((s) => s.hydrateSession);
  const authInitialized = useAuthStore((s) => s.initialized);
  const authLoading = useAuthStore((s) => s.loading);
  const authAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const syncCart = useCartStore((s) => s.syncCart);
  const openCart = useCartStore((s) => s.openCart);

  const [order, setOrder] = useState(null);
  const [trackingMeta, setTrackingMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [syncingTracking, setSyncingTracking] = useState(false);
  const [reordering, setReordering] = useState(false);

  // Return modal state
  const [returnModalOpen, setReturnModalOpen] = useState(false);

  useEffect(() => {
    if (!authInitialized || authLoading) return;
    if (!initialized) {
      hydrateSession();
      return;
    }
    if (customerLoading) return;
    if (!isAuthenticated && !authAuthenticated) {
      router.replace(`/login?redirect=${encodeURIComponent(`/account/orders/${orderId}`)}`);
    }
  }, [
    authInitialized,
    authLoading,
    initialized,
    customerLoading,
    isAuthenticated,
    authAuthenticated,
    orderId,
    router,
    hydrateSession,
  ]);

  const loadOrder = useCallback(async () => {
    if (!orderId || !isAuthenticated) return;
    setLoading(true);
    setNotFound(false);
    try {
      const data = await getAccountOrderDetail(orderId);
      setOrder(data?.order || null);
      if (!data?.order) setNotFound(true);
    } catch (err) {
      if (err?.status === 404 || err?.status === 403) {
        setNotFound(true);
      } else {
        toast.error(err?.message || 'Unable to load order details.');
      }
    } finally {
      setLoading(false);
    }
  }, [orderId, isAuthenticated]);

  const syncTracking = useCallback(async () => {
    if (!orderId || !isAuthenticated) return;
    setSyncingTracking(true);
    try {
      const data = await getOrderLiveTracking(orderId, true);
      if (data?.trackingMeta) setTrackingMeta(data.trackingMeta);
      setOrder((prev) =>
        prev
          ? {
              ...prev,
              status: data.status || prev.status,
              shipmentStatus: data.shipmentStatus ?? prev.shipmentStatus,
              courier: data.courier ?? prev.courier,
              trackingNumber: data.trackingNumber ?? prev.trackingNumber,
              awbCode: data.awbCode ?? prev.awbCode,
              trackingUrl: data.trackingUrl ?? prev.trackingUrl,
              estimatedDelivery: data.estimatedDelivery ?? prev.estimatedDelivery,
              pickedUpAt: data.pickedUpAt ?? prev.pickedUpAt,
              deliveredAt: data.deliveredAt ?? prev.deliveredAt,
              trackingSteps: data.trackingSteps || prev.trackingSteps,
              exceptionState: data.exceptionState ?? prev.exceptionState,
              statusHistory: data.trackingHistory || prev.statusHistory,
            }
          : prev
      );
      if (data?.trackingMeta?.synced) {
        toast.success(data.trackingMeta.message || 'Tracking refreshed.');
      }
    } catch {
      // keep existing saved status silently
    } finally {
      setSyncingTracking(false);
    }
  }, [orderId, isAuthenticated]);

  useEffect(() => {
    if (initialized && isAuthenticated) {
      loadOrder();
    }
  }, [initialized, isAuthenticated, loadOrder]);

  const handleBuyAgain = async (targetOrder) => {
    setReordering(true);
    try {
      const res = await reorderAccountOrder(targetOrder.orderNumber);
      const data = res?.data || {};
      await syncCart();
      if (data.addedCount > 0) {
        toast.success(res?.message || 'Items added to your shopping bag.');
        openCart();
      } else {
        toast.info(res?.message || 'Items from this order are currently out of stock.');
      }
    } catch (err) {
      toast.error(err?.message || 'Could not reorder items.');
    } finally {
      setReordering(false);
    }
  };

  if (!initialized || !isAuthenticated || loading) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center gap-3 bg-[var(--bg)]">
        <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
          Loading Order Details...
        </p>
      </div>
    );
  }

  if (notFound || !order) {
    return (
      <div className="min-h-[65vh] bg-[var(--bg)] py-16 px-4 flex items-center justify-center">
        <div className="max-w-md w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--danger-bg)] text-[var(--danger-text)] grid place-items-center">
            <PackageX className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-2xl text-[var(--text-heading)]">Order Not Found</h1>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            This order could not be found under your account. Please check your order history.
          </p>
          <Link
            href="/account?tab=orders"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.12em] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to My Orders</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] py-8 sm:py-12 transition-colors duration-300">
      <div className="max-w-6xl mx-auto px-4 sm:px-8">
        <OrderDetailsView
          order={order}
          trackingMeta={trackingMeta}
          syncingTracking={syncingTracking}
          onSyncTracking={syncTracking}
          backHref="/account?tab=orders"
          onBuyAgain={handleBuyAgain}
          reordering={reordering}
          onReturnExchange={() => setReturnModalOpen(true)}
        />
      </div>

      {/* Return Modal */}
      {returnModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <h3 className="font-serif text-xl text-[var(--text-heading)]">
                Return / Exchange — #{order.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setReturnModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-[var(--surface-raised)] text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Enjoy 7-day complimentary exchanges and returns for unworn garments with tags intact.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs text-[var(--text-secondary)]"
              >
                Close
              </button>
              <a
                href={`https://wa.me/919829356967?text=${encodeURIComponent(
                  `Hello Muskan Collection Concierge! I would like to request a Return/Exchange for Order #${order.orderNumber}.`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="px-5 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold"
              >
                Request via WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
