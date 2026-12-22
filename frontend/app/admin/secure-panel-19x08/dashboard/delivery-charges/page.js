'use client';

import Link from 'next/link';
import { ArrowLeft, Truck } from 'lucide-react';
import ShippingSettingsCard from '@/components/admin/ShippingSettingsCard';

export default function AdminDeliveryChargesPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] font-semibold text-[var(--gold-text)]">
            Storefront Pricing Rules
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--text-heading)]">
            Delivery Charges
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Manually set or update customer-facing delivery charges, free delivery threshold, and calculation mode. Changes apply only to new orders.
          </p>
        </div>

        <Link
          href="/admin/secure-panel-19x08/dashboard/shipping"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--gold)] self-start sm:self-center transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <Truck className="w-3.5 h-3.5 text-[var(--gold-text)]" />
          <span>Shipping Management</span>
        </Link>
      </div>

      <ShippingSettingsCard />
    </div>
  );
}
