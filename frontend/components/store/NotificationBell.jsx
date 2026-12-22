'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Check,
  CheckCheck,
  ExternalLink,
  Gift,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useNotificationStore } from '@/store/notificationStore';
import { toast } from 'sonner';

const TYPE_META = {
  NEW_PRODUCT: {
    label: 'New Arrival',
    pillCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: Sparkles,
  },
  SALE: {
    label: 'Special Sale',
    pillCls: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: Tag,
  },
  OFFER: {
    label: 'Offer',
    pillCls: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: Gift,
  },
  COUPON: {
    label: 'Coupon Code',
    pillCls: 'bg-purple-50 text-purple-700 border-purple-200',
    icon: Tag,
  },
  FESTIVAL: {
    label: 'Festive Edit',
    pillCls: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: Sparkles,
  },
  COLLECTION: {
    label: 'Collection',
    pillCls: 'bg-sky-50 text-sky-700 border-sky-200',
    icon: Sparkles,
  },
  CUSTOM: {
    label: 'Announcement',
    pillCls: 'bg-stone-100 text-stone-700 border-stone-200',
    icon: Bell,
  },
};

function formatNotificationTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NotificationBell({ isSignedIn = false, showLabel = false }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const containerRef = useRef(null);

  const notifications = useNotificationStore((s) => s.notifications);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const loading = useNotificationStore((s) => s.loading);
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications);
  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);
  const trackClick = useNotificationStore((s) => s.trackClick);
  const dismissNotification = useNotificationStore((s) => s.dismissNotification);
  const clearAllNotifications = useNotificationStore((s) => s.clearAllNotifications);

  useEffect(() => {
    if (!open) return;
    if (isSignedIn) {
      fetchNotifications({ page: 1, limit: 10 });
    }

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, isSignedIn, fetchNotifications]);

  const handleNotificationAction = async (item) => {
    await trackClick(item.id);
    setOpen(false);
    const targetUrl = item.redirectUrl || '/collections';
    if (/^https?:\/\//i.test(targetUrl)) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } else {
      router.push(targetUrl);
    }
  };

  const handleMarkAll = async () => {
    const ok = await markAllAsRead();
    if (ok) toast.success('All notifications marked as read');
  };

  const handleDismiss = async (e, id) => {
    e.stopPropagation();
    const ok = await dismissNotification(id);
    if (ok) toast.info('Notification removed');
  };

  const handleClearAll = async () => {
    const ok = await clearAllNotifications();
    setConfirmClearAll(false);
    if (ok) toast.success('All notifications cleared');
  };

  const latestItems = notifications.slice(0, 6);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        data-testid="notification-bell-btn"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative inline-flex flex-col items-center justify-center rounded-md text-[var(--nav-text)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] hover:-translate-y-[1px] transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-active)] ${
          showLabel ? 'min-w-[40px] px-1 py-0.5' : 'w-6 h-6 min-[375px]:w-7 min-[375px]:h-7 sm:w-9 sm:h-9'
        }`}
        title="Notifications"
        aria-label="Notifications"
        aria-expanded={open}
      >
        <span className="relative inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6">
          <Bell className="w-[16px] h-[16px] min-[375px]:w-[18px] min-[375px]:h-[18px] sm:w-[20px] sm:h-[20px] stroke-[1.5]" />
          {isSignedIn && unreadCount > 0 && (
            <span
              data-testid="notification-unread-badge"
              className="absolute -top-1.5 -right-2 min-w-[17px] h-[17px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-semibold grid place-items-center leading-none shadow-xs animate-in fade-in zoom-in-75"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </span>
        <span
          className={`text-[10px] font-medium tracking-[0.04em] leading-none whitespace-nowrap overflow-hidden transition-all duration-300 ease-out ${
            showLabel ? 'max-h-4 opacity-100 mt-0.5' : 'max-h-0 opacity-0 mt-0'
          }`}
        >
          Alerts
        </span>
      </button>

      {open && (
        <div
          data-testid="notification-dropdown"
          className="fixed sm:absolute right-2 sm:right-0 top-[68px] sm:top-full sm:mt-2 w-[calc(100vw-16px)] sm:w-[390px] max-w-[420px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl z-50 overflow-hidden text-left animate-in fade-in slide-in-from-top-2 duration-200"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--line)] bg-[#FDF2F5] dark:bg-[var(--surface-raised)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#78172F] dark:text-[var(--gold)]" />
              <span className="font-serif text-sm font-semibold text-[var(--text-heading)]">
                Notifications
              </span>
              {isSignedIn && unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-semibold">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {isSignedIn && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAll}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#78172F] dark:text-[var(--gold)] hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
              {isSignedIn && latestItems.length > 0 && !confirmClearAll && (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 hover:underline"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear all</span>
                </button>
              )}
              {isSignedIn && confirmClearAll && (
                <div className="inline-flex items-center gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="px-2 py-0.5 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="px-1.5 py-0.5 rounded border border-[var(--line)] text-[var(--text-secondary)]"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setConfirmClearAll(false);
                  setOpen(false);
                }}
                className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Close notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          {!isSignedIn ? (
            <div className="p-6 text-center space-y-3">
              <div className="w-11 h-11 rounded-full bg-[#FDF2F5] dark:bg-[var(--surface-raised)] mx-auto grid place-items-center text-[#78172F] dark:text-[var(--gold)]">
                <Bell className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--text-heading)]">
                  Stay Updated on New Arrivals &amp; Offers
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Sign in to receive real-time alerts for new collections, exclusive festive sales, and coupon offers.
                </p>
              </div>
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-center px-5 py-2 rounded-full bg-[#78172F] text-white text-xs font-semibold tracking-wider uppercase hover:bg-[#941C3C] transition-colors"
              >
                Sign In to View Notifications
              </Link>
            </div>
          ) : loading && latestItems.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-muted)]">
              Loading your notifications...
            </div>
          ) : latestItems.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <Sparkles className="w-7 h-7 mx-auto text-[var(--gold-text)] opacity-80" />
              <p className="text-sm font-medium text-[var(--text-heading)]">
                You&apos;re all caught up
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                New product arrivals, festive sales, and special coupon offers will appear here.
              </p>
            </div>
          ) : (
            <div className="max-h-[380px] overflow-y-auto divide-y divide-[var(--line)]">
              {latestItems.map((item) => {
                const meta = TYPE_META[item.notificationType] || TYPE_META.CUSTOM;
                const Icon = meta.icon;
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 transition-colors flex gap-3 ${
                      !item.isRead
                        ? 'bg-[#FFF9F5] dark:bg-[var(--surface-raised)]/60'
                        : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {/* Thumbnail or Type Icon */}
                    <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-[var(--line)] bg-[var(--surface-raised)] flex items-center justify-center">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Icon className="w-5 h-5 text-[#78172F] dark:text-[var(--gold)]" />
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wide ${meta.pillCls}`}
                          >
                            {meta.label}
                          </span>
                          {!item.isRead && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#DC2626] shrink-0"
                              title="Unread"
                            />
                          )}
                        </div>
                        <span className="text-[10px] text-[var(--text-muted)] whitespace-nowrap">
                          {formatNotificationTime(item.publishedAt || item.createdAt)}
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-[var(--text-heading)] line-clamp-1">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>

                      {/* Action Buttons */}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleNotificationAction(item)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#78172F] dark:text-[var(--gold)] hover:underline"
                        >
                          <span>{item.ctaLabel || 'Explore'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>

                        <div className="flex items-center gap-1.5">
                          {!item.isRead && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                markAsRead(item.id);
                              }}
                              title="Mark as read"
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded border border-[var(--line)] text-[10px] text-[var(--text-secondary)] hover:border-[var(--gold)] hover:text-[var(--text-primary)]"
                            >
                              <Check className="w-3 h-3" />
                              <span>Read</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => handleDismiss(e, item.id)}
                            title="Dismiss notification"
                            className="p-1 rounded text-[var(--text-muted)] hover:text-rose-600"
                            aria-label="Dismiss notification"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer */}
          {isSignedIn && (
            <div className="px-4 py-2.5 border-t border-[var(--line)] bg-[var(--surface-raised)]/40 flex items-center justify-between">
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="w-full text-center text-xs font-semibold text-[#78172F] dark:text-[var(--gold)] hover:underline py-0.5"
              >
                View All Notifications
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
