'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2, MailX, ShieldCheck } from 'lucide-react';
import { confirmMarketingUnsubscribe, getUnsubscribeDetails } from '@/services/marketing.service';
import { toast } from 'sonner';

export default function UnsubscribePage() {
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const t = new URLSearchParams(window.location.search).get('token') || '';
    setToken(t);
    if (!t) {
      setError('Invalid or missing unsubscribe token.');
      setLoading(false);
      return;
    }

    getUnsubscribeDetails(t)
      .then((res) => {
        setInfo(res);
        if (res?.unsubscribed) setDone(true);
      })
      .catch((err) => {
        setError(err?.message || 'Unable to verify unsubscribe link.');
      })
      .finally(() => setLoading(false));
  }, []);

  const handleUnsubscribe = async () => {
    setSubmitting(true);
    try {
      await confirmMarketingUnsubscribe(token);
      setDone(true);
      toast.success('Unsubscribed from promotional emails.');
    } catch (err) {
      toast.error(err?.message || 'Could not process unsubscribe request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[65vh] bg-[var(--bg)] flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center space-y-5 shadow-xs">
        {loading ? (
          <div className="py-8">
            <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#78172F]" />
            <p className="text-xs text-[var(--text-muted)] mt-2">Checking subscription status...</p>
          </div>
        ) : error ? (
          <>
            <MailX className="w-10 h-10 mx-auto text-rose-600" />
            <h1 className="font-serif text-2xl font-bold text-[var(--text-heading)]">
              Link Invalid or Expired
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">{error}</p>
            <Link
              href="/account?tab=settings"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[#78172F] text-white text-xs font-semibold uppercase tracking-wider"
            >
              Manage Preferences in Account
            </Link>
          </>
        ) : done ? (
          <>
            <CheckCircle2 className="w-11 h-11 mx-auto text-emerald-600" />
            <h1 className="font-serif text-2xl font-bold text-[var(--text-heading)]">
              You Are Unsubscribed
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Promotional emails to <strong>{info?.email}</strong> have been disabled. You will still receive essential order confirmations, GST invoices, and shipment tracking emails.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/account?tab=settings"
                className="px-5 py-2.5 rounded-full border border-[var(--line)] text-xs font-semibold text-[var(--text-primary)]"
              >
                Manage All Preferences
              </Link>
              <Link
                href="/"
                className="px-5 py-2.5 rounded-full bg-[#78172F] text-white text-xs font-semibold"
              >
                Return to Boutique
              </Link>
            </div>
          </>
        ) : (
          <>
            <ShieldCheck className="w-10 h-10 mx-auto text-[#C6A04A]" />
            <h1 className="font-serif text-2xl font-bold text-[var(--text-heading)]">
              Unsubscribe from Promotional Emails
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Hello <strong>{info?.name || 'Patron'}</strong>, confirm below to stop receiving promotional product arrivals, offers, and sale emails at <strong>{info?.email}</strong>. Order confirmations and shipping updates are not affected.
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={handleUnsubscribe}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#78172F] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#941C3C] disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Confirm Unsubscribe</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
