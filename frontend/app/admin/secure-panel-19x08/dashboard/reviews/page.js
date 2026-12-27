'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Eye,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteAdminReview,
  getAdminReviews,
  updateAdminReview,
} from '@/services/admin.service';
import { toast } from 'sonner';

const STATUS_META = {
  NEW: { label: 'New', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  VIEWED: { label: 'Viewed', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  RESPONDED: { label: 'Responded', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ARCHIVED: { label: 'Archived', cls: 'bg-stone-100 text-stone-600 border-stone-200' },
};

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    newCount: 0,
    viewedCount: 0,
    respondedCount: 0,
    archivedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [ratingFilter, setRatingFilter] = useState('');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [selectedReview, setSelectedReview] = useState(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [adminReply, setAdminReply] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminReviews({
        status: statusFilter,
        rating: ratingFilter || undefined,
        search: search.trim() || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        limit: 50,
      });
      const payload = res?.data || res || {};
      setReviews(payload.reviews || []);
      if (payload.summary) setSummary(payload.summary);
    } catch (err) {
      console.error(err);
      toast.error(err?.message || 'Failed to load private reviews.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, ratingFilter, search, fromDate, toDate]);

  useEffect(() => {
    const t = setTimeout(fetchReviews, 200);
    return () => clearTimeout(t);
  }, [fetchReviews]);

  const openReviewModal = async (review) => {
    setSelectedReview(review);
    setAdminNotes(review.adminNotes || '');
    setAdminReply(review.adminReply || '');

    if (review.status === 'NEW') {
      try {
        const res = await updateAdminReview(review.id, { status: 'VIEWED' });
        const updated = res?.data || res;
        if (updated?.id) {
          setSelectedReview(updated);
          fetchReviews();
        }
      } catch {}
    }
  };

  const handleQuickStatus = async (review, nextStatus) => {
    try {
      await updateAdminReview(review.id, { status: nextStatus });
      toast.success(`Review marked as ${nextStatus.toLowerCase()}.`);
      fetchReviews();
      if (selectedReview?.id === review.id) {
        setSelectedReview((prev) => (prev ? { ...prev, status: nextStatus } : null));
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to update review status.');
    }
  };

  const handleSaveNotesAndReply = async (e) => {
    e.preventDefault();
    if (!selectedReview) return;
    setSaving(true);
    try {
      const nextStatus = adminReply.trim()
        ? 'RESPONDED'
        : selectedReview.status === 'NEW'
        ? 'VIEWED'
        : selectedReview.status;

      const res = await updateAdminReview(selectedReview.id, {
        adminNotes,
        adminReply,
        status: nextStatus,
      });
      const updated = res?.data || res;
      setSelectedReview(updated);
      toast.success('Internal notes and reply saved.');
      fetchReviews();
    } catch (err) {
      toast.error(err?.message || 'Failed to save notes.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Permanently delete this private customer review?')) return;
    try {
      await deleteAdminReview(id);
      toast.success('Review deleted.');
      if (selectedReview?.id === id) setSelectedReview(null);
      fetchReviews();
    } catch (err) {
      toast.error(err?.message || 'Failed to delete review.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] text-[var(--adm-gold-ink)] font-semibold">
            Private Feedback Vault
          </span>
          <h1 className="font-serif text-2xl lg:text-3xl font-bold text-[var(--adm-text)] mt-0.5">
            Customer Reviews
          </h1>
          <p className="text-xs sm:text-sm text-[var(--adm-text-muted)] mt-1">
            Private customer order feedback &amp; product photos (never displayed publicly on the storefront).
          </p>
        </div>
        <button
          type="button"
          onClick={fetchReviews}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border border-[var(--adm-border)] bg-[var(--adm-card-bg)] text-[var(--adm-text)] hover:border-[var(--adm-gold)] transition self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
        {[
          { label: 'Total Reviews', value: summary.total, filter: 'ALL', cls: 'text-[var(--adm-text)]' },
          { label: 'New', value: summary.newCount, filter: 'NEW', cls: 'text-rose-600' },
          { label: 'Viewed', value: summary.viewedCount, filter: 'VIEWED', cls: 'text-sky-600' },
          { label: 'Responded', value: summary.respondedCount, filter: 'RESPONDED', cls: 'text-emerald-600' },
          { label: 'Archived', value: summary.archivedCount, filter: 'ARCHIVED', cls: 'text-[var(--adm-text-muted)]' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => setStatusFilter(card.filter)}
            className={`text-left rounded-2xl border p-4 transition-all ${
              statusFilter === card.filter
                ? 'border-[var(--adm-gold)] bg-[var(--adm-active-bg)]/40 shadow-sm'
                : 'border-[var(--adm-border)] bg-[var(--adm-card-bg)] hover:border-[var(--adm-gold)]/60'
            }`}
          >
            <span className="text-[11px] uppercase tracking-wider text-[var(--adm-text-muted)] block">
              {card.label}
            </span>
            <strong className={`font-serif text-2xl font-bold mt-1 block ${card.cls}`}>
              {card.value ?? 0}
            </strong>
          </button>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl border border-[var(--adm-border)] bg-[var(--adm-card-bg)] p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--adm-text-muted)]" />
            <input
              type="text"
              placeholder="Search customer, email, phone, product, order..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] text-xs"
            />
          </div>

          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] text-xs"
          >
            <option value="">All Star Ratings</option>
            <option value="5">5 Stars</option>
            <option value="4">4 Stars</option>
            <option value="3">3 Stars</option>
            <option value="2">2 Stars</option>
            <option value="1">1 Star</option>
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] text-xs"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'NEW', 'VIEWED', 'RESPONDED', 'ARCHIVED'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                statusFilter === tab
                  ? 'bg-[var(--adm-btn-bg)] text-white'
                  : 'bg-[var(--adm-card-alt)] text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]'
              }`}
            >
              {tab === 'ALL' ? 'All Reviews' : STATUS_META[tab].label}
            </button>
          ))}
        </div>
      </div>

      {/* Reviews Table */}
      <div className="rounded-2xl border border-[var(--adm-border)] bg-[var(--adm-card-bg)] overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-12 text-center text-xs text-[var(--adm-text-muted)]">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--adm-gold-ink)]" />
            Loading customer reviews...
          </div>
        ) : reviews.length === 0 ? (
          <div className="p-12 text-center">
            <MessageSquare className="w-10 h-10 mx-auto text-[var(--adm-text-muted)] mb-3" />
            <h3 className="text-base font-semibold text-[var(--adm-text)]">No reviews found</h3>
            <p className="text-xs text-[var(--adm-text-muted)] mt-1">
              Private reviews submitted by customers from My Orders will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--adm-card-alt)] border-b border-[var(--adm-border)] text-[var(--adm-text-muted)] font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Order</th>
                  <th className="py-3 px-4">Rating</th>
                  <th className="py-3 px-4">Feedback &amp; Photos</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--adm-border)]">
                {reviews.map((r) => {
                  const prodImg = r.product?.images?.[0]?.url || null;
                  const revImgs = Array.isArray(r.images) ? r.images : [];
                  const badge = STATUS_META[r.status] || STATUS_META.NEW;
                  return (
                    <tr key={r.id} className="hover:bg-[var(--adm-hover-bg)]/60 transition-colors">
                      <td className="py-3 px-4 align-top">
                        <p className="font-semibold text-[var(--adm-text)]">{r.customerName}</p>
                        {r.customerEmail && (
                          <p className="text-[11px] text-[var(--adm-text-muted)] flex items-center gap-1 mt-0.5">
                            <Mail className="w-3 h-3" />
                            <span>{r.customerEmail}</span>
                          </p>
                        )}
                        {r.customerPhone && (
                          <p className="text-[11px] text-[var(--adm-text-muted)] flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3" />
                            <span>{r.customerPhone}</span>
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="flex items-center gap-2.5 max-w-[200px]">
                          {prodImg && (
                            <img
                              src={prodImg}
                              alt={r.product?.name || 'Product'}
                              className="w-10 h-12 rounded-lg object-cover border border-[var(--adm-border)] shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-[var(--adm-text)] truncate">
                              {r.product?.name || 'Product'}
                            </p>
                            {r.product?.sku && (
                              <p className="text-[10px] font-mono text-[var(--adm-text-muted)]">
                                {r.product.sku}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top font-mono text-[11px] text-[var(--adm-text)]">
                        {r.order?.orderNumber ? `#${r.order.orderNumber}` : '—'}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="inline-flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= r.rating
                                  ? 'fill-[#D4AF37] text-[#D4AF37]'
                                  : 'text-neutral-300'
                              }`}
                            />
                          ))}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top max-w-[260px]">
                        <p className="text-[var(--adm-text)] line-clamp-2">{r.comment}</p>
                        {revImgs.length > 0 && (
                          <div className="flex gap-1.5 mt-1.5">
                            {revImgs.slice(0, 3).map((u, i) => (
                              <img
                                key={`${u}-${i}`}
                                src={u}
                                alt="Customer upload"
                                className="w-8 h-8 rounded object-cover border border-[var(--adm-border)]"
                              />
                            ))}
                            {revImgs.length > 3 && (
                              <span className="w-8 h-8 rounded bg-[var(--adm-card-alt)] text-[10px] font-semibold grid place-items-center">
                                +{revImgs.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap text-[11px] text-[var(--adm-text-muted)]">
                        {new Date(r.createdAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openReviewModal(r)}
                            title="View full review & notes"
                            className="p-1.5 rounded-lg border border-[var(--adm-border)] hover:border-[var(--adm-gold)] text-[var(--adm-text)]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {r.status !== 'ARCHIVED' && (
                            <button
                              type="button"
                              onClick={() => handleQuickStatus(r, 'ARCHIVED')}
                              title="Archive review"
                              className="p-1.5 rounded-lg border border-[var(--adm-border)] hover:border-amber-500 text-[var(--adm-text-muted)] hover:text-amber-700"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(r.id)}
                            title="Delete review"
                            className="p-1.5 rounded-lg border border-[var(--adm-border)] hover:border-rose-500 text-rose-600"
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
      </div>

      {/* Full Review Detail + Internal Notes & Reply Modal */}
      {selectedReview && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-[var(--adm-border)] bg-[var(--adm-card-bg)] p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--adm-border)]">
              <div>
                <h2 className="font-serif text-xl font-bold text-[var(--adm-text)]">
                  Review Details — {selectedReview.customerName}
                </h2>
                <p className="text-[11px] text-[var(--adm-text-muted)] mt-0.5">
                  {selectedReview.order?.orderNumber ? `Order #${selectedReview.order.orderNumber} · ` : ''}
                  {selectedReview.product?.name || 'Product'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReview(null)}
                className="p-1.5 rounded-full hover:bg-[var(--adm-hover-bg)] text-[var(--adm-text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[var(--adm-card-alt)] p-3.5 rounded-xl border border-[var(--adm-border)]">
              <div>
                <span className="text-[var(--adm-text-muted)] block">Customer Contact</span>
                <p className="font-semibold text-[var(--adm-text)] mt-0.5">
                  {selectedReview.customerEmail || 'No email'} · {selectedReview.customerPhone || 'No phone'}
                </p>
              </div>
              <div>
                <span className="text-[var(--adm-text-muted)] block">Rating &amp; Submitted</span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-bold text-[#D4AF37]">{selectedReview.rating} / 5 ★</span>
                  <span className="text-[var(--adm-text-muted)]">
                    {new Date(selectedReview.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="font-semibold text-[var(--adm-text)] uppercase tracking-wider text-[11px]">
                Customer Feedback
              </span>
              <p className="p-3.5 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-bg)] text-sm text-[var(--adm-text)] leading-relaxed whitespace-pre-wrap">
                {selectedReview.comment}
              </p>
            </div>

            {Array.isArray(selectedReview.images) && selectedReview.images.length > 0 && (
              <div className="space-y-2">
                <span className="font-semibold text-[var(--adm-text)] uppercase tracking-wider text-[11px] block">
                  Uploaded Product Images
                </span>
                <div className="flex flex-wrap gap-2.5">
                  {selectedReview.images.map((url, i) => (
                    <a
                      key={`${url}-${i}`}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="block w-24 h-24 rounded-xl overflow-hidden border border-[var(--adm-border)]"
                    >
                      <img src={url} alt={`Customer photo ${i + 1}`} className="w-full h-full object-cover" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleSaveNotesAndReply} className="space-y-4 pt-2 border-t border-[var(--adm-border)]">
              <div>
                <label className="block font-semibold text-[var(--adm-text)] mb-1">
                  Internal Admin Notes
                </label>
                <textarea
                  rows={2}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Internal quality/concierge notes..."
                  className="w-full rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-[var(--adm-text)] mb-1">
                  Admin Response / Resolution Record
                </label>
                <textarea
                  rows={2}
                  value={adminReply}
                  onChange={(e) => setAdminReply(e.target.value)}
                  placeholder="Record response sent or follow-up action..."
                  className="w-full rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] px-3 py-2 text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickStatus(selectedReview, 'VIEWED')}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[var(--adm-border)] font-semibold text-[var(--adm-text)]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />
                    <span>Mark Viewed</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickStatus(selectedReview, 'ARCHIVED')}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[var(--adm-border)] font-semibold text-[var(--adm-text)]"
                  >
                    <Archive className="w-3.5 h-3.5 text-amber-600" />
                    <span>Archive</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[var(--adm-btn-bg)] text-white font-semibold uppercase tracking-wider disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Notes & Reply'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
