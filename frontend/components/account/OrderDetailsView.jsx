'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Calendar,
  CreditCard,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Star,
  CheckCircle2,
} from 'lucide-react';
import DownloadInvoiceButton from '@/components/invoice/DownloadInvoiceButton';
import WriteReviewModal from './WriteReviewModal';
import { formatINR } from '@/lib/utils';
import {
  formatDateIN,
  formatDateTimeIN,
  getOrderDisplayStatus,
  resolveMediaUrl,
} from './accountUtils';
import OrderTrackingTimeline from './OrderTrackingTimeline';

export default function OrderDetailsView({
  order,
  trackingMeta = null,
  syncingTracking = false,
  onSyncTracking = null,
  onBack = null,
  backHref = '/account?tab=orders',
  onBuyAgain = null,
  reordering = false,
  onReturnExchange = null,
  reviewedKeys = null,
  onReviewSubmitted = null,
}) {
  const [reorderingItemId, setReorderingItemId] = useState(null);
  const [reviewTargetItem, setReviewTargetItem] = useState(null);
  const [localReviewedKeys, setLocalReviewedKeys] = useState(() => new Set());

  if (!order) return null;

  const statusMeta = getOrderDisplayStatus(order);
  const isDelivered = order.status === 'DELIVERED';
  const totalQty = (order.items || []).reduce((sum, i) => sum + (Number(i.quantity) || 1), 0);
  const gstSummary = order.invoice?.taxSummary || null;

  const handleItemBuyAgain = async (item) => {
    if (!onBuyAgain) return;
    setReorderingItemId(item.id);
    try {
      await onBuyAgain(order, item);
    } finally {
      setReorderingItemId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Order Header Card (Amazon + Muskan Pink/White Premium) */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-7 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[var(--line)]">
          <div className="space-y-2">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to My Orders</span>
              </button>
            ) : (
              <Link
                href={backHref}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to My Orders</span>
              </Link>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[var(--text-heading)]">
                Order #{order.orderNumber}
              </h1>
              <span
                className={`px-3 py-1 rounded-full border text-xs font-semibold uppercase tracking-[0.08em] ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
                Placed on {formatDateTimeIN(order.createdAt)}
              </span>
              <span>·</span>
              <span>
                {totalQty} {totalQty === 1 ? 'item' : 'items'}
              </span>
              <span>·</span>
              <span className="font-semibold text-[var(--text-heading)]">
                Total {formatINR(order.total)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <DownloadInvoiceButton order={order} showEmailAction />

            {isDelivered && onReturnExchange && (
              <button
                type="button"
                onClick={() => onReturnExchange(order)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Return / Exchange</span>
              </button>
            )}

            {onBuyAgain && (
              <button
                type="button"
                disabled={reordering}
                onClick={() => onBuyAgain(order)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.1em] transition-colors disabled:opacity-60"
              >
                {reordering ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Buy Again</span>
              </button>
            )}
          </div>
        </div>

        {/* Section A: Order Information Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
          <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] p-3">
            <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
              Order ID
            </span>
            <span className="font-semibold text-[var(--text-heading)] mt-1 block truncate">
              #{order.orderNumber}
            </span>
          </div>
          <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] p-3">
            <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
              Order Date
            </span>
            <span className="font-semibold text-[var(--text-heading)] mt-1 block">
              {formatDateIN(order.createdAt)}
            </span>
          </div>
          <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] p-3">
            <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
              Order Status
            </span>
            <span className="font-semibold text-[var(--text-heading)] mt-1 block">
              {statusMeta.label}
            </span>
          </div>
          <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] p-3">
            <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
              Order Total
            </span>
            <span className="font-semibold text-[var(--text-heading)] mt-1 block">
              {formatINR(order.total)}
            </span>
          </div>
          <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] p-3">
            <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
              Payment Method
            </span>
            <span className="font-semibold text-[var(--text-heading)] mt-1 block">
              {order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Prepaid Online'}
            </span>
          </div>
          <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] p-3">
            <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
              Payment Status
            </span>
            <span className="font-semibold text-[var(--text-heading)] mt-1 block">
              {order.paymentStatus === 'COD_PENDING' ? 'Pay on Delivery' : order.paymentStatus || 'PENDING'}
            </span>
          </div>
        </div>
      </div>

      {/* Sections D & E: Order Tracking Timeline + Live Courier Info */}
      <OrderTrackingTimeline
        order={order}
        trackingMeta={trackingMeta}
        syncing={syncingTracking}
        onSyncTracking={onSyncTracking}
      />

      {/* Section B: Product Information */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
          <h3 className="font-serif text-xl text-[var(--text-heading)] flex items-center gap-2">
            <Package className="w-4 h-4 text-[var(--accent)]" />
            <span>Items in Your Order ({order.items?.length || 0})</span>
          </h3>
        </div>

        <div className="divide-y divide-[var(--line)]">
          {(order.items || []).map((item) => {
            const imgSrc = resolveMediaUrl(item.productImage);
            const productHref = item.productSlug ? `/product/${item.productSlug}` : null;
            const computedLineTotal = Number(item.unitPrice) * (Number(item.quantity) || 1);
            const itemDiscount = Math.max(0, computedLineTotal - Number(item.subtotal));

            return (
              <div
                key={item.id}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-20 h-24 rounded-xl overflow-hidden bg-[var(--surface-raised)] border border-[var(--line)] shrink-0">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={item.productName}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                        No Image
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    {productHref ? (
                      <Link
                        href={productHref}
                        className="text-sm sm:text-base font-semibold text-[var(--text-heading)] hover:text-[var(--accent)] transition-colors block truncate"
                      >
                        {item.productName}
                      </Link>
                    ) : (
                      <p className="text-sm sm:text-base font-semibold text-[var(--text-heading)] truncate">
                        {item.productName}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span>
                        Size: <strong className="text-[var(--text-primary)]">{item.sizeName}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Color: <strong className="text-[var(--text-primary)]">{item.colorName}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Qty: <strong className="text-[var(--text-primary)]">{item.quantity}</strong>
                      </span>
                      {item.productSku && (
                        <>
                          <span>·</span>
                          <span className="text-[var(--text-muted)]">SKU: {item.productSku}</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                      <span>Unit Price: {formatINR(item.unitPrice)}</span>
                      {itemDiscount > 0 && (
                        <span className="text-[var(--success-text)]">
                          Item Discount: -{formatINR(itemDiscount)}
                        </span>
                      )}
                      {item.gstRate !== undefined && (
                        <span>HSN {item.hsnCode || '6204'} · GST {item.gstRate}%</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <div className="text-right">
                    <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
                      Item Subtotal
                    </span>
                    <span className="text-base font-semibold text-[var(--text-heading)]">
                      {formatINR(item.subtotal)}
                    </span>
                  </div>

                  {onBuyAgain && item.variantId && (
                    <button
                      type="button"
                      disabled={reorderingItemId === item.id}
                      onClick={() => handleItemBuyAgain(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] transition-colors"
                    >
                      {reorderingItemId === item.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3 text-[var(--accent)]" />
                      )}
                      <span>Buy Again</span>
                    </button>
                  )}

                  {(order?.status === 'DELIVERED' ||
                    String(order?.shipmentStatus || '').toUpperCase() === 'DELIVERED') &&
                    item.productId && (
                    (reviewedKeys?.has(`${order.id}::${item.productId}`) ||
                      localReviewedKeys.has(`${order.id}::${item.productId}`)) ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60 text-xs font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Review Submitted</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setReviewTargetItem(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B69A69]/60 bg-[#FAF7F2] hover:bg-[#F3EDE0] text-[#78172F] dark:bg-[#2A2218] dark:hover:bg-[#362C20] dark:text-[#F1D88A] dark:border-[#B69A69]/40 text-xs font-semibold transition-colors"
                      >
                        <Star className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>Write Review</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {reviewTargetItem && (
        <WriteReviewModal
          isOpen={Boolean(reviewTargetItem)}
          onClose={() => setReviewTargetItem(null)}
          order={order}
          item={reviewTargetItem}
          onSubmitted={(rev) => {
            setLocalReviewedKeys((prev) => new Set([...prev, `${rev.orderId}::${rev.productId}`]));
            if (typeof onReviewSubmitted === 'function') onReviewSubmitted(rev);
          }}
        />
      )}

      {/* Sections C & F: Shipping Address, Billing Address & Payment Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* C. Shipping & Billing Addresses */}
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-5 shadow-sm">
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--line)]">
              <MapPin className="w-4 h-4 text-[var(--accent)]" />
              <h3 className="font-serif text-lg text-[var(--text-heading)]">Shipping Address</h3>
            </div>
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-[var(--text-heading)]">{order.customerName}</p>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                {order.shippingAddress}
              </p>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                {order.city}, {order.state} — <strong className="text-[var(--text-primary)]">{order.pincode}</strong>
              </p>
              <p className="text-xs text-[var(--text-muted)] pt-1">
                Mobile: <strong className="text-[var(--text-primary)]">+91 {order.customerPhone}</strong>
              </p>
              {order.notes && (
                <p className="text-xs text-[var(--text-muted)] pt-1">
                  Delivery Note: {order.notes}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-[var(--line)]">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Billing Address
            </h4>
            <div className="space-y-0.5 text-xs text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-heading)]">{order.customerName}</p>
              <p>{order.billingAddress || order.shippingAddress}</p>
              <p>
                {order.city}, {order.state} — {order.pincode}
              </p>
              {order.customerGstin && (
                <p className="text-[11px] text-[var(--text-muted)] pt-0.5">
                  GSTIN: {order.customerGstin}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* F. Payment Summary */}
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-3 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
            <h3 className="font-serif text-lg text-[var(--text-heading)] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[var(--accent)]" />
              <span>Payment Summary</span>
            </h3>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--surface-raised)] border border-[var(--line)] text-[11px] font-semibold text-[var(--text-secondary)]">
              <ShieldCheck className="w-3 h-3 text-[var(--accent)]" />
              {order.paymentMethod === 'COD' ? 'COD' : 'Prepaid'}
            </span>
          </div>

          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Product Subtotal</span>
              <span className="font-medium text-[var(--text-heading)]">{formatINR(order.subtotal)}</span>
            </div>

            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>
                {order.couponCode ? `Discount (${order.couponCode})` : 'Discount'}
              </span>
              <span className={`font-medium ${order.discountAmount > 0 ? 'text-[var(--success-text)]' : 'text-[var(--text-heading)]'}`}>
                {order.discountAmount > 0 ? `-${formatINR(order.discountAmount)}` : formatINR(0)}
              </span>
            </div>

            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Delivery Charges</span>
              <span className={`font-medium ${Number(order.deliveryCharge) > 0 ? 'text-[var(--text-heading)]' : 'text-[var(--success-text)]'}`}>
                {Number(order.deliveryCharge) > 0 ? formatINR(order.deliveryCharge) : 'FREE (₹0)'}
              </span>
            </div>

            <div className="flex justify-between text-[var(--text-muted)] text-xs">
              <span>
                {gstSummary?.isIntraState
                  ? 'GST Amount (Included · CGST + SGST)'
                  : gstSummary
                  ? 'GST Amount (Included · IGST)'
                  : 'GST Amount'}
              </span>
              <span>
                {order.invoice?.gstTotal !== null && order.invoice?.gstTotal !== undefined
                  ? formatINR(order.invoice.gstTotal)
                  : order.taxTotal !== null && order.taxTotal !== undefined
                  ? formatINR(order.taxTotal)
                  : 'Included in price'}
              </span>
            </div>

            <div className="flex justify-between pt-3 border-t border-[var(--line)] text-base font-semibold text-[var(--text-heading)]">
              <span>Final Payable Amount</span>
              <span className="text-[var(--accent)]">{formatINR(order.total)}</span>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>
                Transaction Status:{' '}
                <strong className="text-[var(--text-primary)]">
                  {order.paymentStatus === 'PAID'
                    ? 'Paid'
                    : order.paymentStatus === 'COD_PENDING'
                    ? 'Pay on Delivery (COD)'
                    : order.paymentStatus || 'Pending'}
                </strong>
              </span>
              {order.razorpayPaymentId && (
                <span className="truncate">Ref: {order.razorpayPaymentId}</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
