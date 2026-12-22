'use client';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import AnimatedAuthLayout from '@/components/auth/AnimatedAuthLayout';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';

function AuthConfirmContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;

    async function confirmToken() {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        if (active) setErrorMsg('Supabase authentication is not configured.');
        return;
      }

      const tokenHash = searchParams.get('token_hash') || searchParams.get('token');
      const type = searchParams.get('type') || 'recovery';
      const code = searchParams.get('code');
      const nextParam = searchParams.get('next');
      const safeNext =
        nextParam && nextParam.startsWith('/')
          ? nextParam
          : type === 'recovery'
          ? '/reset-password'
          : '/';

      try {
        if (tokenHash) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type,
          });
          if (error) {
            if (active) setErrorMsg(error.message || 'Verification link is invalid or expired.');
            return;
          }
          if (type === 'recovery') {
            try {
              sessionStorage.setItem('mc_password_recovery', '1');
            } catch {}
          }
          router.replace(safeNext);
          return;
        }

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            const { data: existing } = await supabase.auth.getSession();
            if (!existing?.session) {
              if (active) setErrorMsg(error.message || 'Verification code is invalid or expired.');
              return;
            }
          }
          if (type === 'recovery' || safeNext === '/reset-password') {
            try {
              sessionStorage.setItem('mc_password_recovery', '1');
            } catch {}
          }
          router.replace(safeNext);
          return;
        }

        if (active) {
          setErrorMsg('No confirmation token found. Please request a fresh link.');
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err?.message || 'Unable to verify confirmation link.');
        }
      }
    }

    confirmToken();
    return () => {
      active = false;
    };
  }, [searchParams, router]);

  return (
    <AnimatedAuthLayout
      eyebrow="Account Verification"
      title={errorMsg ? 'Verification Failed' : 'Verifying Link...'}
      subtitle={
        errorMsg
          ? 'The link may have expired or already been used.'
          : 'Confirming your secure authentication token...'
      }
    >
      {errorMsg ? (
        <div className="p-6 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] space-y-4">
          <div className="flex items-start gap-2.5 text-xs text-[var(--danger-text)]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/forgot-password"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold uppercase tracking-[0.14em]"
            >
              <span>Request New Link</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-primary)]"
            >
              <span>Back to Login</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="py-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--gold)] mx-auto" />
          <p className="text-xs text-[var(--text-secondary)]">Redirecting cleanly...</p>
        </div>
      )}
    </AnimatedAuthLayout>
  );
}

export default function AuthConfirmPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--gold)]" />
        </div>
      }
    >
      <AuthConfirmContent />
    </Suspense>
  );
}
