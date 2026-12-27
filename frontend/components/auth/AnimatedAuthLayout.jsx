'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { THEME_META, useThemeStore } from '@/store/themeStore';
import { toast } from 'sonner';

const HERITAGE_POINTS = [
  'Handcrafted Indian Couture & Bridal Ensembles Since 2002',
  'Encrypted Supabase Session & Role-Verified Vault',
  'Live Order Tracking & Invoice Downloads',
];

export default function AnimatedAuthLayout({
  eyebrow = 'Muskan Collection · Atelier',
  title,
  subtitle,
  children,
  footer = null,
}) {
  const prefersReduced = useReducedMotion();
  const theme = useThemeStore((s) => s.theme);
  const mountedTheme = useThemeStore((s) => s.mounted);
  const initTheme = useThemeStore((s) => s.initTheme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  const handleToggleTheme = () => {
    const next = toggleTheme();
    toast.success(`Theme: ${THEME_META[next]?.label || next}`);
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-[var(--bg)] text-[var(--text-body)] flex flex-col justify-between transition-colors duration-300">
      {/* Ambient Couture Backdrop Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <motion.div
          aria-hidden="true"
          animate={
            prefersReduced
              ? undefined
              : {
                  scale: [1, 1.08, 1],
                  opacity: [0.32, 0.48, 0.32],
                }
          }
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-36 -right-32 w-[520px] h-[520px] rounded-full blur-3xl bg-[#D4AF37]/15"
        />
        <motion.div
          aria-hidden="true"
          animate={
            prefersReduced
              ? undefined
              : {
                  scale: [1, 1.12, 1],
                  opacity: [0.22, 0.36, 0.22],
                }
          }
          transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
          className="absolute -bottom-44 -left-32 w-[540px] h-[540px] rounded-full blur-3xl bg-[#C2185B]/15"
        />
      </div>

      {/* Top Navigation Chrome */}
      <header className="relative z-10 max-w-6xl w-full mx-auto px-3 sm:px-8 pt-4 sm:pt-5 pb-2 flex items-center justify-between gap-2 sm:gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-sm text-xs font-medium uppercase tracking-[0.12em] sm:tracking-[0.14em] text-[var(--text-secondary)] hover:text-[var(--text-heading)] hover:border-[var(--gold)] transition-all duration-200"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[var(--gold-text)]" />
          <span>Back to Boutique</span>
        </Link>

        <button
          type="button"
          onClick={handleToggleTheme}
          aria-label={mountedTheme && theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-10 h-10 rounded-full border border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-sm grid place-items-center text-[var(--text-primary)] hover:border-[var(--gold)] transition-colors"
        >
          {mountedTheme && theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[var(--gold-soft)]" />
          ) : (
            <Moon className="w-4 h-4 text-[var(--text-secondary)]" />
          )}
        </button>
      </header>

      {/* Main Centered Editorial Container */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-3 sm:px-8 py-6 sm:py-12">
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] shadow-[0_24px_64px_rgba(0,0,0,0.22)]"
        >
          {/* Left Heritage Brand Panel */}
          <aside className="hidden lg:flex lg:col-span-5 relative bg-[#0A0908] text-[#F5F1EA] p-10 flex-col justify-between border-r border-[rgba(212,175,55,0.22)] overflow-hidden">
            {/* Subtle Gold Grid Pattern */}
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-20 pointer-events-none"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 20% 20%, rgba(212,175,55,0.28) 0%, transparent 45%), radial-gradient(circle at 85% 80%, rgba(194,24,91,0.24) 0%, transparent 50%)',
              }}
            />

            <div className="relative z-10 space-y-6">
              <motion.div
                initial={prefersReduced ? false : { scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.1 }}
                className="flex items-center gap-3.5"
              >
                <div className="relative w-12 h-12 rounded-full border border-[#D4AF37] bg-[#FFFDF9] p-1 overflow-hidden shrink-0 shadow-[0_0_24px_rgba(212,175,55,0.25)] flex items-center justify-center">
                  <Image
                    src="/logo/muskan-logo.webp"
                    alt="Muskan Collection"
                    width={900}
                    height={747}
                    className="w-full h-full object-contain"
                    priority
                  />
                </div>
                <div>
                  <p className="font-serif text-lg font-semibold tracking-[0.18em] uppercase bg-gradient-to-r from-[#B8902F] via-[#F1D88A] to-[#D4AF37] bg-clip-text text-transparent">
                    MUSKAN COLLECTION
                  </p>
                  <p className="text-[11px] tracking-[0.3em] uppercase text-[#BDB5A8] mt-0.5">
                    Since 2002 · Bhilwara
                  </p>
                </div>
              </motion.div>

              <motion.div
                initial={prefersReduced ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.65, delay: 0.2 }}
                className="h-px origin-left bg-gradient-to-r from-[#D4AF37]/80 via-[#D4AF37]/30 to-transparent"
              />

              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.18em] text-[#E6C766] font-semibold">
                  <Sparkles className="w-3.5 h-3.5" /> Couture Membership
                </span>
                <h2 className="font-serif text-3xl leading-[1.2] text-white font-normal">
                  Elegance Woven Into Every Occasion.
                </h2>
                <p className="text-sm text-[#D6CFC4] leading-relaxed">
                  Access bespoke bridal curation, curated festive edits, saved addresses, and instant
                  invoices from a single verified account.
                </p>
              </div>
            </div>

            <div className="relative z-10 space-y-3 pt-6 border-t border-white/10">
              {HERITAGE_POINTS.map((point, idx) => (
                <motion.div
                  key={point}
                  initial={prefersReduced ? false : { opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.35, delay: 0.25 + idx * 0.08 }}
                  className="flex items-start gap-2.5 text-xs text-[#D6CFC4]"
                >
                  <ShieldCheck className="w-4 h-4 text-[#E6C766] shrink-0 mt-0.5" />
                  <span>{point}</span>
                </motion.div>
              ))}
            </div>
          </aside>

          {/* Right Animated Auth Card */}
          <section className="lg:col-span-7 p-6 sm:p-10 md:p-12 flex flex-col justify-center bg-[var(--surface)]">
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.08 }}
              className="w-full max-w-md mx-auto space-y-6"
            >
              {/* Mobile Compact Brand Lockup */}
              <div className="lg:hidden flex items-center gap-3 pb-4 border-b border-[var(--border)]">
                <div className="relative w-10 h-10 rounded-full border border-[#D4AF37] bg-[#FFFDF9] p-1 overflow-hidden shrink-0 flex items-center justify-center">
                  <Image
                    src="/logo/muskan-logo.webp"
                    alt="Muskan Collection"
                    width={900}
                    height={747}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <p className="font-serif text-sm font-semibold tracking-[0.16em] uppercase text-[var(--gold-text)]">
                    MUSKAN COLLECTION
                  </p>
                  <p className="text-[11px] tracking-[0.24em] uppercase text-[var(--text-muted)]">
                    Since 2002
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--gold-text)]">
                  {eyebrow}
                </p>
                <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[var(--text-heading)] leading-tight">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{subtitle}</p>
                )}
              </div>

              {children}

              {footer && (
                <div className="pt-5 border-t border-[var(--border)] text-xs text-[var(--text-secondary)]">
                  {footer}
                </div>
              )}
            </motion.div>
          </section>
        </motion.div>
      </main>

      <footer className="relative z-10 py-4 px-4 text-center text-xs text-[var(--text-muted)]">
        Protected by Supabase Auth &amp; Role-Verified MySQL Authorization · Muskan Collection
      </footer>
    </div>
  );
}
