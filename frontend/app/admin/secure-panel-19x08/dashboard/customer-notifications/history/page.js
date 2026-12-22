'use client';

import { useCallback, useEffect, useState } from 'react';
import { Eye, Loader2, RefreshCw, RotateCcw, Search, Trash2, X } from 'lucide-react';
import CustomerNotificationsShell from '@/components/admin/CustomerNotificationsShell';
import {
  deleteMarketingCampaign,
  getMarketingCampaignDetail,
  getMarketingCampaigns,
  getMarketingSettings,
  retryFailedCampaign,
} from '@/services/marketing.service';
import { toast } from 'sonner';

export default function NotificationHistoryPage() {
  const [settings, setSettings] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  const [channel, setChannel] = useState('all');
  const [status, setStatus] = useState('all');
  const [period, setPeriod] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [detailModal, setDetailModal] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const [hRes, sRes] = await Promise.all([
        getMarketingCampaigns({ page, limit: 15, channel, status, period, search }),
        getMarketingSettings(),
      ]);
      setCampaigns(Array.isArray(hRes?.data) ? hRes.data : []);
      setMeta(hRes?.meta || { page: 1, totalPages: 1, total: 0 });
      setSettings(sRes?.settings || null);
    } catch (err) {
      toast.error(err?.message || 'Failed to load campaign history.');
    } finally {
      setLoading(false);
    }
  }, [page, channel, status, period, search]);

  useEffect(() => {
    const timer = setTimeout(loadHistory, 180);
    return () => clearTimeout(timer);
  }, [loadHistory]);

  const openCampaignDetail = async (id) => {
    setLoadingDetail(true);
    try {
      const res = await getMarketingCampaignDetail(id);
      setDetailModal(res);
    } catch (err) {
      toast.error(err?.message || 'Could not load campaign detail.');
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const cId = new URLSearchParams(window.location.search).get('campaign');
    if (cId) openCampaignDetail(cId);
  }, []);

  const handleRetry = async (id) => {
    try {
      const res = await retryFailedCampaign(id);
      toast.success(res?.message || 'Re-queued failed messages.');
      loadHistory();
      if (detailModal?.id === id) openCampaignDetail(id);
    } catch (err) {
      toast.error(err?.message || 'Retry failed.');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this campaign history record?')) return;
    try {
      await deleteMarketingCampaign(id);
      toast.success('Campaign deleted.');
      loadHistory();
    } catch (err) {
      toast.error(err?.message || 'Delete failed.');
    }
  };

  return (
    <CustomerNotificationsShell
      title="Notification History"
      subtitle="Audit automatic & manual campaigns with recipient-level delivery, failures, and timestamps."
      masterAutoEnabled={settings ? settings.masterAutoEnabled : null}
      rightActions={
        <button
          type="button"
          onClick={loadHistory}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold hover:border-[var(--gold)]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 space-y-4 text-xs">
        {/* Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search campaign name or title..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={channel}
              onChange={(e) => {
                setChannel(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
            >
              <option value="all">All Channels</option>
              <option value="EMAIL">Email</option>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="BOTH">Both</option>
            </select>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
            >
              <option value="all">All Statuses</option>
              <option value="SUCCESSFUL">Successful</option>
              <option value="FAILED">Failed</option>
              <option value="PENDING">Pending / Queued</option>
              <option value="PAUSED_BY_MASTER">Paused by Master</option>
              <option value="DRAFT">Draft</option>
            </select>

            <select
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
            >
              <option value="all">All Time</option>
              <option value="daily">Daily (Today)</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-[var(--text-muted)]">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--gold-text)]" />
            Loading history...
          </div>
        ) : campaigns.length === 0 ? (
          <p className="py-12 text-center text-[var(--text-muted)]">
            No notification campaigns match these filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--surface-raised)] border-b border-[var(--line)] text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="py-3 px-3">Campaign Name</th>
                  <th className="py-3 px-3">Type / Source</th>
                  <th className="py-3 px-3">Channel</th>
                  <th className="py-3 px-3">Total</th>
                  <th className="py-3 px-3">Sent / Delivered</th>
                  <th className="py-3 px-3">Failed</th>
                  <th className="py-3 px-3">Pending</th>
                  <th className="py-3 px-3">Created / Sent</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--surface-hover)]">
                    <td className="py-3 px-3 font-semibold text-[var(--text-heading)]">
                      {c.campaignName}
                    </td>
                    <td className="py-3 px-3">
                      <span className="block">{c.notificationType}</span>
                      <span className="text-[10px] text-[var(--text-muted)]">{c.triggerSource}</span>
                    </td>
                    <td className="py-3 px-3">{c.channel}</td>
                    <td className="py-3 px-3">{c.totalRecipients}</td>
                    <td className="py-3 px-3 text-emerald-700 font-medium">
                      {c.sentCount} / {c.deliveredCount}
                    </td>
                    <td className="py-3 px-3 text-rose-700 font-medium">{c.failedCount}</td>
                    <td className="py-3 px-3">{c.pendingCount}</td>
                    <td className="py-3 px-3">
                      <span className="block">{new Date(c.createdAt).toLocaleDateString('en-IN')}</span>
                      {c.sentAt && (
                        <span className="text-[10px] text-[var(--text-muted)]">
                          Sent: {new Date(c.sentAt).toLocaleDateString('en-IN')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full border border-[var(--line)] text-[10px] font-semibold">
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openCampaignDetail(c.id)}
                          className="p-1.5 rounded-lg border border-[var(--line)] hover:border-[var(--gold)]"
                          title="Inspect recipients"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {c.failedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleRetry(c.id)}
                            className="p-1.5 rounded-lg border border-amber-300 text-amber-700 hover:bg-amber-50"
                            title="Retry failed deliveries"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(c.id)}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white"
                          title="Delete campaign"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between pt-2">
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
                Prev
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

      {/* Campaign Recipient-Level Detail Modal */}
      {(detailModal || loadingDetail) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                {detailModal?.campaignName || 'Loading Campaign Details...'}
              </h3>
              <button type="button" onClick={() => setDetailModal(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingDetail ? (
              <div className="py-10 text-center">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-[var(--gold-text)]" />
              </div>
            ) : (
              detailModal && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-[var(--surface-raised)]/40 border border-[var(--line)]">
                      <span className="text-[var(--text-muted)] block">Total</span>
                      <strong className="text-base">{detailModal.totalRecipients}</strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--surface-raised)]/40 border border-[var(--line)]">
                      <span className="text-[var(--text-muted)] block">Sent / Delivered</span>
                      <strong className="text-base text-emerald-700">
                        {detailModal.sentCount} / {detailModal.deliveredCount}
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--surface-raised)]/40 border border-[var(--line)]">
                      <span className="text-[var(--text-muted)] block">Failed</span>
                      <strong className="text-base text-rose-700">{detailModal.failedCount}</strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--surface-raised)]/40 border border-[var(--line)]">
                      <span className="text-[var(--text-muted)] block">Pending</span>
                      <strong className="text-base">{detailModal.pendingCount}</strong>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-semibold text-[var(--text-heading)] mb-2">
                      Recipient Delivery Status
                    </h4>
                    <div className="overflow-x-auto max-h-72 border border-[var(--line)] rounded-xl">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-[var(--surface-raised)] border-b border-[var(--line)] uppercase">
                          <tr>
                            <th className="py-2 px-3">Customer</th>
                            <th className="py-2 px-3">Channel</th>
                            <th className="py-2 px-3">Destination</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3">Details / Error</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--line)]">
                          {(detailModal.recipients || []).map((r) => (
                            <tr key={r.id}>
                              <td className="py-2 px-3 font-medium">
                                {r.customer?.name || 'Patron'}
                              </td>
                              <td className="py-2 px-3">{r.channel}</td>
                              <td className="py-2 px-3">{r.destination}</td>
                              <td className="py-2 px-3 font-semibold">{r.status}</td>
                              <td className="py-2 px-3 text-[var(--text-muted)]">
                                {r.errorMessage || r.providerMessageId || 'OK'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </CustomerNotificationsShell>
  );
}
