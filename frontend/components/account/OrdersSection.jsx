'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Star,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  getAccountOrderDetail,
  getAccountOrders,
  getMyReviews,
  getOrderLiveTracking,
  reorderAccountOrder,
} from '@/services/customer-account.service';
import DownloadInvoiceButton from '@/components/invoice/DownloadInvoiceButton';
import OrderDetailsView from '@/components/account/OrderDetailsView';
import WriteReviewModal from '@/components/account/WriteReviewModal';
import { useCartStore } from '@/store/cartStore';
import { formatINR } from '@/lib/utils';
import {
  formatDateIN,
  getOrderDisplayStatus,
  resolveMediaUrl,
} from './accountUtils';
import { toast } from 'sonner';

const FILTER_TABS = [
  { id: 'all', label: 'All Orders' },
  { id: 'pending', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'processing', label: 'Processing' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'out_for_delivery', label: 'Out for Delivery' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'returned', label: 'Returned' },
  { id: 'refunded', label: 'Refunded' },
];

const DATE_FILTERS = [
  { id: 'all', label: 'All Dates' },
  { id: '30d', label: 'Last 30 days' },
  { id: '3m', label: 'Last 3 months' },
  { id: '6m', label: 'Last 6 months' },
  { id: String(new Date().getFullYear()), label: String(new Date().getFullYear()) },
  { id: String(new Date().getFullYear() - 1), label: String(new Date().getFullYear() - 1) },
  { id: 'custom', label: 'Custom Range' },
];

