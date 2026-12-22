'use client';

import Link from 'next/link';

function splitHeadingAccent(heading = 'The Wedding Edit', accentWord = 'Edit') {
  const full = String(heading || 'The Wedding Edit').trim();
  const accent = String(accentWord || '').trim();
  if (!accent) return { before: full, accent: '', after: '' };

  const idx = full.toLowerCase().lastIndexOf(accent.toLowerCase());
  if (idx === -1) return { before: full, accent: '', after: '' };

  return {
    before: full.slice(0, idx),
    accent: full.slice(idx, idx + accent.length),
    after: full.slice(idx + accent.length),
  };
}

export default function WeddingEditSection({ section }) {
  if (!section || !section.isEnabled) return null;

  const cards = (Array.isArray(section.cards) ? section.cards : []).filter((c) => c.isActive !== false);
  if (cards.length === 0) return null;

  const { before, accent, after } = splitHeadingAccent(
    section.heading || 'The Wedding Edit',
    section.accentWord !== undefined ? section.accentWord : 'Edit'
  );
  const viewAllLabel = section.viewAllLabel || 'ALL FUNCTIONS';
  const viewAllUrl = section.viewAllUrl || '/collections';

  return (
    <section
      id="wedding-edit"
      data-testid="wedding-edit-section"
      className="py-[clamp(48px,7vw,88px)] px-4 sm:px-8 lg:px-14 bg-[#FFFFFF] dark:bg-[var(--bg)] border-t border-[var(--line)] transition-colors duration-300"
    >
      <div className="max-w-[1440px] mx-auto">
        {/* Editorial Header Matching Reference */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-7 sm:pb-9">
          <div className="min-w-0">
            <h2 className="font-serif text-[clamp(30px,3.8vw,46px)] font-normal tracking-[-0.01em] text-[#1A1617] dark:text-[var(--ink)] leading-tight">
              {before}
              {accent && (
                <span className="italic font-normal text-[#783043] dark:text-[#D6B45C]">
                  {accent}
                </span>
              )}
              {after}
            </h2>
            {section.subtitle && (
              <p className="text-sm text-[var(--mute)] mt-1.5 font-light max-w-xl">
                {section.subtitle}
              </p>
            )}
          </div>

          {viewAllLabel && viewAllUrl && (
            <Link
              href={viewAllUrl}
              className="text-[11px] uppercase tracking-[0.22em] font-semibold text-[#3B2F32] dark:text-[var(--ink)] border-b border-[#3B2F32]/60 dark:border-[var(--ink)]/50 pb-1 hover:text-[#78172F] hover:border-[#78172F] transition-colors shrink-0"
            >
              {viewAllLabel}
            </Link>
          )}
        </div>

        {/* Desktop 4-col grid | Tablet 2-col grid | Mobile horizontal swipeable carousel */}
        <div className="flex md:grid md:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-2 md:pb-0 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-none">
          {cards.map((card) => (
            <Link
              key={card.id}
              href={card.destinationUrl || '/collections'}
              className="group relative block aspect-[3/4] min-w-[76vw] sm:min-w-[44vw] md:min-w-0 w-full overflow-hidden bg-[#191516] snap-start shrink-0 md:shrink shadow-[0_6px_24px_-10px_rgba(20,14,16,0.28)]"
            >
              {/* Full-bleed high-resolution editorial image with smooth zoom */}
              <img
                src={card.imageUrl}
                alt={card.title}
                className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.06]"
              />

              {/* Subtle Bottom Dark Gradient Overlay for Editorial Legibility */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent opacity-90 group-hover:opacity-95 transition-opacity duration-300"
              />

              {/* Card Editorial Text Overlay */}
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-left text-white space-y-1.5">
                {card.label && (
                  <p className="text-[10px] sm:text-[10.5px] uppercase tracking-[0.22em] font-semibold text-[#E5C87B]">
                    {card.label}
                  </p>
                )}
                <h3 className="font-serif text-[22px] sm:text-[24px] font-normal leading-snug text-white">
                  {card.title}
                </h3>
                {card.description && (
                  <p className="font-serif italic text-[13px] sm:text-[13.5px] text-white/85 leading-snug line-clamp-2">
                    {card.description}
                  </p>
                )}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
