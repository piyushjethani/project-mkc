'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
} from 'lucide-react';
import AnimatedAuthLayout from '@/components/auth/AnimatedAuthLayout';
import PasswordStrengthMeter from '@/components/auth/PasswordStrengthMeter';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';

function normalizeAuthErrorMessage(rawMessage = '') {
  const msg = String(rawMessage || '').replace(/\+/g, ' ').trim();
  const lower = msg.toLowerCase();
  if (lower.includes('expired') || lower.includes('otp_expired')) {
    return 'This password reset link has expired. Please request a new reset link.';
  }
  if (lower.includes('invalid') || lower.includes('already') || lower.includes('access_denied')) {
    return 'This password reset link is invalid or has already been used. Please request a new one.';
  }
  return msg || 'Unable to verify your password reset link. Please request a new one.';
}

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const logout = useAuthStore((s) => s.logout);

  // 'verifying' | 'ready' | 'invalid' | 'success'
  const [stage, setStage] = useState('verifying');
  const [linkError, setLinkError] = useState('');
  const [formError, setFormError] = useState('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    let subscription = null;
    let settleTimer = null;

    const markReady = () => {
      if (!active) return;
      try {
        sessionStorage.setItem('mc_password_recovery', '1');
      } catch {}
      setLinkError('');
      setStage('ready');
    };

    const markInvalid = (msg) => {
      if (!active) return;
      setLinkError(normalizeAuthErrorMessage(msg));
      setStage('invalid');
    };

    async function establishRecoverySession() {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        markInvalid('Authentication service is not configured. Check your Supabase environment keys.');
        return;
      }

      // 1. Check URL query / hash for explicit Supabase error params first
      const queryError =
        searchParams.get('error_description') || searchParams.get('error');
      let hashParams = new URLSearchParams();
      if (typeof window !== 'undefined' && window.location.hash) {
        hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      }
      const hashError = hashParams.get('error_description') || hashParams.get('error');

      if (queryError || hashError) {
        markInvalid(queryError || hashError);
        return;
      }

      // 2. Listen to Supabase auth events (handles PASSWORD_RECOVERY cleanly)
      const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        if (event === 'PASSWORD_RECOVERY') {
          markReady();
        } else if (event === 'SIGNED_IN' && session?.access_token) {
          // Verify this session came via recovery link or active recovery flow
          const hasRecoveryFlag =
            hashParams.get('type') === 'recovery' ||
            searchParams.get('type') === 'recovery' ||
            Boolean(searchParams.get('code')) ||
            Boolean(searchParams.get('token_hash')) ||
            (typeof sessionStorage !== 'undefined' &&
              sessionStorage.getItem('mc_password_recovery') === '1');
          if (hasRecoveryFlag) {
            markReady();
          }
        }
      });
      subscription = listener?.subscription || null;

      try {
        // 3. Token-hash OTP flow (/reset-password?token_hash=...&type=recovery)
        const tokenHash = searchParams.get('token_hash') || searchParams.get('token');
        const type = searchParams.get('type');
        if (tokenHash && type === 'recovery') {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });
          if (error || !data?.session) {
            markInvalid(error?.message || 'Reset link is invalid or expired.');
            return;
          }
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', '/reset-password');
          }
          markReady();
          return;
        }

        // 4. Implicit hash tokens (#access_token=...&refresh_token=...&type=recovery)
        const hashAccessToken = hashParams.get('access_token');
        const hashRefreshToken = hashParams.get('refresh_token');
        if (hashAccessToken && hashRefreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: hashAccessToken,
            refresh_token: hashRefreshToken,
          });
          if (error || !data?.session) {
            markInvalid(error?.message || 'Reset link is invalid or expired.');
            return;
          }
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', '/reset-password');
          }
          markReady();
          return;
        }

        // 5. Check if detectSessionInUrl or /auth/confirm already established a valid session
        const { data: existingData } = await supabase.auth.getSession();
        if (existingData?.session?.access_token) {
          if (typeof window !== 'undefined' && window.location.search) {
            window.history.replaceState({}, '', '/reset-password');
          }
          markReady();
          return;
        }

        // 6. PKCE ?code=... exchange if detectSessionInUrl didn't exchange it yet
        const code = searchParams.get('code');
        if (code) {
          const { data: exchangeData, error: exchangeErr } =
            await supabase.auth.exchangeCodeForSession(code);
          if (exchangeErr || !exchangeData?.session) {
            // Re-check session once in case detectSessionInUrl won the race cleanly
            const { data: retrySession } = await supabase.auth.getSession();
            if (retrySession?.session?.access_token) {
              markReady();
              return;
            }
            markInvalid(exchangeErr?.message || 'Reset link is invalid or expired.');
            return;
          }
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', '/reset-password');
          }
          markReady();
          return;
        }

        // 7. Short settle grace period in case PASSWORD_RECOVERY event fires asynchronously
        settleTimer = setTimeout(async () => {
          if (!active) return;
          const { data: finalCheck } = await supabase.auth.getSession();
          if (finalCheck?.session?.access_token) {
            markReady();
          } else {
            markInvalid(
              'No active recovery session found. Your reset link may have expired or already been used.'
            );
          }
        }, 900);
      } catch (err) {
        markInvalid(err?.message || 'Unable to verify password reset link.');
      }
    }

    establishRecoverySession();

    return () => {
      active = false;
      if (settleTimer) clearTimeout(settleTimer);
      subscription?.unsubscribe();
    };
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setFormError('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setFormError('Authentication service is unavailable.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: sessionRes } = await supabase.auth.getSession();
      if (!sessionRes?.session?.access_token) {
        setStage('invalid');
        setLinkError('Your recovery session expired. Please request a new password reset link.');
        return;
      }

      const { error: updateErr } = await supabase.auth.updateUser({
        password,
      });

      if (updateErr) {
        const msg = updateErr.message || 'Could not update password. Please try again.';
        if (
          msg.toLowerCase().includes('session') ||
          msg.toLowerCase().includes('expired') ||
          msg.toLowerCase().includes('jwt')
        ) {
          setStage('invalid');
          setLinkError('Your reset link expired before updating. Please request a new one.');
        } else {
          setFormError(msg);
          toast.error(msg);
        }
        return;
      }

      try {
        sessionStorage.removeItem('mc_password_recovery');
      } catch {}

      setStage('success');
      toast.success('Password updated successfully! Redirecting to login...');

      // Clear temporary recovery session & cookies quickly, then always navigate to /login
      await Promise.race([
        logout().catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);

      if (typeof window !== 'undefined') {
        window.location.replace('/login');
      } else {
        router.replace('/login');
      }
    } catch (err) {
      const msg = err?.message || 'Unable to update password. Please try again.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatedAuthLayout
      eyebrow="Reset Credentials"
      title={
        stage === 'success'
          ? 'Password Updated'
          : stage === 'invalid'
          ? 'Link Expired or Invalid'
          : 'Set New Password'
      }
      subtitle={
        stage === 'success'
          ? 'Your account security credentials have been updated cleanly.'
          : stage === 'invalid'
          ? 'We could not establish a valid recovery session from this link.'
          : 'Choose a strong new password for your Muskan Collection account.'
      }
      footer={
        <div className="flex items-center justify-between">
          <Link href="/login" className="font-semibold text-[var(--accent-soft)] hover:underline">
            Return to Sign In
          </Link>
          <Link
            href="/forgot-password"
            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline underline-offset-4"
          >
            Request New Reset Link
          </Link>
        </div>
      }
    >
      <AnimatePresence mode="wait">
        {stage === 'verifying' && (
          <motion.div
            key="verifying"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="py-12 text-center space-y-3"
          >
            <Loader2 className="w-8 h-8 animate-spin text-[var(--gold)] mx-auto" />
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Verifying your recovery link...
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Establishing a secure password reset session.
            </p>
          </motion.div>
        )}

        {stage === 'invalid' && (
          <motion.div
            key="invalid"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="p-6 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[var(--danger-text)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="font-serif text-xl text-[var(--text-heading)]">
                  Unable to Reset Password
                </h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{linkError}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/forgot-password"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Request New Reset Link</span>
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--gold)] transition-colors"
              >
                <span>Back to Login</span>
              </Link>
            </div>
          </motion.div>
        )}

        {stage === 'success' && (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="p-6 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 text-center space-y-4"
          >
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-500 mx-auto grid place-items-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-serif text-2xl text-[var(--text-heading)]">Password Updated</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Your password has been changed cleanly. Redirecting to Login...
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
            >
              <span>Go to Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        )}

        {stage === 'ready' && (
          <motion.form
            key="form"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--danger-bg)] border border-[var(--danger-border)] text-xs font-medium text-[var(--danger-text)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="reset-pw"
                className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
              >
                New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reset-pw"
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-11 py-3 rounded-xl text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <PasswordStrengthMeter password={password} />
            </div>

            <div>
              <label
                htmlFor="reset-confirm"
                className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
              >
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reset-confirm"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-11 py-3 rounded-xl text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={
                    showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {confirmPassword && (
                <p
                  className={`text-xs mt-1 ${
                    password === confirmPassword
                      ? 'text-emerald-500'
                      : 'text-[var(--danger-text)]'
                  }`}
                >
                  {password === confirmPassword ? '✓ Passwords match' : 'Passwords do not match'}
                </p>
              )}
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Updating Password...</span>
                </>
              ) : (
                <>
                  <span>Update Password</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </motion.button>
          </motion.form>
        )}
      </AnimatePresence>
    </AnimatedAuthLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--gold)]" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
