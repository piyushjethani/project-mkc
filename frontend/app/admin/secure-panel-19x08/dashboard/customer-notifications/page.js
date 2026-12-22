'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Loader2,
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import CustomerNotificationsShell from '@/components/admin/CustomerNotificationsShell';
import { getMarketingOverview } from '@/services/marketing.service';
import { toast } from 'sonner';

export default function CustomerNotificationsOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMarketingOverview();
      setData(res);
    } catch (err) {
      toast.error(err?.message || 'Failed to load customer notification overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const settings = data?.settings;
  const analytics = data?.analytics;
  const summary = data?.customerSummary;
  const providers = data?.providers;
  const recentCampaigns = data?.recentCampaigns || [];

  return (
    <CustomerNotificationsShell
      title="Customer Notifications Overview"
      subtitle="Control automatic Email & WhatsApp triggers, manual promotional campaigns, customer consent, and delivery analytics."
      masterAutoEnabled={settings ? settings.masterAutoEnabled : null}
      rightActions={
        <>
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold hover:border-[var(--gold)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <Link
            href="/admin/secure-panel-19x08/dashboard/customer-notifications/campaigns"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white text-xs font-semibold"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Create Manual Campaign</span>
          </Link>
        </>
      }
    >
      {loading ? (
        <div className="py-16 text-center text-xs text-[var(--text-muted)]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--gold-text)]" />
          Loading notification system status...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Global Master Status Banner */}
          <div
            className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              settings?.masterAutoEnabled
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                : 'bg-rose-50/80 border-rose-200 text-rose-950'
            }`}
          >
            <div className="flex items-start gap-3">
              {settings?.masterAutoEnabled ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-serif text-lg font-bold">
                  {settings?.masterAutoEnabled
                    ? 'All Automatic Notifications Active'
                    : 'All Automatic Notifications Paused'}
                </p>
                <p className="text-xs mt-0.5 opacity-85">
                  {settings?.masterAutoEnabled
                    ? 'Published products, active offers, and seasonal sales trigger consented Email & WhatsApp messages according to your individual matrix.'
                    : 'Master Notification Toggle is OFF. All automatic promotional emails & WhatsApp alerts are paused (Manual campaigns & order transactional emails remain unaffected).'}
                </p>
              </div>
            </div>
            <Link
              href="/admin/secure-panel-19x08/dashboard/customer-notifications/settings"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--surface)] border border-[var(--line)] text-xs font-semibold text-[var(--text-heading)] hover:border-[var(--gold)] shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Manage Master Toggle</span>
            </Link>
          </div>

          {/* KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Total Campaigns (Month)',
                value: analytics?.totalNotifications ?? 0,
                sub: `${analytics?.successfulDeliveries ?? 0} delivered`,
                icon: Bell,
              },
              {
                label: 'Emails Sent',
                value: analytics?.totalEmailsSent ?? 0,
                sub: providers?.email?.configured
                  ? `Provider: ${providers.email.provider}`
                  : 'SMTP / Resend not configured',
                icon: Mail,
              },
              {
                label: 'WhatsApp Messages Sent',
                value: analytics?.totalWhatsappSent ?? 0,
                sub: providers?.whatsappConfigured
                  ? 'Cloud API Connected'
                  : 'Configure Meta Cloud API in .env',
                icon: MessageCircle,
              },
              {
                label: 'Eligible Customers',
                value: `${summary?.eligibleEmailCount ?? 0} Email · ${
                  summary?.eligibleWhatsappCount ?? 0
                } WA`,
                sub: `${summary?.total ?? 0} registered patrons`,
                icon: Users,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span className="font-medium uppercase tracking-wider">{card.label}</span>
                    <Icon className="w-4 h-4 text-[var(--gold-text)]" />
                  </div>
                  <p className="font-serif text-xl sm:text-2xl font-bold text-[var(--text-heading)]">
                    {card.value}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{card.sub}</p>
                </div>
              );
            })}
          </div>

          {/* Quick Shortcuts & Recent Campaigns */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
              <h2 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                Quick Actions
              </h2>
              <div className="space-y-2 text-xs">
                {[
                  {
                    label: 'Configure Master & Channel Toggles',
                    href: '/admin/secure-panel-19x08/dashboard/customer-notifications/settings',
                    icon: Settings,
                  },
                  {
                    label: 'Launch Manual Promotional Campaign',
                    href: '/admin/secure-panel-19x08/dashboard/customer-notifications/campaigns',
                    icon: Send,
                  },
                  {
                    label: 'Manage Customer Consent & Targets',
                    href: '/admin/secure-panel-19x08/dashboard/customer-notifications/customers',
                    icon: Users,
                  },
                  {
                    label: 'Inspect Automatic Triggers & Templates',
                    href: '/admin/secure-panel-19x08/dashboard/customer-notifications/automatic',
                    icon: Sparkles,
                  },
                ].map((act) => {
                  const Icon = act.icon;
                  return (
                    <Link
                      key={act.href}
                      href={act.href}
                      className="flex items-center justify-between p-3 rounded-xl border border-[var(--line)] hover:border-[var(--gold)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 font-medium text-[var(--text-heading)]">
                        <Icon className="w-4 h-4 text-[var(--gold-text)]" />
                        {act.label}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                  Recent Campaigns
                </h2>
                <Link
                  href="/admin/secure-panel-19x08/dashboard/customer-notifications/history"
                  className="text-xs font-semibold text-[var(--gold-text)] hover:underline"
                >
                  View Full History →
                </Link>
              </div>
              {recentCampaigns.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-8 text-center">
                  No marketing campaigns created yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {recentCampaigns.map((c) => (
                    <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--text-heading)] truncate">
                          {c.campaignName}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {c.triggerSource} · {c.channel} · Sent: {c.sentCount}/{c.totalRecipients}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full border border-[var(--line)] text-[10px] font-semibold">
                        {c.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </CustomerNotificationsShell>
  );
}
