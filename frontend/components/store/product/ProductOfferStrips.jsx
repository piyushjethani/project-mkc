'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { formatINR } from '@/lib/utils';
import { toast } from 'sonner';

const TICKET_MASK_STYLE = {
  WebkitMaskImage:
    'radial-gradient(circle 8px at 0 50%, transparent 98%, #000 100%), radial-gradient(circle 8px at 100% 50%, transparent 98%, #000 100%)',
  WebkitMaskComposite: 'destination-in',
  maskImage:
    'radial-gradient(circle 8px at 0 50%, transparent 98%, #000 100%), radial-gradient(circle 8px at 100% 50%, transparent 98%, #000 100%)',
  maskComposite: 'intersect',
};

function formatCouponHeadline(coupon) {
  if (!coupon) return '';
  const val = Number(coupon.discountValue) || 0;
  if (coupon.discountType === 'PERCENT') {
    return `Get EXTRA ${val}% OFF.`;
  }
  return `Get EXTRA ${formatINR(val)} OFF.`;
}

export default function ProductOfferStrips({
  showDiscountOnScreen = true,
  percentOff = 0,
  activeCoupon = null,
  customOfferText = null,
  customCouponCode = null,
  shopSettings = null,
}) {
  const [copied, setCopied] = useState(false);

  const appointmentEnabled = shopSettings?.appointmentStripEnabled !== false;
  const appointmentTitle =
    String(shopSettings?.appointmentStripTitle || '').trim() || 'Book a Store Appointment';
  const appointmentHours =
    String(shopSettings?.appointmentStripHours || '').trim() ||
    'Monday to Saturday, 10:00 AM–7:00 PM.';
  const phoneRaw = String(
    shopSettings?.appointmentStripPhone || shopSettings?.phone || shopSettings?.whatsappNumber || ''
  ).trim();
  const phoneHref = phoneRaw ? `tel:${phoneRaw.replace(/[^\d+]/g, '')}` : '';

  const trimmedCustomText = String(customOfferText || '').trim();
  const trimmedCustomCode = String(customCouponCode || '').trim().toUpperCase();
  const copyCode = trimmedCustomCode || activeCoupon?.code || '';

  const hasCustomOffer = Boolean(trimmedCustomText || trimmedCustomCode);
  const hasCouponOffer = Boolean(activeCoupon?.code);
  const hasProductOffer = Number(percentOff) > 0;
  const shouldShowOfferStrip = Boolean(
    showDiscountOnScreen && (hasCustomOffer || hasCouponOffer || hasProductOffer)
  );

  const handleCopyCode = async () => {
    if (!copyCode) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(copyCode);
      }
      setCopied(true);
      toast.success(`Coupon code ${copyCode} copied!`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.info(`Use code ${copyCode} at checkout`);
    }
  };

  const renderOfferContent = () => {
    // 1. Admin custom offer text override for this specific product
    if (trimmedCustomText) {
      return (
        <span className="text-[13.5px] sm:text-[14.5px] leading-snug text-[#1F1D1A] dark:text-[#F8E9C4]">
          <strong className="font-bold tracking-[0.01em]">{trimmedCustomText}</strong>
          {trimmedCustomCode &&
            !trimmedCustomText.toUpperCase().includes(trimmedCustomCode) && (
              <strong className="ml-1.5 font-bold">Code: {trimmedCustomCode}</strong>
            )}
        </span>
      );
    }

    // 2. Active coupon (product-selected coupon matched from DB, or store default active coupon)
    if (hasCouponOffer) {
      return (
        <span className="text-[13.5px] sm:text-[14.5px] leading-snug text-[#1F1D1A] dark:text-[#F8E9C4]">
          <strong className="font-bold tracking-[0.01em]">
            {formatCouponHeadline(activeCoupon)} <span>Code: {activeCoupon.code}</span>
          </strong>
          {Number(activeCoupon.minOrderAmount) > 0 && (
            <span className="ml-1.5 text-[12px] font-normal text-[#4A4338] dark:text-[#DCC89A]">
              (Min. order {formatINR(activeCoupon.minOrderAmount)})
            </span>
          )}
        </span>
      );
    }

    // 3. Product-specific coupon code even if not matched in activeCoupons list
    if (trimmedCustomCode) {
      return (
        <span className="text-[13.5px] sm:text-[14.5px] leading-snug text-[#1F1D1A] dark:text-[#F8E9C4]">
          <strong className="font-bold tracking-[0.01em]">
            Exclusive Offer · Code: {trimmedCustomCode}
          </strong>
        </span>
      );
    }

    // 4. Fallback: product's own percentage discount
    return (
      <p className="text-[13.5px] sm:text-[14.5px] leading-snug text-[#1F1D1A] dark:text-[#F8E9C4]">
        <strong className="font-bold tracking-[0.01em]">
          Save {Math.round(percentOff)}% OFF
        </strong>{' '}
        <span className="font-normal">on this piece — Limited-time boutique offer.</span>
      </p>
    );
  };

  return (
    <div className="space-y-3 pt-1">
      {/* Strip 1: Coupon / Extra Discount Ticket Strip (controlled per product from Admin) */}
      {shouldShowOfferStrip &&
        (copyCode ? (
          <button
            type="button"
            onClick={handleCopyCode}
            style={TICKET_MASK_STYLE}
            className="w-full text-left bg-[#FBF1D4] hover:bg-[#F7E8BD] dark:bg-[#2F2516] dark:hover:bg-[#3A2E1B] px-5 sm:px-6 py-3.5 transition-colors flex items-center justify-between gap-3 group"
            title={`Click to copy coupon code ${copyCode}`}
          >
            {renderOfferContent()}
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B5426] dark:text-[#E8C97A] shrink-0">
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 opacity-75 group-hover:opacity-100" />
                  <span className="hidden sm:inline">Copy</span>
                </>
              )}
            </span>
          </button>
        ) : (
          <div
            style={TICKET_MASK_STYLE}
            className="w-full bg-[#FBF1D4] dark:bg-[#2F2516] px-5 sm:px-6 py-3.5"
          >
            {renderOfferContent()}
          </div>
        ))}

      {/* Strip 2: Book a Store Appointment Ticket Strip (configured in Admin -> Settings) */}
      {appointmentEnabled && (
        <div
          style={TICKET_MASK_STYLE}
          className="w-full bg-[#FBF1D4] dark:bg-[#2F2516] px-5 sm:px-6 py-3.5"
        >
          <p className="text-[13.5px] sm:text-[14px] leading-relaxed text-[#1F1D1A] dark:text-[#F8E9C4]">
            <strong className="font-bold">{appointmentTitle}:</strong>{' '}
            {phoneRaw ? (
              <>
                Call us @{' '}
                <a
                  href={phoneHref}
                  className="font-medium underline underline-offset-2 hover:text-[#78172F] dark:hover:text-[#F0D58B] transition-colors whitespace-nowrap"
                >
                  {phoneRaw}
                </a>
                {appointmentHours ? `, ${appointmentHours}` : '.'}
              </>
            ) : (
              appointmentHours || 'Contact our boutique team for a private appointment.'
            )}
          </p>
        </div>
      )}
    </div>
  );
}
