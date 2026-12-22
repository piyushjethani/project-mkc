'use client';

import {
  AlertTriangle,
  Check,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatDateIN, formatDateTimeIN } from './accountUtils';

const DEFAULT_STEPS = [
  { key: 'CONFIRMED', label: 'Order Confirmed' },
  { key: 'PICKED_UP', label: 'Picked Up' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
];

const SIX_STAGE_DEFAULTS = [
  { key: 'PLACED', label: 'Order Placed' },
  { key: 'CONFIRMED', label: 'Order Confirmed' },
  { key: 'PROCESSING', label: 'Processing' },
  { key: 'SHIPPED', label: 'Shipped' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
];

function deriveSixStageTimeline(order) {
  const status = String(order?.status || 'NEW').toUpperCase();
  const ship = String(order?.shipmentStatus || '').toUpperCase();
  const history = Array.isArray(order?.statusHistory) ? order.statusHistory : [];

  const isException =
    status === 'CANCELLED' ||
    ship.includes('RTO') ||
    ship.includes('RETURN') ||
    ship.includes('FAILED') ||
    ship.includes('UNDELIVERED');

  let reachedIndex = 0;
  if (status === 'DELIVERED' || ship === 'DELIVERED') {
    reachedIndex = 5;
  } else if (ship.includes('OUT_FOR_DELIVERY') || ship.includes('OUT FOR DELIVERY') || ship === 'OFD') {
    reachedIndex = 4;
  } else if (
    status === 'DISPATCHED' ||
    ship.includes('PICKED_UP') ||
    ship.includes('PICKED UP') ||
    ship.includes('IN_TRANSIT') ||
    ship === 'TRANSIT' ||
    ship.includes('SHIPPED') ||
    Boolean(order?.pickedUpAt)
  ) {
    reachedIndex = 3;
  } else if (status === 'PROCESSING') {
    reachedIndex = 2;
  } else if (status === 'CONFIRMED') {
    reachedIndex = 1;
  }

  if (isException) {
    reachedIndex = history.reduce((acc, ev) => {
      const s = String(ev.status || '').toUpperCase();
      const ec = String(ev.eventCode || '').toUpperCase();
      if (s === 'DELIVERED' || ec === 'DELIVERED') return Math.max(acc, 5);
      if (ec.includes('OUT_FOR_DELIVERY') || ec === 'OFD') return Math.max(acc, 4);
      if (s === 'DISPATCHED' || ec.includes('PICKED_UP') || ec.includes('IN_TRANSIT') || ec.includes('SHIPPED')) {
        return Math.max(acc, 3);
      }
      if (s === 'PROCESSING') return Math.max(acc, 2);
      if (s === 'CONFIRMED') return Math.max(acc, 1);
      return acc;
    }, 0);
  }

  return SIX_STAGE_DEFAULTS.map((st, idx) => ({
    ...st,
    completed: idx <= reachedIndex,
    current: !isException && idx === reachedIndex && status !== 'DELIVERED',
    upcoming: idx > reachedIndex,
    timestamp: idx === 0 ? order?.createdAt || null : idx === 5 ? order?.deliveredAt || null : null,
  }));
}

export default function OrderTrackingTimeline({
  order,
  trackingMeta = null,
  syncing = false,
  onSyncTracking = null,
  useSixStages = true,
}) {
  const sourceSteps =
    useSixStages && Array.isArray(order?.orderTimelineStages) && order.orderTimelineStages.length > 0
      ? order.orderTimelineStages
      : useSixStages
      ? deriveSixStageTimeline(order)
      : Array.isArray(order?.trackingSteps) && order.trackingSteps.length > 0
      ? order.trackingSteps
      : DEFAULT_STEPS.map((s, idx) => ({
          ...s,
          completed: idx === 0,
          current: idx === 0,
          upcoming: idx > 0,
        }));

  const steps = sourceSteps;
  const exceptionState = order?.exceptionState || null;
  const history = [...(order?.statusHistory || [])].sort(
    (a, b) =>
      new Date(b.eventTimestamp || b.createdAt).getTime() -
      new Date(a.eventTimestamp || a.createdAt).getTime()
  );

  const completedCount = steps.filter((s) => s.completed).length;
  const progressPct = Math.min(100, Math.round((Math.max(0, completedCount - 1) / Math.max(1, steps.length - 1)) * 100));

  return (
    <div id="tracking" className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-6 shadow-sm">
      {/* Header + Live Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--line)]">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[var(--accent)]/10 text-[var(--accent)] grid place-items-center">
              <Truck className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-serif text-xl text-[var(--text-heading)] leading-tight">
                Live Shipment &amp; Order Tracking
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {order?.estimatedDelivery && !exceptionState
                  ? `Estimated delivery by ${formatDateIN(order.estimatedDelivery)}`
                  : exceptionState === 'CANCELLED'
                  ? 'Order cancelled before delivery'
                  : exceptionState === 'REFUNDED'
                  ? 'Order cancelled & refund processed'
                  : exceptionState === 'RETURNED'
                  ? 'Shipment returned to boutique'
                  : 'Real-time milestone updates from Muskan Collection'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSyncTracking && order?.status !== 'CANCELLED' && (
            <button
              type="button"
              onClick={onSyncTracking}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text-primary)] transition-colors disabled:opacity-60"
            >
              {syncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[var(--accent)]" />
              )}
              <span>{syncing ? 'Refreshing...' : 'Refresh Tracking'}</span>
            </button>
          )}

          {order?.trackingUrl && (
            <a
              href={order.trackingUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors"
            >
              <span>Courier Tracking</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Exception Banner (Cancelled / Returned / Refunded / Delivery Failed) */}
      {exceptionState && (
        <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 flex items-start gap-3">
          {exceptionState === 'RETURNED' || exceptionState === 'REFUNDED' ? (
            <RotateCcw className="w-5 h-5 text-[var(--danger-text)] shrink-0 mt-0.5" />
          ) : exceptionState === 'DELIVERY_FAILED' ? (
            <AlertTriangle className="w-5 h-5 text-[var(--danger-text)] shrink-0 mt-0.5" />
          ) : (
            <XCircle className="w-5 h-5 text-[var(--danger-text)] shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-[var(--danger-text)] uppercase tracking-wider">
              {exceptionState === 'REFUNDED'
                ? 'Order Cancelled & Refund Initiated'
                : exceptionState === 'RETURNED'
                ? 'Order Returned'
                : exceptionState === 'DELIVERY_FAILED'
                ? 'Delivery Attempt Issue'
                : 'Order Cancelled'}
            </p>
            {order?.cancellation?.reason && (
              <p className="text-[var(--text-primary)]">
                Reason: <span className="font-medium">{order.cancellation.reason}</span>
                {order.cancellation.comment ? ` — ${order.cancellation.comment}` : ''}
              </p>
            )}
            {order?.cancellation?.refundNote && (
              <p className="text-[var(--text-secondary)]">{order.cancellation.refundNote}</p>
            )}
          </div>
        </div>
      )}

      {/* Horizontal Stepper (Desktop) — Completed Steps in Green, Pending Steps in Grey */}
      <div className="hidden md:block pt-2 pb-1">
        <div className="relative">
          <div className="absolute left-[8%] right-[8%] top-4 h-1 rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div
            className="relative grid gap-2"
            style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
          >
            {steps.map((step) => {
              const isDone = Boolean(step.completed);
              const isCurrent = Boolean(step.current);
              return (
                <div key={step.key} className="flex flex-col items-center text-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all ${
                      isDone
                        ? `bg-emerald-600 border-emerald-600 text-white shadow-sm ${
                            isCurrent ? 'ring-4 ring-emerald-500/20' : ''
                          }`
                        : isCurrent
                        ? 'bg-[var(--surface)] border-emerald-600 text-emerald-600 ring-4 ring-emerald-500/20'
                        : 'bg-[var(--surface)] border-slate-300 dark:border-slate-700 text-slate-400'
                    }`}
                  >
                    {isDone ? (
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    ) : isCurrent ? (
                      <Clock className="w-3.5 h-3.5" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-current" />
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <span
                      className={`text-[11px] leading-snug block ${
                        isDone || isCurrent
                          ? 'font-semibold text-[var(--text-heading)]'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {step.label}
                    </span>
                    {step.timestamp && (
                      <span className="text-[10px] text-[var(--text-muted)] block">
                        {formatDateIN(step.timestamp)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Vertical Stepper (Mobile) — Green Completed, Grey Pending */}
      <div className="md:hidden space-y-3">
        {steps.map((step, idx) => {
          const isDone = Boolean(step.completed);
          const isCurrent = Boolean(step.current);
          return (
            <div key={step.key} className="flex items-start gap-3">
              <div className="flex flex-col items-center">
                <div
                  className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    isDone
                      ? `bg-emerald-600 border-emerald-600 text-white ${
                          isCurrent ? 'ring-4 ring-emerald-500/20' : ''
                        }`
                      : isCurrent
                      ? 'bg-[var(--surface)] border-emerald-600 text-emerald-600 ring-4 ring-emerald-500/20'
                      : 'bg-[var(--surface)] border-slate-300 dark:border-slate-700 text-slate-400'
                  }`}
                >
                  {isDone ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                  )}
                </div>
                {idx < steps.length - 1 && (
                  <div
                    className={`w-0.5 h-5 mt-1 ${
                      isDone ? 'bg-emerald-600' : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  />
                )}
              </div>
              <div className="pt-1">
                <p
                  className={`text-xs ${
                    isDone || isCurrent
                      ? 'font-semibold text-[var(--text-heading)]'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {step.label}
                </p>
                {step.timestamp ? (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {formatDateTimeIN(step.timestamp)}
                  </p>
                ) : (
                  isCurrent && <p className="text-[11px] text-emerald-600 font-medium">Current Stage</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Shipping Provider Card */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] p-4 text-xs">
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
            Courier Partner
          </span>
          <span className="font-semibold text-[var(--text-heading)] mt-0.5 block">
            {order?.courier || 'Pending Courier Assignment'}
          </span>
        </div>
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
            AWB / Tracking No.
          </span>
          <span className="font-semibold text-[var(--text-heading)] mt-0.5 block">
            {order?.awbCode || order?.trackingNumber || 'Not generated yet'}
          </span>
        </div>
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
            Shipment Status
          </span>
          <span className="font-semibold text-[var(--text-heading)] mt-0.5 block">
            {order?.shipmentStatus ? order.shipmentStatus.replace(/_/g, ' ') : 'Preparing Order'}
          </span>
        </div>
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] block">
            Estimated Delivery
          </span>
          <span className="font-semibold text-[var(--text-heading)] mt-0.5 block">
            {order?.deliveredAt
              ? `Delivered ${formatDateIN(order.deliveredAt)}`
              : order?.estimatedDelivery
              ? formatDateIN(order.estimatedDelivery)
              : 'Calculated upon dispatch'}
          </span>
        </div>
      </div>

      {/* Live API status note (honest, never faked) */}
      {trackingMeta?.message && (
        <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
          <Package className="w-3.5 h-3.5 text-[var(--gold-text)] shrink-0" />
          <span>{trackingMeta.message}</span>
        </p>
      )}

      {/* Chronological Tracking Activity */}
      <div className="space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
          Tracking Activity Log
        </h4>
        {history.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-2">
            Order placed — detailed courier scans will appear here once dispatched.
          </p>
        ) : (
          <div className="space-y-3 border-l-2 border-[var(--accent)]/35 pl-4 ml-1.5">
            {history.map((ev, index) => (
              <div key={ev.id || index} className="relative text-xs">
                <span
                  className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full border-2 border-[var(--surface)] ${
                    index === 0 ? 'bg-[var(--accent)]' : 'bg-[var(--gold)]'
                  }`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-heading)]">
                    {ev.eventCode ? ev.eventCode.replace(/_/g, ' ') : ev.status}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {formatDateTimeIN(ev.eventTimestamp || ev.createdAt)}
                  </span>
                </div>
                {ev.description && (
                  <p className="text-[var(--text-secondary)] mt-0.5">{ev.description}</p>
                )}
                {ev.location && (
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5 inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[var(--accent)]" />
                    <span>{ev.location}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
