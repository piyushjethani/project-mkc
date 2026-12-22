'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Clock,
  LayoutDashboard,
  Send,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';

const SUB_TABS = [
  { label: 'Overview', href: '/admin/secure-panel-19x08/dashboard/customer-notifications', icon: LayoutDashboard },
  { label: 'Notification Settings', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/settings', icon: Settings },
  { label: 'Automatic Notifications', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/automatic', icon: Sparkles },
  { label: 'Manual Campaigns', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/campaigns', icon: Send },
  { label: 'Customer Management', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/customers', icon: Users },
  { label: 'Notification History', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/history', icon: Clock },
  { label: 'Analytics & Reports', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/analytics', icon: BarChart3 },
];

export default function CustomerNotificationsShell({
  title,
  subtitle,
  masterAutoEnabled = null,
  rightActions = null,
  children,
}) {
  const pathname = usePathname();

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] font-semibold text-[var(--gold-text)]">
            Customer Notification &amp; Marketing Suite
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--text-heading)] mt-0.5">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-[var(--text-muted)] mt-1">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {masterAutoEnabled !== null && (
            <Link
              href="/admin/secure-panel-19x08/dashboard/customer-notifications/settings"
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-semibold transition-colors ${
                masterAutoEnabled
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {masterAutoEnabled
                  ? 'All Automatic Notifications Active'
                  : 'All Automatic Notifications Paused'}
              </span>
            </Link>
          )}
          {rightActions}
        </div>
      </div>

      {/* Horizontal Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--line)] pb-3">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                active
                  ? 'bg-[var(--btn)] text-[var(--btnink)] shadow-xs'
                  : 'bg-[var(--surface)] border border-[var(--line)] text-[var(--text-secondary)] hover:border-[var(--gold)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>

      {children}
    </div>
  );
}
