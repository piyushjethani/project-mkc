'use client';

import { Loader2, X, ChevronLeft, ChevronRight } from 'lucide-react';

export const ADMIN_CONTROL_CLS =
  'bg-[var(--adm-input-bg)] text-[var(--adm-text)] placeholder:text-[var(--adm-text-muted)] border border-[var(--adm-border)] focus:border-[var(--adm-gold)] focus:outline-none focus:ring-2 focus:ring-amber-500/20 transition-colors rounded-xl text-xs sm:text-sm';

export function AdminPageHeader({ title, subtitle, eyebrow, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        {eyebrow && (
          <span className="inline-block text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--adm-gold-ink)] mb-1">
            {eyebrow}
          </span>
        )}
        <h1 className="font-serif text-2xl sm:text-[28px] font-semibold text-[var(--adm-text)] tracking-tight leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[var(--adm-text-muted)] mt-1">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function AdminCard({ children, className = '' }) {
  return (
    <div
      className={`bg-[var(--adm-card-bg)] rounded-2xl border border-[var(--adm-border)] shadow-xs transition-colors ${className}`}
    >
      {children}
    </div>
  );
}

export function AdminButton({
  children,
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}) {
  const variants = {
    primary:
      'bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white border border-transparent shadow-xs',
    secondary:
      'bg-[var(--adm-card-bg)] hover:bg-[var(--adm-hover-bg)] text-[var(--adm-text)] border border-[var(--adm-border)] hover:border-[var(--adm-gold)] shadow-xs',
    danger:
      'bg-rose-600 hover:bg-rose-700 text-white border border-transparent shadow-xs',
    ghost:
      'bg-transparent hover:bg-[var(--adm-hover-bg)] text-[var(--adm-text-muted)] hover:text-[var(--adm-text)] border border-transparent',
  };

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant] || variants.primary
        } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function AdminBadge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    success:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25',
    warning:
      'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25',
    danger: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25',
    info: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/25',
    gold: 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] border border-[var(--adm-gold)]',
    neutral:
      'bg-[var(--adm-card-alt)] text-[var(--adm-text-muted)] border border-[var(--adm-border)]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${tones[tone] || tones.neutral
        } ${className}`}
    >
      {children}
    </span>
  );
}

export function AdminLoadingState({ message = 'Loading records...' }) {
  return (
    <div className="py-20 text-center">
      <Loader2 className="w-8 h-8 text-[var(--adm-gold)] animate-spin mx-auto mb-3" />
      <p className="text-xs text-[var(--adm-text-muted)] font-medium">{message}</p>
    </div>
  );
}

export function AdminEmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="py-16 text-center px-4">
      {Icon && <Icon className="w-11 h-11 text-[var(--adm-text-muted)] mx-auto mb-3 opacity-80" />}
      <h3 className="font-serif text-lg font-semibold text-[var(--adm-text)] mb-1">{title}</h3>
      {description && (
        <p className="text-xs text-[var(--adm-text-muted)] max-w-sm mx-auto mb-4">{description}</p>
      )}
      {action}
    </div>
  );
}

export function AdminModal({ isOpen, onClose, title, subtitle, maxWidth = 'max-w-lg', children }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div
        className={`bg-[var(--adm-card-bg)] rounded-2xl border border-[var(--adm-border)] shadow-2xl ${maxWidth} w-full max-h-[90vh] overflow-y-auto`}
      >
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-[var(--adm-border)] sticky top-0 bg-[var(--adm-card-bg)] z-10">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[var(--adm-text)]">{title}</h3>
            {subtitle && (
              <p className="text-xs text-[var(--adm-text-muted)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--adm-text-muted)] hover:text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function AdminPagination({ page, totalPages, total, label = 'items', onPageChange }) {
  if (!totalPages || totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-5 py-3.5 border-t border-[var(--adm-border)] bg-[var(--adm-table-head)] text-xs">
      <span className="text-[var(--adm-text-muted)]">
        Showing page <strong className="text-[var(--adm-text)]">{page}</strong> of{' '}
        <strong className="text-[var(--adm-text)]">{totalPages}</strong> ({total} {label})
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page === 1}
          className="p-1.5 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-card-bg)] disabled:opacity-40 text-[var(--adm-text)] hover:border-[var(--adm-gold)] transition-colors"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page === totalPages}
          className="p-1.5 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-card-bg)] disabled:opacity-40 text-[var(--adm-text)] hover:border-[var(--adm-gold)] transition-colors"
          aria-label="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
