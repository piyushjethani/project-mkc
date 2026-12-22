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
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  User,
} from 'lucide-react';
import AnimatedAuthLayout from '@/components/auth/AnimatedAuthLayout';
import OtpCodeInput from '@/components/auth/OtpCodeInput';
import PasswordStrengthMeter from '@/components/auth/PasswordStrengthMeter';
import { getSafeCustomerRedirect } from '@/lib/authRedirect';
import { useAuthStore } from '@/store/authStore';
import { registerWithOtpApi } from '@/services/supabaseAuth.service';
import { toast } from 'sonner';

function RegisterPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect') || '/';

  const register = useAuthStore((s) => s.register);
  const completeOtpAuthSession = useAuthStore((s) => s.completeOtpAuthSession);

  // 'whatsapp' | 'email'
  const [regMode, setRegMode] = useState('whatsapp');
  const [otpStep, setOtpStep] = useState('input'); // 'input' | 'verify'
  const [otpCode, setOtpCode] = useState('');
  const [otpBanner, setOtpBanner] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [verificationSent, setVerificationSent] = useState(false);
  const [emailMarketingConsent, setEmailMarketingConsent] = useState(false);
  const [whatsappMarketingConsent, setWhatsappMarketingConsent] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name (minimum 2 characters).');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setErrorMsg('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await register({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: cleanPhone,
        password,
        confirmPassword,
        emailMarketingConsent,
        whatsappMarketingConsent,
      });

      if (data?.requiresEmailVerification) {
        setVerificationSent(true);
        toast.success('Account created! Please verify your email inbox.');
      } else {
        toast.success('Welcome to Muskan Collection!');
        router.replace(getSafeCustomerRedirect(redirectParam, '/'));
      }
    } catch (err) {
      const msg = err?.message || 'Unable to create account. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendRegisterOtp = async (e) => {
    if (e) e.preventDefault();
    if (submitting) return;
    setErrorMsg('');
    setOtpBanner('');

    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name (minimum 2 characters).');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid optional email address or leave it blank.');
      return;
    }
    if (password && (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password))) {
      setErrorMsg('Optional password must be 8+ characters with letters and numbers.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerWithOtpApi({
        channel: 'WHATSAPP',
        fullName: fullName.trim(),
        phone: cleanPhone,
        email: email.trim().toLowerCase() || undefined,
      });

      const data = res?.data || {};
      setOtpStep('verify');
      setOtpCode('');
      setResendCooldown(Number(data.resendAfterSeconds || 45));
      setOtpBanner(
        res?.message || `OTP sent successfully to your WhatsApp (+91 ${cleanPhone}).`
      );
      toast.success(res?.message || 'WhatsApp OTP sent.');
    } catch (err) {
      const msg = err?.message || 'Unable to send WhatsApp OTP.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyRegisterOtp = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const cleanOtp = otpCode.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setErrorMsg('Please enter the 6-digit WhatsApp OTP.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerWithOtpApi({
        channel: 'WHATSAPP',
        fullName: fullName.trim(),
        phone: phone.replace(/\D/g, '').slice(-10),
        email: email.trim().toLowerCase() || undefined,
        password: password || undefined,
        otp: cleanOtp,
        emailMarketingConsent: Boolean(email.trim() && emailMarketingConsent),
        whatsappMarketingConsent,
      });

      await completeOtpAuthSession(res?.data);
      toast.success('Welcome to Muskan Collection!');
      router.replace(getSafeCustomerRedirect(redirectParam, '/'));
    } catch (err) {
      const msg = err?.message || 'Invalid or expired OTP. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatedAuthLayout
      eyebrow="Create Account"
      title={verificationSent ? 'Verify Your Email' : 'Join the Atelier'}
      subtitle={
        verificationSent
          ? 'One final step before you begin curating your boutique wardrobe.'
          : 'Register with WhatsApp OTP in seconds or create a classic email & password account.'
      }
      footer={
        <span>
          Already have an account?{' '}
          <Link
            href={
              redirectParam && redirectParam !== '/'
                ? `/login?redirect=${encodeURIComponent(getSafeCustomerRedirect(redirectParam, '/'))}`
                : '/login'
            }
            className="font-semibold text-[var(--accent-soft)] hover:underline"
          >
            Sign In
          </Link>
        </span>
      }
    >
      <AnimatePresence mode="wait">
        {verificationSent ? (
          <motion.div
            key="verify-card"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="p-6 rounded-2xl border border-[var(--gold)]/50 bg-[var(--surface-raised)] text-center space-y-4"
          >
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-500 mx-auto grid place-items-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-serif text-2xl text-[var(--text-heading)]">Check Your Inbox</h2>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                We sent a confirmation link to <strong className="text-[var(--text-primary)]">{email}</strong>.
                Confirm your email address, then log in to continue.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors"
            >
              <span>Proceed to Login</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        ) : (
          <div className="space-y-4">
            {/* Registration Mode Switch */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F5F3EE] dark:bg-[var(--surface-raised)] border border-[var(--border)]">
              <button
                type="button"
                onClick={() => {
                  setRegMode('whatsapp');
                  setOtpStep('input');
                  setErrorMsg('');
                }}
                className={`py-2.5 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-all ${
                  regMode === 'whatsapp'
                    ? 'bg-[#FFFFFF] dark:bg-[#1C1A17] text-[#0F172A] dark:text-[#F5F1EA] font-semibold shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>WhatsApp OTP</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegMode('email');
                  setErrorMsg('');
                }}
                className={`py-2.5 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-all ${
                  regMode === 'email'
                    ? 'bg-[#FFFFFF] dark:bg-[#1C1A17] text-[#0F172A] dark:text-[#F5F1EA] font-semibold shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium'
                }`}
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span>Email &amp; Password</span>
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

            {regMode === 'whatsapp' ? (
              otpStep === 'input' ? (
                <form onSubmit={handleSendRegisterOtp} className="space-y-4">
                  <div>
                    <label
                      htmlFor="wa-reg-name"
                      className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="wa-reg-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Priya Sharma"
                        className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-3 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="wa-reg-phone"
                      className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                    >
                      WhatsApp Mobile Number
                    </label>
                    <div className="mc-input-group">
                      <span className="mc-input-group-prefix">
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        <span>+91</span>
                      </span>
                      <input
                        id="wa-reg-phone"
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

                  <div>
                    <label
                      htmlFor="wa-reg-email"
                      className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                    >
                      Email Address (Optional)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="wa-reg-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="priya@example.com"
                        className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-3 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="wa-reg-password"
                      className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                    >
                      Password (Optional — for future email login)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="wa-reg-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="8+ chars (optional)"
                        className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-11 py-3 rounded-xl text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {password && <PasswordStrengthMeter password={password} />}
                  </div>

                  {/* Explicit Marketing Consent */}
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5 space-y-2.5 text-xs">
                    <p className="font-semibold text-[var(--text-primary)] uppercase tracking-wider text-[11px]">
                      Notification Preferences (Optional)
                    </p>
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={whatsappMarketingConsent}
                        onChange={(e) => setWhatsappMarketingConsent(e.target.checked)}
                        className="mt-0.5 rounded border-[var(--border)]"
                      />
                      <span className="text-[var(--text-secondary)] leading-relaxed">
                        Send me WhatsApp updates for <strong>New Products</strong>, <strong>New Offers</strong> &amp; <strong>Sale Announcements</strong>.
                      </span>
                    </label>
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={emailMarketingConsent}
                        onChange={(e) => setEmailMarketingConsent(e.target.checked)}
                        className="mt-0.5 rounded border-[var(--border)]"
                      />
                      <span className="text-[var(--text-secondary)] leading-relaxed">
                        Send me Email updates for <strong>New Products</strong>, <strong>New Offers</strong> &amp; <strong>Sale Announcements</strong> (requires email above).
                      </span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending WhatsApp OTP...</span>
                      </>
                    ) : (
                      <>
                        <span>Continue with WhatsApp OTP</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyRegisterOtp} className="space-y-4">
                  {otpBanner && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{otpBanner}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)]">
                      Enter 6-Digit WhatsApp OTP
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
                        <span>Creating Account...</span>
                      </>
                    ) : (
                      <>
                        <span>Verify &amp; Create Account</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpStep('input');
                        setOtpCode('');
                        setOtpBanner('');
                        setErrorMsg('');
                      }}
                      className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4"
                    >
                      Change mobile number
                    </button>

                    <button
                      type="button"
                      disabled={resendCooldown > 0 || submitting}
                      onClick={() => handleSendRegisterOtp()}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--accent-soft)] disabled:opacity-50"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>
                        {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                      </span>
                    </button>
                  </div>
                </form>
              )
            ) : (
              <form onSubmit={handleEmailSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="reg-name"
                    className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Priya Sharma"
                      className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-3 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="priya@example.com"
                      className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-3 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-phone"
                    className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                  >
                    Mobile Number
                  </label>
                  <div className="mc-input-group">
                    <span className="mc-input-group-prefix">
                      <Phone className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      <span>+91</span>
                    </span>
                    <input
                      id="reg-phone"
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={10}
                      autoComplete="tel-national"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="9876543210"
                      className="mc-grouped-input px-3.5 py-3 text-sm placeholder:text-[#475569]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-11 py-3 rounded-xl text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <PasswordStrengthMeter password={password} />
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm"
                    className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat your password"
                      className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-3 rounded-xl text-sm"
                    />
                  </div>
                  {confirmPassword && (
                    <p
                      className={`text-xs mt-1 ${
                        password === confirmPassword ? 'text-emerald-500' : 'text-[var(--danger-text)]'
                      }`}
                    >
                      {password === confirmPassword ? '✓ Passwords match' : 'Passwords do not match'}
                    </p>
                  )}
                </div>

                {/* Explicit Marketing Consent */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5 space-y-2.5 text-xs">
                  <p className="font-semibold text-[var(--text-primary)] uppercase tracking-wider text-[11px]">
                    Notification Preferences (Optional)
                  </p>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emailMarketingConsent}
                      onChange={(e) => setEmailMarketingConsent(e.target.checked)}
                      className="mt-0.5 rounded border-[var(--border)]"
                    />
                    <span className="text-[var(--text-secondary)] leading-relaxed">
                      Receive Email updates for <strong>New Products</strong>, <strong>New Offers</strong> &amp; <strong>Sale Announcements</strong>.
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={whatsappMarketingConsent}
                      onChange={(e) => setWhatsappMarketingConsent(e.target.checked)}
                      className="mt-0.5 rounded border-[var(--border)]"
                    />
                    <span className="text-[var(--text-secondary)] leading-relaxed">
                      Receive WhatsApp updates for <strong>New Products</strong>, <strong>New Offers</strong> &amp; <strong>Sale Announcements</strong>.
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Creating Account...</span>
                    </>
                  ) : (
                    <>
                      <span>Create Account</span>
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

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--gold)]" />
        </div>
      }
    >
      <RegisterPageContent />
    </Suspense>
  );
}