export default function OrdersSection({ onOrdersSynced }) {
  const [filter, setFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [dateFilter, setDateFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [orders, setOrders] = useState([]);
  const [counts, setCounts] = useState({});
  const [pagination, setPagination] = useState({ page: 1, total: 0, hasMore: false });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // In-profile Amazon-inspired Order Details & Tracking panel
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [trackingMeta, setTrackingMeta] = useState(null);
  const [syncingTracking, setSyncingTracking] = useState(false);

  // Return/Exchange & Reorder state
  const [returnTarget, setReturnTarget] = useState(null);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewedKeys, setReviewedKeys] = useState(() => new Set());

  useEffect(() => {
    let active = true;
    getMyReviews()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setReviewedKeys(new Set(list.map((r) => `${r.orderId}::${r.productId}`)));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [reorderingOrderNum, setReorderingOrderNum] = useState(null);

  const syncCart = useCartStore((state) => state.syncCart);
  const openCart = useCartStore((state) => state.openCart);

  const fetchOrdersPage = useCallback(
    async ({ targetPage = 1, append = false } = {}) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }

      try {
        const data = await getAccountOrders({
          filter,
          search: searchInput.trim(),
          dateFilter: dateFilter === 'custom' ? '' : dateFilter,
          fromDate: dateFilter === 'custom' ? fromDate : '',
          toDate: dateFilter === 'custom' ? toDate : '',
          sort,
          page: targetPage,
          limit: 8,
        });
        const list = data?.orders || [];
        setCounts(data?.counts || {});
        setPagination(data?.pagination || { page: targetPage, total: list.length, hasMore: false });

        if (append) {
          setOrders((prev) => {
            const seen = new Set(prev.map((o) => o.id));
            return [...prev, ...list.filter((o) => !seen.has(o.id))];
          });
        } else {
          setOrders(list);
          if (filter === 'all' && !searchInput.trim() && dateFilter === 'all') {
            onOrdersSynced?.(list);
          }
        }
      } catch (err) {
        toast.error(err?.message || 'Unable to load your orders.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filter, searchInput, dateFilter, fromDate, toDate, sort, onOrdersSynced]
  );

  useEffect(() => {
    setPage(1);
    const timer = setTimeout(() => {
      fetchOrdersPage({ targetPage: 1, append: false });
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchOrdersPage]);

  const handleLoadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    fetchOrdersPage({ targetPage: nextPage, append: true });
  };

  const handleSyncTrackingForSelected = useCallback(async (orderNumber, notify = true) => {
    if (!orderNumber) return;
    setSyncingTracking(true);
    try {
      const data = await getOrderLiveTracking(orderNumber, true);
      if (data?.trackingMeta) setTrackingMeta(data.trackingMeta);
      setSelectedOrder((prev) =>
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
              orderTimelineStages: data.orderTimelineStages || prev.orderTimelineStages,
              exceptionState: data.exceptionState ?? prev.exceptionState,
              statusHistory: data.trackingHistory || prev.statusHistory,
            }
          : prev
      );
      if (notify && data?.trackingMeta?.synced) {
        toast.success(data.trackingMeta.message || 'Tracking refreshed.');
      }
    } catch {
      if (notify) toast.error('Unable to refresh courier tracking right now.');
    } finally {
      setSyncingTracking(false);
    }
  }, []);

  const openOrderDetailsInProfile = async (order, { focusTracking = false } = {}) => {
    setSelectedOrder(order);
    setTrackingMeta(null);
    setDetailLoading(true);
    try {
      const data = await getAccountOrderDetail(order.orderNumber);
      if (data?.order) {
        setSelectedOrder(data.order);
      }
      await handleSyncTrackingForSelected(order.orderNumber, false);
    } catch (err) {
      toast.error(err?.message || 'Could not load complete order details.');
    } finally {
      setDetailLoading(false);
      if (focusTracking && typeof document !== 'undefined') {
        setTimeout(() => {
          document.getElementById('tracking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }
    }
  };

  const handleBuyAgain = async (order) => {
    setReorderingOrderNum(order.orderNumber);
    try {
      const res = await reorderAccountOrder(order.orderNumber);
      const data = res?.data || {};
      await syncCart();
      if (data.addedCount > 0) {
        toast.success(res?.message || `Added items from #${order.orderNumber} to your bag.`);
        openCart();
      } else {
        toast.info(res?.message || 'Items from this order are currently out of stock.');
      }
    } catch (err) {
      toast.error(err?.message || 'Could not add items to bag.');
    } finally {
      setReorderingOrderNum(null);
    }
  };

  const getDeliverySubtitle = (order) => {
    const isCancelled = order.status === 'CANCELLED';
    const isDelivered = order.status === 'DELIVERED';
    if (isDelivered) {
      return order.deliveredAt
        ? `Delivered on ${formatDateIN(order.deliveredAt)}`
        : 'Delivered to customer';
    }
    if (isCancelled) {
      return order.cancellation?.refundStatus === 'COMPLETED'
        ? 'Cancelled · Refund completed'
        : 'Order cancelled';
    }
    if (order.estimatedDelivery) {
      return `Arriving by ${formatDateIN(order.estimatedDelivery)}${
        order.courier ? ` · via ${order.courier}` : ''
      }`;
    }
    if (order.courier && (order.awbCode || order.trackingNumber)) {
      return `Shipped via ${order.courier} · AWB ${order.awbCode || order.trackingNumber}`;
    }
    if (order.shipmentStatus) {
      return `Status: ${order.shipmentStatus.replace(/_/g, ' ')}`;
    }
    return null;
  };

  // Show in-profile Order Details panel cleanly when an order is selected
  if (selectedOrder) {
    return (
      <div className="space-y-4">
        {detailLoading && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] px-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
            <span>Syncing latest order and NimbusPost tracking details...</span>
          </div>
        )}
        <OrderDetailsView
          order={selectedOrder}
          trackingMeta={trackingMeta}
          syncingTracking={syncingTracking}
          onSyncTracking={() => handleSyncTrackingForSelected(selectedOrder.orderNumber, true)}
          onBack={() => {
            setSelectedOrder(null);
            setTrackingMeta(null);
          }}
          onBuyAgain={(ord) => handleBuyAgain(ord)}
          reordering={reorderingOrderNum === selectedOrder.orderNumber}
          onReturnExchange={selectedOrder.status === 'DELIVERED' ? () => setReturnTarget(selectedOrder) : null}
          reviewedKeys={reviewedKeys}
          onReviewSubmitted={(rev) =>
            setReviewedKeys((prev) => new Set([...prev, `${rev.orderId}::${rev.productId}`]))
          }
        />

        {/* Shared Modals stay active */}
        {returnTarget && (
          <ReturnModal returnTarget={returnTarget} onClose={() => setReturnTarget(null)} />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Filters Toolbar */}
      <div className="space-y-5">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[var(--text-heading)] tracking-tight">
            My Orders
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
            View and manage your recent orders
          </p>
        </div>

        {/* Unified All Orders Header + Search, Date, Status & Sort Controls */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[var(--line)] pb-3">
          <div className="inline-flex items-center pb-2.5 border-b-2 border-[#C2185B] self-start">
            <span className="text-xs sm:text-[13px] font-semibold text-[var(--text-heading)]">
              All Orders
            </span>
          </div>

          {/* Search + Date + Status + Sort Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search all orders..."
                className="bg-[#FFFFFF] focus:bg-[#FFFFFF] text-[#1F1619] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#C2185B]/15 transition-colors border border-[#E5E7EB] focus:border-[#C2185B] w-full rounded-lg pl-9 pr-7 py-2 text-xs font-medium dark:bg-[var(--surface)] dark:text-[var(--text-primary)] dark:border-[var(--border)]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1F1619]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter orders by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-[#FFFFFF] focus:bg-[#FFFFFF] text-[#1F1619] focus:outline-none focus:ring-2 focus:ring-[#C2185B]/15 transition-colors border border-[#E5E7EB] focus:border-[#C2185B] rounded-lg px-3 py-2 text-xs font-medium cursor-pointer dark:bg-[var(--surface)] dark:text-[var(--text-primary)] dark:border-[var(--border)]"
            >
              {DATE_FILTERS.map((df) => (
                <option key={df.id} value={df.id} className="bg-[#FFFFFF] text-[#1F1619]">
                  {df.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter orders by status"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="bg-[#FFFFFF] focus:bg-[#FFFFFF] text-[#1F1619] focus:outline-none focus:ring-2 focus:ring-[#C2185B]/15 transition-colors border border-[#E5E7EB] focus:border-[#C2185B] rounded-lg px-3 py-2 text-xs font-medium cursor-pointer dark:bg-[var(--surface)] dark:text-[var(--text-primary)] dark:border-[var(--border)]"
            >
              {FILTER_TABS.map((tab) => (
                <option key={tab.id} value={tab.id} className="bg-[#FFFFFF] text-[#1F1619]">
                  Status: {tab.id === 'all' ? 'All' : tab.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort orders"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="bg-[#FFFFFF] focus:bg-[#FFFFFF] text-[#1F1619] focus:outline-none focus:ring-2 focus:ring-[#C2185B]/15 transition-colors border border-[#E5E7EB] focus:border-[#C2185B] rounded-lg px-3 py-2 text-xs font-medium cursor-pointer dark:bg-[var(--surface)] dark:text-[var(--text-primary)] dark:border-[var(--border)]"
            >
              <option value="newest" className="bg-[#FFFFFF] text-[#1F1619]">Newest First</option>
              <option value="oldest" className="bg-[#FFFFFF] text-[#1F1619]">Oldest First</option>
            </select>
          </div>
        </div>

        {/* Optional Custom Date Range Inputs */}
        {dateFilter === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-xs">
            <label className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
              <span>From:</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="bg-[#FFFFFF] text-[#1F1619] border border-[#E5E7EB] focus:border-[#C2185B] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2185B]/15 dark:bg-[var(--surface)] dark:text-[var(--text-primary)] dark:border-[var(--border)]"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
              <span>To:</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="bg-[#FFFFFF] text-[#1F1619] border border-[#E5E7EB] focus:border-[#C2185B] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2185B]/15 dark:bg-[var(--surface)] dark:text-[var(--text-primary)] dark:border-[var(--border)]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-48 rounded-2xl border border-[var(--line)] bg-[var(--surface)] animate-pulse"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] py-14 px-6 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FDF2F8] dark:bg-[#C2185B]/15 border border-[#FBCFE8] dark:border-[#C2185B]/30 flex items-center justify-center text-[#C2185B]">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-serif text-xl text-[var(--text-heading)]">
              {searchInput || filter !== 'all' || dateFilter !== 'all'
                ? 'No matching orders found'
                : 'You have not placed any orders yet'}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto">
              {searchInput || filter !== 'all' || dateFilter !== 'all'
                ? 'Try clearing your search or changing the date and status filters.'
                : 'Explore our handcrafted bridal lehengas, festive sarees, and couture ensembles.'}
            </p>
          </div>
          {searchInput || filter !== 'all' || dateFilter !== 'all' ? (
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setDateFilter('all');
                setFromDate('');
                setToDate('');
                setSearchInput('');
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2185B] hover:bg-[#9E144A] text-white text-xs font-semibold uppercase tracking-[0.12em] transition-colors"
            >
              Reset Filters
            </button>
          ) : (
            <Link
              href="/new-arrivals"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#C2185B] hover:bg-[#9E144A] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Start Shopping</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const statusMeta = getOrderDisplayStatus(order);
            const isDelivered =
              order.status === 'DELIVERED' ||
              String(order.shipmentStatus || '').toUpperCase() === 'DELIVERED';
            const isCancelled = order.status === 'CANCELLED';
            const deliveryNote = getDeliverySubtitle(order);
            const leadItem = order.items?.[0] || null;
            const primaryProductSlug = leadItem?.productSlug;

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden shadow-[0_1px_4px_rgba(17,17,17,0.03)] hover:border-[#C2185B]/40 transition-all"
              >
                {/* Order Card Header Bar (Soft Blush Pink #FDF2F5 + Rose Border #F3DCE3) */}
                <div className="px-4 sm:px-6 py-3.5 bg-[#FDF2F5] dark:bg-[#23181C] border-b border-[#F3DCE3] dark:border-[var(--line)] flex flex-wrap items-center justify-between gap-4">
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-7 gap-y-2 text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#8C4A5E] dark:text-[#D99BB0] block font-medium">
                        ORDER PLACED:
                      </span>
                      <span className="font-semibold text-[#1F1619] dark:text-[var(--text-heading)]">
                        {formatDateIN(order.createdAt)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#8C4A5E] dark:text-[#D99BB0] block font-medium">
                        TOTAL:
                      </span>
                      <span className="font-semibold text-[#1F1619] dark:text-[var(--text-heading)]">
                        {formatINR(order.total)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#8C4A5E] dark:text-[#D99BB0] block font-medium">
                        SHIP TO:
                      </span>
                      <span className="font-semibold text-[#1F1619] dark:text-[var(--text-heading)]">
                        {order.customerName}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#8C4A5E] dark:text-[#D99BB0] block font-medium">
                        PAYMENT:
                      </span>
                      <span className="font-medium text-[#1F1619] dark:text-[var(--text-primary)]">
                        {order.paymentMethod === 'COD' ? 'COD' : 'Prepaid'}
                      </span>
                    </div>
                  </div>

                  <div className="text-left sm:text-right text-xs">
                    <span className="text-[10px] uppercase tracking-wider text-[#8C4A5E] dark:text-[#D99BB0] block font-medium">
                      ORDER #
                    </span>
                    <button
                      type="button"
                      onClick={() => openOrderDetailsInProfile(order)}
                      className="font-semibold text-[#1F1619] dark:text-[var(--text-heading)] hover:text-[#C2185B] transition-colors"
                    >
                      {order.orderNumber}
                    </button>
                  </div>
                </div>

                {/* Order Card Body: 2-Column Split (Left Info + Right Action Buttons) */}
                <div className="p-4 sm:p-6 flex flex-col md:flex-row md:items-start justify-between gap-6">
                  {/* Left: Status Badge + Product Items */}
                  <div className="flex-1 min-w-0 space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${statusMeta.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass || 'bg-current'}`} />
                        <span>{statusMeta.label}</span>
                      </span>
                      {deliveryNote && (
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          {deliveryNote}
                        </span>
                      )}
                    </div>

                    <div className="space-y-3.5">
                      {(order.items || []).map((item) => {
                        const imgSrc = resolveMediaUrl(item.productImage);
                        return (
                          <div key={item.id} className="flex items-start gap-4">
                            <button
                              type="button"
                              onClick={() => openOrderDetailsInProfile(order)}
                              className="w-16 h-20 sm:w-20 sm:h-24 rounded-xl overflow-hidden bg-[var(--surface-hover)] border border-[var(--line)] shrink-0 text-left"
                            >
                              {imgSrc ? (
                                <img
                                  src={imgSrc}
                                  alt={item.productName}
                                  className="w-full h-full object-cover object-top hover:scale-105 transition-transform duration-300"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                                  No Image
                                </div>
                              )}
                            </button>

                            <div className="flex-1 min-w-0 space-y-1">
                              <button
                                type="button"
                                onClick={() => openOrderDetailsInProfile(order)}
                                className="text-left text-sm sm:text-[15px] font-semibold text-[var(--text-heading)] hover:text-[#C2185B] transition-colors line-clamp-2"
                              >
                                {item.productName}
                              </button>
                              <div className="text-xs text-[var(--text-secondary)] space-y-0.5">
                                {item.sizeName && (
                                  <p>
                                    Size: <span className="font-medium text-[var(--text-primary)]">{item.sizeName}</span>
                                    {item.colorName ? ` · Color: ${item.colorName}` : ''}
                                  </p>
                                )}
                                <p>Qty: {item.quantity}</p>
                                <p className="font-semibold text-[var(--text-heading)] pt-0.5">
                                  Price: {formatINR(item.subtotal)}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {isCancelled && order.cancellation && (
                      <div className="rounded-xl bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3.5 py-2 text-xs text-[var(--danger-text)]">
                        <span className="font-semibold">Cancelled:</span> {order.cancellation.reason}
                        {order.cancellation.refundStatus === 'INITIATED' &&
                          ' · Refund initiated to original payment source'}
                      </div>
                    )}
                  </div>

                  {/* Right: Stacked Amazon-Style Action Column */}
                  <div className="w-full md:w-48 shrink-0 flex flex-col gap-2">
                    {isDelivered ? (
                      <button
                        type="button"
                        disabled={reorderingOrderNum === order.orderNumber}
                        onClick={() => handleBuyAgain(order)}
                        className="w-full min-h-[38px] px-4 py-2 rounded-lg bg-[#C2185B] hover:bg-[#9E144A] text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        {reorderingOrderNum === order.orderNumber && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>Buy Again</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openOrderDetailsInProfile(order, { focusTracking: true })}
                        className="w-full min-h-[38px] px-4 py-2 rounded-lg bg-[#C2185B] hover:bg-[#9E144A] text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <span>Track Package</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openOrderDetailsInProfile(order)}
                      className="w-full min-h-[38px] px-4 py-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] hover:border-[var(--ink)]/30 text-[var(--text-primary)] text-xs font-medium transition-colors"
                    >
                      View Order Details
                    </button>

                    <DownloadInvoiceButton order={order} compact />

                    {!isDelivered && (
                      <button
                        type="button"
                        disabled={reorderingOrderNum === order.orderNumber}
                        onClick={() => handleBuyAgain(order)}
                        className="w-full min-h-[38px] px-4 py-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] hover:border-[var(--ink)]/30 text-[var(--text-primary)] text-xs font-medium transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        {reorderingOrderNum === order.orderNumber && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C2185B]" />
                        )}
                        <span>Buy Again</span>
                      </button>
                    )}

                    {isDelivered && leadItem?.productId && (
                      reviewedKeys.has(`${order.id}::${leadItem.productId}`) ? (
                        <span className="w-full min-h-[38px] px-4 py-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60 text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Review Submitted</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setReviewTarget({ order, item: leadItem })}
                          className="w-full min-h-[38px] px-4 py-2 rounded-lg border border-[#B69A69]/60 bg-[#FAF7F2] hover:bg-[#F3EDE0] text-[#78172F] dark:bg-[#2A2218] dark:hover:bg-[#362C20] dark:text-[#F1D88A] dark:border-[#B69A69]/40 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
                        >
                          <Star className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>Write Review</span>
                        </button>
                      )
                    )}

                    {isDelivered && (
                      <button
                        type="button"
                        onClick={() => setReturnTarget(order)}
                        className="w-full min-h-[38px] px-4 py-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] text-xs font-medium transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Return / Exchange</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Load More / Pagination */}
          {pagination.hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl border border-[#C2185B] text-[#C2185B] hover:bg-[#C2185B] hover:text-white text-xs font-semibold uppercase tracking-[0.12em] transition-colors disabled:opacity-60"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading more...</span>
                  </>
                ) : (
                  <span>Load More Orders ({pagination.total - orders.length} remaining)</span>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {returnTarget && (
        <ReturnModal returnTarget={returnTarget} onClose={() => setReturnTarget(null)} />
      )}

      {reviewTarget && (
        <WriteReviewModal
          isOpen={Boolean(reviewTarget)}
          onClose={() => setReviewTarget(null)}
          order={reviewTarget.order}
          item={reviewTarget.item}
          onSubmitted={(rev) =>
            setReviewedKeys((prev) => new Set([...prev, `${rev.orderId}::${rev.productId}`]))
          }
        />
      )}
    </div>
  );
}

function ReturnModal({ returnTarget, onClose }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
          <h3 className="font-serif text-xl text-[var(--text-heading)]">
            Return &amp; Exchange — #{returnTarget.orderNumber}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[var(--surface-hover)] text-[var(--text-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          We offer complimentary 7-day returns &amp; size exchanges on unworn outfits with original tags intact. Connect with our Atelier Concierge on WhatsApp for priority doorstep pickup.
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs font-medium text-[var(--text-secondary)]"
          >
            Close
          </button>
          <a
            href={`https://wa.me/919829356967?text=${encodeURIComponent(
              `Hello Muskan Collection Concierge! I would like to request a Return/Exchange for Order #${returnTarget.orderNumber}.`
            )}`}
            target="_blank"
            rel="noreferrer"
            className="px-5 py-2 rounded-xl bg-[#C2185B] hover:bg-[#9E144A] text-white text-xs font-semibold uppercase tracking-[0.1em]"
          >
            Request via WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
