'use client';

import { Tag } from 'lucide-react';
import { formatINR } from '@/lib/utils';

export function computeProductPricing(effectivePrice, discountType, discountValue) {
  const mrp = Number(effectivePrice) || 0;
  const val = Number(discountValue) || 0;

  if (discountType === 'PERCENT' && val > 0 && val < 100) {
    const discounted = Math.max(0, Math.round(mrp * (1 - val / 100)));
    return {
      hasDiscount: discounted < mrp,
      finalPrice: discounted,
      mrp,
      percentOff: Math.round(val),
    };
  }

  if ((discountType === 'FLAT' || discountType === 'FIXED') && val > 0 && val < mrp) {
    const discounted = Math.max(0, Math.round(mrp - val));
    const pct = mrp > 0 ? Math.round((val / mrp) * 100) : 0;
    return {
      hasDiscount: discounted < mrp,
      finalPrice: discounted,
      mrp,
      percentOff: pct,
    };
  }

  return {
    hasDiscount: false,
    finalPrice: mrp,
    mrp,
    percentOff: 0,
  };
}

export default function ProductPriceBlock({
  effectivePrice,
  discountType = 'NONE',
  discountValue = 0,
  showDiscountOnScreen = true,
}) {
  const { hasDiscount, finalPrice, mrp, percentOff } = computeProductPricing(
    effectivePrice,
    discountType,
    discountValue
  );
  const displayDiscount = hasDiscount && showDiscountOnScreen !== false;

  return (
    <div className="p-4 sm:p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-sm flex flex-wrap items-baseline gap-3">
      {displayDiscount ? (
        <>
          <span className="font-serif text-3xl sm:text-[34px] font-semibold text-[var(--gold-text)] leading-none">
            {formatINR(finalPrice)}
          </span>
          <span className="text-base text-[var(--text-muted)] line-through font-normal">
            {formatINR(mrp)}
          </span>
          {percentOff > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F5E6EC] dark:bg-[#C2185B]/18 text-[#7C2D49] dark:text-[#F48FB1] text-xs font-semibold tracking-[0.04em] uppercase">
              <Tag className="w-3.5 h-3.5 shrink-0 stroke-[2]" />
              <span>{percentOff}% OFF</span>
            </span>
          )}
        </>
      ) : (
        <span className="font-serif text-3xl sm:text-[34px] font-semibold text-[var(--text-heading)] leading-none">
          {formatINR(finalPrice)}
        </span>
      )}
      <span className="text-xs text-[var(--text-muted)] font-medium">
        (Incl. of all taxes)
      </span>
    </div>
  );
}
