'use client';

import { useState, useMemo, useCallback, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  Heart,
  Share2,
  MessageCircle,
  HelpCircle,
  ChevronRight,
  Play,
  Sparkles,
} from 'lucide-react';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useCustomerStore } from '@/store/customerStore';
import { useAuthStore } from '@/store/authStore';
import { checkDeliveryPincode } from '@/services/product.service';
import { getSettings } from '@/services/settings.service';
import api from '@/services/api';
import { formatINR, safeJsonForScript } from '@/lib/utils';
import {
  savePendingCartAction,
  getPendingCartAction,
  claimPendingCartAction,
} from '@/lib/pendingCartAction';
import { toast } from 'sonner';
import SizeGuideModal from './SizeGuideModal';
import ProductCard from './ProductCard';
import InteractiveZoomModal from './InteractiveZoomModal';
import {
  GalleryColorVariantCards,
  ProductVariantControls,
} from './product/VariantSelector';
import ProductPriceBlock, { computeProductPricing } from './product/ProductPriceBlock';
import ProductOfferStrips from './product/ProductOfferStrips';
import ProductTabs from './product/ProductTabs';
import ProductDetailsGrid from './product/ProductDetailsGrid';
import ProductTrustBadges from './product/ProductTrustBadges';
import MobileStickyBar from './product/MobileStickyBar';

