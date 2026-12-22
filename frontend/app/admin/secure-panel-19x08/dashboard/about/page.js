'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Layers,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Film,
  Clock,
  ArrowRight,
  Loader2,
  Sparkles,
  Award,
  ShieldCheck,
} from 'lucide-react';
import AboutAdminHeader from '@/components/admin/AboutAdminHeader';
import { getAdminAboutOverview, publishAdminAboutSection } from '@/services/about.service';
import { toast } from 'sonner';

export default function AdminAboutOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await getAdminAboutOverview();
      setData(res);
    } catch (err) {
      toast.error(err?.message || 'Failed to load About Us overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleStatus = async (sec) => {
    const nextStatus = sec.status === 'published' ? 'draft' : 'published';
    try {
      await publishAdminAboutSection(sec.id, { status: nextStatus });
      toast.success(`"${sec.sectionName}" marked as ${nextStatus}`);
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Update failed');
    }
  };

  const stats = data?.stats || {};
  const sections = data?.sections || [];

  const statCards = [
    { label: 'Total Sections', value: stats.totalSections ?? 0, icon: Layers, color: 'text-[var(--gold-text)]' },
    { label: 'Published Sections', value: stats.publishedSections ?? 0, icon: CheckCircle2, color: 'text-[var(--success-text)]' },
    { label: 'Draft Sections', value: stats.draftSections ?? 0, icon: FileText, color: 'text-[var(--warning-text)]' },
    { label: 'Uploaded Images', value: stats.totalImages ?? 0, icon: ImageIcon, color: 'text-[var(--gold-text)]' },
    { label: 'Uploaded Videos', value: stats.totalVideos ?? 0, icon: Film, color: 'text-[var(--accent)]' },
    { label: 'Pillars & Values', value: (stats.totalPillars || 0) + (stats.totalValues || 0), icon: ShieldCheck, color: 'text-[var(--gold-text)]' },
  ];

  return (
    <div className="space-y-6">
      <AboutAdminHeader
        title="About Us Overview"
        subtitle="Control every section, story, milestone, pillar, gallery item, and SEO setting of your public About Us page."
      />

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
          <span className="text-xs uppercase tracking-widest">Loading CMS Overview...</span>
        </div>
      ) : (
        <>
          {/* Stat Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {statCards.map((c) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.label}
                  className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                      {c.label}
                    </span>
                    <Icon className={`w-4 h-4 ${c.color}`} />
                  </div>
                  <div className="font-[var(--serif)] text-3xl font-semibold text-[var(--text-heading)]">
                    {c.value}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Last Updated Banner + Quick Links */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
                  Page Sections Status
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  <Clock className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                  Last Updated:{' '}
                  {stats.lastUpdatedAt
                    ? new Date(stats.lastUpdatedAt).toLocaleString('en-IN')
                    : 'Not recorded'}
                </span>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-[var(--surface-raised)] border border-[var(--border)] text-[11px] font-semibold grid place-items-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--text-heading)] truncate">
                          {sec.sectionName}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          Type: {sec.sectionType} · Layout: {sec.layoutType}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          sec.isActive
                            ? 'bg-[var(--success-bg)] text-[var(--success-text)] border-[var(--success)]/30'
                            : 'bg-[var(--surface-raised)] text-[var(--text-muted)] border-[var(--border)]'
                        }`}
                      >
                        {sec.isActive ? 'Enabled' : 'Disabled'}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleToggleStatus(sec)}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                          sec.status === 'published'
                            ? 'bg-[var(--gold)]/15 text-[var(--gold-text)] border-[var(--gold)]/40'
                            : 'bg-[var(--warning-bg)] text-[var(--warning-text)] border-[var(--warning)]/30'
                        }`}
                      >
                        {sec.status === 'published' ? 'Published' : 'Draft'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-3">
                <h3 className="font-[var(--serif)] text-lg font-semibold text-[var(--text-heading)]">
                  Quick Management Modules
                </h3>
                {[
                  { label: 'Drag & Drop Section Builder', href: '/admin/secure-panel-19x08/dashboard/about/sections', icon: Layers },
                  { label: 'Founder & Brand Story', href: '/admin/secure-panel-19x08/dashboard/about/founder', icon: Award },
                  { label: 'Journey Milestones Timeline', href: '/admin/secure-panel-19x08/dashboard/about/journey', icon: Clock },
                  { label: 'Four Pillars Editor', href: '/admin/secure-panel-19x08/dashboard/about/pillars', icon: Sparkles },
                  { label: 'Image & Video Gallery', href: '/admin/secure-panel-19x08/dashboard/about/gallery', icon: ImageIcon },
                  { label: 'Why Choose Us Values', href: '/admin/secure-panel-19x08/dashboard/about/values', icon: ShieldCheck },
                ].map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <Link
                      key={mod.href}
                      href={mod.href}
                      className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] hover:border-[var(--gold)] transition-colors text-xs font-semibold text-[var(--text-heading)]"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 text-[var(--gold-text)]" />
                        {mod.label}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
