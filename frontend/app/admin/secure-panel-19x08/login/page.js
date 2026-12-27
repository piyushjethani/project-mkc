'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Mail, Eye, EyeOff, Loader2, ShieldCheck, ArrowLeft } from 'lucide-react';
import { login } from '@/services/auth.service';
import { ADMIN_DASHBOARD_PATH, getSafeAdminRedirect } from '@/lib/adminRoutes';
import { useThemeStore } from '@/store/themeStore';
import { useEffect } from 'react';
import { toast } from 'sonner';

export default function AdminLoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = getSafeAdminRedirect(searchParams.get('redirect'), ADMIN_DASHBOARD_PATH);
  const initTheme = useThemeStore((state) => state.initTheme);

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error('Please enter both email and password');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');

    try {
      await login(email.trim(), password);
      toast.success('Welcome back, Admin!');
      router.replace(redirectUrl);
    } catch (err) {
      console.error('[Admin Login Failed]', err);
      const msg = err.message || 'Invalid email or password. Please verify credentials.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mc-admin-shell min-h-screen bg-[var(--adm-bg)] text-[var(--adm-text)] flex flex-col justify-center items-center pt-20 pb-10 sm:py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden transition-colors duration-300">
      {/* Return to Store Link */}
      <div className="absolute top-4 left-4 sm:top-6 sm:left-6 z-10">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--adm-text-muted)] hover:text-[var(--adm-text)] transition-colors bg-[var(--adm-card-bg)] px-4 py-2 rounded-xl border border-[var(--adm-border)] shadow-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Return to Boutique
        </Link>
      </div>

      <div className="max-w-md w-full relative z-10">
        {/* Card */}
        <div className="bg-[var(--adm-card-bg)] rounded-2xl border border-[var(--adm-border)] shadow-xl p-6 sm:p-10">
          {/* Logo & Monogram */}
          <div className="text-center mb-8">
            <div className="relative w-20 h-20 rounded-full bg-[#FFFDF9] border border-[var(--adm-gold)] p-2 overflow-hidden mx-auto mb-3 shadow-md flex items-center justify-center">
              <Image
                src="/logo/muskan-logo.webp"
                alt="Muskan Collection"
                width={900}
                height={747}
                className="w-full h-full object-contain"
                priority
              />
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[var(--adm-text)]">
              Boutique Admin Portal
            </h2>
            <p className="text-xs text-[var(--adm-text-muted)] mt-1">
              Sign in with your management credentials to access the catalog &amp; orders.
            </p>
          </div>

          {errorMessage && (
            <div className="mb-6 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs text-center font-medium">
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Admin Email Address
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@muskancollection.com"
                  required
                  className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm rounded-xl"
                />
                <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm rounded-xl"
                />
                <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-6 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] disabled:opacity-60 text-white font-semibold text-xs sm:text-sm transition-all shadow-sm flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying Credentials...
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  Enter Admin Dashboard
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Credentials Reminder */}
          <div className="mt-8 pt-6 border-t border-[var(--adm-border)] text-center">
            <div className="inline-flex items-center gap-1.5 text-xs text-[var(--adm-text-muted)] bg-[var(--adm-card-alt)] px-3 py-1.5 rounded-full border border-[var(--adm-border)]">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--adm-gold-ink)]" />
              Default credentials prefilled for evaluation
            </div>
          </div>
        </div>

        {/* Footer info */}
        <p className="text-center text-xs text-[var(--text-muted)] mt-6">
          Muskan Collection Boutique Admin Suite · Founder Piyush Jethani
        </p>
      </div>
    </div>
  );
}