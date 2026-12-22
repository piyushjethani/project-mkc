'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Settings,
  Store,
  Phone,
  MapPin,
  Truck,
  Share2,
  Save,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { getShopSettings, updateShopSettings } from '@/services/admin.service';
import {
  getAdminShippingSettings,
  updateAdminShippingSettings,
} from '@/services/shipment.service';
import { toast } from 'sonner';

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [shippingRules, setShippingRules] = useState(null);
  const [manualDeliveryCharge, setManualDeliveryCharge] = useState('');
  const [updatingDeliveryCharge, setUpdatingDeliveryCharge] = useState(false);
  const [form, setForm] = useState({
    shopName: '',
    founderName: '',
    coFounderName: '',
    showCoFounder: false,
    tagline: '',
    sinceYear: '',
    phone: '',
    alternatePhone: '',
    whatsappNumber: '',
    appointmentStripEnabled: true,
    appointmentStripTitle: 'Book a Store Appointment',
    appointmentStripPhone: '',
    appointmentStripHours: 'Monday to Saturday, 10:00 AM–7:00 PM.',
    email: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    googleMapsEmbedUrl: '',
    googleMapsDirectionsUrl: '',
    announcementText: '',
    announcementActive: true,
    freeShippingThreshold: '25000',
    standardShippingCharge: '250',
    instagramUrl: '',
    facebookUrl: '',
    youtubeUrl: '',
    pinterestUrl: '',
    footerAboutText: '',
  });

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const [res, shipRes] = await Promise.all([
        getShopSettings(),
        getAdminShippingSettings().catch(() => null),
      ]);
      if (shipRes) {
        setShippingRules(shipRes);
        setManualDeliveryCharge(String(shipRes.defaultDeliveryCharge ?? 0));
      }
      const s = res.data || res;
      if (s) {
        setForm({
          shopName: s.shopName || '',
          founderName: s.founderName || '',
          coFounderName: s.coFounderName || '',
          showCoFounder: Boolean(s.showCoFounder),
          tagline: s.tagline || '',
          sinceYear: s.sinceYear || '',
          phone: s.phone || '',
          alternatePhone: s.alternatePhone || '',
          whatsappNumber: s.whatsappNumber || '',
          appointmentStripEnabled: s.appointmentStripEnabled !== false,
          appointmentStripTitle: s.appointmentStripTitle || 'Book a Store Appointment',
          appointmentStripPhone: s.appointmentStripPhone || '',
          appointmentStripHours:
            s.appointmentStripHours || 'Monday to Saturday, 10:00 AM–7:00 PM.',
          email: s.email || '',
          address: s.address || '',
          city: s.city || '',
          state: s.state || '',
          pincode: s.pincode || '',
          googleMapsEmbedUrl: s.googleMapsEmbedUrl || '',
          googleMapsDirectionsUrl: s.googleMapsDirectionsUrl || '',
          announcementText: s.announcementText || '',
          announcementActive: s.announcementActive !== false,
          freeShippingThreshold: s.freeShippingThreshold ? s.freeShippingThreshold.toString() : '25000',
          standardShippingCharge: s.standardShippingCharge ? s.standardShippingCharge.toString() : '250',
          instagramUrl: s.instagramUrl || '',
          facebookUrl: s.facebookUrl || '',
          youtubeUrl: s.youtubeUrl || '',
          pinterestUrl: s.pinterestUrl || '',
          footerAboutText: s.footerAboutText || '',
        });
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load store settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleUpdateDeliveryCharge = async () => {
    const parsed = Number(manualDeliveryCharge);
    if (manualDeliveryCharge === '' || Number.isNaN(parsed) || parsed < 0) {
      toast.error('Please enter a valid non-negative delivery charge amount.');
      return;
    }
    setUpdatingDeliveryCharge(true);
    try {
      const latest = shippingRules || (await getAdminShippingSettings());
      const res = await updateAdminShippingSettings({
        defaultDeliveryCharge: parsed,
        freeShippingEnabled: Boolean(latest?.freeShippingEnabled ?? true),
        freeShippingThreshold: Number(latest?.freeShippingThreshold ?? 25000),
        shippingChargeMode: latest?.shippingChargeMode || 'PER_UNIT',
      });
      if (res?.data) {
        setShippingRules(res.data);
        setManualDeliveryCharge(String(res.data.defaultDeliveryCharge ?? parsed));
      }
      toast.success(`Delivery charge updated to ₹${parsed}. Applies to new orders.`);
    } catch (err) {
      toast.error(err?.message || 'Failed to update delivery charge.');
    } finally {
      setUpdatingDeliveryCharge(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const {
        freeShippingThreshold: _ignoreThreshold,
        standardShippingCharge: _ignoreStandard,
        ...restForm
      } = form;
      const payload = {
        ...restForm,
        coFounderName: (form.coFounderName || '').trim(),
        showCoFounder: Boolean(form.showCoFounder),
        appointmentStripEnabled: Boolean(form.appointmentStripEnabled),
        appointmentStripTitle: (form.appointmentStripTitle || '').trim() || 'Book a Store Appointment',
        appointmentStripPhone: (form.appointmentStripPhone || '').trim() || null,
        appointmentStripHours: (form.appointmentStripHours || '').trim() || 'Monday to Saturday, 10:00 AM–7:00 PM.',
      };

      await updateShopSettings(payload);
      toast.success('Boutique settings saved successfully');
    } catch (err) {
      console.error(err);
      toast.error(err?.message || err.response?.data?.message || 'Failed to update settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-rose-light p-12 text-center text-sm text-[var(--text-muted)]">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-burgundy" />
        Loading boutique settings...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl lg:text-3xl font-bold text-burgundy">
            Storefront Settings & Details
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Configure boutique brand info, WhatsApp helpline, delivery charges, and store locations.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-burgundy hover:bg-deep-rose rounded-lg shadow-xs transition"
        >
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? 'Saving...' : 'Save All Settings'}
        </button>
      </div>

      {/* Grid of Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Section 1: Boutique Identity */}
        <div className="bg-white p-5 rounded-xl border border-rose-light shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-rose-light">
            <Store className="w-4 h-4 text-burgundy" />
            <h2 className="font-serif text-base font-bold text-ink">Boutique Identity</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Boutique Name</label>
              <input
                type="text"
                name="shopName"
                value={form.shopName}
                onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Founder Name</label>
              <input
                type="text"
                name="founderName"
                value={form.founderName}
                onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label
                htmlFor="coFounderName"
                className="text-xs font-semibold text-[var(--text-secondary)] block mb-1"
              >
                Co-Founder Name
              </label>
              <input
                id="coFounderName"
                type="text"
                name="coFounderName"
                value={form.coFounderName}
                onChange={handleChange}
                placeholder="Enter Co-Founder name"
                className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
            <label
              htmlFor="showCoFounder"
              className="flex items-center gap-2.5 py-2 cursor-pointer select-none"
            >
              <input
                id="showCoFounder"
                type="checkbox"
                name="showCoFounder"
                checked={Boolean(form.showCoFounder)}
                onChange={handleChange}
                className="w-4 h-4 rounded border-[#000000] text-burgundy focus:ring-black/20 accent-burgundy"
              />
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Show Co-Founder on website
              </span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Tagline</label>
              <input
                type="text"
                name="tagline"
                value={form.tagline}
                onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Since Year</label>
              <input
                type="text"
                name="sinceYear"
                value={form.sinceYear}
                onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
              Footer About Description
            </label>
            <textarea
              rows={3}
              name="footerAboutText"
              value={form.footerAboutText}
              onChange={handleChange}
              placeholder="Muskan Collection offers curated luxury bridal couture and festive attire..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
            />
          </div>
        </div>

        {/* Section 2: Contact & Concierge */}
        <div className="bg-white p-5 rounded-xl border border-rose-light shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-rose-light">
            <Phone className="w-4 h-4 text-burgundy" />
            <h2 className="font-serif text-base font-bold text-ink">Contact & WhatsApp Concierge</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
                WhatsApp Number *
              </label>
              <input
                type="text"
                name="whatsappNumber"
                value={form.whatsappNumber}
                onChange={handleChange}
                placeholder="+91 98765 43210"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg font-mono"
              />
              <span className="text-xs text-[var(--text-muted)]">Used for &quot;Enquire on WhatsApp&quot; buttons</span>
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
                Support Email
              </label>
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Primary Phone</label>
              <input
                type="text"
                name="phone"
                value={form.phone}
                onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
                Alternate / Landline
              </label>
              <input
                type="text"
                name="alternatePhone"
                value={form.alternatePhone}
                onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg font-mono"
              />
            </div>
          </div>

          {/* Store Appointment Banner (Product Detail Page Ticket Strip) */}
          <div className="pt-3 mt-1 border-t border-rose-light space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-ink">
                Store Appointment Banner (Product Page)
              </p>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  name="appointmentStripEnabled"
                  checked={Boolean(form.appointmentStripEnabled)}
                  onChange={handleChange}
                  className="w-4 h-4 rounded border-[#000000] text-burgundy accent-burgundy"
                />
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Show on product pages
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
                  Banner Title
                </label>
                <input
                  type="text"
                  name="appointmentStripTitle"
                  maxLength={120}
                  value={form.appointmentStripTitle}
                  onChange={handleChange}
                  placeholder="Book a Store Appointment"
                  className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
                  Appointment Phone (optional)
                </label>
                <input
                  type="text"
                  name="appointmentStripPhone"
                  maxLength={40}
                  value={form.appointmentStripPhone}
                  onChange={handleChange}
                  placeholder={form.phone || 'Uses Primary Phone if blank'}
                  className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg font-mono"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
                Days &amp; Timing Text
              </label>
              <input
                type="text"
                name="appointmentStripHours"
                maxLength={160}
                value={form.appointmentStripHours}
                onChange={handleChange}
                placeholder="Monday to Saturday, 10:00 AM–7:00 PM."
                className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>

            {form.appointmentStripEnabled && (
              <div className="rounded-lg bg-[#FBF1D4] px-4 py-2.5 text-xs text-[#1F1D1A]">
                <strong className="font-bold">
                  {(form.appointmentStripTitle || 'Book a Store Appointment').trim()}:
                </strong>{' '}
                Call us @{' '}
                <span className="underline">
                  {(form.appointmentStripPhone || form.phone || '+91 ...').trim()}
                </span>
                {form.appointmentStripHours?.trim()
                  ? `, ${form.appointmentStripHours.trim()}`
                  : '.'}
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Shipping & Announcement */}
        <div className="bg-white p-5 rounded-xl border border-rose-light shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-rose-light">
            <Truck className="w-4 h-4 text-burgundy" />
            <h2 className="font-serif text-base font-bold text-ink">Shipping & Announcements</h2>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
              Top Announcement Bar Text
            </label>
            <input
              type="text"
              name="announcementText"
              value={form.announcementText}
              onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
            />
            <div className="flex items-center gap-2 mt-2">
              <input
                type="checkbox"
                id="announcementActive"
                name="announcementActive"
                checked={form.announcementActive}
                onChange={handleChange}
                className="w-4 h-4 text-burgundy accent-burgundy rounded"
              />
              <label htmlFor="announcementActive" className="text-xs text-[var(--text-secondary)] font-medium">
                Show announcement ticker at top of website
              </label>
            </div>
          </div>

          <div className="rounded-xl border border-rose-light bg-rose-light/15 p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs space-y-0.5">
                <p className="font-semibold text-ink">Manual Default Delivery Charge (₹)</p>
                <p className="text-[var(--text-secondary)]">
                  Applies to new orders for all eligible products with delivery charges enabled.
                </p>
              </div>
              <Link
                href="/admin/secure-panel-19x08/dashboard/delivery-charges"
                className="text-xs font-semibold text-burgundy hover:underline shrink-0"
              >
                All Shipping Rules →
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="number"
                min="0"
                step="0.01"
                value={manualDeliveryCharge}
                onChange={(e) => setManualDeliveryCharge(e.target.value)}
                placeholder="e.g. 80"
                aria-label="Manual default delivery charge in INR"
                className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-36 text-xs px-3 py-2 rounded-lg font-medium"
              />
              <button
                type="button"
                onClick={handleUpdateDeliveryCharge}
                disabled={updatingDeliveryCharge}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-burgundy hover:bg-deep-rose text-white text-xs font-semibold disabled:opacity-60 transition"
              >
                {updatingDeliveryCharge ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>
                  {updatingDeliveryCharge ? 'Updating...' : 'Update Delivery Charge'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Section 4: Physical Boutique & Google Maps */}
        <div className="bg-white p-5 rounded-xl border border-rose-light shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-rose-light">
            <MapPin className="w-4 h-4 text-burgundy" />
            <h2 className="font-serif text-base font-bold text-ink">Store Address & Maps</h2>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
              Boutique Address
            </label>
            <input
              type="text"
              name="address"
              value={form.address}
              onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">City</label>
              <input
                type="text"
                name="city"
                value={form.city}
                onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">State</label>
              <input
                type="text"
                name="state"
                value={form.state}
                onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">PIN Code</label>
              <input
                type="text"
                name="pincode"
                value={form.pincode}
                onChange={handleChange}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
              Google Maps Directions Link
            </label>
            <input
              type="text"
              name="googleMapsDirectionsUrl"
              value={form.googleMapsDirectionsUrl}
              onChange={handleChange}
              placeholder="https://maps.google.com/?q=..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
            />
          </div>
        </div>

        {/* Section 5: Social Media Profiles */}
        <div className="bg-white p-5 rounded-xl border border-rose-light shadow-xs space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2 pb-3 border-b border-rose-light">
            <Share2 className="w-4 h-4 text-burgundy" />
            <h2 className="font-serif text-base font-bold text-ink">Social Media Profiles</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Instagram URL</label>
              <input
                type="text"
                name="instagramUrl"
                value={form.instagramUrl}
                onChange={handleChange}
                placeholder="https://instagram.com/muskancollection"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Facebook URL</label>
              <input
                type="text"
                name="facebookUrl"
                value={form.facebookUrl}
                onChange={handleChange}
                placeholder="https://facebook.com/muskancollection"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">YouTube URL</label>
              <input
                type="text"
                name="youtubeUrl"
                value={form.youtubeUrl}
                onChange={handleChange}
                placeholder="https://youtube.com/@muskancollection"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Pinterest URL</label>
              <input
                type="text"
                name="pinterestUrl"
                value={form.pinterestUrl}
                onChange={handleChange}
                placeholder="https://pinterest.com/muskancollection"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full text-xs px-3 py-2 rounded-lg"
              />
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
