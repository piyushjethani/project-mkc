'use client';

import { formatINR } from '@/lib/utils';

export default function MobileStickyBar({
  price,
  isOutOfStock,
  onAddToCart,
  onBuyNow,
}) {
  return (
    <div className="lg:hidden fixed bottom-16 left-0 right-0 z-30 bg-[var(--surface)]/95 backdrop-blur-md border-t border-[var(--border)] px-3 sm:px-4 pt-2.5 sm:pt-3 pb-2.5 sm:pb-3 shadow-[0_-10px_28px_rgba(0,0,0,0.35)]">
      <div className="max-w-xl mx-auto flex items-center gap-2 sm:gap-3">
        <div className="shrink-0 pr-0.5 sm:pr-1">
          <span className="block text-[11px] sm:text-xs uppercase tracking-[0.08em] text-[var(--text-muted)] font-semibold">
            Price
          </span>
          <span className="font-serif text-base sm:text-lg font-semibold text-[var(--text-heading)] leading-none">
            {formatINR(price)}
          </span>
        </div>

        <button
          type="button"
          onClick={onAddToCart}
          disabled={isOutOfStock}
          className="btn-accent flex-1 py-2.5 sm:py-3 px-2.5 sm:px-3 text-[11px] sm:text-xs whitespace-nowrap"
        >
          {isOutOfStock ? 'Sold Out' : 'Add to Cart'}
        </button>

        <button
          type="button"
          onClick={onBuyNow}
          disabled={isOutOfStock}
          className="btn-secondary py-2.5 sm:py-3 px-3 sm:px-4 text-[11px] sm:text-xs shrink-0 whitespace-nowrap"
        >
          Buy Now
        </button>
      </div>
    </div>
  );
}
