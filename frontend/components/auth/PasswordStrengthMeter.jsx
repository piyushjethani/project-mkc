'use client';

import { motion } from 'framer-motion';
import { Check, Circle } from 'lucide-react';

export function evaluatePasswordRules(password = '') {
  return [
    { key: 'len', label: 'At least 8 characters', passed: password.length >= 8 },
    { key: 'letter', label: 'Includes a letter (A–Z)', passed: /[A-Za-z]/.test(password) },
    { key: 'num', label: 'Includes a number (0–9)', passed: /[0-9]/.test(password) },
  ];
}

export default function PasswordStrengthMeter({ password = '' }) {
  const rules = evaluatePasswordRules(password);
  const passedCount = rules.filter((r) => r.passed).length;
  const pct = (passedCount / rules.length) * 100;

  const barColor =
    passedCount === 3
      ? 'bg-emerald-500'
      : passedCount === 2
      ? 'bg-[#D4AF37]'
      : passedCount === 1
      ? 'bg-[#C2185B]'
      : 'bg-[var(--border)]';

  return (
    <div className="space-y-2 pt-1">
      <div className="h-1.5 w-full rounded-full bg-[var(--surface-raised)] overflow-hidden border border-[var(--border)]">
        <motion.div
          className={`h-full ${barColor}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
        />
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {rules.map((r) => (
          <span
            key={r.key}
            className={`inline-flex items-center gap-1 text-xs transition-colors ${
              r.passed ? 'text-emerald-500 font-medium' : 'text-[var(--text-muted)]'
            }`}
          >
            {r.passed ? (
              <Check className="w-3 h-3 shrink-0" />
            ) : (
              <Circle className="w-2.5 h-2.5 shrink-0" />
            )}
            <span>{r.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
