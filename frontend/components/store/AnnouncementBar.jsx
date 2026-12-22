'use client';

import Link from 'next/link';

function OrnamentalBorderEdge({ side = 'left' }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none hidden lg:flex items-center absolute inset-y-0 ${
        side === 'left' ? 'left-0' : 'right-0 rotate-180'
      } w-28 xl:w-40 overflow-hidden opacity-45`}
    >
      <svg
        viewBox="0 0 160 36"
        fill="none"
        className="w-full h-full text-[var(--nav-announcement-gold)]"
        preserveAspectRatio="none"
      >
        <pattern id={`jali-${side}`} width="24" height="36" patternUnits="userSpaceOnUse">
          <path
            d="M12 2L22 18L12 34L2 18Z"
            stroke="currentColor"
            strokeWidth="0.85"
          />
          <circle cx="12" cy="18" r="4.5" stroke="currentColor" strokeWidth="0.75" />
          <circle cx="12" cy="18" r="1.4" fill="currentColor" />
          <path
            d="M0 9C4 9 6 4 12 2M24 9C20 9 18 4 12 2M0 27C4 27 6 32 12 34M24 27C20 27 18 32 12 34"
            stroke="currentColor"
            strokeWidth="0.6"
          />
        </pattern>
        <rect width="160" height="36" fill={`url(#jali-${side})`} />
      </svg>
    </div>
  );
}

export default function AnnouncementBar({
  text = 'Free Shipping on Orders Above ₹25,000 | Festival Offers Live',
}) {
  if (!text) return null;

  return (
    <div
      data-testid="announcement-bar"
      className="relative bg-[var(--nav-announcement-bg)] text-[var(--nav-announcement-text)] border-b border-[var(--nav-announcement-border)] py-2 px-4 sm:px-8 lg:px-14 transition-colors duration-300 overflow-hidden"
    >
      <OrnamentalBorderEdge side="left" />
      <OrnamentalBorderEdge side="right" />

      <div className="relative z-10 max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 items-center gap-2 text-[11px] sm:text-xs tracking-[1.5px] uppercase font-normal">
        {/* Left: Promotional Announcement (smooth marquee on mobile, static on md+) */}
        <div className="md:hidden w-full overflow-hidden">
          <div className="mc-mobile-marquee text-[10.5px] tracking-[1.4px] text-[var(--nav-announcement-gold)] font-medium whitespace-nowrap">
            <span className="px-6">{text}</span>
            <span aria-hidden="true" className="text-[var(--nav-announcement-gold)]">✦</span>
            <span aria-hidden="true" className="px-6">{text}</span>
          </div>
        </div>
        <div className="hidden md:block text-left text-[var(--nav-announcement-gold)] font-medium truncate">
          {text}
        </div>

        {/* Center: Ornamental Brand Identity Announcement */}
        <div className="hidden md:flex items-center justify-center gap-2 text-[var(--nav-announcement-gold)] tracking-[0.22em] font-medium whitespace-nowrap">
          <span aria-hidden="true" className="text-[11px]">✥</span>
          <span>Muskan Collection · Since 2002</span>
          <span aria-hidden="true" className="text-[11px]">✥</span>
        </div>

        {/* Right: Quick Links */}
        <div className="hidden md:flex items-center justify-end gap-4 text-[var(--nav-announcement-text)]/90">
          <Link
            href="/about"
            className="hover:text-[var(--nav-announcement-gold)] transition-colors duration-200"
          >
            About
          </Link>
          <span aria-hidden="true" className="text-[var(--nav-announcement-gold)]/70">·</span>
          <Link
            href="/contact"
            className="hover:text-[var(--nav-announcement-gold)] transition-colors duration-200"
          >
            Contact
          </Link>
          <span aria-hidden="true" className="text-[var(--nav-announcement-gold)]/70">·</span>
          <Link
            href="/track-order"
            className="hover:text-[var(--nav-announcement-gold)] transition-colors duration-200"
          >
            Track Order
          </Link>
        </div>
      </div>
    </div>
  );
}
