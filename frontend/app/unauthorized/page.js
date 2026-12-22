'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowLeft, ShieldAlert, ShoppingBag } from 'lucide-react';
import AnimatedAuthLayout from '@/components/auth/AnimatedAuthLayout';

export default function UnauthorizedPage() {
  return (
    <AnimatedAuthLayout
      eyebrow="Authorization Guard · 403"
      title="Admin Access Restricted"
      subtitle="Your account is signed in with standard patron privileges and cannot open the management portal."
    >
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-6 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] space-y-4"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-6 h-6 text-[var(--danger-text)] shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs leading-relaxed">
            <p className="font-semibold text-[var(--danger-text)] uppercase tracking-wider">
              Insufficient Role Permissions
            </p>
            <p className="text-[var(--text-secondary)]">
              Access to `/admin` and all administrative APIs requires an account assigned the{' '}
              <strong className="text-[var(--text-primary)]">admin</strong> role in MySQL.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--gold)] transition-colors"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Explore Boutique</span>
          </Link>
          <Link
            href="/account"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--gold)] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>My Profile</span>
          </Link>
        </div>
      </motion.div>
    </AnimatedAuthLayout>
  );
}
