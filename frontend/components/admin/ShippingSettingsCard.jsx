'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Save,
  Truck,
  Sparkles,
  Info,
  Calculator,
} from 'lucide-react';
import {
  getAdminShippingSettings,
  updateAdminShippingSettings,
} from '@/services/shipment.service';
import { formatINR } from '@/lib/utils';
import { SHIPPING_CHARGE_MODE_LABELS, previewDeliveryCharge } from '@/lib/shipping';
import { toast } from 'sonner';

const MODE_OPTIONS = [
  {
    value: 'PER_UNIT',
    label: 'Per Product Unit',
    desc: 'Charges the default delivery fee for every chargeable unit (e.g., 2 units × ₹80 = ₹160).',
  },
  {
    value: 'PER_LINE',
    label: 'Per Product Line',
    desc: 'Charges once per distinct chargeable product line regardless of quantity (e.g., 2 units of Product A = ₹80).',
  },
  {
    value: 'PER_ORDER',
    label: 'Per Order',
    desc: 'Charges once per order if at least one chargeable product is in the cart (never duplicated).',
  },
];

export default function ShippingSettingsCard() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(null);
  const [errorBanner, setErrorBanner] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  const [form, setForm] = useState({
    defaultDeliveryCharge: '80',
    freeShippingEnabled: true,
    freeShippingThreshold: '25000',
    shippingChargeMode: 'PER_UNIT',
  });

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const data = await getAdminShippingSettings();
      if (data) {
        setForm({
          defaultDeliveryCharge: String(data.defaultDeliveryCharge ?? 0),
          freeShippingEnabled: Boolean(data.freeShippingEnabled),
          freeShippingThreshold: String(data.freeShippingThreshold ?? 0),
          shippingChargeMode: data.shippingChargeMode || 'PER_UNIT',
        });
        setLastUpdatedAt(data.updatedAt || null);
      }
    } catch (err) {
      const msg = err?.message || 'Could not load shipping settings.';
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const numericSettings = useMemo(
    () => ({
      defaultDeliveryCharge: Math.max(0, Number(form.defaultDeliveryCharge) || 0),
      freeShippingEnabled: Boolean(form.freeShippingEnabled),
      freeShippingThreshold: Math.max(0, Number(form.freeShippingThreshold) || 0),
      shippingChargeMode: form.shippingChargeMode || 'PER_UNIT',
    }),
    [form]
  );

  // Live preview scenarios based on current unsaved form values
  const previewScenarios = useMemo(() => {
    const singleUnit = previewDeliveryCharge({
      items: [{ name: 'Product A', price: 999, quantity: 1, applyDeliveryCharge: true, freeDelivery: false }],
      settings: numericSettings,
    });
    const doubleUnit = previewDeliveryCharge({
      items: [{ name: 'Product A', price: 999, quantity: 2, applyDeliveryCharge: true, freeDelivery: false }],
      settings: numericSettings,
    });
    const mixed = previewDeliveryCharge({
      items: [
        { name: 'Product A', price: 999, quantity: 1, applyDeliveryCharge: true, freeDelivery: false },
        { name: 'Product B', price: 1499, quantity: 1, applyDeliveryCharge: true, freeDelivery: false },
        { name: 'Product C (Disabled)', price: 799, quantity: 1, applyDeliveryCharge: false, freeDelivery: false },
      ],
      settings: numericSettings,
    });
    const thresholdAmt = numericSettings.freeShippingEnabled
      ? Math.max(1, numericSettings.freeShippingThreshold)
      : 5000;
    const atThreshold = previewDeliveryCharge({
      items: [{ name: 'Order at Threshold', price: thresholdAmt, quantity: 1, applyDeliveryCharge: true, freeDelivery: false }],
      settings: numericSettings,
    });

    return [
      { label: '1 Chargeable Unit (₹999)', result: singleUnit },
      { label: '2 Units of Same Product (₹1,998)', result: doubleUnit },
      { label: 'Mixed Cart (A + B + Disabled C = ₹3,297)', result: mixed },
      {
        label: numericSettings.freeShippingEnabled
          ? `Cart at Threshold (${formatINR(thresholdAmt)})`
          : 'Threshold Disabled (₹5,000)',
        result: atThreshold,
      },
    ];
  }, [numericSettings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSavedBanner(null);
    setErrorBanner('');

    const chargeNum = Number(form.defaultDeliveryCharge);
    const thresholdNum = Number(form.freeShippingThreshold);

    if (form.defaultDeliveryCharge === '' || Number.isNaN(chargeNum) || chargeNum < 0) {
      const msg = 'Default delivery charge must be a non-negative number.';
      setErrorBanner(msg);
      toast.error(msg);
      return;
    }
    if (form.freeShippingThreshold === '' || Number.isNaN(thresholdNum) || thresholdNum < 0) {
      const msg = 'Free delivery threshold must be a non-negative number.';
      setErrorBanner(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    try {
      const res = await updateAdminShippingSettings({
        defaultDeliveryCharge: chargeNum,
        freeShippingEnabled: Boolean(form.freeShippingEnabled),
        freeShippingThreshold: thresholdNum,
        shippingChargeMode: form.shippingChargeMode,
      });
      const updated = res?.data;
      if (updated) {
        setForm({
          defaultDeliveryCharge: String(updated.defaultDeliveryCharge ?? chargeNum),
          freeShippingEnabled: Boolean(updated.freeShippingEnabled),
          freeShippingThreshold: String(updated.freeShippingThreshold ?? thresholdNum),
          shippingChargeMode: updated.shippingChargeMode || form.shippingChargeMode,
        });
        setLastUpdatedAt(updated.updatedAt || new Date().toISOString());
      }
      setSavedBanner('Shipping & delivery settings saved. Changes apply to new orders only.');
      toast.success('Shipping & delivery settings saved successfully.');
    } catch (err) {
      const msg = err?.message || 'Failed to save shipping settings.';
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-10 text-center text-xs text-[var(--text-muted)]">
        <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[var(--gold-text)]" />
        Loading shipping &amp; delivery settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Settings Form Card */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-6 shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--line)]">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[var(--adm-active-bg)] border border-[var(--line)] text-[var(--gold-text)] grid place-items-center shrink-0">
                <Truck className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-serif text-lg sm:text-xl font-bold text-[var(--text-heading)]">
                  Shipping &amp; Delivery Settings
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Control customer-facing delivery charges, free shipping threshold, and calculation mode without editing code.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={loadSettings}
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--line)] text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--gold)]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload</span>
            </button>
          </div>

          {savedBanner && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{savedBanner}</span>
            </div>
          )}

          {errorBanner && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-red-200 bg-red-50 text-red-800 text-xs">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
          )}

          {/* A. Default Delivery Charge */}
          <div className="space-y-2">
            <label
              htmlFor="default-delivery-charge"
              className="block text-xs font-semibold text-[var(--text-heading)]"
            >
              Default Delivery Charge (₹)
            </label>
            <input
              id="default-delivery-charge"
              type="number"
              min="0"
              step="0.01"
              value={form.defaultDeliveryCharge}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, defaultDeliveryCharge: e.target.value }))
              }
              placeholder="e.g. 80"
              className="w-full sm:max-w-xs px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-black/20"
            />
            <p className="text-[11px] text-[var(--text-muted)]">
              Enter any delivery charge amount manually (e.g. 0, 50, 80, 120, 150). Applied to every eligible product where &ldquo;Apply Delivery Charges&rdquo; is enabled and &ldquo;Free Delivery&rdquo; is disabled. Changes apply only to new orders.
            </p>
          </div>

          {/* B. Free Delivery Threshold */}
          <div className="p-4 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] space-y-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.freeShippingEnabled}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, freeShippingEnabled: e.target.checked }))
                }
                className="mt-0.5 h-4 w-4 accent-[#8C1D40]"
              />
              <div>
                <span className="text-xs font-semibold text-[var(--text-heading)] block">
                  Enable Free Delivery Above Order Value
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  When enabled, orders whose cart subtotal reaches or exceeds the threshold get FREE (₹0) delivery automatically.
                </span>
              </div>
            </label>

            <div className="space-y-1.5 pl-7">
              <label
                htmlFor="free-shipping-threshold"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Free Delivery Threshold Amount (₹)
              </label>
              <input
                id="free-shipping-threshold"
                type="number"
                min="0"
                step="1"
                disabled={!form.freeShippingEnabled}
                value={form.freeShippingThreshold}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, freeShippingThreshold: e.target.value }))
                }
                placeholder="e.g. 2500"
                className="w-full sm:max-w-xs px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] text-sm font-medium disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-black/20"
              />
            </div>
          </div>

          {/* C. Shipping Calculation Mode */}
          <div className="space-y-2">
            <label
              htmlFor="shipping-charge-mode"
              className="block text-xs font-semibold text-[var(--text-heading)]"
            >
              Shipping Calculation Mode
            </label>
            <select
              id="shipping-charge-mode"
              value={form.shippingChargeMode}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, shippingChargeMode: e.target.value }))
              }
              className="w-full sm:max-w-md px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-black/20"
            >
              {MODE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--text-muted)]">
              {MODE_OPTIONS.find((o) => o.value === form.shippingChargeMode)?.desc}
            </p>
          </div>

          {/* Separation notice */}
          <div className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-[11px]">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p>
              <strong>Separate from Courier Cost:</strong> Customer delivery charges configured here are completely separate from actual NimbusPost courier freight charges fetched during fulfillment and shipment booking.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--line)]">
            <span className="text-[11px] text-[var(--text-muted)]">
              {lastUpdatedAt
                ? `Last updated: ${new Date(lastUpdatedAt).toLocaleString('en-IN')}`
                : 'Not updated yet'}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--btn)] text-[var(--btnink)] text-xs font-semibold hover:opacity-90 disabled:opacity-60 transition"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Updating Delivery Charges...' : 'Update Delivery Charges'}</span>
            </button>
          </div>
        </form>

        {/* Live Summary & Calculation Preview Card */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center gap-2 pb-3 border-b border-[var(--line)]">
              <Sparkles className="w-4 h-4 text-[var(--gold-text)]" />
              <h3 className="font-serif text-base font-bold text-[var(--text-heading)]">
                Current Shipping Rules Summary
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--line)]">
                <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                  Default Charge
                </span>
                <span className="font-serif text-xl font-bold text-[var(--text-heading)]">
                  {formatINR(numericSettings.defaultDeliveryCharge)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--line)]">
                <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                  Calculation Mode
                </span>
                <span className="text-xs font-bold text-[var(--text-heading)] mt-1 block">
                  {SHIPPING_CHARGE_MODE_LABELS[numericSettings.shippingChargeMode] || 'Per Product Unit'}
                </span>
              </div>
              <div className="col-span-2 p-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--line)] flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                    Free Delivery Threshold
                  </span>
                  <span className="text-sm font-bold text-[var(--text-heading)]">
                    {numericSettings.freeShippingEnabled
                      ? `Free above ${formatINR(numericSettings.freeShippingThreshold)}`
                      : 'Disabled (always charge eligible items)'}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                    numericSettings.freeShippingEnabled
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  {numericSettings.freeShippingEnabled ? 'Active' : 'Off'}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--line)]">
              <Calculator className="w-4 h-4 text-[var(--gold-text)]" />
              <h3 className="font-serif text-base font-bold text-[var(--text-heading)]">
                Live Rule Preview
              </h3>
            </div>
            <div className="space-y-2.5 text-xs">
              {previewScenarios.map((sc) => (
                <div
                  key={sc.label}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--surface-raised)] border border-[var(--line)]"
                >
                  <span className="text-[var(--text-secondary)]">{sc.label}</span>
                  <span
                    className={`font-bold shrink-0 ${
                      sc.result.isFreeShipping ? 'text-emerald-700' : 'text-[var(--text-heading)]'
                    }`}
                  >
                    {sc.result.isFreeShipping ? 'FREE (₹0)' : formatINR(sc.result.deliveryCharge)}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Configure product-level overrides (Apply Delivery Charges / Free Delivery) inside Add Product or Edit Product.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
