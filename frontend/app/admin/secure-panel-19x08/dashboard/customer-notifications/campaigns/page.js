'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Eye,
  Loader2,
  Mail,
  MessageCircle,
  Save,
  Send,
  ShieldCheck,
  TestTube2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import CustomerNotificationsShell from '@/components/admin/CustomerNotificationsShell';
import {
  createOrSendManualCampaign,
  getMarketingCustomers,
  getMarketingSettings,
  previewMarketingAudience,
  previewMarketingMessage,
  sendTestMarketingMessage,
} from '@/services/marketing.service';
import { uploadToCloudinary } from '@/services/admin.service';
import { toast } from 'sonner';

const NOTIFICATION_TYPES = [
  { value: 'NEW_COLLECTION', label: 'New Collection' },
  { value: 'NEW_PRODUCT', label: 'New Product' },
  { value: 'SPECIAL_OFFER', label: 'Special Offer' },
  { value: 'FESTIVAL_GREETINGS', label: 'Festival Greetings' },
  { value: 'SEASONAL_SALE', label: 'Seasonal Sale' },
  { value: 'CUSTOM_ANNOUNCEMENT', label: 'Custom Announcement' },
];

const AUDIENCE_TYPES = [
  { value: 'ALL_ELIGIBLE', label: 'All Eligible Customers' },
  { value: 'REGISTERED_CUSTOMERS', label: 'Registered Customers' },
  { value: 'PREVIOUS_BUYERS', label: 'Previous Buyers' },
  { value: 'CUSTOMER_GROUP', label: 'Specific Customer Group (Repeat Buyers)' },
  { value: 'SELECTED_CUSTOMERS', label: 'Individually Selected Customers' },
];

