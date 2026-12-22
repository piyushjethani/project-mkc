'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Loader2,
  Mail,
  MessageCircle,
  Power,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import CustomerNotificationsShell from '@/components/admin/CustomerNotificationsShell';
import {
  getMarketingSettings,
  updateMarketingSettings,
  updateNotificationTemplate,
} from '@/services/marketing.service';
import { toast } from 'sonner';

export default function NotificationSettingsPage() {
  const [settings, setSettings] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [providers, setProviders] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState(null);

  // Master confirmation dialog state
  const [masterConfirmModal, setMasterConfirmModal] = useState(null); // { nextValue: boolean }
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMarketingSettings();
      setSettings(res?.settings || null);
      setAuditLogs(res?.auditLogs || []);
      setTemplates(res?.templates || []);
      setProviders(res?.providers || null);
    } catch (err) {
      toast.error(err?.message || 'Failed to load notification settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const confirmMasterToggle = async () => {
    if (!masterConfirmModal) return;
    const nextVal = masterConfirmModal.nextValue;
    setSavingKey('masterAutoEnabled');
    try {
      const res = await updateMarketingSettings({
        masterAutoEnabled: nextVal,
        reason: nextVal
          ? 'Admin activated global Master Notification switch'
          : 'Admin turned OFF global Master Notification switch',
      });
      if (res?.data?.settings) setSettings(res.data.settings);
      if (res?.data?.auditLogs) setAuditLogs(res.data.auditLogs);
      toast.success(
        nextVal
          ? 'All automatic notifications activated according to saved preferences.'
          : 'All automatic promotional notifications have been paused.'
      );
      setMasterConfirmModal(null);
    } catch (err) {
      toast.error(err?.message || 'Could not update Master Notification toggle.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleIndividualToggle = async (key) => {
    if (!settings) return;
    const nextVal = !settings[key];
    setSettings((prev) => ({ ...prev, [key]: nextVal }));
    setSavingKey(key);
    try {
      const res = await updateMarketingSettings({ [key]: nextVal });
      if (res?.data?.settings) setSettings(res.data.settings);
      if (res?.data?.auditLogs) setAuditLogs(res.data.auditLogs);
      toast.success('Setting saved persistently.');
    } catch (err) {
      setSettings((prev) => ({ ...prev, [key]: !nextVal }));
      toast.error(err?.message || 'Could not update setting.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    if (!editingTemplate) return;
    setSavingTemplate(true);
    try {
      await updateNotificationTemplate(editingTemplate.eventKey, {
        templateName: editingTemplate.templateName,
        languageCode: editingTemplate.languageCode,
        bodyPreview: editingTemplate.bodyPreview,
        isApproved: editingTemplate.isApproved,
      });
      toast.success('WhatsApp template configuration saved.');
      setEditingTemplate(null);
      loadSettings();
    } catch (err) {
      toast.error(err?.message || 'Could not save template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const masterOn = Boolean(settings?.masterAutoEnabled);

  return (
    <CustomerNotificationsShell
      title="Notification Settings & Master Switch"
      subtitle="Control the global Master Automatic Notification switch, individual channel toggles, and approved WhatsApp templates."
      masterAutoEnabled={settings ? masterOn : null}
    >
      {loading || !settings ? (
        <div className="py-16 text-center text-xs text-[var(--text-muted)]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--gold-text)]" />
          Loading persistent settings...
        </div>
      ) : (
        <div className="space-y-6">
          {/* MASTER NOTIFICATION TOGGLE CARD */}
          <div
            data-testid="master-notification-card"
            className={`rounded-2xl border-2 p-6 sm:p-8 transition-colors ${
              masterOn
                ? 'bg-[#FFFFFF] dark:bg-[var(--surface)] border-emerald-500/50'
                : 'bg-rose-50/40 dark:bg-[var(--surface)] border-rose-400'
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                      masterOn
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {masterOn
                      ? 'All Automatic Notifications Active'
                      : 'All Automatic Notifications Paused'}
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-[var(--text-heading)]">
                  MASTER NOTIFICATION: ALL AUTOMATIC NOTIFICATIONS {masterOn ? 'ON' : 'OFF'}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  Turning OFF the Master Toggle immediately disables all automatic promotional Email &amp; WhatsApp alerts across new products, offers, and seasonal sales—and stops queued automatic workers—while preserving individual preferences, manual campaigns, and transactional order confirmations.
                </p>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <span className="text-xs font-bold uppercase tracking-widest text-[var(--text-heading)]">
                  {masterOn ? 'ON' : 'OFF'}
                </span>
                <button
                  type="button"
                  role="switch"
                  data-testid="master-auto-toggle"
                  aria-checked={masterOn}
                  disabled={savingKey === 'masterAutoEnabled'}
                  onClick={() => setMasterConfirmModal({ nextValue: !masterOn })}
                  className={`relative w-16 h-9 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                    masterOn
                      ? 'bg-emerald-600 focus:ring-emerald-500'
                      : 'bg-rose-600 focus:ring-rose-500'
                  }`}
                >
                  <span
                    className={`block w-7 h-7 rounded-full bg-white shadow transition-transform ${
                      masterOn ? 'translate-x-8' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* INDIVIDUAL NOTIFICATION SETTINGS TABLE */}
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                  Individual Notification Settings
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Each toggle saves immediately and is preserved when the Master switch is turned OFF.
                  {!masterOn && (
                    <strong className="text-rose-600 ml-1">
                      (Currently overridden by Master OFF)
                    </strong>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                <span>
                  Email:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {providers?.email?.configured ? providers.email.provider : 'Not Configured'}
                  </strong>
                </span>
                <span>
                  WhatsApp:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {providers?.whatsappConfigured ? 'Cloud API Ready' : 'Not Configured'}
                  </strong>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[var(--surface-raised)] border-b border-[var(--line)] text-xs uppercase text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-3.5 px-5">Notification Event</th>
                    <th className="py-3.5 px-5">
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-4 h-4 text-[#B5533C]" />
                        Email
                      </span>
                    </th>
                    <th className="py-3.5 px-5">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageCircle className="w-4 h-4 text-emerald-600" />
                        WhatsApp
                      </span>
                    </th>
                    <th className="py-3.5 px-5">Effective Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {[
                    {
                      event: 'New Product Published',
                      desc: 'Triggers automatically when a new couture item is published.',
                      emailKey: 'newProductEmailEnabled',
                      waKey: 'newProductWhatsappEnabled',
                    },
                    {
                      event: 'New Offer Published',
                      desc: 'Triggers automatically when a promotional coupon or offer becomes active.',
                      emailKey: 'newOfferEmailEnabled',
                      waKey: 'newOfferWhatsappEnabled',
                    },
                    {
                      event: 'Sale Announcement',
                      desc: 'Triggers automatically when a festival sale or seasonal event goes live.',
                      emailKey: 'saleEmailEnabled',
                      waKey: 'saleWhatsappEnabled',
                    },
                  ].map((row) => {
                    const emailSaved = Boolean(settings[row.emailKey]);
                    const waSaved = Boolean(settings[row.waKey]);
                    const effectiveEmail = masterOn && emailSaved;
                    const effectiveWa = masterOn && waSaved;

                    return (
                      <tr key={row.event} className={!masterOn ? 'opacity-80' : ''}>
                        <td className="py-4 px-5">
                          <p className="font-semibold text-[var(--text-heading)]">{row.event}</p>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5">{row.desc}</p>
                        </td>

                        <td className="py-4 px-5">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={emailSaved}
                              disabled={savingKey === row.emailKey}
                              onClick={() => handleIndividualToggle(row.emailKey)}
                              className={`relative w-12 h-6 rounded-full transition-colors ${
                                emailSaved ? 'bg-emerald-600' : 'bg-stone-300'
                              }`}
                            >
                              <span
                                className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                                  emailSaved ? 'translate-x-7' : 'translate-x-1'
                                }`}
                              />
                            </button>
                            <span className="text-xs font-semibold">
                              {emailSaved ? 'ON' : 'OFF'}
                            </span>
                          </div>
                        </td>

                        <td className="py-4 px-5">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={waSaved}
                              disabled={savingKey === row.waKey}
                              onClick={() => handleIndividualToggle(row.waKey)}
                              className={`relative w-12 h-6 rounded-full transition-colors ${
                                waSaved ? 'bg-emerald-600' : 'bg-stone-300'
                              }`}
                            >
                              <span
                                className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                                  waSaved ? 'translate-x-7' : 'translate-x-1'
                                }`}
                              />
                            </button>
                            <span className="text-xs font-semibold">{waSaved ? 'ON' : 'OFF'}</span>
                          </div>
                        </td>

                        <td className="py-4 px-5 text-xs">
                          {!masterOn ? (
                            <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                              Paused by Master Switch
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                                  effectiveEmail
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-stone-100 text-stone-600 border-stone-200'
                                }`}
                              >
                                Email: {effectiveEmail ? 'Active' : 'Inactive'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                                  effectiveWa
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-stone-100 text-stone-600 border-stone-200'
                                }`}
                              >
                                WA: {effectiveWa ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* WHATSAPP TEMPLATES & AUDIT TRAIL */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                  WhatsApp Cloud API Templates
                </h3>
              </div>
              <div className="divide-y divide-[var(--line)] text-xs">
                {templates.map((tpl) => (
                  <div key={tpl.eventKey} className="py-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[var(--text-heading)]">{tpl.name}</p>
                      <p className="text-[var(--text-muted)]">
                        Template: <code>{tpl.templateName || 'Unset'}</code> ({tpl.languageCode})
                      </p>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          tpl.isApproved
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {tpl.isApproved ? 'Meta Approved' : 'Pending Approval'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingTemplate(tpl)}
                      className="px-3 py-1.5 rounded-lg border border-[var(--line)] hover:border-[var(--gold)] font-medium shrink-0"
                    >
                      Configure
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-[var(--gold-text)]" />
                <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                  Settings Change Audit Log
                </h3>
              </div>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                  No toggle changes recorded yet.
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-[var(--line)] text-xs">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-[var(--text-heading)]">{log.settingKey}</strong>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {new Date(log.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)]">
                        {log.previousValue} → <strong>{log.newValue}</strong>{' '}
                        {log.adminEmail ? `by ${log.adminEmail}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Master Toggle Confirmation Modal (Exact Required Copy) */}
      {masterConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <div className="flex items-center gap-2">
                {masterConfirmModal.nextValue ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                )}
                <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                  {masterConfirmModal.nextValue
                    ? 'Activate Automatic Notifications'
                    : 'Turn OFF All Automatic Notifications'}
                </h3>
              </div>
              <button type="button" onClick={() => setMasterConfirmModal(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {masterConfirmModal.nextValue
                ? 'Do you want to activate all automatic customer notifications according to your saved preferences?'
                : 'Are you sure you want to turn OFF all automatic customer notifications? This will pause all automatic promotional Email and WhatsApp notifications.'}
            </p>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setMasterConfirmModal(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingKey === 'masterAutoEnabled'}
                onClick={confirmMasterToggle}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold ${
                  masterConfirmModal.nextValue
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {savingKey === 'masterAutoEnabled' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {masterConfirmModal.nextValue
                    ? 'Activate Notifications'
                    : 'Yes, Turn OFF All Notifications'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Template Config Modal */}
      {editingTemplate && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                Configure {editingTemplate.name}
              </h3>
              <button type="button" onClick={() => setEditingTemplate(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Meta Approved Template Name
                </label>
                <input
                  type="text"
                  required
                  value={editingTemplate.templateName || ''}
                  onChange={(e) =>
                    setEditingTemplate((p) => ({ ...p, templateName: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Language Code
                </label>
                <input
                  type="text"
                  value={editingTemplate.languageCode || 'en_US'}
                  onChange={(e) =>
                    setEditingTemplate((p) => ({ ...p, languageCode: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(editingTemplate.isApproved)}
                  onChange={(e) =>
                    setEditingTemplate((p) => ({ ...p, isApproved: e.target.checked }))
                  }
                />
                <span className="font-medium text-[var(--text-heading)]">
                  Mark template as approved in Meta WhatsApp Manager
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setEditingTemplate(null)}
                  className="px-4 py-2 rounded-xl border border-[var(--line)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTemplate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6B45C] text-white font-semibold"
                >
                  {savingTemplate ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Template</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </CustomerNotificationsShell>
  );
}
