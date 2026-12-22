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
  LogOut,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import AnimatedAuthLayout from '@/components/auth/AnimatedAuthLayout';
import OtpCodeInput from '@/components/auth/OtpCodeInput';
import { getSafeCustomerRedirect } from '@/lib/authRedirect';
import { useAuthStore } from '@/store/authStore';
import { useCustomerStore } from '@/store/customerStore';
import { logout as logoutLegacyAdmin } from '@/services/auth.service';
import { sendAuthOtp, verifyAuthOtp } from '@/services/supabaseAuth.service';
import { getPendingCartAction } from '@/lib/pendingCartAction';
import { toast } from 'sonner';

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect') || '';

  const login = useAuthStore((s) => s.login);
  const completeOtpAuthSession = useAuthStore((s) => s.completeOtpAuthSession);
  const authLogout = useAuthStore((s) => s.logout);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const authUser = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const initialized = useAuthStore((s) => s.initialized);
  const isCustomerAuthenticated = useCustomerStore((s) => s.isAuthenticated);
  const customer = useCustomerStore((s) => s.customer);
  const customerLogout = useCustomerStore((s) => s.logout);

  // 'email' | 'whatsapp'
  const [loginMethod, setLoginMethod] = useState('email');
  // Under Email tab: password vs Email OTP
  const [useEmailOtp, setUseEmailOtp] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP state (shared cleanly for WhatsApp OTP & Email OTP)
  const [phone, setPhone] = useState('');
  const [otpStep, setOtpStep] = useState('input'); // 'input' | 'verify'
  const [otpCode, setOtpCode] = useState('');
  const [maskedTarget, setMaskedTarget] = useState('');
  const [otpSentBanner, setOtpSentBanner] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingCartItem, setPendingCartItem] = useState(null);

  useEffect(() => {
    setPendingCartItem(getPendingCartAction());
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const showActiveSessionBanner =
    !redirecting &&
    !redirectParam &&
    initialized &&
    (isAuthenticated || isCustomerAuthenticated);

  const activeSessionName =
    customer?.name || authUser?.fullName || authUser?.email || 'Member';
  const activeContinueHref = role === 'admin' ? '/admin/secure-panel-19x08/dashboard' : '/account';

  const handleSignOutExisting = async () => {
    setSigningOut(true);
    try {
      await Promise.allSettled([authLogout(), customerLogout(), logoutLegacyAdmin()]);
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem('mc-supabase-auth');
          sessionStorage.removeItem('mc-supabase-auth');
        } catch {}
        document.cookie = 'mc_customer_session=; path=/; max-age=0; SameSite=Lax';
      }
      toast.success('Signed out. You can now sign in with any account.');
    } finally {
      setSigningOut(false);
    }
  };

  const handleEmailPasswordSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const resData = await login({
        email: email.trim().toLowerCase(),
        password,
      });

      const resolvedRole = resData?.role || resData?.user?.role || 'user';
      toast.success(`Welcome back, ${resData?.user?.fullName || 'Patron'}!`);
      setRedirecting(true);

      if (resolvedRole === 'admin') {
        const dest =
          redirectParam.startsWith('/admin') && !redirectParam.startsWith('//')
            ? redirectParam
            : '/admin';
        router.replace(dest);
      } else {
        router.replace(getSafeCustomerRedirect(redirectParam, '/'));
      }
    } catch (err) {
      const msg = err?.message || 'Invalid email or password.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const activeOtpChannel = loginMethod === 'whatsapp' ? 'WHATSAPP' : 'EMAIL';

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    if (submitting) return;
    setErrorMsg('');
    setOtpSentBanner('');

    if (activeOtpChannel === 'WHATSAPP') {
      const cleanPhone = phone.replace(/\D/g, '').slice(-10);
      if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
        setErrorMsg('Please enter a valid 10-digit Indian mobile number.');
        return;
      }
    } else if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await sendAuthOtp({
        channel: activeOtpChannel,
        purpose: 'LOGIN',
        phone: activeOtpChannel === 'WHATSAPP' ? phone.replace(/\D/g, '').slice(-10) : undefined,
        email: activeOtpChannel === 'EMAIL' ? email.trim().toLowerCase() : undefined,
      });

      const data = res?.data || {};
      setMaskedTarget(data.maskedIdentifier || '');
      setOtpStep('verify');
      setOtpCode('');
      setResendCooldown(Number(data.resendAfterSeconds || 45));
      setOtpSentBanner(
        activeOtpChannel === 'WHATSAPP'
          ? `OTP sent successfully to your WhatsApp (${data.maskedIdentifier || '+91'}).`
          : `Verification code sent to ${data.maskedIdentifier || email.trim()}.`
      );
      toast.success(res?.message || 'Verification code sent.');
    } catch (err) {
      const msg = err?.message || 'Unable to send OTP right now. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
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
      const res = await verifyAuthOtp({
        channel: activeOtpChannel,
        purpose: 'LOGIN',
        phone: activeOtpChannel === 'WHATSAPP' ? phone.replace(/\D/g, '').slice(-10) : undefined,
        email: activeOtpChannel === 'EMAIL' ? email.trim().toLowerCase() : undefined,
        otp: cleanOtp,
      });

      await completeOtpAuthSession(res?.data);
      toast.success(`Welcome back, ${res?.data?.user?.fullName || 'Patron'}!`);
      setRedirecting(true);
      router.replace(getSafeCustomerRedirect(redirectParam, '/'));
    } catch (err) {
      const msg = err?.message || 'Invalid or expired OTP. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const switchMethod = (method) => {
    setLoginMethod(method);
    setUseEmailOtp(false);
    setOtpStep('input');
    setOtpCode('');
    setOtpSentBanner('');
    setErrorMsg('');
  };

  return (
    <AnimatedAuthLayout
      eyebrow="Sign In"
      title="Welcome Back"
      subtitle="Sign in with your email or verify instantly via WhatsApp OTP."
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            New to Muskan Collection?{' '}
            <Link
              href={
                redirectParam
                  ? `/register?redirect=${encodeURIComponent(redirectParam)}`
                  : '/register'
              }
              className="font-semibold text-[var(--accent-soft)] hover:underline"
            >
              Create Account
            </Link>
          </span>
          <Link
            href="/forgot-password"
            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline underline-offset-4"
          >
            Recover Password
          </Link>
        </div>
      }
    >
      <AnimatePresence mode="wait">
        {showActiveSessionBanner && (
          <motion.div
            key="active-session-notice"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex flex-col gap-2.5 p-3.5 rounded-xl bg-[var(--surface-raised)] border border-[var(--gold)]/45 text-xs text-[var(--text-primary)]"
          >
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[var(--gold)] shrink-0" />
              <span>
                Currently signed in as <strong>{activeSessionName}</strong>.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={activeContinueHref}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white font-semibold uppercase tracking-[0.1em] hover:bg-[var(--accent-hover)] transition-colors"
              >
                <span>{role === 'admin' ? 'Go to Admin' : 'My Account'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={handleSignOutExisting}
                disabled={signingOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--gold)] transition-colors disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
              </button>
            </div>
          </motion.div>
        )}

        {pendingCartItem && (
          <motion.div
            key="pending-cart-notice"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--surface-raised)] border border-[var(--gold)]/45 text-xs text-[var(--text-primary)]"
          >
            <CheckCircle2 className="w-4 h-4 text-[var(--gold)] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Please sign in to add products to your cart.</p>
              <p className="text-[var(--text-secondary)] mt-0.5">
                Saved selection: {pendingCartItem.name} × {pendingCartItem.quantity} — will be added
                automatically after sign in.
              </p>
            </div>
          </motion.div>
        )}

        {errorMsg && (
          <motion.div
            key="login-err"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--danger-bg)] border border-[var(--danger-border)] text-xs font-medium text-[var(--danger-text)]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {redirecting ? (
        <div className="p-8 rounded-2xl border border-[var(--gold)]/45 bg-[var(--surface-raised)] flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--gold)]" />
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">
            Signing you in...
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Two Distinct Login Methods: Email vs WhatsApp OTP */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F5F3EE] dark:bg-[var(--surface-raised)] border border-[var(--border)]">
            <button
              type="button"
              onClick={() => switchMethod('email')}
              className={`py-2.5 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-all ${
                loginMethod === 'email'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C1A17] text-[#0F172A] dark:text-[#F5F1EA] font-semibold shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium'
              }`}
            >
              <Mail className="w-3.5 h-3.5 shrink-0" />
              <span>Continue with Email</span>
            </button>
            <button
              type="button"
              onClick={() => switchMethod('whatsapp')}
              className={`py-2.5 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-all ${
                loginMethod === 'whatsapp'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C1A17] text-[#0F172A] dark:text-[#F5F1EA] font-semibold shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>WhatsApp OTP</span>
            </button>
          </div>

          {loginMethod === 'email' && !useEmailOtp && (
            <form onSubmit={handleEmailPasswordSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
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

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)]"
                  >
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-medium text-[var(--accent-soft)] hover:underline"
                  >
                    Forgot Password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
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
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Signing In...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setUseEmailOtp(true);
                    setOtpStep('input');
                    setOtpSentBanner('');
                    setErrorMsg('');
                  }}
                  className="w-full py-2.5 px-4 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--gold)] text-xs font-semibold text-[var(--text-primary)] transition-colors"
                >
                  Or Sign In with Email OTP
                </button>
              </div>
            </form>
          )}

          {(loginMethod === 'whatsapp' || (loginMethod === 'email' && useEmailOtp)) && (
            <div className="space-y-4">
              {otpStep === 'input' ? (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  {loginMethod === 'whatsapp' ? (
                    <div>
                      <label
                        htmlFor="login-whatsapp-phone"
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
                          id="login-whatsapp-phone"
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
                      <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
                        We will send a 6-digit verification code to your WhatsApp.
                      </p>
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="login-otp-email"
                        className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)] mb-1.5"
                      >
                        Email Address (Email OTP)
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="login-otp-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-3 rounded-xl text-sm"
                        />
                      </div>
                    </div>
                  )}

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
                        <span>Continue</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  {loginMethod === 'email' && (
                    <button
                      type="button"
                      onClick={() => {
                        setUseEmailOtp(false);
                        setErrorMsg('');
                      }}
                      className="w-full text-center text-xs text-[var(--text-secondary)] hover:underline"
                    >
                      Back to Email &amp; Password
                    </button>
                  )}
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  {otpSentBanner && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">{otpSentBanner}</p>
                        <p className="text-[11px] text-emerald-700 mt-0.5">
                          We&apos;ve sent a 6-digit verification code to{' '}
                          <strong>{maskedTarget}</strong>.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-label)]">
                      Enter 6-Digit Verification Code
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
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <span>Verify &amp; Sign In</span>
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
                        setOtpSentBanner('');
                        setErrorMsg('');
                      }}
                      className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4"
                    >
                      {loginMethod === 'whatsapp' ? 'Change mobile number' : 'Change email'}
                    </button>

                    <button
                      type="button"
                      disabled={resendCooldown > 0 || submitting}
                      onClick={() => handleSendOtp()}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--accent-soft)] disabled:opacity-50"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>
                        {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          <Link
            href={
              redirectParam
                ? `/register?redirect=${encodeURIComponent(redirectParam)}`
                : '/register'
            }
            className="w-full py-3 px-6 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--gold)] text-[var(--text-primary)] text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <UserPlus className="w-4 h-4 text-[var(--gold-text)]" />
            <span>Sign Up / Create Account</span>
          </Link>
        </div>
      )}
    </AnimatedAuthLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--gold)]" />
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
