'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ExternalLink,
  Gift,
  Loader2,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { useCustomerStore } from '@/store/customerStore';
import { useAuthStore } from '@/store/authStore';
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

export default function NotificationsPage() {
  const router = useRouter();
  const [filter, setFilter] = useState('all'); // 'all' | 'unread' | 'read'
  const [page, setPage] = useState(1);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const isCustomerAuth = useCustomerStore((s) => s.isAuthenticated);
  const customerInitialized = useCustomerStore((s) => s.initialized);
  const isSupabaseAuth = useAuthStore((s) => s.isAuthenticated);
  const authInitialized = useAuthStore((s) => s.initialized);
  const isSignedIn = isCustomerAuth || isSupabaseAuth;

  const notifications = useNotificationStore((s) => s.notifications);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const meta = useNotificationStore((s) => s.meta);
  const loading = useNotificationStore((s) => s.loading);
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications);
  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);
  const trackClick = useNotificationStore((s) => s.trackClick);
  const dismissNotification = useNotificationStore((s) => s.dismissNotification);
  const clearAllNotifications = useNotificationStore((s) => s.clearAllNotifications);

  useEffect(() => {
    if (!authInitialized || !customerInitialized) return;
    if (isSignedIn) {
      fetchNotifications({ page, limit: 20, filter });
    }
  }, [authInitialized, customerInitialized, isSignedIn, page, filter, fetchNotifications]);

  const handleAction = async (item) => {
    await trackClick(item.id);
    const url = item.redirectUrl || '/collections';
    if (/^https?:\/\//i.test(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      router.push(url);
    }
  };

  if (!authInitialized || !customerInitialized) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-[var(--bg)]">
        <Loader2 className="w-7 h-7 animate-spin text-[#78172F]" />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-14 h-14 rounded-full bg-[#FDF2F5] mx-auto grid place-items-center text-[#78172F]">
          <Bell className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-2xl font-bold text-[var(--text-heading)]">
          Your Muskan Collection Notifications
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Sign in to view your personalized product launches, festive sales, and exclusive coupon alerts.
        </p>
        <Link
          href="/login?redirect=/notifications"
          className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#78172F] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#941C3C]"
        >
          Sign In to Continue
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] py-8 sm:py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Breadcrumb & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div className="space-y-1">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[#78172F]"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Back to Boutique</span>
            </Link>
            <div className="flex items-center gap-2.5">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--text-heading)]">
                Notifications
              </h1>
              {unreadCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#DC2626] text-white text-xs font-semibold">
                  {unreadCount} Unread
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Stay up to date with new couture arrivals, special sales, and coupon codes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await markAllAsRead();
                  if (ok) toast.success('All notifications marked as read.');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#78172F] text-[#78172F] hover:bg-[#78172F] hover:text-white text-xs font-semibold transition-colors"
              >
                <CheckCheck className="w-4 h-4" />
                <span>Mark All as Read</span>
              </button>
            )}
            {notifications.length > 0 && !confirmClearAll && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-600 hover:text-white text-xs font-semibold transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear All</span>
              </button>
            )}
            {confirmClearAll && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-xs">
                <span className="font-medium text-rose-900">Clear all notifications?</span>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await clearAllNotifications();
                    setConfirmClearAll(false);
                    if (ok) toast.success('All notifications cleared.');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700"
                >
                  Yes, Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-1 rounded-lg border border-rose-200 bg-white text-rose-800"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All Notifications' },
            { id: 'unread', label: `Unread (${unreadCount})` },
            { id: 'read', label: 'Read' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilter(tab.id);
                setPage(1);
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                filter === tab.id
                  ? 'bg-[#78172F] text-white border-[#78172F]'
                  : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--line)] hover:border-[#C6A04A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* List */}
        {loading && notifications.length === 0 ? (
          <div className="py-16 text-center text-sm text-[var(--text-muted)]">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#78172F]" />
            Loading notifications...
          </div>
        ) : notifications.length === 0 ? (
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-12 text-center space-y-3">
            <Bell className="w-9 h-9 mx-auto text-[var(--gold-text)] opacity-80" />
            <h2 className="font-serif text-lg font-semibold text-[var(--text-heading)]">
              No notifications found
            </h2>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
              {filter === 'unread'
                ? 'You have read all your notifications.'
                : 'New product arrivals, festive offers, and special announcements will appear here.'}
            </p>
            <Link
              href="/new-arrivals"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#78172F] text-white text-xs font-semibold"
            >
              Explore New Arrivals
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((item) => {
              const typeInfo = TYPE_META[item.notificationType] || TYPE_META.CUSTOM;
              const Icon = typeInfo.icon;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row gap-4 transition-colors ${
                    !item.isRead
                      ? 'bg-[#FFF9F5] dark:bg-[var(--surface-raised)] border-[#F3DCE3] dark:border-[#C6A04A]/40'
                      : 'bg-[var(--surface)] border-[var(--line)]'
                  }`}
                >
                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[var(--line)] bg-[var(--surface-raised)] grid place-items-center">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Icon className="w-6 h-6 text-[#78172F]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${typeInfo.pillCls}`}
                        >
                          {typeInfo.label}
                        </span>
                        {!item.isRead && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#DC2626]">
                            <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
                            Unread
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[var(--text-muted)]">
                        {new Date(item.publishedAt || item.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div>
                      <h2 className="font-serif text-base sm:text-lg font-semibold text-[var(--text-heading)]">
                        {item.title}
                      </h2>
                      <p className="text-sm text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                        {item.message}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => handleAction(item)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#78172F] text-white text-xs font-semibold hover:bg-[#941C3C] transition-colors"
                      >
                        <span>{item.ctaLabel || 'Explore Now'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>

                      <div className="flex items-center gap-2">
                        {!item.isRead && (
                          <button
                            type="button"
                            onClick={() => markAsRead(item.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--line)] text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--gold)]"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Mark as Read</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await dismissNotification(item.id);
                            if (ok) toast.info('Notification dismissed.');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-600 hover:text-white transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 text-xs">
            <span className="text-[var(--text-muted)]">
              Page {meta.page} of {meta.totalPages} ({meta.total} total)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3.5 py-1.5 rounded-lg border border-[var(--line)] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3.5 py-1.5 rounded-lg border border-[var(--line)] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
