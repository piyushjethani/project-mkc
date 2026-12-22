'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, CheckCircle2, Loader2, Mail, MessageCircle, XCircle } from 'lucide-react';
import CustomerNotificationsShell from '@/components/admin/CustomerNotificationsShell';
import { getMarketingAnalytics, getMarketingSettings } from '@/services/marketing.service';
import { toast } from 'sonner';

export default function NotificationAnalyticsPage() {
  const [period, setPeriod] = useState('monthly'); // daily | weekly | monthly | yearly
  const [analytics, setAnalytics] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, sRes] = await Promise.all([
        getMarketingAnalytics(period),
        getMarketingSettings(),
      ]);
      setAnalytics(aRes);
      setSettings(sRes?.settings || null);
    } catch (err) {
      toast.error(err?.message || 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  return (
    <CustomerNotificationsShell
      title="Notification Analytics & Reports"
      subtitle="Real delivery, open, click, and WhatsApp read telemetry across daily, weekly, monthly, and yearly windows."
      masterAutoEnabled={settings ? settings.masterAutoEnabled : null}
      rightActions={
        <div className="flex items-center gap-1.5">
          {[
            { id: 'daily', label: 'Daily' },
            { id: 'weekly', label: 'Weekly' },
            { id: 'monthly', label: 'Monthly' },
            { id: 'yearly', label: 'Yearly' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                period === p.id
                  ? 'bg-[var(--btn)] text-[var(--btnink)] border-[var(--btn)]'
                  : 'bg-[var(--surface)] border-[var(--line)] text-[var(--text-secondary)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      }
    >
      {loading || !analytics ? (
        <div className="py-16 text-center text-xs text-[var(--text-muted)]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--gold-text)]" />
          Computing delivery analytics...
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {[
              {
                label: 'Total Notifications',
                value: analytics.totalNotifications ?? 0,
                sub: `${analytics.totalRecipientAttempts ?? 0} total recipient dispatches`,
                icon: BarChart3,
              },
              {
                label: 'Total Emails Sent',
                value: analytics.totalEmailsSent ?? 0,
                sub: `Open Rate: ${
                  analytics.emailOpenRate !== null
                    ? `${analytics.emailOpenRate}%`
                    : 'N/A (No webhook opens yet)'
                }`,
                icon: Mail,
              },
              {
                label: 'Total WhatsApp Sent',
                value: analytics.totalWhatsappSent ?? 0,
                sub: `Read Rate: ${
                  analytics.whatsappReadRate !== null
                    ? `${analytics.whatsappReadRate}%`
                    : 'N/A (No Cloud API read events)'
                }`,
                icon: MessageCircle,
              },
              {
                label: 'Deliveries (Success / Fail)',
                value: `${analytics.successfulDeliveries ?? 0} / ${analytics.failedDeliveries ?? 0}`,
                sub: `${analytics.pendingNotifications ?? 0} pending · Email Click Rate: ${
                  analytics.emailClickRate !== null ? `${analytics.emailClickRate}%` : '0%'
                }`,
                icon: analytics.failedDeliveries > 0 ? XCircle : CheckCircle2,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span className="uppercase tracking-wider font-medium">{card.label}</span>
                    <Icon className="w-4 h-4 text-[var(--gold-text)]" />
                  </div>
                  <p className="font-serif text-2xl font-bold text-[var(--text-heading)]">
                    {card.value}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{card.sub}</p>
                </div>
              );
            })}
          </div>

          {/* Audience Consent & Exclusion Breakdown */}
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                Customer Consent &amp; Exclusion Breakdown
              </h2>
              <span className="text-[11px] text-[var(--text-muted)]">
                Deduplicated per customer record
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="rounded-xl border border-[var(--line)] p-3">
                <span className="text-[var(--text-muted)] block">Total Customers</span>
                <strong className="font-serif text-xl text-[var(--text-heading)]">
                  {analytics.totalCustomers ?? 0}
                </strong>
              </div>
              <div className="rounded-xl border border-[var(--line)] p-3">
                <span className="text-[var(--text-muted)] block">Email Opted-In</span>
                <strong className="font-serif text-xl text-emerald-700">
                  {analytics.emailOptedInCustomers ?? 0}
                </strong>
              </div>
              <div className="rounded-xl border border-[var(--line)] p-3">
                <span className="text-[var(--text-muted)] block">WhatsApp Opted-In</span>
                <strong className="font-serif text-xl text-emerald-700">
                  {analytics.whatsappOptedInCustomers ?? 0}
                </strong>
              </div>
              <div className="rounded-xl border border-[var(--line)] p-3">
                <span className="text-[var(--text-muted)] block">Eligible Recipients</span>
                <strong className="font-serif text-xl text-emerald-700">
                  {analytics.eligibleRecipients ?? 0}
                </strong>
              </div>
              <div className="rounded-xl border border-[var(--line)] p-3">
                <span className="text-[var(--text-muted)] block">Excluded Recipients</span>
                <strong className="font-serif text-xl text-rose-700">
                  {analytics.excludedRecipients ?? 0}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] p-3">
                <span className="text-[var(--text-muted)] block">Email consent not provided</span>
                <strong className="text-base font-bold text-[var(--text-heading)]">
                  {analytics.exclusionBreakdown?.emailConsentNotProvided ?? 0}
                </strong>
              </div>
              <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] p-3">
                <span className="text-[var(--text-muted)] block">WhatsApp consent not provided</span>
                <strong className="text-base font-bold text-[var(--text-heading)]">
                  {analytics.exclusionBreakdown?.whatsappConsentNotProvided ?? 0}
                </strong>
              </div>
              <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] p-3">
                <span className="text-[var(--text-muted)] block">Customer opted out / unsubscribed</span>
                <strong className="text-base font-bold text-[var(--text-heading)]">
                  {analytics.exclusionBreakdown?.optedOutOfCategory ?? 0}
                </strong>
              </div>
              <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] p-3">
                <span className="text-[var(--text-muted)] block">Invalid email or phone number</span>
                <strong className="text-base font-bold text-[var(--text-heading)]">
                  {analytics.exclusionBreakdown?.invalidEmailOrPhone ?? 0}
                </strong>
              </div>
            </div>
          </div>

          {/* Chart */}
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                Delivery Trend ({period})
              </h2>
              <span className="text-[11px] text-[var(--text-muted)]">
                Only real sent/webhook events recorded in MySQL are plotted
              </span>
            </div>

            {Array.isArray(analytics.chartSeries) && analytics.chartSeries.length > 0 ? (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.chartSeries}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.35} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="email" name="Emails Sent" fill="#B5533C" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="whatsapp" name="WhatsApp Sent" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="failed" name="Failed" fill="#DC2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-12 text-center text-xs text-[var(--text-muted)]">
                No delivery records for this time window yet.
              </p>
            )}
          </div>
        </div>
      )}
    </CustomerNotificationsShell>
  );
}
