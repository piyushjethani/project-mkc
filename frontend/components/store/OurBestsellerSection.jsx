'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import ProductCard from './ProductCard';

export default function OurBestsellerSection({
  section: initialSection,
  loading: initialLoading = false,
  error: initialError = false,
}) {
  const [section, setSection] = useState(initialSection);
  const [loading, setLoading] = useState(initialLoading);
  const [error, setError] = useState(initialError);

  useEffect(() => {
    setSection(initialSection);
    setLoading(initialLoading);
    setError(initialError);
  }, [initialSection, initialLoading, initialError]);

  // Independent client fallback ONLY if rendered standalone without a section prop
  useEffect(() => {
    if (initialSection !== undefined || initialError) return;

    let cancelled = false;
    async function loadBestsellers() {
      setLoading(true);
      setError(false);
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
        const res = await fetch(`${apiUrl}/homepage-sections`, { cache: 'no-store' });
        if (!res.ok) throw new Error('Failed to load bestsellers');
        const json = await res.json();
        const found = (Array.isArray(json?.data) ? json.data : []).find(
          (s) => s.sectionKey === 'BESTSELLERS'
        );
        if (!cancelled) {
          setSection(found || null);
        }
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadBestsellers();
    return () => {
      cancelled = true;
    };
  }, [initialSection, initialError]);

  // Respect Admin section toggle when section data is loaded without error
  if (!loading && !error && section && !section.isEnabled) {
    return null;
  }
  if (!loading && !error && section === null) {
    return null;
  }

  const rawItems = Array.isArray(section?.items) ? section.items : [];
  const bestsellerItems = rawItems
    .filter((item) => item?.product && item.product.isBestSeller !== false)
    .slice(0, 4);

  const heading = section?.heading || 'Our Bestsellers';
  const subtitle = section?.subtitle || '';
  const viewAllLabel = section?.viewAllLabel || 'View All';
  const viewAllUrl = section?.viewAllUrl || '/shop?isBestSeller=true';

  return (
    <section
      id="bestsellers"
      data-testid="bestsellers-section"
      className="py-[clamp(48px,7vw,92px)] px-4 sm:px-8 lg:px-14 bg-[#FFFFFF] dark:bg-[var(--bg)] border-t border-[var(--line)] transition-colors duration-300"
    >
      <div className="max-w-[1440px] mx-auto">
        {/* Header Bar */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-7 sm:pb-9">
          <div className="min-w-0">
            <h2 className="font-serif text-[clamp(28px,3.6vw,44px)] font-normal tracking-[0.01em] text-[var(--ink)] leading-tight">
              {heading}
            </h2>
            {subtitle && (
              <p className="text-sm text-[var(--mute)] mt-1.5 max-w-xl font-light">{subtitle}</p>
            )}
          </div>

          {viewAllLabel && viewAllUrl && (
            <Link
              href={viewAllUrl}
              className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.22em] font-semibold text-[var(--ink)] border-b border-[var(--ink)]/50 pb-1 hover:text-[#78172F] hover:border-[#78172F] transition-colors shrink-0"
            >
              <span>{viewAllLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {/* Loading / Error / Empty / 4-Column Editorial Grid */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-8 sm:gap-y-10">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="space-y-3 animate-pulse">
                <div className="aspect-[3/4] w-full rounded-[2px] bg-[var(--surface-raised)]" />
                <div className="h-4 w-3/4 rounded bg-[var(--surface-raised)]" />
                <div className="h-3.5 w-1/2 rounded bg-[var(--surface-raised)]" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--soft)]/35 px-6 py-10 text-center space-y-3">
            <p className="text-sm text-[var(--mute)]">
              Unable to load bestseller products right now.
            </p>
            <Link
              href={viewAllUrl}
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#78172F] dark:text-[#D6B45C] hover:underline"
            >
              <span>Browse All Bestsellers</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : bestsellerItems.length === 0 ? (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--soft)]/35 px-6 py-10 text-center space-y-2">
            <p className="text-sm text-[var(--mute)]">
              No bestseller pieces selected yet. Mark products as Bestseller in Admin to showcase them here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-8 sm:gap-y-10">
            {bestsellerItems.map((item) => (
              <ProductCard
                key={item.id || item.product.id}
                product={item.product}
                showBestsellerBadge
                layout="bestseller"
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
