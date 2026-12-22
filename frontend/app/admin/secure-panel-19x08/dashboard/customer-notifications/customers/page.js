'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mail,
  MessageCircle,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import CustomerNotificationsShell from '@/components/admin/CustomerNotificationsShell';
import {
  bulkUpdateAdminCustomerConsent,
  getMarketingCustomers,
  getMarketingSettings,
  updateAdminCustomerConsent,
} from '@/services/marketing.service';
import { toast } from 'sonner';

export default function CustomerConsentManagementPage() {
  const router = useRouter();
  const [settings, setSettings] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(null);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const [custRes, setRes] = await Promise.all([
        getMarketingCustomers({ search: search.trim(), filter, page, limit: 25 }),
        getMarketingSettings(),
      ]);
      setData(custRes);
      setSettings(setRes?.settings || null);
    } catch (err) {
      toast.error(err?.message || 'Failed to load customers.');
    } finally {
      setLoading(false);
    }
  }, [search, filter, page]);

  useEffect(() => {
    const timer = setTimeout(loadCustomers, 200);
    return () => clearTimeout(timer);
  }, [loadCustomers]);

  const customers = data?.customers || [];
  const summary = data?.summary || { total: 0, eligibleEmailCount: 0, eligibleWhatsappCount: 0 };
  const meta = data?.meta || { page: 1, totalPages: 1, total: 0 };

  const toggleRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllVisible = () => {
    const visibleIds = customers.map((c) => c.id);
    setSelectedIds((prev) => [...new Set([...prev, ...visibleIds])]);
  };

  const deselectAll = () => setSelectedIds([]);

  const selectedCustomers = customers.filter((c) => selectedIds.includes(c.id));
  const selectedEmailEligible = selectedCustomers.filter((c) => c.emailConsent).length;
  const selectedWhatsappEligible = selectedCustomers.filter((c) => c.whatsappConsent).length;
  const selectedWithIneligible = selectedCustomers.filter(
    (c) => !c.emailConsent || !c.whatsappConsent
  );

  const handleToggleConsent = async (customer, field, value) => {
    setBusyId(`${customer.id}:${field}`);
    try {
      await updateAdminCustomerConsent(customer.id, { [field]: value });
      toast.success('Consent updated.');
      loadCustomers();
    } catch (err) {
      toast.error(err?.message || 'Failed to update consent.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkConsent = async (channel) => {
    setBulkBusy(channel);
    try {
      const res = await bulkUpdateAdminCustomerConsent({
        channel,
        enabled: true,
        ...(selectedIds.length > 0 ? { customerIds: selectedIds } : {}),
      });
      toast.success(res?.message || 'Customer consent updated.');
      loadCustomers();
    } catch (err) {
      toast.error(err?.message || 'Failed to update customer consent.');
    } finally {
      setBulkBusy(null);
    }
  };

  const handleLaunchForSelected = () => {
    if (selectedIds.length === 0) {
      toast.error('Select at least one customer first.');
      return;
    }
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('mc_selected_campaign_customers', JSON.stringify(selectedIds));
    }
    router.push('/admin/secure-panel-19x08/dashboard/customer-notifications/campaigns');
  };

  return (
    <CustomerNotificationsShell
      title="Customer Selection & Consent Management"
      subtitle="Target consented patrons with Email or WhatsApp campaigns while strictly respecting opt-outs and unsubscribes."
      masterAutoEnabled={settings ? settings.masterAutoEnabled : null}
      rightActions={
        <button
          type="button"
          onClick={handleLaunchForSelected}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white text-xs font-semibold"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Campaign Selected ({selectedIds.length})</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Metrics Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <span className="text-[var(--text-muted)] block">Total Customers</span>
            <strong className="font-serif text-2xl text-[var(--text-heading)]">{summary.total}</strong>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <span className="text-[var(--text-muted)] block">Selected Customers</span>
            <strong className="font-serif text-2xl text-[var(--text-heading)]">
              {selectedIds.length}
            </strong>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <span className="text-[var(--text-muted)] block">Eligible Email Count</span>
            <strong className="font-serif text-2xl text-emerald-700">
              {selectedIds.length > 0 ? selectedEmailEligible : summary.eligibleEmailCount}
            </strong>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <span className="text-[var(--text-muted)] block">Eligible WhatsApp Count</span>
            <strong className="font-serif text-2xl text-emerald-700">
              {selectedIds.length > 0 ? selectedWhatsappEligible : summary.eligibleWhatsappCount}
            </strong>
          </div>
        </div>

        {selectedWithIneligible.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>{selectedWithIneligible.length} selected customer(s)</strong> do not have consent
              on one or both channels (unsubscribed or missing contact details) and will be
              automatically excluded from non-consented channels.
            </span>
          </div>
        )}

        {/* Controls & Table */}
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 space-y-4 text-xs">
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
                placeholder="Search customer name, email, or phone..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              >
                <option value="all">All Customers</option>
                <option value="email_eligible">Email Consented</option>
                <option value="whatsapp_eligible">WhatsApp Consented</option>
                <option value="previous_buyers">Previous Buyers</option>
                <option value="unsubscribed">Opted Out / Unsubscribed</option>
              </select>

              <button
                type="button"
                onClick={selectAllVisible}
                className="px-3 py-2 rounded-xl border border-[var(--line)] hover:border-[var(--gold)] font-semibold"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={deselectAll}
                className="px-3 py-2 rounded-xl border border-[var(--line)] hover:border-[var(--gold)] font-semibold"
              >
                Deselect All
              </button>
              <button
                type="button"
                disabled={Boolean(bulkBusy)}
                onClick={() => handleBulkConsent('EMAIL')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-semibold disabled:opacity-50"
              >
                {bulkBusy === 'EMAIL' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                <span>{selectedIds.length > 0 ? 'Enable Email (Selected)' : 'Enable Email (All Active)'}</span>
              </button>
              <button
                type="button"
                disabled={Boolean(bulkBusy)}
                onClick={() => handleBulkConsent('WHATSAPP')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-semibold disabled:opacity-50"
              >
                {bulkBusy === 'WHATSAPP' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageCircle className="w-3.5 h-3.5" />}
                <span>{selectedIds.length > 0 ? 'Enable WhatsApp (Selected)' : 'Enable WhatsApp (All Active)'}</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-[var(--text-muted)]">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--gold-text)]" />
              Loading customers...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--surface-raised)] border-b border-[var(--line)] text-[var(--text-secondary)] uppercase">
                  <tr>
                    <th className="py-3 px-3 w-8">Select</th>
                    <th className="py-3 px-3">Customer Name</th>
                    <th className="py-3 px-3">Email</th>
                    <th className="py-3 px-3">WhatsApp Number</th>
                    <th className="py-3 px-3">Registration Date</th>
                    <th className="py-3 px-3">Email Consent</th>
                    <th className="py-3 px-3">WhatsApp Consent</th>
                    <th className="py-3 px-3">Last Purchase Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {customers.map((c) => {
                    const checked = selectedIds.includes(c.id);
                    return (
                      <tr key={c.id} className="hover:bg-[var(--surface-hover)]">
                        <td className="py-3 px-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRow(c.id)}
                          />
                        </td>
                        <td className="py-3 px-3 font-semibold text-[var(--text-heading)]">
                          {c.name}
                        </td>
                        <td className="py-3 px-3">{c.email || '—'}</td>
                        <td className="py-3 px-3">{c.whatsappNumber || '—'}</td>
                        <td className="py-3 px-3">
                          {new Date(c.registrationDate).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            disabled={busyId === `${c.id}:notifyEmailPromo`}
                            onClick={() =>
                              handleToggleConsent(c, 'notifyEmailPromo', !c.emailConsent)
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                              c.emailConsent
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {c.emailConsent ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <XCircle className="w-3 h-3" />
                            )}
                            <span>{c.emailUnsubscribedAt ? 'Unsubscribed' : c.emailConsent ? 'Opted In' : 'No'}</span>
                          </button>
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            disabled={busyId === `${c.id}:notifyWhatsappPromo`}
                            onClick={() =>
                              handleToggleConsent(c, 'notifyWhatsappPromo', !c.whatsappConsent)
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                              c.whatsappConsent
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {c.whatsappConsent ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <XCircle className="w-3 h-3" />
                            )}
                            <span>{c.whatsappOptOutAt ? 'Opted Out' : c.whatsappConsent ? 'Opted In' : 'No'}</span>
                          </button>
                        </td>
                        <td className="py-3 px-3">
                          {c.lastPurchaseDate
                            ? new Date(c.lastPurchaseDate).toLocaleDateString('en-IN')
                            : 'No orders'}
                        </td>
                      </tr>
                    );
                  })}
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
      </div>
    </CustomerNotificationsShell>
  );
}
