'use client';

import { X, Eye } from 'lucide-react';
import AboutPageRenderer from './AboutPageRenderer';

export default function AboutPreviewModal({
  isOpen,
  onClose,
  data,
  includeDrafts = true,
}) {
  if (!isOpen || !data) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="About Us Live Preview"
    >
      <div className="w-full max-w-7xl h-[92vh] flex flex-col rounded-2xl bg-[var(--bg)] border border-[var(--border)] overflow-hidden shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[var(--surface)] border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] uppercase tracking-wider font-semibold bg-[var(--gold)]/15 text-[var(--gold-text)] border border-[var(--gold)]/30">
              <Eye className="w-3.5 h-3.5" />
              Live Preview
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              {includeDrafts ? 'Including Draft & Preview Sections' : 'Published View Only'}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-heading)] hover:border-[var(--gold)]"
          >
            <X className="w-4 h-4" />
            Close
          </button>
        </div>

        {/* Scrollable Preview Frame */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-black/20">
          <div
            className="mx-auto w-full max-w-6xl transition-all duration-300 bg-[var(--bg)] rounded-2xl border border-[var(--border)] p-4 sm:p-8 shadow-xl"
          >
            <AboutPageRenderer
              sections={data.sections || []}
              pillars={data.pillars || []}
              milestones={data.milestones || []}
              brandValues={data.brandValues || []}
              media={data.media || []}
              isPreview={includeDrafts}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
