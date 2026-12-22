'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Eye, ExternalLink, Sparkles, Loader2 } from 'lucide-react';
import { getAdminAboutOverview } from '@/services/about.service';
import AboutPreviewModal from '@/components/about/AboutPreviewModal';
import { toast } from 'sonner';

export const ABOUT_ADMIN_TABS = [
  { label: 'Overview', href: '/admin/secure-panel-19x08/dashboard/about' },
  { label: 'Manage Sections', href: '/admin/secure-panel-19x08/dashboard/about/sections' },
  { label: 'Founder & Brand Story', href: '/admin/secure-panel-19x08/dashboard/about/founder' },
  { label: 'Our Journey', href: '/admin/secure-panel-19x08/dashboard/about/journey' },
  { label: 'Brand Pillars', href: '/admin/secure-panel-19x08/dashboard/about/pillars' },
  { label: 'Image & Video Gallery', href: '/admin/secure-panel-19x08/dashboard/about/gallery' },
  { label: 'Brand Values', href: '/admin/secure-panel-19x08/dashboard/about/values' },
  { label: 'SEO Settings', href: '/admin/secure-panel-19x08/dashboard/about/seo' },
];

export default function AboutAdminHeader({ title, subtitle, actionSlot = null }) {
  const pathname = usePathname();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const handleOpenPreview = async () => {
    try {
      setLoadingPreview(true);
      const data = await getAdminAboutOverview();
      setPreviewData(data);
      setPreviewOpen(true);
    } catch (err) {
      toast.error(err?.message || 'Could not load About Us preview');
    } finally {
      setLoadingPreview(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] font-semibold text-[var(--gold-text)]">
            <Sparkles className="w-3.5 h-3.5" />
            About Us CMS
          </span>
          <h1 className="font-[var(--serif)] text-2xl sm:text-3xl font-semibold text-[var(--text-heading)]">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenPreview}
            disabled={loadingPreview}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider border border-[var(--border)] bg-[var(--surface)] text-[var(--text-heading)] hover:border-[var(--gold)] transition-colors"
          >
            {loadingPreview ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[var(--gold-text)]" />
            )}
            Preview About Page
          </button>

          <Link
            href="/about"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-heading)]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View Live /about
          </Link>

          {actionSlot}
        </div>
      </div>

      {/* Sub-navigation bar */}
      <nav className="flex items-center gap-1.5 overflow-x-auto pb-1.5 border-b border-[var(--border)]">
        {ABOUT_ADMIN_TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] border border-[var(--adm-gold)] shadow-xs'
                  : 'bg-[var(--adm-card-bg)] text-[var(--adm-text-muted)] border border-[var(--adm-border)] hover:text-[var(--adm-text)] hover:border-[var(--adm-gold)]'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      <AboutPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        data={previewData}
        includeDrafts
      />
    </div>
  );
}