export default function ManualCampaignsPage() {
  const [settings, setSettings] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [form, setForm] = useState({
    campaignName: '',
    title: '',
    message: '',
    imageUrl: '',
    notificationType: 'SPECIAL_OFFER',
    channel: 'EMAIL',
    audienceType: 'ALL_ELIGIBLE',
    targetCustomerIds: [],
    productUrl: '',
    offerUrl: '/sale',
    scheduledAt: '',
  });

  const [uploadingImage, setUploadingImage] = useState(false);
  const [previewModal, setPreviewModal] = useState(null); // { mode: 'email'|'whatsapp', emailHtml, whatsappPreview }
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testWhatsapp, setTestWhatsapp] = useState('');
  const [sendingTest, setSendingTest] = useState(false);

  const [audiencePreview, setAudiencePreview] = useState(null);
  const [loadingAudience, setLoadingAudience] = useState(false);

  // Pre-send Checklist & Final Confirmation Dialog
  const [checklistModal, setChecklistModal] = useState(null); // { action: 'SEND_NOW' | 'SCHEDULE' }
  const [checks, setChecks] = useState({
    titleDone: false,
    messageDone: false,
    channelSelected: false,
    audienceSelected: false,
    consentVerified: false,
    previewChecked: false,
    linkVerified: false,
    finalConfirmed: false,
  });
  const [finalDialogOpen, setFinalDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadInitial = useCallback(async () => {
    try {
      const [sRes, cRes] = await Promise.all([
        getMarketingSettings(),
        getMarketingCustomers({ page: 1, limit: 100 }),
      ]);
      setSettings(sRes?.settings || null);
      setCustomers(cRes?.customers || []);
      // Pick up any customer IDs pre-selected from Customer Management page
      if (typeof window !== 'undefined') {
        const stored = window.sessionStorage.getItem('mc_selected_campaign_customers');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setForm((p) => ({
              ...p,
              audienceType: 'SELECTED_CUSTOMERS',
              targetCustomerIds: parsed,
            }));
          }
          window.sessionStorage.removeItem('mc_selected_campaign_customers');
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const refreshAudienceCounts = useCallback(async () => {
    setLoadingAudience(true);
    try {
      const res = await previewMarketingAudience({
        audienceType: form.audienceType,
        targetCustomerIds: form.targetCustomerIds,
        channel: form.channel,
        notificationType: form.notificationType,
        triggerSource: 'MANUAL',
      });
      setAudiencePreview(res);
    } catch {
      setAudiencePreview(null);
    } finally {
      setLoadingAudience(false);
    }
  }, [form.audienceType, form.targetCustomerIds, form.channel, form.notificationType]);

  useEffect(() => {
    const timer = setTimeout(refreshAudienceCounts, 250);
    return () => clearTimeout(timer);
  }, [refreshAudienceCounts]);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const uploaded = await uploadToCloudinary(file, 'campaigns');
      const url = uploaded?.url || uploaded?.secure_url || '';
      if (url) {
        setForm((p) => ({ ...p, imageUrl: url }));
        toast.success('Promotional image uploaded to Cloudinary.');
      }
    } catch (err) {
      toast.error(err?.message || 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleOpenPreview = async (mode) => {
    try {
      const res = await previewMarketingMessage(form);
      setPreviewModal({ mode, ...res });
      setChecks((prev) => ({ ...prev, previewChecked: true }));
    } catch (err) {
      toast.error(err?.message || 'Could not generate preview.');
    }
  };

  const handleSendTest = async (e) => {
    e.preventDefault();
    setSendingTest(true);
    try {
      await sendTestMarketingMessage({
        ...form,
        testEmail: testEmail.trim(),
        testWhatsapp: testWhatsapp.trim(),
      });
      toast.success('Test notification dispatched!');
      setTestModalOpen(false);
    } catch (err) {
      toast.error(err?.message || 'Test delivery failed.');
    } finally {
      setSendingTest(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!form.campaignName.trim() || !form.title.trim() || !form.message.trim()) {
      toast.error('Campaign Name, Title, and Message are required to save a draft.');
      return;
    }
    setSubmitting(true);
    try {
      await createOrSendManualCampaign({ ...form, action: 'DRAFT' });
      toast.success('Manual campaign saved as draft.');
    } catch (err) {
      toast.error(err?.message || 'Could not save draft.');
    } finally {
      setSubmitting(false);
    }
  };

  const openPreSendChecklist = (action) => {
    if (!form.campaignName.trim() || !form.title.trim() || !form.message.trim()) {
      toast.error('Complete Campaign Name, Title, and Message first.');
      return;
    }
    if (action === 'SCHEDULE' && !form.scheduledAt) {
      toast.error('Please pick a Schedule Date and Time.');
      return;
    }
    if ((audiencePreview?.estimatedMessages || 0) === 0) {
      toast.error('No eligible consented recipients match your current selection.');
      return;
    }
    setChecks({
      titleDone: Boolean(form.title.trim()),
      messageDone: Boolean(form.message.trim()),
      channelSelected: Boolean(form.channel),
      audienceSelected: Boolean(form.audienceType),
      consentVerified: true,
      previewChecked: checks.previewChecked,
      linkVerified: Boolean(form.productUrl.trim() || form.offerUrl.trim()),
      finalConfirmed: false,
    });
    setChecklistModal({ action });
  };

  const allChecklistTicked = Object.values(checks).every(Boolean);

  const handleConfirmFinalSend = async () => {
    if (!checklistModal) return;
    setSubmitting(true);
    try {
      const res = await createOrSendManualCampaign({
        ...form,
        action: checklistModal.action,
        checklistConfirmed: true,
      });
      toast.success(res?.message || 'Campaign processed!');
      setFinalDialogOpen(false);
      setChecklistModal(null);
      setForm({
        campaignName: '',
        title: '',
        message: '',
        imageUrl: '',
        notificationType: 'SPECIAL_OFFER',
        channel: 'EMAIL',
        audienceType: 'ALL_ELIGIBLE',
        targetCustomerIds: [],
        productUrl: '',
        offerUrl: '/sale',
        scheduledAt: '',
      });
    } catch (err) {
      toast.error(err?.message || 'Campaign dispatch failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleCustomerId = (id) => {
    setForm((p) => {
      const exists = p.targetCustomerIds.includes(id);
      return {
        ...p,
        targetCustomerIds: exists
          ? p.targetCustomerIds.filter((c) => c !== id)
          : [...p.targetCustomerIds, id],
      };
    });
  };

  const filteredCustomerList = customers.filter((c) => {
    if (!customerSearch.trim()) return true;
    const q = customerSearch.trim().toLowerCase();
    return (
      String(c.name || '').toLowerCase().includes(q) ||
      String(c.email || '').toLowerCase().includes(q) ||
      String(c.whatsappNumber || '').toLowerCase().includes(q)
    );
  });

  return (
    <CustomerNotificationsShell
      title="Create Manual Campaign"
      subtitle="Design and send manual Email and/or WhatsApp campaigns to consented patrons. Independent of the Master Automatic toggle."
      masterAutoEnabled={settings ? settings.masterAutoEnabled : null}
    >
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Main Campaign Form */}
        <div className="xl:col-span-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                Campaign Name *
              </label>
              <input
                type="text"
                value={form.campaignName}
                onChange={(e) => setForm((p) => ({ ...p, campaignName: e.target.value }))}
                placeholder="e.g. Royal Bridal Preview VIP Invite"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                Notification Title / Email Subject *
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Private Invite: New Silk Lehenga Collection"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                Message / Description *
              </label>
              <textarea
                rows={4}
                value={form.message}
                onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
                placeholder="Discover our new handcrafted bridal ensembles with complimentary pan-India delivery."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                Notification Type
              </label>
              <select
                value={form.notificationType}
                onChange={(e) => setForm((p) => ({ ...p, notificationType: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              >
                {NOTIFICATION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                Notification Channel
              </label>
              <select
                value={form.channel}
                onChange={(e) => setForm((p) => ({ ...p, channel: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              >
                <option value="EMAIL">Email Only</option>
                <option value="WHATSAPP">WhatsApp Only</option>
                <option value="BOTH">Both Email &amp; WhatsApp</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                Customer Audience
              </label>
              <select
                value={form.audienceType}
                onChange={(e) => setForm((p) => ({ ...p, audienceType: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              >
                {AUDIENCE_TYPES.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                Schedule Date &amp; Time (Optional)
              </label>
              <input
                type="datetime-local"
                value={form.scheduledAt}
                onChange={(e) => setForm((p) => ({ ...p, scheduledAt: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                Optional Product URL
              </label>
              <input
                type="text"
                value={form.productUrl}
                onChange={(e) => setForm((p) => ({ ...p, productUrl: e.target.value }))}
                placeholder="/product/ivory-embroidered-lehenga"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                Optional Offer URL
              </label>
              <input
                type="text"
                value={form.offerUrl}
                onChange={(e) => setForm((p) => ({ ...p, offerUrl: e.target.value }))}
                placeholder="/sale or /checkout?coupon=FESTIVE15"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                Promotional Image (Cloudinary)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.imageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="https://res.cloudinary.com/..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
                <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] cursor-pointer hover:border-[var(--gold)]">
                  {uploadingImage ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>Upload</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                </label>
              </div>
            </div>
          </div>

          {/* Individual Customer Selector */}
          {form.audienceType === 'SELECTED_CUSTOMERS' && (
            <div className="rounded-xl border border-[var(--line)] p-4 space-y-3 bg-[var(--surface-raised)]/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[var(--text-heading)]">
                  Select Individual Customers ({form.targetCustomerIds.length} selected)
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        targetCustomerIds: filteredCustomerList.map((c) => c.id),
                      }))
                    }
                    className="px-2.5 py-1 rounded border border-[var(--line)] bg-[var(--surface)]"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, targetCustomerIds: [] }))}
                    className="px-2.5 py-1 rounded border border-[var(--line)] bg-[var(--surface)]"
                  >
                    Deselect All
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search customer by name, email, or WhatsApp..."
                className="w-full px-3 py-2 rounded-lg border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
              />
              <div className="max-h-52 overflow-y-auto divide-y divide-[var(--line)]">
                {filteredCustomerList.map((c) => (
                  <label
                    key={c.id}
                    className="py-2 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={form.targetCustomerIds.includes(c.id)}
                        onChange={() => toggleCustomerId(c.id)}
                      />
                      <span className="truncate font-medium text-[var(--text-heading)]">
                        {c.name} ({c.email || 'No email'} · {c.whatsappNumber || 'No WA'})
                      </span>
                    </div>
                    <div className="flex gap-1 shrink-0 text-[10px]">
                      <span
                        className={`px-1.5 py-0.5 rounded ${
                          c.emailConsent
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {c.emailConsent ? 'Email OK' : 'No Email'}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded ${
                          c.whatsappConsent
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {c.whatsappConsent ? 'WA OK' : 'No WA'}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          {!loadingAudience && audiencePreview && (audiencePreview.estimatedMessages || 0) === 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>
                <strong>0 eligible consented recipients</strong> match this channel/category right now. Enable Email or WhatsApp consent for active customers in Customer Management first.
              </span>
              <a
                href="/admin/secure-panel-19x08/dashboard/customer-notifications/customers"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-900 text-white font-semibold shrink-0 hover:bg-amber-800"
              >
                Manage Customer Consent →
              </a>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--line)]">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--line)] font-semibold hover:border-[var(--gold)]"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenPreview('email')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--line)] font-semibold hover:border-[var(--gold)]"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Preview Email</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenPreview('whatsapp')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--line)] font-semibold hover:border-[var(--gold)]"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Preview WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => setTestModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--line)] font-semibold hover:border-[var(--gold)]"
              >
                <TestTube2 className="w-3.5 h-3.5" />
                <span>Send Test Message</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openPreSendChecklist('SCHEDULE')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#78172F] text-[#78172F] font-semibold hover:bg-[#FDF2F5]"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Schedule Campaign</span>
              </button>
              <button
                type="button"
                onClick={() => openPreSendChecklist('SEND_NOW')}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Now</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live Audience & Consent Verification Panel */}
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4 text-xs h-fit">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
            <span className="font-serif text-lg font-bold text-[var(--text-heading)] flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--gold-text)]" />
              Audience Eligibility
            </span>
            {loadingAudience && <Loader2 className="w-4 h-4 animate-spin text-[var(--gold-text)]" />}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-[var(--surface-raised)]/50 border border-[var(--line)]">
              <span className="text-[var(--text-muted)] block">Audience Pool</span>
              <strong className="text-lg text-[var(--text-heading)]">
                {audiencePreview?.totalSelectedCustomers ?? 0}
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--surface-raised)]/50 border border-[var(--line)]">
              <span className="text-[var(--text-muted)] block">Eligible Messages</span>
              <strong className="text-lg text-emerald-700">
                {audiencePreview?.estimatedMessages ?? 0}
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--surface-raised)]/50 border border-[var(--line)]">
              <span className="text-[var(--text-muted)] block">Eligible Emails</span>
              <strong className="text-base text-[var(--text-heading)]">
                {audiencePreview?.eligibleEmailCount ?? 0}
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--surface-raised)]/50 border border-[var(--line)]">
              <span className="text-[var(--text-muted)] block">Eligible WhatsApp</span>
              <strong className="text-base text-[var(--text-heading)]">
                {audiencePreview?.eligibleWhatsappCount ?? 0}
              </strong>
            </div>
          </div>

          {(audiencePreview?.excluded || []).length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                {audiencePreview.excluded.length} Excluded Recipients (Opt-Out / No Consent)
              </p>
              <div className="max-h-36 overflow-y-auto space-y-1 text-[11px]">
                {audiencePreview.excluded.slice(0, 8).map((ex, idx) => (
                  <p key={`${ex.customerId}-${idx}`}>
                    • {ex.customerName} ({ex.channel}): {ex.reason}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Preview Modal */}
      {previewModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                {previewModal.mode === 'email' ? 'Email Template Preview' : 'WhatsApp Cloud Preview'}
              </h3>
              <button type="button" onClick={() => setPreviewModal(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {previewModal.mode === 'email' ? (
              <iframe
                title="Email Preview"
                srcDoc={previewModal.emailHtml}
                className="w-full h-[520px] rounded-xl border border-[var(--line)] bg-white"
              />
            ) : (
              <div className="max-w-sm mx-auto rounded-2xl border border-emerald-200 bg-[#ECE5DD] p-4 space-y-2 text-xs">
                <div className="bg-white rounded-xl p-3 shadow-xs space-y-2">
                  {previewModal.whatsappPreview?.headerImage && (
                    <img
                      src={previewModal.whatsappPreview.headerImage}
                      alt="WhatsApp Header"
                      className="w-full h-40 object-cover rounded-lg"
                    />
                  )}
                  <p className="whitespace-pre-line text-[#111B21]">
                    {previewModal.whatsappPreview?.body}
                  </p>
                  <div className="pt-2 border-t border-stone-200 text-center font-semibold text-[#027EB5]">
                    {previewModal.whatsappPreview?.buttonText}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Send Test Message Modal */}
      {testModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                Send Test Message
              </h3>
              <button type="button" onClick={() => setTestModalOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSendTest} className="space-y-3 text-xs">
              {(form.channel === 'EMAIL' || form.channel === 'BOTH') && (
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Test Recipient Email
                  </label>
                  <input
                    type="email"
                    required
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    placeholder="admin@muskancollection.com"
                    className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                </div>
              )}
              {(form.channel === 'WHATSAPP' || form.channel === 'BOTH') && (
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Test WhatsApp Number
                  </label>
                  <input
                    type="text"
                    required
                    value={testWhatsapp}
                    onChange={(e) => setTestWhatsapp(e.target.value)}
                    placeholder="9829356967"
                    className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTestModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--line)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingTest}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6B45C] text-white font-semibold"
                >
                  {sendingTest && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Send Test</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mandatory Pre-Send Checklist & Summary Modal */}
      {checklistModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[var(--gold-text)]" />
                <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                  Pre-Send Checklist &amp; Campaign Summary
                </h3>
              </div>
              <button type="button" onClick={() => setChecklistModal(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[var(--surface-raised)]/50 border border-[var(--line)] grid grid-cols-2 gap-2">
              <p>Campaign Name: <strong>{form.campaignName}</strong></p>
              <p>Type: <strong>{form.notificationType}</strong></p>
              <p>Channel(s): <strong>{form.channel}</strong></p>
              <p>Audience Pool: <strong>{audiencePreview?.totalSelectedCustomers ?? 0}</strong></p>
              <p>Eligible Recipients: <strong className="text-emerald-700">{audiencePreview?.estimatedMessages ?? 0}</strong></p>
              <p>Excluded: <strong className="text-rose-700">{audiencePreview?.excluded?.length ?? 0}</strong></p>
              <p className="col-span-2">
                Schedule:{' '}
                <strong>
                  {checklistModal.action === 'SCHEDULE' ? form.scheduledAt : 'Immediate Send'}
                </strong>
              </p>
            </div>

            <div className="space-y-2">
              {[
                { key: 'titleDone', label: 'Campaign title completed' },
                { key: 'messageDone', label: 'Message completed' },
                { key: 'channelSelected', label: 'Notification channel selected' },
                { key: 'audienceSelected', label: 'Customer audience selected' },
                { key: 'consentVerified', label: 'Customer consent verified' },
                { key: 'previewChecked', label: 'Email / WhatsApp preview checked' },
                { key: 'linkVerified', label: 'Product or promotional link verified' },
                { key: 'finalConfirmed', label: 'Final sending confirmation ready' },
              ].map((item) => (
                <label key={item.key} className="flex items-center gap-2.5 cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={checks[item.key]}
                    onChange={(e) =>
                      setChecks((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                  />
                  <span className="font-medium text-[var(--text-heading)]">{item.label}</span>
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setChecklistModal(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)]"
              >
                Back
              </button>
              <button
                type="button"
                disabled={!allChecklistTicked}
                onClick={() => setFinalDialogOpen(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white font-semibold disabled:opacity-45"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Proceed to Confirmation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Final Confirmation Dialog */}
      {finalDialogOpen && (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 space-y-4 shadow-2xl">
            <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
              Confirm Campaign Dispatch
            </h3>
            <p className="text-sm text-[var(--text-secondary)]">
              Are you sure you want to send this notification campaign to the selected eligible customers?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFinalDialogOpen(false)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmFinalSend}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Yes, Confirm &amp; Send</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </CustomerNotificationsShell>
  );
}
