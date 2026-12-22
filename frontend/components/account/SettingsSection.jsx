'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Bell, Loader2, Mail, MessageCircle, Save, ShieldAlert, Trash2, X } from 'lucide-react';
import {
  deleteCustomerAccountApi,
  updateAccountSettings,
} from '@/services/customer-account.service';
import { useCustomerStore } from '@/store/customerStore';
import { toast } from 'sonner';

export default function SettingsSection({ customer, onCustomerUpdated }) {
  const router = useRouter();
  const clearCustomerSession = useCustomerStore((state) => state.clearCustomerSession);

  const [prefs, setPrefs] = useState({
    notifyEmailOrders: customer?.notifyEmailOrders ?? true,
    notifySmsOrders: customer?.notifySmsOrders ?? true,
    whatsappNumber: customer?.whatsappNumber || customer?.phone || '',
    notifyEmailNewProduct: customer?.notifyEmailNewProduct ?? false,
    notifyEmailNewOffer: customer?.notifyEmailNewOffer ?? false,
    notifyEmailPromo: customer?.notifyEmailPromo ?? false,
    notifyWhatsappNewProduct: customer?.notifyWhatsappNewProduct ?? false,
    notifyWhatsappNewOffer: customer?.notifyWhatsappNewOffer ?? false,
    notifyWhatsappPromo: customer?.notifyWhatsappPromo ?? false,
  });
  const [savingKey, setSavingKey] = useState(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmationText, setConfirmationText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const handleToggle = async (key) => {
    const nextVal = !prefs[key];
    setPrefs((prev) => ({ ...prev, [key]: nextVal }));
    setSavingKey(key);
    try {
      const res = await updateAccountSettings({ [key]: nextVal });
      if (res?.customer) {
        onCustomerUpdated(res.customer);
      }
      toast.success('Notification preference saved.');
    } catch (err) {
      setPrefs((prev) => ({ ...prev, [key]: !nextVal }));
      toast.error(err?.message || 'Unable to save preference.');
    } finally {
      setSavingKey(null);
    }
  };

  const emailMasterEnabled =
    prefs.notifyEmailNewProduct || prefs.notifyEmailNewOffer || prefs.notifyEmailPromo;
  const whatsappMasterEnabled =
    prefs.notifyWhatsappNewProduct || prefs.notifyWhatsappNewOffer || prefs.notifyWhatsappPromo;

  const handleChannelMasterToggle = async (channel) => {
    const isEmail = channel === 'EMAIL';
    const nextVal = isEmail ? !emailMasterEnabled : !whatsappMasterEnabled;
    const payload = isEmail
      ? {
          notifyOffers: nextVal,
          notifyEmailNewProduct: nextVal,
          notifyEmailNewOffer: nextVal,
          notifyEmailPromo: nextVal,
        }
      : {
          notifyWhatsappNewProduct: nextVal,
          notifyWhatsappNewOffer: nextVal,
          notifyWhatsappPromo: nextVal,
        };
    setPrefs((prev) => ({ ...prev, ...payload }));
    setSavingKey(`master_${channel}`);
    try {
      const res = await updateAccountSettings(payload);
      if (res?.customer) onCustomerUpdated(res.customer);
      toast.success(
        `${isEmail ? 'Email' : 'WhatsApp'} marketing notifications ${nextVal ? 'enabled' : 'disabled'}.`
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to update channel preference.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError('');
    setDeleting(true);
    try {
      await deleteCustomerAccountApi({
        password: password || undefined,
        confirmation: confirmationText || undefined,
      });
      clearCustomerSession();
      toast.success('Your account has been permanently deleted.');
      router.replace('/');
    } catch (err) {
      setDeleteError(err?.message || 'Could not delete account.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Transactional Order Notifications (Separate from Marketing) */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8 shadow-[0_1px_3px_rgba(17,17,17,0.03)] space-y-6">
        <div className="pb-5 border-b border-[var(--line)]">
          <span className="text-xs uppercase tracking-[0.2em] text-[#B69A69] font-medium">
            Transactional Alerts
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl text-[var(--ink)] mt-0.5">
            Order &amp; Delivery Updates
          </h2>
          <p className="text-xs text-[var(--mute)] mt-1">
            Essential order confirmations, GST invoices, and shipment tracking stay independent of promotional preferences.
          </p>
        </div>

        <div className="divide-y divide-[var(--line)]">
          {[
            {
              key: 'notifyEmailOrders',
              title: 'Order Updates via Email',
              desc: 'Order confirmation receipts, dispatch invoices, and tracking updates.',
            },
            {
              key: 'notifySmsOrders',
              title: 'Order Updates via SMS / WhatsApp',
              desc: 'Real-time shipment alerts, out-for-delivery PINs, and courier notifications.',
            },
          ].map((item) => (
            <div
              key={item.key}
              className="py-4 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <Bell className="w-4 h-4 text-[#B69A69] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-[var(--ink)]">{item.title}</p>
                  <p className="text-xs text-[var(--mute)] mt-0.5">{item.desc}</p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={prefs[item.key]}
                disabled={savingKey === item.key}
                onClick={() => handleToggle(item.key)}
                className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                  prefs[item.key] ? 'bg-[var(--btn)]' : 'bg-neutral-300 dark:bg-neutral-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                    prefs[item.key] ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Customer Marketing Notification Preferences */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8 shadow-[0_1px_3px_rgba(17,17,17,0.03)] space-y-6">
        <div className="pb-5 border-b border-[var(--line)]">
          <span className="text-xs uppercase tracking-[0.2em] text-[#B69A69] font-medium">
            Marketing Consent
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl text-[var(--ink)] mt-0.5">
            Notification Preferences
          </h2>
          <p className="text-xs text-[var(--mute)] mt-1">
            Control Email and WhatsApp notifications for New Products, New Offers, and Sale Announcements.
          </p>
        </div>

        {/* Email Channel */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
              <Mail className="w-4 h-4 text-[#C2185B]" />
              <span>Email Notifications</span>
              {customer?.emailUnsubscribedAt && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-medium">
                  Unsubscribed
                </span>
              )}
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Enable all Email notifications"
              aria-checked={emailMasterEnabled}
              disabled={savingKey === 'master_EMAIL'}
              onClick={() => handleChannelMasterToggle('EMAIL')}
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                emailMasterEnabled ? 'bg-[var(--btn)]' : 'bg-neutral-300 dark:bg-neutral-700'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                  emailMasterEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          <div className="divide-y divide-[var(--line)] pl-1">
            {[
              {
                key: 'notifyEmailNewProduct',
                title: 'New Product Notifications',
                desc: 'Get notified via email when new handcrafted lehengas, sarees, or sets launch.',
              },
              {
                key: 'notifyEmailNewOffer',
                title: 'New Offer Notifications',
                desc: 'Receive private coupon codes and special festive discounts by email.',
              },
              {
                key: 'notifyEmailPromo',
                title: 'Sale Announcements & Promotions',
                desc: 'Seasonal sales, bridal exhibitions, and curated announcements.',
              },
            ].map((item) => (
              <div
                key={item.key}
                className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-medium text-[var(--ink)]">{item.title}</p>
                  <p className="text-xs text-[var(--mute)] mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs[item.key]}
                  disabled={savingKey === item.key}
                  onClick={() => handleToggle(item.key)}
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    prefs[item.key] ? 'bg-[var(--btn)]' : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                      prefs[item.key] ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* WhatsApp Channel */}
        <div className="pt-4 border-t border-[var(--line)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              <span>WhatsApp Notifications</span>
              {customer?.whatsappOptOutAt && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-medium">
                  Opted Out
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={prefs.whatsappNumber}
                onChange={(e) =>
                  setPrefs((prev) => ({ ...prev, whatsappNumber: e.target.value }))
                }
                placeholder="WhatsApp number (10 digits)"
                className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] border border-[#000000] rounded-lg px-3 py-1.5 text-xs w-44"
              />
              <button
                type="button"
                disabled={savingKey === 'whatsappNumber'}
                onClick={async () => {
                  setSavingKey('whatsappNumber');
                  try {
                    const res = await updateAccountSettings({ whatsappNumber: prefs.whatsappNumber });
                    if (res?.customer) onCustomerUpdated(res.customer);
                    toast.success('WhatsApp number updated.');
                  } catch (err) {
                    toast.error(err?.message || 'Invalid WhatsApp number.');
                  } finally {
                    setSavingKey(null);
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--btn)] text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>
              <button
                type="button"
                role="switch"
                aria-label="Enable all WhatsApp notifications"
                aria-checked={whatsappMasterEnabled}
                disabled={savingKey === 'master_WHATSAPP'}
                onClick={() => handleChannelMasterToggle('WHATSAPP')}
                className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                  whatsappMasterEnabled ? 'bg-[var(--btn)]' : 'bg-neutral-300 dark:bg-neutral-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                    whatsappMasterEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--line)] pl-1">
            {[
              {
                key: 'notifyWhatsappNewProduct',
                title: 'New Product Notifications',
                desc: 'Receive curated WhatsApp updates when new designer pieces arrive.',
              },
              {
                key: 'notifyWhatsappNewOffer',
                title: 'New Offer Notifications',
                desc: 'Get exclusive WhatsApp-only coupon codes and offer links.',
              },
              {
                key: 'notifyWhatsappPromo',
                title: 'Sale Announcements & Promotions',
                desc: 'Festive collection previews & seasonal sale alerts (reply STOP anytime).',
              },
            ].map((item) => (
              <div
                key={item.key}
                className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-medium text-[var(--ink)]">{item.title}</p>
                  <p className="text-xs text-[var(--mute)] mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs[item.key]}
                  disabled={savingKey === item.key}
                  onClick={() => handleToggle(item.key)}
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    prefs[item.key] ? 'bg-[var(--btn)]' : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                      prefs[item.key] ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Delete Account Card */}
      <div className="rounded-xl border border-rose-200/80 bg-[var(--surface)] p-6 sm:p-8 shadow-[0_1px_3px_rgba(17,17,17,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center text-rose-600 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-xl text-[var(--ink)]">Delete Account</h3>
              <p className="text-xs text-[var(--mute)] mt-1 max-w-xl leading-relaxed">
                Permanently remove your profile, saved delivery addresses, wishlist items, and COD
                refund bank details. Existing invoices remain archived as required by law.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setDeleteError('');
              setPassword('');
              setConfirmationText('');
              setDeleteModalOpen(true);
            }}
            className="self-start sm:self-center inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg border border-rose-300 text-xs font-medium text-rose-700 hover:bg-rose-600 hover:text-white hover:border-rose-600 transition-colors shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Account</span>
          </button>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-serif text-xl text-[var(--ink)]">Confirm Account Deletion</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-[var(--bg2)] text-[var(--mute)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--mute)] leading-relaxed">
              This action is permanent and cannot be reversed. Enter your password (or type{' '}
              <strong className="text-[var(--ink)]">DELETE</strong> if you registered without a
              password) to proceed.
            </p>

            <form onSubmit={handleDeleteAccount} className="space-y-4">
              {deleteError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {deleteError}
                </div>
              )}

              <div>
                <label className="block text-xs uppercase tracking-[0.12em] text-[var(--mute)] mb-1">
                  Account Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full rounded-lg px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-[0.12em] text-[var(--mute)] mb-1">
                  Or type DELETE
                </label>
                <input
                  type="text"
                  value={confirmationText}
                  onChange={(e) => setConfirmationText(e.target.value)}
                  placeholder="DELETE"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full rounded-lg px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[var(--line)] text-xs text-[var(--mute)]"
                >
                  Keep Account
                </button>
                <button
                  type="submit"
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-60"
                >
                  {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Permanently Delete</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