export default function ProductDetailView({ product }) {
  const initialColorObj =
    product.availableColors?.find((c) => c.id === product.initialColorId) ||
    product.availableColors?.find((c) =>
      product.variants?.some((v) => v.colorId === c.id && (v.stock || 0) > 0)
    ) ||
    product.availableColors?.[0] ||
    null;

  const initialVariantForColor =
    product.variants?.find((v) => v.colorId === initialColorObj?.id && (v.stock || 0) > 0) ||
    product.variants?.find((v) => v.colorId === initialColorObj?.id) ||
    product.variants?.[0] ||
    null;

  const [selectedColor, setSelectedColor] = useState(initialColorObj);
  const [selectedSize, setSelectedSize] = useState(
    () =>
      product.availableSizes?.find((s) => s.id === initialVariantForColor?.sizeId) ||
      product.availableSizes?.[0] ||
      null
  );
  const [quantity, setQuantity] = useState(1);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [activeTab, setActiveTab] = useState('details'); // 'details' | 'care' | 'shipping'
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [pincode, setPincode] = useState('');
  const [pincodeStatus, setPincodeStatus] = useState(null); // { serviceable, estimatedDays, message }
  const [isCheckingPincode, setIsCheckingPincode] = useState(false);
  const [shippingSettings, setShippingSettings] = useState(null);
  const [activeCoupons, setActiveCoupons] = useState([]);

  useEffect(() => {
    getSettings()
      .then((s) => {
        if (s) setShippingSettings(s);
      })
      .catch(() => {});

    api
      .get('/coupons/active')
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : [];
        setActiveCoupons(list);
      })
      .catch(() => {});
  }, []);

  const productCouponCode = String(product.offerCouponCode || '').trim().toUpperCase();
  const matchedActiveCoupon = productCouponCode
    ? activeCoupons.find((c) => String(c.code || '').toUpperCase() === productCouponCode) || null
    : activeCoupons[0] || null;
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 0, y: 0 });
  const [isVideoActive, setIsVideoActive] = useState(false);
  const [isZoomModalOpen, setIsZoomModalOpen] = useState(false);

  const router = useRouter();
  const pathname = usePathname();
  const productVideo = product.videos?.[0] || null;

  const addItemToCart = useCartStore((state) => state.addItem);
  const openCart = useCartStore((state) => state.openCart);
  const toggleWishlist = useWishlistStore((state) => state.toggleWishlist);
  const isInWishlist = useWishlistStore((state) => state.isInWishlist(product.id));
  const isCustomerAuthenticated = useCustomerStore((state) => state.isAuthenticated);
  const customerInitialized = useCustomerStore((state) => state.initialized);
  const isSupabaseAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const authInitialized = useAuthStore((state) => state.initialized);
  const isUserSignedIn = isCustomerAuthenticated || isSupabaseAuthenticated;

  // Restore saved color, size & quantity if returning from login for this product
  useEffect(() => {
    const pending = getPendingCartAction();
    if (!pending) return;
    if (pending.productId !== product.id && pending.productSlug !== product.slug) return;

    if (pending.colorId) {
      const matchedColor = product.availableColors?.find((c) => c.id === pending.colorId);
      if (matchedColor) setSelectedColor(matchedColor);
    }
    if (pending.sizeId) {
      const matchedSize = product.availableSizes?.find((s) => s.id === pending.sizeId);
      if (matchedSize) setSelectedSize(matchedSize);
    }
    if (pending.quantity > 0) {
      setQuantity(pending.quantity);
    }
  }, [product.id, product.slug, product.availableColors, product.availableSizes]);

  // Automatically complete pending Add to Cart once user session is authenticated
  useEffect(() => {
    if (!isUserSignedIn) return;
    if (!authInitialized && !customerInitialized) return;

    const claimed = claimPendingCartAction(
      (p) => p.productId === product.id || p.productSlug === product.slug
    );
    if (!claimed) return;

    let active = true;
    (async () => {
      try {
        const res = await addItemToCart({
          productId: claimed.productId || product.id,
          variantId: claimed.variantId,
          quantity: claimed.quantity || 1,
        });
        if (!active || !res) return;
        if (res.cappedToStock) {
          toast.info('Product added to your cart (quantity adjusted to available stock).');
        } else {
          toast.success('Product added to your cart successfully.');
        }
      } catch (err) {
        if (active) {
          toast.error(err?.message || 'Unable to add the selected product to your cart.');
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [
    isUserSignedIn,
    authInitialized,
    customerInitialized,
    product.id,
    product.slug,
    addItemToCart,
  ]);

  // Check if a color is completely out of stock across all its sizes
  const isColorOutOfStock = useCallback(
    (colorId) => {
      const colorVariants = product.variants?.filter((v) => v.colorId === colorId) || [];
      if (colorVariants.length === 0) return false;
      return colorVariants.every((v) => (v.stock || 0) <= 0);
    },
    [product.variants]
  );

  // Check if total remaining stock for a color is low (1..3 units)
  const isColorLowStock = useCallback(
    (colorId) => {
      const colorVariants = product.variants?.filter((v) => v.colorId === colorId) || [];
      const total = colorVariants.reduce((sum, v) => sum + (v.stock || 0), 0);
      return total > 0 && total <= 3;
    },
    [product.variants]
  );

  // Active color-variant metadata (color-specific title, short description, slug, and sizes)
  const activeColorMeta = useMemo(() => {
    if (!selectedColor) return null;
    return product.colorVariants?.find((cv) => cv.colorId === selectedColor.id) || null;
  }, [product.colorVariants, selectedColor]);

  const displayTitle = activeColorMeta?.title || product.name;
  const displayShortDescription = activeColorMeta?.shortDescription || product.shortDescription;

  const activeColorSizes = useMemo(() => {
    if (activeColorMeta?.availableSizes?.length) return activeColorMeta.availableSizes;
    if (!selectedColor) return product.availableSizes || [];
    const colorSizeIds = new Set(
      (product.variants || [])
        .filter((v) => v.colorId === selectedColor.id)
        .map((v) => v.sizeId)
    );
    return (product.availableSizes || []).filter((s) => colorSizeIds.has(s.id));
  }, [activeColorMeta, selectedColor, product.variants, product.availableSizes]);

  // Handle color change with smooth transition, URL update, size sync & stock clamping
  const handleSelectColor = (col) => {
    setSelectedColor(col);
    setActiveImageIndex(0);
    setIsVideoActive(false);

    const nextColorMeta = product.colorVariants?.find((cv) => cv.colorId === col.id);
    if (typeof window !== 'undefined' && nextColorMeta?.slug) {
      const targetHref = nextColorMeta.slug.includes('?')
        ? `/product/${nextColorMeta.slug}`
        : `/product/${nextColorMeta.slug}`;
      window.history.replaceState(null, '', targetHref);
    }

    const colSizes =
      nextColorMeta?.availableSizes ||
      (product.availableSizes || []).filter((s) =>
        product.variants?.some((item) => item.colorId === col.id && item.sizeId === s.id)
      );

    const matchingCurrentSize = product.variants?.find(
      (v) => v.colorId === col.id && v.sizeId === selectedSize?.id
    );

    if (matchingCurrentSize && matchingCurrentSize.stock > 0) {
      setQuantity((prev) => Math.max(1, Math.min(prev, matchingCurrentSize.stock)));
      return;
    }

    const firstAvailableSize = colSizes.find((s) => {
      const v = product.variants?.find(
        (item) => item.colorId === col.id && item.sizeId === s.id
      );
      return (v?.stock || 0) > 0;
    });

    const firstDefinedSize = colSizes[0];
    const nextSize = firstAvailableSize || firstDefinedSize || null;
    setSelectedSize(nextSize);
    if (nextSize) {
      const nextVariantStock =
        product.variants?.find(
          (v) => v.colorId === col.id && v.sizeId === nextSize.id
        )?.stock || 1;
      setQuantity((prev) => Math.max(1, Math.min(prev, nextVariantStock)));
    }
  };

  const handleSelectSize = (sizeObj) => {
    setSelectedSize(sizeObj);
    const nextStock =
      product.variants?.find(
        (v) => v.colorId === selectedColor?.id && v.sizeId === sizeObj.id
      )?.stock || 1;
    setQuantity((prev) => Math.max(1, Math.min(prev, nextStock)));
  };

  // Filter gallery images strictly by selected color (fallback only to untagged general photos, never another color)
  const displayImages = useMemo(() => {
    if (!product.images || product.images.length === 0) {
      return [
        {
          id: 'placeholder',
          url: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1200&h=1600&q=85',
          altText: displayTitle,
        },
      ];
    }
    if (selectedColor) {
      const colorImages = product.images.filter(
        (img) => img.colorId === selectedColor.id
      );
      if (colorImages.length > 0) return colorImages;
      const generalImages = product.images.filter((img) => !img.colorId);
      if (generalImages.length > 0) return generalImages;
    }
    return product.images;
  }, [product.images, selectedColor, displayTitle]);

  // Helper to get descriptive view label for gallery images
  const getViewLabel = (img, idx) => {
    if (img?.altText) {
      if (/front/i.test(img.altText)) return 'Front View';
      if (/side|angle|profile/i.test(img.altText)) return 'Side View';
      if (/back/i.test(img.altText)) return 'Back View';
      if (/detail|fabric|print|gota|zari|lace/i.test(img.altText)) return 'Fabric Detail';
      if (/flare|twirl|ghera/i.test(img.altText)) return 'Flare Twirl';
    }
    return `View ${idx + 1}`;
  };

  // Current active variant based on selectedColor + selectedSize
  const currentVariant = useMemo(() => {
    if (!selectedColor || !selectedSize || !product.variants) return null;
    return product.variants.find(
      (v) => v.colorId === selectedColor.id && v.sizeId === selectedSize.id
    );
  }, [product.variants, selectedColor, selectedSize]);

  const stock = currentVariant ? currentVariant.stock : 0;
  const isOutOfStock = stock <= 0;
  const isLowStock = stock > 0 && stock <= 3;

  // Active price (priceOverride if set, otherwise basePrice)
  const effectivePrice = currentVariant?.priceOverride
    ? Number(currentVariant.priceOverride)
    : Number(product.basePrice);

  const { finalPrice, percentOff } = computeProductPricing(
    effectivePrice,
    product.discountType,
    product.discountValue
  );
  const showDiscountOnScreen = product.showDiscountOnScreen !== false;

  const buildSelectedCartItem = () => ({
    productId: product.id,
    variantId: currentVariant?.id,
    name: displayTitle,
    title: displayTitle,
    slug: activeColorMeta?.slug || product.slug,
    sku: currentVariant?.sku || product.sku,
    color: selectedColor?.name || '',
    colorName: selectedColor?.name || '',
    size: selectedSize?.name || '',
    sizeName: selectedSize?.name || '',
    price: finalPrice,
    image: displayImages[0]?.url,
    quantity: stock > 0 ? Math.min(quantity, stock) : quantity,
  });

  const redirectUnauthenticatedToLogin = (targetReturnPath = pathname || `/product/${product.slug}`, targetRedirectParam = pathname || `/product/${product.slug}`) => {
    savePendingCartAction({
      productId: product.id,
      variantId: currentVariant?.id,
      productSlug: product.slug,
      colorId: selectedColor?.id,
      colorName: selectedColor?.name,
      sizeId: selectedSize?.id,
      sizeName: selectedSize?.name,
      quantity,
      name: product.name,
      price: finalPrice,
      image: displayImages[0]?.url,
      sku: currentVariant?.sku || product.sku,
      returnPath: targetReturnPath,
    });
    toast.info('Please login to add products to your cart.');
    router.push(`/login?redirect=${encodeURIComponent(targetRedirectParam)}`);
  };

  const validateVariantSelection = () => {
    if (product.availableColors?.length > 0 && !selectedColor) {
      toast.error('Please select a colour before adding to cart.');
      return false;
    }
    if (activeColorSizes.length > 0 && !selectedSize) {
      toast.error('Please select a size before adding to cart.');
      return false;
    }
    if (!currentVariant || isOutOfStock) {
      toast.error('Please select an in-stock colour and size.');
      return false;
    }
    return true;
  };

  // Handle Add to Cart (strictly authenticated; guest redirects to Login and preserves selection)
  const handleAddToCart = async () => {
    if (!validateVariantSelection()) return;

    if (!isUserSignedIn) {
      redirectUnauthenticatedToLogin();
      return;
    }

    try {
      const res = await addItemToCart(buildSelectedCartItem());
      if (!res) return;
      if (res.cappedToStock) {
        toast.info('Product added to your cart (quantity adjusted to available stock).');
      } else {
        toast.success('Product added to your cart successfully.');
      }
      openCart();
    } catch (err) {
      if (err?.status === 401) {
        redirectUnauthenticatedToLogin();
        return;
      }
      toast.error(err?.message || 'Unable to add product to cart. Please try again.');
    }
  };

  // Handle Book Order Now (redirects to /login if not logged in, adds after login)
  const handleBookOrderNow = async () => {
    if (!validateVariantSelection()) return;

    if (!isUserSignedIn) {
      redirectUnauthenticatedToLogin('/checkout', '/checkout');
      return;
    }

    try {
      await addItemToCart(buildSelectedCartItem());
      router.push('/checkout');
    } catch (err) {
      if (err?.status === 401) {
        redirectUnauthenticatedToLogin('/checkout', '/checkout');
        return;
      }
      toast.error(err?.message || 'Unable to proceed to checkout. Please try again.');
    }
  };

  // WhatsApp Enquiry Link
  const handleWhatsAppEnquiry = () => {
    const pageUrl = typeof window !== 'undefined' ? window.location.href : '';
    const message = `Hello Muskan Collection! I am interested in *${displayTitle}* (SKU: ${
      currentVariant?.sku || product.sku
    }).\nSelected Color: ${selectedColor?.name || 'Default'}\nSelected Size: ${
      selectedSize?.name || 'Default'
    }\nPrice: ${formatINR(finalPrice)}\nLink: ${pageUrl}`;

    window.open(
      `https://wa.me/919829356967?text=${encodeURIComponent(message)}`,
      '_blank'
    );
  };

  // PIN Code check
  const handlePincodeCheck = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pincode.trim())) {
      toast.error('Please enter a valid 6-digit Indian PIN code');
      return;
    }

    setIsCheckingPincode(true);
    try {
      const res = await checkDeliveryPincode(pincode.trim());
      setPincodeStatus(res.data);
    } catch (err) {
      toast.error(err.message || 'Failed to check serviceability');
    } finally {
      setIsCheckingPincode(false);
    }
  };

  // Lens Zoom Mouse Move Handler
  const handleMouseMove = (e) => {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 100;
    const y = ((e.clientY - top) / height) * 100;
    setZoomPos({ x, y });
  };

  // Share action
  const handleShare = () => {
    if (typeof window !== 'undefined' && navigator.share) {
      navigator.share({
        title: product.name,
        text: `Look at this gorgeous piece from Muskan Collection: ${product.name}`,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast.success('Product link copied to clipboard!');
    }
  };

  return (
    <div className="bg-[var(--bg)] min-h-screen py-8 sm:py-12 pb-40 lg:pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb Navigation */}
        <nav className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mb-6 overflow-x-auto whitespace-nowrap">
          <Link href="/" className="hover:text-[var(--text-primary)] transition-colors">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
          {product.category && (
            <>
              <Link
                href={`/category/${product.category.slug}`}
                className="hover:text-[var(--text-primary)] transition-colors"
              >
                {product.category.name}
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
            </>
          )}
          <span className="font-semibold text-[var(--text-primary)] truncate">{displayTitle}</span>
        </nav>

        {/* Main 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start mb-16">
          {/* LEFT: Image Gallery (Thumbnail Strip + Main Large Image) */}
          <div className="lg:col-span-7 flex flex-col gap-4 lg:sticky lg:top-28 min-w-0">
            <div className="flex flex-col-reverse sm:flex-row gap-4 relative">
              {/* Vertical Thumbnail Strip */}
              <div className="flex sm:flex-col gap-3 overflow-x-auto sm:overflow-y-auto sm:max-h-[620px] scrollbar-none py-1 sm:py-0">
                {displayImages.map((img, idx) => {
                  const label = getViewLabel(img, idx);
                  return (
                    <button
                      key={img.id || idx}
                      type="button"
                      onClick={() => {
                        setActiveImageIndex(idx);
                        setIsVideoActive(false);
                      }}
                      className={`relative w-16 h-20 sm:w-20 sm:h-24 rounded-lg overflow-hidden border-2 shrink-0 transition-all group ${
                        !isVideoActive && activeImageIndex === idx
                          ? 'border-burgundy shadow-sm ring-2 ring-burgundy/40 scale-102'
                          : 'border-rose-light hover:border-rose-gold opacity-75 hover:opacity-100'
                      }`}
                      title={label}
                    >
                      <Image
                        src={img.url}
                        alt={`${product.name} - ${label}`}
                        fill
                        unoptimized={String(img.url || '').startsWith('/uploads')}
                        className="object-cover object-top"
                        sizes="80px"
                      />
                      <span className="absolute bottom-0 inset-x-0 bg-black/80 backdrop-blur-xs text-xs text-[#F5F1EA] py-0.5 text-center truncate px-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {label}
                      </span>
                    </button>
                  );
                })}

                {/* Optional 1 Video Thumbnail */}
                {productVideo && (
                  <button
                    type="button"
                    onClick={() => setIsVideoActive(true)}
                    className={`relative w-16 h-20 sm:w-20 sm:h-24 rounded-lg overflow-hidden border-2 shrink-0 transition-all group flex flex-col items-center justify-center bg-[#1A1817] ${
                      isVideoActive
                        ? 'border-[var(--text-primary)] shadow-sm ring-2 ring-[var(--gold)]/40'
                        : 'border-[var(--line)] hover:border-[var(--gold)]'
                    }`}
                    title="Play product video"
                  >
                    {productVideo.thumbnail || displayImages[0]?.url ? (
                      <Image
                        src={productVideo.thumbnail || displayImages[0]?.url}
                        alt={`${product.name} video thumbnail`}
                        fill
                        unoptimized={String(productVideo.thumbnail || displayImages[0]?.url || '').startsWith('/uploads')}
                        className="object-cover object-top opacity-70 group-hover:opacity-55 transition-opacity"
                        sizes="80px"
                      />
                    ) : null}
                    <div className="relative z-10 w-7 h-7 rounded-full bg-[#111111]/90 text-[#F5F1EA] flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </div>
                    <span className="relative z-10 text-xs font-bold uppercase tracking-wider text-[#F5F1EA] mt-1 drop-shadow-sm">
                      Video
                    </span>
                  </button>
                )}
              </div>

              {/* Large Main Viewer: Video Player or Amazon Zoomable Image */}
              {isVideoActive && productVideo ? (
                <div className="relative flex-1 aspect-[3/4] rounded-2xl overflow-hidden bg-black border border-rose-light/80 shadow-rose flex items-center justify-center">
                  <video
                    src={productVideo.url}
                    controls
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div
                  className="relative flex-1 aspect-[3/4] rounded-2xl overflow-hidden bg-blush/30 border border-rose-light/80 shadow-rose cursor-crosshair group"
                  onMouseEnter={() => setIsZoomed(true)}
                  onMouseLeave={() => setIsZoomed(false)}
                  onMouseMove={handleMouseMove}
                  onClick={() => setIsZoomModalOpen(true)}
                  title="Click to open full zoom view"
                >
                  <Image
                    src={displayImages[activeImageIndex]?.url || displayImages[0]?.url}
                    alt={product.name}
                    fill
                    priority
                    unoptimized={String(displayImages[activeImageIndex]?.url || displayImages[0]?.url || '').startsWith('/uploads')}
                    className={`object-cover object-top transition-transform duration-200 ${
                      isZoomed ? 'scale-110 xl:scale-100' : 'scale-100'
                    }`}
                    style={
                      isZoomed
                        ? {
                            transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                          }
                        : undefined
                    }
                    sizes="(max-width: 1024px) 100vw, 55vw"
                  />

                  {/* Amazon-Style Lens Rectangle Overlay (Desktop XL) */}
                  {isZoomed && !isVideoActive && (
                    <div
                      className="hidden xl:block absolute w-36 h-44 border-2 border-burgundy/70 bg-burgundy/15 pointer-events-none rounded-lg shadow-sm z-20 backdrop-blur-[0.5px]"
                      style={{
                        left: `clamp(0px, calc(${zoomPos.x}% - 72px), calc(100% - 144px))`,
                        top: `clamp(0px, calc(${zoomPos.y}% - 88px), calc(100% - 176px))`,
                      }}
                    />
                  )}

                  {/* Top Corner View Tag */}
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[var(--surface)]/95 backdrop-blur-sm text-xs font-semibold text-[var(--text-primary)] border border-[var(--line)] uppercase tracking-wider shadow-xs pointer-events-none z-10">
                    {getViewLabel(displayImages[activeImageIndex] || displayImages[0], activeImageIndex)}
                  </div>

                  {/* Amazon-Style Magnification Flyout Panel (Desktop XL) */}
                  {isZoomed && !isVideoActive && (
                    <div className="hidden xl:block absolute left-[103%] top-0 w-[520px] h-[550px] z-40 bg-[var(--surface)] border-2 border-[var(--line)] rounded-2xl overflow-hidden shadow-2xl pointer-events-none">
                      <div
                        className="w-full h-full relative"
                        style={{
                          backgroundImage: `url(${displayImages[activeImageIndex]?.url || displayImages[0]?.url})`,
                          backgroundPosition: `${zoomPos.x}% ${zoomPos.y}%`,
                          backgroundSize: '280%',
                          backgroundRepeat: 'no-repeat',
                        }}
                      />
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/80 backdrop-blur-sm text-xs text-[#F5F1EA] font-semibold flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-champagne" />
                        <span>2.8x Fabric Inspection</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quick Color Switcher Under Gallery */}
            <GalleryColorVariantCards
              availableColors={product.availableColors}
              selectedColor={selectedColor}
              onSelectColor={handleSelectColor}
              isColorOutOfStock={isColorOutOfStock}
              isColorLowStock={isColorLowStock}
              images={product.images}
            />
          </div>

          {/* RIGHT: Product Details & Controls */}
          <div className="lg:col-span-5 flex flex-col space-y-6">
            {/* Brand, Action Row & Title */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs uppercase tracking-[0.08em] text-[var(--text-label)] font-semibold bg-[var(--surface-raised)] px-3 py-1 rounded-full border border-[var(--border)]">
                    Couture
                  </span>
                  {(currentVariant?.sku || product.sku) && (
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">
                      SKU: {currentVariant?.sku || product.sku}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleShare}
                    className="w-10 h-10 grid place-items-center rounded-full bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-heading)] transition-colors border border-[var(--border)]"
                    title="Share design"
                    aria-label="Share design"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => toggleWishlist(product)}
                    className="w-10 h-10 grid place-items-center rounded-full bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors border border-[var(--border)]"
                    title={isInWishlist ? 'Remove from wishlist' : 'Add to wishlist'}
                    aria-label={isInWishlist ? 'Remove from wishlist' : 'Add to wishlist'}
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        isInWishlist ? 'fill-[var(--accent)] text-[var(--accent)]' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              <h1 className="font-serif text-[clamp(32px,3.2vw,42px)] font-semibold text-[var(--text-heading)] leading-tight">
                {displayTitle}
              </h1>

              {displayShortDescription && (
                <p className="text-[15px] text-[var(--text-body)] font-normal mt-2 leading-[1.7]">
                  {displayShortDescription}
                </p>
              )}
            </div>

            {/* Price Block */}
            <ProductPriceBlock
              effectivePrice={effectivePrice}
              discountType={product.discountType}
              discountValue={product.discountValue}
              showDiscountOnScreen={showDiscountOnScreen}
            />

            {/* Variant Swatches, Size Chips & Quantity Stepper */}
            <ProductVariantControls
              availableColors={product.availableColors}
              availableSizes={activeColorSizes}
              variants={product.variants}
              selectedColor={selectedColor}
              selectedSize={selectedSize}
              onSelectColor={handleSelectColor}
              onSelectSize={handleSelectSize}
              onOpenSizeGuide={() => setIsSizeGuideOpen(true)}
              isColorOutOfStock={isColorOutOfStock}
              quantity={quantity}
              stock={stock}
              onChangeQuantity={setQuantity}
            />

            {/* Action Buttons: Accent CTA (Add to Cart), Book Order Now & WhatsApp Enquiry */}
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  onClick={handleAddToCart}
                  disabled={isOutOfStock}
                  className="btn-accent w-full"
                >
                  {isOutOfStock ? 'Currently Sold Out' : 'Add to Cart'}
                </button>

                <button
                  onClick={handleBookOrderNow}
                  disabled={isOutOfStock}
                  className="btn-primary w-full"
                >
                  Book Order Now
                </button>
              </div>

              {/* Ticket-Notched Coupon & Store Appointment Offer Strips */}
              <ProductOfferStrips
                showDiscountOnScreen={showDiscountOnScreen}
                percentOff={percentOff}
                activeCoupon={matchedActiveCoupon}
                customOfferText={product.offerStripText || null}
                customCouponCode={productCouponCode || null}
                shopSettings={shippingSettings}
              />

              <button
                onClick={handleWhatsAppEnquiry}
                className="w-full py-3.5 rounded-lg bg-[#1F8B4C] hover:bg-[#19753F] text-white text-[13px] font-semibold uppercase tracking-[0.1em] transition-colors flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 stroke-[1.8]" />
                <span>Enquire on WhatsApp</span>
              </button>

              <div className="text-center pt-1">
                <button
                  onClick={handleWhatsAppEnquiry}
                  className="text-sm text-[var(--accent-soft)] hover:underline inline-flex items-center gap-1.5 font-medium"
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>Ask for Custom Stitching or Sizing Details</span>
                </button>
              </div>
            </div>

            {/* Delivery PIN Code Serviceability Check */}
            <div className="pt-4 border-t border-[var(--border)] space-y-2.5">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.08em] font-semibold text-[var(--text-label)]">
                <span>Check Delivery</span>
                <span className="text-xs font-medium normal-case tracking-normal text-[var(--success-text)]">
                  {product.freeDelivery || product.applyDeliveryCharge === false
                    ? 'Free delivery on this product'
                    : shippingSettings?.freeShippingEnabled && Number(shippingSettings?.freeShippingThreshold) > 0
                    ? `Free delivery over ${formatINR(shippingSettings.freeShippingThreshold)}`
                    : shippingSettings
                    ? `Delivery charge: ${formatINR(shippingSettings.defaultDeliveryCharge ?? 0)}`
                    : 'Pan-India delivery'}
                </span>
              </div>
              <form onSubmit={handlePincodeCheck} className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="Enter 6-digit PIN code"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] flex-1 px-3.5 py-2.5 rounded-lg text-[15px]"
                />
                <button
                  type="submit"
                  disabled={isCheckingPincode}
                  className="btn-secondary py-2.5 px-5 text-xs"
                >
                  {isCheckingPincode ? 'Checking...' : 'Check'}
                </button>
              </form>

              {pincodeStatus && (
                <div
                  className={`p-3 rounded-lg text-xs mt-2 ${
                    pincodeStatus.serviceable
                      ? 'bg-[var(--success-bg)] text-[var(--success-text)] border border-emerald-400/30'
                      : 'bg-[var(--danger-bg)] text-[var(--danger-text)] border border-rose-400/30'
                  }`}
                >
                  <p className="font-semibold">{pincodeStatus.message}</p>
                  {pincodeStatus.serviceable && (
                    <p className="text-xs mt-0.5">
                      Estimated Delivery: {pincodeStatus.estimatedDays} via{' '}
                      {pincodeStatus.courierPartner}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Trust Badges Strip */}
            <ProductTrustBadges />
          </div>
        </div>

        {/* TABBED SPECIFICATIONS SECTION */}
        <ProductTabs activeTab={activeTab} onChangeTab={setActiveTab}>
          <ProductDetailsGrid product={product} activeTab={activeTab} />
        </ProductTabs>

        {/* RELATED PRODUCTS ("You May Also Adore") */}
        {product.relatedProducts && product.relatedProducts.length > 0 && (
          <div className="mb-14">
            <div className="text-center mb-10">
              <h2 className="font-serif text-[clamp(24px,3vw,28px)] font-semibold text-[var(--text-heading-sub)] tracking-[0.02em]">
                You May Also Adore
              </h2>
              <p className="font-serif italic text-[15px] text-[var(--text-muted)] mt-1">
                Coordinating heirlooms from our atelier
              </p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
              {product.relatedProducts.map((rel) => (
                <ProductCard key={rel.listingKey || rel.id} product={rel} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Sticky Bottom Add to Cart / Buy Now Bar */}
      <MobileStickyBar
        price={finalPrice}
        isOutOfStock={isOutOfStock}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBookOrderNow}
      />

      {/* Amazon-Style Interactive Fullscreen Zoom Modal */}
      <InteractiveZoomModal
        isOpen={isZoomModalOpen}
        onClose={() => setIsZoomModalOpen(false)}
        images={displayImages}
        activeImageIndex={activeImageIndex}
        setActiveImageIndex={setActiveImageIndex}
        productName={displayTitle}
        colorName={selectedColor?.name || ''}
      />

      {/* Size Guide Modal */}
      <SizeGuideModal
        isOpen={isSizeGuideOpen}
        onClose={() => setIsSizeGuideOpen(false)}
      />

      {/* JSON-LD Schema for Google Rich Snippets */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonForScript({
            '@context': 'https://schema.org/',
            '@type': 'Product',
            name: displayTitle,
            image: displayImages.map((img) => img.url),
            description: displayShortDescription || product.description,
            sku: product.sku,
            brand: {
              '@type': 'Brand',
              name: 'Muskan Collection',
            },
            offers: {
              '@type': 'Offer',
              priceCurrency: 'INR',
              price: effectivePrice,
              availability:
                stock > 0
                  ? 'https://schema.org/InStock'
                  : 'https://schema.org/OutOfStock',
              seller: {
                '@type': 'Organization',
                name: 'Muskan Collection',
              },
            },
          }),
        }}
      />
    </div>
  );
}
