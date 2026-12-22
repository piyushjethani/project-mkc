'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import ProductCard from './ProductCard';

export default function TrendingNowSection({ section }) {
  if (!section || !section.isEnabled) return null;

  const items = Array.isArray(section.items) ? section.items : [];
  if (items.length === 0) return null;

  const heading = section.heading || 'Trending Now';
  const subtitle = section.subtitle || '';
  const viewAllLabel = section.viewAllLabel || 'View All Trending';
  const viewAllUrl = section.viewAllUrl || '/trending';

  return (
    <section
      id="trending-now"
      data-testid="trending-now-section"
      className="py-[clamp(48px,7vw,92px)] px-4 sm:px-8 lg:px-14 bg-[var(--bg)] border-t border-[var(--line)] transition-colors duration-300"
    >
      <div className="max-w-[1440px] mx-auto">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8">
          <div>
            <span className="text-[11px] uppercase tracking-[0.22em] font-semibold text-[#B5533C] dark:text-[#D6B45C]">
              In The Spotlight
            </span>
            <h2 className="font-serif text-[clamp(28px,3.6vw,44px)] font-normal tracking-[0.01em] text-[var(--ink)] mt-1">
              {heading}
            </h2>
            {subtitle && (
              <p className="text-sm text-[var(--mute)] mt-1.5 max-w-xl font-light">{subtitle}</p>
            )}
          </div>

          {viewAllLabel && viewAllUrl && (
            <Link
              href={viewAllUrl}
              className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] font-semibold text-[var(--ink)] border-b border-[var(--ink)]/50 pb-1 hover:text-[#78172F] hover:border-[#78172F] transition-colors self-start sm:self-end shrink-0"
            >
              <span>{viewAllLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {/* Curated Grid (supports Product cards via existing ProductCard + curated Collection tiles) */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-8 sm:gap-y-10">
          {items.map((item) => {
            if (item.product) {
              return <ProductCard key={item.id} product={item.product} />;
            }

            return (
              <Link
                key={item.id}
                href={item.customLinkUrl || '/collections'}
                className="group flex flex-col rv"
              >
                <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden bg-[var(--surface-raised)] border border-[var(--border)] shadow-[0_2px_10px_-4px_rgba(0,0,0,0.06)]">
                  <Image
                    src={
                      item.customImageUrl ||
                      'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=85'
                    }
                    alt={item.customTitle || 'Trending Collection'}
                    fill
                    className="object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                  />
                </div>
                <div className="text-center pt-3.5 px-2 space-y-1">
                  <p className="text-[10.5px] uppercase tracking-[0.14em] font-medium text-[var(--text-muted)]">
                    Collection Edit
                  </p>
                  <h3 className="text-[14px] font-medium text-[var(--text-heading)] group-hover:text-[var(--gold-text)] line-clamp-1">
                    {item.customTitle}
                  </h3>
                  {item.customSubtitle && (
                    <p className="text-[12px] text-[var(--text-muted)] line-clamp-1">
                      {item.customSubtitle}
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
