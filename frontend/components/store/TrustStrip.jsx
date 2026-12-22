'use client';

import { Sparkles, ShieldCheck, Truck, MessageCircle } from 'lucide-react';

const iconMap = {
  gem: Sparkles,
  'shield-check': ShieldCheck,
  truck: Truck,
  'message-circle': MessageCircle,
};

function CornerNotch({ className = '' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 14 14"
      fill="none"
      className={`pointer-events-none w-3.5 h-3.5 text-[#D4AF37]/65 ${className}`}
    >
      <path d="M1 13V6.5C3.8 6.5 6.5 3.8 6.5 1H13" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

export default function TrustStrip({ items = [] }) {
  const trustPoints =
    Array.isArray(items) && items.length > 0
      ? items
      : [
          { title: 'Premium Collection', subtitle: 'Curated Designs', icon: 'gem' },
          { title: 'Trusted Boutique', subtitle: 'Since 2002', icon: 'shield-check' },
          { title: 'Pan India Delivery', subtitle: 'Across India', icon: 'truck' },
          { title: 'Custom Inquiries', subtitle: 'Call / WhatsApp', icon: 'message-circle' },
        ];

  return (
    <section
      aria-label="Boutique Promises"
      className="relative w-full bg-[#000000] dark:bg-[#000000] border-y border-[#D4AF37]/30 py-3 sm:py-3.5 px-3 sm:px-6 lg:px-10 transition-colors duration-300"
    >
      <div className="max-w-[1380px] mx-auto relative border border-[#D4AF37]/40 px-4 sm:px-7 lg:px-8 py-4 sm:py-5">
        {/* Ornamental Chamfered Inner Corners */}
        <CornerNotch className="absolute -top-px -left-px bg-[#000000]" />
        <CornerNotch className="absolute -top-px -right-px rotate-90 bg-[#000000]" />
        <CornerNotch className="absolute -bottom-px -right-px rotate-180 bg-[#000000]" />
        <CornerNotch className="absolute -bottom-px -left-px -rotate-90 bg-[#000000]" />

        {/* Subtle bottom-right atelier sparkle */}
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="currentColor"
          className="pointer-events-none hidden sm:block absolute bottom-1.5 right-3 w-3 h-3 text-[#D4AF37]/55"
        >
          <path d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z" />
        </svg>

        <div className="grid grid-cols-1 min-[440px]:grid-cols-2 lg:grid-cols-4 gap-y-5 gap-x-4 lg:gap-0">
          {trustPoints.map((item, index) => {
            const Icon = iconMap[item.icon] || Sparkles;
            const hasRightDivider = index < trustPoints.length - 1;

            return (
              <div
                key={index}
                className={`group relative flex items-center lg:justify-center gap-3.5 sm:gap-4 px-2 sm:px-3 lg:px-5 ${
                  hasRightDivider
                    ? 'lg:after:content-[""] lg:after:absolute lg:after:right-0 lg:after:top-1/2 lg:after:-translate-y-1/2 lg:after:h-11 lg:after:w-px lg:after:bg-[#D4AF37]/25'
                    : ''
                }`}
              >
                {/* Double-Ring Metallic Gold Medallion */}
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full p-[2px] shrink-0 bg-[linear-gradient(135deg,#F3DC8B_0%,#A87E32_35%,#FFF1BA_65%,#8F6B28_100%)] shadow-[0_6px_18px_-6px_rgba(212,175,55,0.45)] transition-transform duration-300 group-hover:scale-[1.04]">
                  <div className="w-full h-full rounded-full p-[3px] bg-[radial-gradient(circle_at_35%_30%,#1C1914_0%,#0B0A08_75%,#000000_100%)] flex items-center justify-center">
                    <div className="w-full h-full rounded-full border border-[#D4AF37]/55 flex items-center justify-center text-[#E6C766] transition-colors duration-300 group-hover:text-[#FFF0B3]">
                      <Icon className="w-[18px] h-[18px] sm:w-5 sm:h-5 stroke-[1.4px]" />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col min-w-0">
                  <h4 className="font-serif text-[16px] sm:text-[18px] xl:text-[19px] font-normal text-[#F5F1EA] tracking-[-0.01em] leading-snug truncate">
                    {item.title}
                  </h4>
                  <p className="text-[10px] sm:text-[10.5px] uppercase tracking-[0.16em] text-[#C8BFA8] mt-0.5 font-normal truncate">
                    {item.subtitle}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
