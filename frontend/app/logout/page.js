'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import AnimatedAuthLayout from '@/components/auth/AnimatedAuthLayout';
import { useAuthStore } from '@/store/authStore';
import { useCustomerStore } from '@/store/customerStore';
import { logout as logoutLegacyAdmin } from '@/services/auth.service';
import { toast } from 'sonner';

export default function LogoutPage() {
  const router = useRouter();
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;

    async function performLogout() {
      try {
        await Promise.allSettled([
          useAuthStore.getState().logout(),
          useCustomerStore.getState().logout(),
          logoutLegacyAdmin(),
        ]);

        if (typeof window !== 'undefined') {
          try {
            localStorage.removeItem('mc-supabase-auth');
          } catch {}
          document.cookie = 'mc_customer_session=; path=/; max-age=0; SameSite=Lax';
        }
      } finally {
        if (active) {
          setDone(true);
          toast.success('Signed out cleanly.');
          setTimeout(() => {
            if (active) router.replace('/login');
          }, 900);
        }
      }
    }

    performLogout();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <AnimatedAuthLayout
      eyebrow="Session Ended"
      title={done ? 'Signed Out Safely' : 'Signing Out...'}
      subtitle={
        done
          ? 'Your boutique session and credentials have been cleared from this device.'
          : 'Clearing your active session cleanly...'
      }
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="p-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] text-center space-y-4"
      >
        {done ? (
          <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-500 mx-auto grid place-items-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        ) : (
          <Loader2 className="w-8 h-8 animate-spin text-[var(--gold)] mx-auto" />
        )}

        <p className="text-xs text-[var(--text-secondary)]">
          {done ? 'Redirecting you to the Sign In page...' : 'Please wait a moment.'}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
          >
            <span>Sign In Again</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--gold)] transition-colors"
          >
            <span>Return Home</span>
          </Link>
        </div>
      </motion.div>
    </AnimatedAuthLayout>
  );
}
