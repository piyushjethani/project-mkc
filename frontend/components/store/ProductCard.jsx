'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Heart, Tag } from 'lucide-react';
import { formatINR } from '@/lib/utils';
import { computeProductPricing } from './product/ProductPriceBlock';
import { useWishlistStore } from '@/store/wishlistStore';
import { toast } from 'sonner';

export default function ProductCard({
  product,
  showBestsellerBadge = false,
  layout = 'default',
}) {
  const [isHovered, setIsHovered] = useState(false);
  const toggleWishlist = useWishlistStore((state) => state.toggleWishlist);
  const isInWishlist = useWishlistStore((state) => state.isInWishlist(product.id));
  const isBestseller = Boolean(product?.isBestSeller);
  const isEditorialBestseller = layout === 'bestseller';

  const primaryImage =
    product.images?.find((img) => img.isPrimary)?.url ||
    product.images?.[0]?.url ||
    'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80';

  const secondaryImage = product.images?.[1]?.url || primaryImage;

  const handleWishlistClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product);
    if (!isInWishlist) {
      toast.success(`Saved ${product.name} to wishlist`);
    } else {
      toast.info(`Removed ${product.name} from wishlist`);
    }
  };

  const pricing = computeProductPricing(
    product.basePrice,
    product.discountType,
    product.discountValue
  );
  const showDiscount = pricing.hasDiscount && product.showDiscountOnScreen !== false;

  return (
    <article
      className="group flex flex-col rv"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Portrait Container 3:4 Ratio */}
      <div
        className={`relative aspect-[3/4] w-full overflow-hidden bg-[var(--surface-raised)] transition-shadow duration-300 ${
          isEditorialBestseller
            ? 'rounded-[2px] border border-[var(--line)]/60 group-hover:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.2)]'
            : 'rounded-xl border border-[var(--border)] shadow-[0_2px_10px_-4px_rgba(0,0,0,0.06)] group-hover:shadow-[0_14px_32px_-12px_rgba(0,0,0,0.22)]'
        }`}
      >
        <Link href={`/product/${product.slug}`} className="block w-full h-full relative">
          {/* Primary Image */}
          <Image
            src={primaryImage}
            alt={product.name}
            fill
            className={`object-cover object-top transition-all duration-300 ease-out motion-reduce:transition-none ${
              isHovered && secondaryImage !== primaryImage ? 'opacity-0' : 'opacity-100'
            } group-hover:scale-[1.03]`}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          />

          {/* Secondary Image (Hover Swap) */}
          {secondaryImage !== primaryImage && (
            <Image
              src={secondaryImage}
              alt={`${product.name} alternate view`}
              fill
              className={`object-cover object-top transition-all duration-300 ease-out motion-reduce:transition-none ${
                isHovered ? 'opacity-100 scale-[1.03]' : 'opacity-0'
              }`}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            />
          )}
        </Link>

        {/* Explicit BESTSELLER Badge (renders ONLY when product is marked as bestseller) */}
        {(isBestseller || (showBestsellerBadge && product?.isBestSeller)) && (
          <span
            data-testid="bestseller-badge"
            className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-[2px] bg-[#FFFDF9]/95 border border-[#EDE3DE] text-[#78172F] text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-[0.16em] leading-none shadow-xs"
          >
            BESTSELLER
          </span>
        )}

        {/* Minimal Frosted Wishlist Heart Button */}
        <button
          type="button"
          onClick={handleWishlistClick}
          aria-pressed={isInWishlist}
          aria-label={isInWishlist ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          title={isInWishlist ? 'Remove from wishlist' : 'Add to wishlist'}
          className={`absolute top-3 right-3 z-10 w-8 h-8 grid place-items-center rounded-full border backdrop-blur-xs transition-all duration-200 hover:scale-105 ${
            isInWishlist
              ? 'bg-[var(--surface)]/95 border-[var(--border)] text-[var(--accent)] shadow-xs'
              : 'bg-black/20 border-white/50 text-white hover:bg-black/35'
          }`}
        >
          <Heart
            className={`w-4 h-4 stroke-[1.7] transition-colors ${
              isInWishlist ? 'fill-[var(--accent)] text-[var(--accent)]' : ''
            }`}
          />
        </button>
      </div>

      {/* Product Details: Editorial Left-Aligned for Bestsellers or Centered Default */}
      {isEditorialBestseller ? (
        <Link href={`/product/${product.slug}`} className="block text-left pt-3 space-y-1">
          <h3 className="text-[13.5px] sm:text-[14.5px] font-medium text-[var(--text-heading)] group-hover:text-[#78172F] dark:group-hover:text-[#D6B45C] line-clamp-1 transition-colors">
            {product.name}
          </h3>
          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[13px] sm:text-[13.5px]">
            {showDiscount ? (
              <>
                <span className="font-semibold text-[var(--text-heading)]">
                  {formatINR(pricing.finalPrice)}
                </span>
                <span className="text-[11.5px] text-[var(--text-muted)] line-through">
                  {formatINR(pricing.mrp)}
                </span>
                {pricing.percentOff > 0 && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[#FDF2F5] dark:bg-[#C2185B]/18 text-[#78172F] dark:text-[#F48FB1] text-[10px] font-semibold tracking-wide leading-none">
                    <Tag className="w-2.5 h-2.5 shrink-0 stroke-[2]" />
                    <span>{pricing.percentOff}% OFF</span>
                  </span>
                )}
              </>
            ) : (
              <span className="font-medium text-[var(--text-heading)]">
                {formatINR(pricing.finalPrice)}
              </span>
            )}
          </div>
        </Link>
      ) : (
        <Link href={`/product/${product.slug}`} className="block text-center pt-3.5 px-2 space-y-1">
          <p className="text-[10.5px] uppercase tracking-[0.14em] font-medium text-[var(--text-muted)]">
            {product.category?.name || 'COUTURE'}
          </p>
          <h3 className="text-[13.5px] sm:text-[14px] font-medium text-[var(--text-heading)] group-hover:text-[var(--gold-text)] line-clamp-1 transition-colors">
            {product.name}
          </h3>
          {product.shortDescription && (
            <p className="text-[12px] text-[var(--text-muted)] line-clamp-1 leading-snug">
              {product.shortDescription}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5 text-[13px] sm:text-[13.5px]">
            {showDiscount ? (
              <>
                <span className="font-semibold text-[var(--text-heading)]">
                  {formatINR(pricing.finalPrice)}
                </span>
                <span className="text-[11.5px] text-[var(--text-muted)] line-through">
                  {formatINR(pricing.mrp)}
                </span>
                {pricing.percentOff > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5E6EC] dark:bg-[#C2185B]/18 text-[#7C2D49] dark:text-[#F48FB1] text-[10.5px] font-semibold tracking-wide leading-none">
                    <Tag className="w-2.5 h-2.5 shrink-0 stroke-[2]" />
                    <span>{pricing.percentOff}% OFF</span>
                  </span>
                )}
              </>
            ) : (
              <span className="font-medium text-[var(--text-heading)]">
                {formatINR(pricing.finalPrice)}
              </span>
            )}
          </div>
        </Link>
      )}
    </article>
  );
}
