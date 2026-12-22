'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  Edit3,
  Eye,
  Loader2,
  MousePointerClick,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  createAdminNotification,
  deleteAdminNotification,
  getAdminNotificationAnalytics,
  getAdminNotificationMeta,
  getAdminNotifications,
  updateAdminNotification,
  updateAdminNotificationStatus,
} from '@/services/notification.service';
import { uploadToCloudinary } from '@/services/admin.service';
import { toast } from 'sonner';

const EMPTY_FORM = {
  title: '',
  message: '',
  notificationType: 'CUSTOM',
  relatedProductId: '',
  relatedCouponId: '',
  relatedFestivalId: '',
  imageUrl: '',
  redirectUrl: '/collections',
  ctaLabel: 'Explore Now',
  startAt: '',
  expiresAt: '',
  targetAudience: 'ALL_USERS',
  targetCustomerIds: [],
  status: 'PUBLISHED',
};

const TYPE_OPTIONS = [
  { value: 'NEW_PRODUCT', label: 'New Product', defaultCta: 'View Product' },
  { value: 'SALE', label: 'Special Sale', defaultCta: 'Shop Sale' },
  { value: 'OFFER', label: 'Special / Festive Offer', defaultCta: 'View Offer' },
  { value: 'COUPON', label: 'Coupon Code', defaultCta: 'Use Offer' },
  { value: 'FESTIVAL', label: 'Festival Collection', defaultCta: 'Shop Sale' },
  { value: 'COLLECTION', label: 'New Collection', defaultCta: 'Explore Collection' },
  { value: 'CUSTOM', label: 'Custom Announcement', defaultCta: 'Explore Now' },
];

const AUDIENCE_OPTIONS = [
  { value: 'ALL_USERS', label: 'All Users' },
  { value: 'LOGGED_IN_USERS', label: 'Logged-in Users' },
  { value: 'NEW_CUSTOMERS', label: 'New Customers (Last 30 Days)' },
  { value: 'SELECTED_USERS', label: 'Selected Users' },
];

function toDatetimeLocalValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function getDefault15DayExpiryLocal() {
  const d = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
  return toDatetimeLocalValue(d.toISOString());
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getEffectiveStatusBadge(item) {
  const st = item?.effectiveStatus || (item?.status === 'PUBLISHED' ? 'ACTIVE' : item?.status === 'SCHEDULED' ? 'SCHEDULED' : 'UNPUBLISHED');
  if (st === 'EXPIRED') {
    return { label: 'Expired', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  if (st === 'ACTIVE') {
    return { label: 'Active', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (st === 'SCHEDULED') {
    return { label: 'Scheduled', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  return { label: 'Unpublished', cls: 'bg-stone-100 text-stone-700 border-stone-200' };
}

export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 12, totalPages: 1 });
  const [analytics, setAnalytics] = useState(null);
  const [composerMeta, setComposerMeta] = useState({
    products: [],
    coupons: [],
    festivals: [],
    customers: [],
  });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, analyticsRes] = await Promise.all([
        getAdminNotifications({
          page,
          limit: 12,
          status: statusFilter,
          type: typeFilter,
          search: search.trim(),
        }),
        getAdminNotificationAnalytics(),
      ]);
      setNotifications(Array.isArray(listRes?.data) ? listRes.data : []);
      setMeta(listRes?.meta || { total: 0, page: 1, limit: 12, totalPages: 1 });
      setAnalytics(analyticsRes || null);
    } catch (err) {
      toast.error(err?.message || 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, typeFilter, search]);

  useEffect(() => {
    const timer = setTimeout(loadData, 180);
    return () => clearTimeout(timer);
  }, [loadData]);

  useEffect(() => {
    getAdminNotificationMeta()
      .then((res) => {
        if (res) setComposerMeta(res);
      })
      .catch(() => {});
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, expiresAt: getDefault15DayExpiryLocal() });
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingId(item.id);
    setForm({
      title: item.title || '',
      message: item.message || '',
      notificationType: item.notificationType || 'CUSTOM',
      relatedProductId: item.relatedProductId || '',
      relatedCouponId: item.relatedCouponId || '',
      relatedFestivalId: item.relatedFestivalId || '',
      imageUrl: item.imageUrl || '',
      redirectUrl: item.redirectUrl || '/collections',
      ctaLabel: item.ctaLabel || 'Explore Now',
      startAt: toDatetimeLocalValue(item.startAt),
      expiresAt: toDatetimeLocalValue(item.expiresAt),
      targetAudience: item.targetAudience || 'ALL_USERS',
      targetCustomerIds: Array.isArray(item.targetCustomerIds) ? item.targetCustomerIds : [],
      status: item.status || 'DRAFT',
    });
    setModalOpen(true);
  };

  const handleSelectRelatedProduct = (productId) => {
    const prod = (composerMeta.products || []).find((p) => p.id === productId);
    setForm((prev) => ({
      ...prev,
      relatedProductId: productId,
      redirectUrl: prod ? `/product/${prod.slug}` : prev.redirectUrl,
      imageUrl: prod?.images?.[0]?.url || prev.imageUrl,
      title: !prev.title && prod ? `New Product Arrived: ${prod.name}` : prev.title,
      message:
        !prev.message && prod
          ? prod.shortDescription || `Explore ${prod.name} at Muskan Collection.`
          : prev.message,
      ctaLabel: 'View Product',
    }));
  };

  const handleSelectRelatedCoupon = (couponId) => {
    const cpn = (composerMeta.coupons || []).find((c) => c.id === couponId);
    setForm((prev) => ({
      ...prev,
      relatedCouponId: couponId,
      redirectUrl: cpn ? `/checkout?coupon=${encodeURIComponent(cpn.code)}` : prev.redirectUrl,
      expiresAt: cpn?.expiresAt ? toDatetimeLocalValue(cpn.expiresAt) : prev.expiresAt,
      title: !prev.title && cpn ? `Exclusive Coupon: ${cpn.code}` : prev.title,
      message:
        !prev.message && cpn
          ? cpn.description || `Use coupon ${cpn.code} at checkout for instant savings.`
          : prev.message,
      ctaLabel: 'Use Offer',
    }));
  };

  const handleSelectRelatedFestival = (festivalId) => {
    const fest = (composerMeta.festivals || []).find((f) => f.id === festivalId);
    setForm((prev) => ({
      ...prev,
      relatedFestivalId: festivalId,
      redirectUrl: fest ? `/festival/${fest.slug}` : prev.redirectUrl,
      imageUrl: fest?.banner || prev.imageUrl,
      title: !prev.title && fest ? `${fest.name} Sale & Curations Live!` : prev.title,
      ctaLabel: 'Shop Sale',
    }));
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const uploaded = await uploadToCloudinary(file, 'notifications');
      const secureUrl = uploaded?.url || uploaded?.secure_url || '';
      if (secureUrl) {
        setForm((prev) => ({ ...prev, imageUrl: secureUrl }));
        toast.success('Notification image uploaded.');
      }
    } catch (err) {
      toast.error(err?.message || 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.message.trim()) {
      toast.error('Please enter both Notification Title and Message.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        title: form.title.trim(),
        message: form.message.trim(),
        relatedProductId: form.relatedProductId || null,
        relatedCouponId: form.relatedCouponId || null,
        relatedFestivalId: form.relatedFestivalId || null,
        imageUrl: form.imageUrl.trim() || null,
        startAt: form.startAt ? new Date(form.startAt).toISOString() : null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      };

      if (editingId) {
        await updateAdminNotification(editingId, payload);
        toast.success('Notification updated.');
      } else {
        await createAdminNotification(payload);
        toast.success(
          payload.status === 'PUBLISHED'
            ? 'Notification created & pushed to users!'
            : 'Notification saved.'
        );
      }

      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Could not save notification.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item) => {
    const isCurrentlyPublished = item.status === 'PUBLISHED';
    const nextStatus = isCurrentlyPublished ? 'UNPUBLISHED' : 'PUBLISHED';
    setBusyId(item.id);
    try {
      const res = await updateAdminNotificationStatus(item.id, nextStatus);
      toast.success(
        res?.message ||
          (nextStatus === 'PUBLISHED' ? 'Notification published.' : 'Notification unpublished.')
      );
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Could not update notification status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteAdminNotification(deleteTarget.id);
      toast.success('Notification deleted.');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Could not delete notification.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleCustomerSelection = (customerId) => {
    setForm((prev) => {
      const exists = prev.targetCustomerIds.includes(customerId);
      return {
        ...prev,
        targetCustomerIds: exists
          ? prev.targetCustomerIds.filter((id) => id !== customerId)
          : [...prev.targetCustomerIds, customerId],
      };
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] font-semibold text-[var(--gold-text)]">
            Real-Time Engagement
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--text-heading)]">
            Notification Management
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Broadcast product arrivals, festive sales, exclusive offers, and coupons to storefront users in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold hover:border-[var(--gold)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Create Notification</span>
          </button>
        </div>
      </div>

      {/* Analytics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {[
          {
            label: 'Published',
            value: analytics?.publishedCount ?? 0,
            sub: `${analytics?.scheduledCount ?? 0} scheduled`,
            icon: Bell,
          },
          {
            label: 'Users Targeted',
            value: analytics?.totalTargeted ?? 0,
            sub: `${analytics?.totalUnread ?? 0} unread alerts`,
            icon: Users,
          },
          {
            label: 'Total Read',
            value: analytics?.totalRead ?? 0,
            sub: 'Active inbox reads',
            icon: CheckCircle2,
          },
          {
            label: 'Read Rate',
            value: `${analytics?.readRate ?? 0}%`,
            sub: 'Read / Delivered',
            icon: BarChart3,
          },
          {
            label: 'Total Clicks',
            value: analytics?.totalClicks ?? 0,
            sub: 'CTA engagements',
            icon: MousePointerClick,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span className="uppercase tracking-wider font-medium">{card.label}</span>
                <Icon className="w-4 h-4 text-[var(--gold-text)]" />
              </div>
              <p className="font-serif text-2xl font-bold text-[var(--text-heading)]">{card.value}</p>
              <p className="text-[11px] text-[var(--text-secondary)]">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Top Clicked Highlights */}
      {Array.isArray(analytics?.topClicked) && analytics.topClicked.length > 0 && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-heading)]">
            <Sparkles className="w-4 h-4 text-[var(--gold-text)]" />
            <span>Most Clicked Notifications</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {analytics.topClicked.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)]/40 p-3 space-y-1 text-xs"
              >
                <span className="text-[10px] uppercase font-semibold text-[var(--gold-text)]">
                  {item.notificationType}
                </span>
                <p className="font-semibold text-[var(--text-heading)] line-clamp-1">{item.title}</p>
                <p className="text-[var(--text-muted)]">
                  Clicks: <strong>{item.clickCount}</strong>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* History & Filters */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search notification title or message..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
            >
              <option value="all">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="EXPIRED">Expired</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="UNPUBLISHED">Unpublished</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
            >
              <option value="all">All Types</option>
              {TYPE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-[var(--text-muted)]">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--gold-text)]" />
            Loading notification history...
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-12 text-center space-y-2 text-xs text-[var(--text-muted)]">
            <Bell className="w-8 h-8 mx-auto opacity-50" />
            <p>No notifications created yet. Click &ldquo;Create Notification&rdquo; to broadcast your first update.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--surface-raised)] border-b border-[var(--line)] text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="py-3 px-3">Notification</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Audience</th>
                  <th className="py-3 px-3">Created</th>
                  <th className="py-3 px-3">Expires (15d)</th>
                  <th className="py-3 px-3">Reads / Clicks</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {notifications.map((n) => {
                  const badge = getEffectiveStatusBadge(n);
                  const isPublished = n.status === 'PUBLISHED';
                  return (
                  <tr key={n.id} className="hover:bg-[var(--surface-hover)]">
                    <td className="py-3 px-3 max-w-xs">
                      <div className="flex items-center gap-2.5">
                        {n.imageUrl ? (
                          <img
                            src={n.imageUrl}
                            alt={n.title}
                            className="w-10 h-10 rounded-lg object-cover border border-[var(--line)] shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-[var(--surface-raised)] border border-[var(--line)] grid place-items-center shrink-0">
                            <Bell className="w-4 h-4 text-[var(--gold-text)]" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--text-heading)] truncate">{n.title}</p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">{n.message}</p>
                          <p className="text-[10px] text-[var(--text-muted)]">→ {n.redirectUrl}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--line)] text-[10px] font-semibold">
                        {n.notificationType}
                      </span>
                    </td>
                    <td className="py-3 px-3">{n.targetAudience}</td>
                    <td className="py-3 px-3 whitespace-nowrap text-[var(--text-secondary)]">
                      {formatShortDate(n.createdAt)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-[var(--text-secondary)]">
                      {formatShortDate(n.expiresAt)}
                    </td>
                    <td className="py-3 px-3">
                      {n.readCount ?? 0}/{n.deliveredCount ?? 0} · {n.clickCount ?? 0} clicks
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === n.id}
                          onClick={() => handleTogglePublish(n)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                            isPublished
                              ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                          title={isPublished ? 'Unpublish notification' : 'Publish notification'}
                        >
                          <Send className="w-3 h-3" />
                          <span>{isPublished ? 'Unpublish' : 'Publish'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(n)}
                          className="p-1.5 rounded-lg border border-[var(--line)] hover:border-[var(--gold)]"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === n.id}
                          onClick={() => setDeleteTarget(n)}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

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
                className="px-3 py-1.5 rounded-lg border border-[var(--line)] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg border border-[var(--line)] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-[var(--surface)] border border-[var(--line)] shadow-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="font-serif text-xl font-bold text-[var(--text-heading)]">
                {editingId ? 'Edit Notification' : 'Create & Schedule Notification'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Notification Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. Big Festive Sale is Live! Up to 20% Off"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Notification Message *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={form.message}
                    onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
                    placeholder="Explore our newly launched bridal lehengas & festive sarees."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Notification Type
                  </label>
                  <select
                    value={form.notificationType}
                    onChange={(e) => {
                      const val = e.target.value;
                      const match = TYPE_OPTIONS.find((t) => t.value === val);
                      setForm((p) => ({
                        ...p,
                        notificationType: val,
                        ctaLabel: match?.defaultCta || p.ctaLabel,
                      }));
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  >
                    {TYPE_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Publish Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  >
                    <option value="PUBLISHED">Publish Now</option>
                    <option value="SCHEDULED">Schedule for Start Date</option>
                    <option value="DRAFT">Save as Draft</option>
                  </select>
                </div>

                {/* Related Resource Shortcuts */}
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Link Related Product (Optional)
                  </label>
                  <select
                    value={form.relatedProductId}
                    onChange={(e) => handleSelectRelatedProduct(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  >
                    <option value="">None</option>
                    {(composerMeta.products || []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Link Coupon / Offer (Optional)
                  </label>
                  <select
                    value={form.relatedCouponId}
                    onChange={(e) => handleSelectRelatedCoupon(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  >
                    <option value="">None</option>
                    {(composerMeta.coupons || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} ({c.discountType === 'PERCENT' ? `${c.discountValue}%` : `₹${c.discountValue}`})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Link Festival / Sale (Optional)
                  </label>
                  <select
                    value={form.relatedFestivalId}
                    onChange={(e) => handleSelectRelatedFestival(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  >
                    <option value="">None</option>
                    {(composerMeta.festivals || []).map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Action Button Label
                  </label>
                  <input
                    type="text"
                    value={form.ctaLabel}
                    onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                    placeholder="View Product / Shop Sale / View Offer"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Redirect URL
                  </label>
                  <input
                    type="text"
                    value={form.redirectUrl}
                    onChange={(e) => setForm((p) => ({ ...p, redirectUrl: e.target.value }))}
                    placeholder="/product/slug or /sale or /checkout?coupon=CODE"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Notification Image URL (Optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.imageUrl}
                      onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                      placeholder="https://res.cloudinary.com/..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] cursor-pointer hover:border-[var(--gold)]">
                      {uploadingImage ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>Upload</span>
                      <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Start Date (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={form.startAt}
                    onChange={(e) => setForm((p) => ({ ...p, startAt: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Expires At (Auto 15 days if left blank)
                  </label>
                  <input
                    type="datetime-local"
                    value={form.expiresAt}
                    onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Target Audience
                  </label>
                  <select
                    value={form.targetAudience}
                    onChange={(e) => setForm((p) => ({ ...p, targetAudience: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  >
                    {AUDIENCE_OPTIONS.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                {form.targetAudience === 'SELECTED_USERS' && (
                  <div className="sm:col-span-2 border border-[var(--line)] rounded-xl p-3 max-h-40 overflow-y-auto space-y-1.5">
                    <p className="font-semibold text-[var(--text-secondary)] mb-1">
                      Select Customers ({form.targetCustomerIds.length} selected)
                    </p>
                    {(composerMeta.customers || []).map((c) => (
                      <label key={c.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.targetCustomerIds.includes(c.id)}
                          onChange={() => toggleCustomerSelection(c.id)}
                        />
                        <span>
                          {c.name || 'Customer'} ({c.email || c.phone || c.id})
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--line)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white font-semibold disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>{editingId ? 'Save Changes' : 'Save Notification'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--line)] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                Delete Notification
              </h3>
              <button type="button" onClick={() => setDeleteTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <strong className="text-[var(--text-heading)]">&ldquo;{deleteTarget.title}&rdquo;</strong>?
              All associated customer inbox records will also be removed.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {busyId === deleteTarget.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
