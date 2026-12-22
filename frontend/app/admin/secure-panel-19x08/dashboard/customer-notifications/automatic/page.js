'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw, Sparkles, Tag, TicketPercent } from 'lucide-react';
import CustomerNotificationsShell from '@/components/admin/CustomerNotificationsShell';
import { getMarketingCampaigns, getMarketingSettings } from '@/services/marketing.service';
import { toast } from 'sonner';

export default function AutomaticNotificationsPage() {
  const [settings, setSettings] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [filterSource, setFilterSource] = useState('all'); // all | AUTO_PRODUCT | AUTO_OFFER | AUTO_SALE
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, histRes] = await Promise.all([
        getMarketingSettings(),
        getMarketingCampaigns({
          page: 1,
          limit: 30,
          triggerSource: filterSource === 'all' ? 'all' : filterSource,
        }),
      ]);
      setSettings(settingsRes?.settings || null);
      const rows = Array.isArray(histRes?.data) ? histRes.data : [];
      setCampaigns(
        filterSource === 'all'
          ? rows.filter((r) => r.triggerSource !== 'MANUAL')
          : rows
      );
    } catch (err) {
      toast.error(err?.message || 'Failed to load automatic notifications.');
    } finally {
      setLoading(false);
    }
  }, [filterSource]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <CustomerNotificationsShell
      title="Automatic Notifications"
      subtitle="Live automatic promotional campaigns triggered by newly published products, active offers/coupons, and festive sales."
      masterAutoEnabled={settings ? settings.masterAutoEnabled : null}
      rightActions={
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold hover:border-[var(--gold)]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* Rule Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {[
            {
              title: 'New Product Published',
              source: 'AUTO_PRODUCT',
              email: settings?.newProductEmailEnabled,
              wa: settings?.newProductWhatsappEnabled,
              icon: Sparkles,
              desc: 'Triggers once when a new product is published (drafts & edits ignored).',
            },
            {
              title: 'New Offer Published',
              source: 'AUTO_OFFER',
              email: settings?.newOfferEmailEnabled,
              wa: settings?.newOfferWhatsappEnabled,
              icon: TicketPercent,
              desc: 'Triggers automatically when an offer coupon is created or activated.',
            },
            {
              title: 'Sale Announcement',
              source: 'AUTO_SALE',
              email: settings?.saleEmailEnabled,
              wa: settings?.saleWhatsappEnabled,
              icon: Tag,
              desc: 'Triggers when a festive or seasonal sale event is activated.',
            },
          ].map((rule) => {
            const Icon = rule.icon;
            return (
              <div
                key={rule.source}
                className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-serif text-base font-bold text-[var(--text-heading)]">
                    {rule.title}
                  </span>
                  <Icon className="w-4 h-4 text-[var(--gold-text)]" />
                </div>
                <p className="text-[var(--text-secondary)]">{rule.desc}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                      settings?.masterAutoEnabled && rule.email
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-stone-100 text-stone-600 border-stone-200'
                    }`}
                  >
                    Email: {settings?.masterAutoEnabled ? (rule.email ? 'ON' : 'OFF') : 'PAUSED'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                      settings?.masterAutoEnabled && rule.wa
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-stone-100 text-stone-600 border-stone-200'
                    }`}
                  >
                    WhatsApp: {settings?.masterAutoEnabled ? (rule.wa ? 'ON' : 'OFF') : 'PAUSED'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Filter & List */}
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2 text-xs">
              {[
                { id: 'all', label: 'All Auto Triggers' },
                { id: 'AUTO_PRODUCT', label: 'New Products' },
                { id: 'AUTO_OFFER', label: 'New Offers' },
                { id: 'AUTO_SALE', label: 'Sale Announcements' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterSource(t.id)}
                  className={`px-3 py-1.5 rounded-full border font-semibold ${
                    filterSource === t.id
                      ? 'bg-[var(--btn)] text-[var(--btnink)] border-[var(--btn)]'
                      : 'border-[var(--line)] text-[var(--text-secondary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <Link
              href="/admin/secure-panel-19x08/dashboard/customer-notifications/settings"
              className="text-xs font-semibold text-[var(--gold-text)] hover:underline"
            >
              Adjust Toggles →
            </Link>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--gold-text)]" />
              Loading triggered campaigns...
            </div>
          ) : campaigns.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--text-muted)]">
              No automatic promotional campaigns triggered yet for this filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--surface-raised)] border-b border-[var(--line)] text-[var(--text-secondary)] uppercase">
                  <tr>
                    <th className="py-3 px-3">Campaign</th>
                    <th className="py-3 px-3">Trigger</th>
                    <th className="py-3 px-3">Channel</th>
                    <th className="py-3 px-3">Sent / Recipients</th>
                    <th className="py-3 px-3">Failed / Pending</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {campaigns.map((c) => (
                    <tr key={c.id} className="hover:bg-[var(--surface-hover)]">
                      <td className="py-3 px-3 font-semibold text-[var(--text-heading)]">
                        {c.campaignName}
                      </td>
                      <td className="py-3 px-3">{c.triggerSource}</td>
                      <td className="py-3 px-3">{c.channel}</td>
                      <td className="py-3 px-3">
                        {c.sentCount} / {c.totalRecipients}
                      </td>
                      <td className="py-3 px-3">
                        {c.failedCount} failed · {c.pendingCount} pending
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full border border-[var(--line)] text-[10px] font-semibold">
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <Link
                          href={`/admin/secure-panel-19x08/dashboard/customer-notifications/history?campaign=${c.id}`}
                          className="text-[var(--gold-text)] font-semibold hover:underline"
                        >
                          Inspect
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </CustomerNotificationsShell>
  );
}
