'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  MessageCircle,
  Phone,
  RefreshCw,
} from 'lucide-react';
import AnimatedAuthLayout from '@/components/auth/AnimatedAuthLayout';
import OtpCodeInput from '@/components/auth/OtpCodeInput';
import PasswordStrengthMeter from '@/components/auth/PasswordStrengthMeter';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import {
  forgotPasswordRequest,
  forgotPasswordSendOtpApi,
  forgotPasswordVerifyOtpApi,
  resetPasswordWithOtpApi,
} from '@/services/supabaseAuth.service';
import { toast } from 'sonner';

export default function ForgotPasswordPage() {
  const router = useRouter();
  // 'whatsapp' | 'email'
  const [recoveryMethod, setRecoveryMethod] = useState('whatsapp');

  // Email link state
  const [email, setEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);

  // OTP recovery state: 'request' | 'verify' | 'reset' | 'done'
  const [otpStage, setOtpStage] = useState('request');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [otpSentNotice, setOtpSentNotice] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // New password fields
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/reset-password`;

      if (supabase) {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo,
        });

        if (error) {
          const isRateLimit =
            error.status === 429 ||
            error.code === 'over_email_send_rate_limit' ||
            String(error.message || '').toLowerCase().includes('rate limit');

          if (isRateLimit) {
            const limitMsg =
              'Too many password reset emails sent recently. Please wait a few minutes and try again.';
            setErrorMsg(limitMsg);
            toast.error(limitMsg);
            return;
          }
        }
      } else {
        await forgotPasswordRequest(cleanEmail);
      }

      setEmailSent(true);
      toast.success(
        'If an account exists for that email address, a password reset link has been sent.'
      );
    } catch (err) {
      const msg = err?.message || 'Unable to process request right now. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResetOtp = async (e) => {
    if (e) e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await forgotPasswordSendOtpApi({
        channel: 'WHATSAPP',
        phone: cleanPhone,
      });

      setOtpStage('verify');
      setOtpCode('');
      setResendCooldown(Number(res?.data?.resendAfterSeconds || 45));
      const msg =
        res?.message || 'Password reset OTP has been sent to your registered WhatsApp number.';
      setOtpSentNotice(msg);
      toast.success(msg);
    } catch (err) {
      const msg = err?.message || 'Unable to send reset OTP right now. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyResetOtp = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const cleanOtp = otpCode.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setErrorMsg('Please enter the 6-digit verification code.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await forgotPasswordVerifyOtpApi({
        channel: 'WHATSAPP',
        phone: phone.replace(/\D/g, '').slice(-10),
        otp: cleanOtp,
      });

      const token = res?.data?.resetToken;
      if (!token) {
        setErrorMsg('Unable to verify reset authorization. Please try again.');
        return;
      }

      setResetToken(token);
      setOtpStage('reset');
      toast.success('OTP verified. Enter your new password.');
    } catch (err) {
      const msg = err?.message || 'Invalid or expired OTP. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    if (
      newPassword.length < 8 ||
      !/[A-Za-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      setErrorMsg('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await resetPasswordWithOtpApi({
        resetToken,
        password: newPassword,
        confirmPassword,
      });

      setOtpStage('done');
      toast.success(
        res?.message ||
          'Your password has been reset successfully. Please log in with your new password.'
      );
      setTimeout(() => {
        router.replace('/login');
      }, 1500);
    } catch (err) {
      const msg = err?.message || 'Unable to reset password. Please request a new OTP.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatedAuthLayout
      eyebrow="Password Recovery"
      title={
        emailSent
          ? 'Reset Link Dispatched'
          : otpStage === 'done'
          ? 'Password Reset Complete'
          : 'Forgot Password'
      }
      subtitle={
        emailSent
          ? 'Follow the secure link in your inbox to choose a new password.'
          : 'Recover your account using WhatsApp OTP or your registered email address.'
      }
      footer={
        <div className="flex items-center justify-between">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] hover:text-[var(--gold-text)] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sign In</span>
          </Link>
          <Link href="/register" className="text-xs text-[var(--accent-soft)] hover:underline">
            Create Account
          </Link>
        </div>
      }
    >
      <AnimatePresence mode="wait">
        {emailSent ? (
          <motion.div
            key="forgot-sent"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="p-6 rounded-2xl border border-[var(--gold)]/45 bg-[var(--surface-raised)] text-center space-y-4"
          >
            <div className="w-14 h-14 rounded-full bg-[var(--gold)]/15 text-[var(--gold-text)] mx-auto grid place-items-center">
              <MailCheck className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-serif text-2xl text-[var(--text-heading)]">Check Your Inbox</h2>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                If an account exists for{' '}
                <strong className="text-[var(--text-primary)]">{email}</strong>, a password reset
                link has been sent.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setEmailSent(false)}
                className="px-4 py-2.5 rounded-xl border border-[var(--border)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--gold)] transition-colors"
              >
                Try another email
              </button>
              <Link
                href="/login"
                className="px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
              >
                Return to Login
              </Link>
            </div>
          </motion.div>
        ) : otpStage === 'done' ? (
          <motion.div
            key="otp-reset-done"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="p-6 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 text-center space-y-4"
          >
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-600 mx-auto grid place-items-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-serif text-2xl text-[var(--text-heading)]">Password Updated</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Your password has been reset successfully. Please log in with your new password.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.14em]"
            >
              <span>Go to Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        ) : (
          <div className="space-y-4">
            {/* Two Recovery Options */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)]">
              <button
                type="button"
                onClick={() => {
                  setRecoveryMethod('whatsapp');
                  setErrorMsg('');
                }}
                className={`py-2.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                  recoveryMethod === 'whatsapp'
                    ? 'bg-[#FFFFFF] text-[#0F172A] shadow-sm border border-[#000000]/15'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>WhatsApp OTP</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecoveryMethod('email');
                  setErrorMsg('');
                }}
                className={`py-2.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                  recoveryMethod === 'email'
                    ? 'bg-[#FFFFFF] text-[#0F172A] shadow-sm border border-[#000000]/15'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email Recovery</span>
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--danger-bg)] border border-[var(--danger-border)] text-xs font-medium text-[var(--danger-text)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {recoveryMethod === 'email' ? (
              <form onSubmit={handleEmailSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                  >
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="forgot-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-3 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending Reset Link...</span>
                    </>
                  ) : (
                    <>
                      <span>Send Reset Link</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            ) : otpStage === 'request' ? (
              <form onSubmit={handleSendResetOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="forgot-wa-phone"
                    className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                  >
                    Registered WhatsApp Mobile Number
                  </label>
                  <div className="mc-input-group">
                    <span className="mc-input-group-prefix">
                      <Phone className="w-3.5 h-3.5 text-emerald-600" />
                      <span>+91</span>
                    </span>
                    <input
                      id="forgot-wa-phone"
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="9876543210"
                      className="mc-grouped-input px-3.5 py-3 text-sm placeholder:text-[#475569]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending OTP...</span>
                    </>
                  ) : (
                    <>
                      <span>Send Password Reset OTP</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            ) : otpStage === 'verify' ? (
              <form onSubmit={handleVerifyResetOtp} className="space-y-4">
                {otpSentNotice && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{otpSentNotice}</span>
                  </div>
                )}

                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)]">
                    Enter 6-Digit Reset OTP
                  </label>
                  <OtpCodeInput value={otpCode} onChange={setOtpCode} disabled={submitting} />
                </div>

                <button
                  type="submit"
                  disabled={submitting || otpCode.length !== 6}
                  className="w-full py-3.5 px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying OTP...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify OTP</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStage('request');
                      setOtpCode('');
                      setErrorMsg('');
                    }}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4"
                  >
                    Change mobile number
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || submitting}
                    onClick={() => handleSendResetOtp()}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--accent-soft)] disabled:opacity-50"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="wa-new-pw"
                    className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="wa-new-pw"
                      type={showPw ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-11 py-3 rounded-xl text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)]"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <PasswordStrengthMeter password={newPassword} />
                </div>

                <div>
                  <label
                    htmlFor="wa-confirm-pw"
                    className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="wa-confirm-pw"
                      type={showPw ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-3 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Resetting Password...</span>
                    </>
                  ) : (
                    <>
                      <span>Reset Password</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        )}
      </AnimatePresence>
    </AnimatedAuthLayout>
  );
}
