'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  Truck,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useCartStore } from '@/store/cartStore';
import { useCustomerStore } from '@/store/customerStore';
import { useAuthStore } from '@/store/authStore';
import { formatINR, formatINRPrecise } from '@/lib/utils';
import {
  validateCoupon,
  initiateRazorpayCheckout,
  verifyRazorpayPayment,
} from '@/services/order.service';
import { calculateShippingRate } from '@/services/product.service';
import { getSettings } from '@/services/settings.service';
import { formatDeliveryLabel, previewDeliveryCharge } from '@/lib/shipping';
import { getPendingCartAction } from '@/lib/pendingCartAction';
import { toast } from 'sonner';

const checkoutSchema = z.object({
  customerName: z
    .string()
    .min(2, 'Please enter your full name (minimum 2 characters)'),
  customerPhone: z
    .string()
    .regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian mobile number (e.g. 9890146340)'),
  customerEmail: z
    .string()
    .email('Please enter a valid email address')
    .optional()
    .or(z.literal('')),
  shippingAddress: z
    .string()
    .min(10, 'Please enter complete house/street address and landmark (min 10 characters)'),
  city: z.string().min(2, 'Please enter your city / town'),
  state: z.string().min(2, 'Please enter or select your state'),
  pincode: z.string().regex(/^\d{6}$/, 'Please enter a valid 6-digit Indian PIN code'),
  notes: z.string().max(500, 'Notes must be less than 500 characters').optional(),
});

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa',
  'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland',
  'North East', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Delhi NCR', 'Jammu & Kashmir',
];

const ONLINE_METHOD_HIGHLIGHTS = [
  { id: 'upi', label: 'UPI (QR & Intent)', sub: 'GPay, PhonePe, Paytm', icon: Smartphone },
  { id: 'card', label: 'Credit / Debit Cards', sub: 'Visa, Mastercard, RuPay', icon: CreditCard },
  { id: 'netbanking', label: 'Netbanking', sub: 'All major Indian banks', icon: Landmark },
  { id: 'wallets', label: 'Wallets, EMI & Pay Later', sub: 'Amazon Pay, Simpl, Cards EMI', icon: Wallet },
];

export default function CheckoutPage() {
  const router = useRouter();
  const items = useCartStore((state) => state.items);
  const cartInitialized = useCartStore((state) => state.initialized);
  const cartLoading = useCartStore((state) => state.loading);
  const cartAdding = useCartStore((state) => state.adding);
  const clearCart = useCartStore((state) => state.clearCart);
  const getSubtotal = useCartStore((state) => state.getSubtotal);

  const customer = useCustomerStore((state) => state.customer);
  const isAuthenticated = useCustomerStore((state) => state.isAuthenticated);
  const initialized = useCustomerStore((state) => state.initialized);
  const hydrateSession = useCustomerStore((state) => state.hydrateSession);
  const authInitialized = useAuthStore((state) => state.initialized);
  const authAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponInput, setCouponInput] = useState('');
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [checkingPincode, setCheckingPincode] = useState(false);
  const [deliveryInfo, setDeliveryInfo] = useState(null);
  const [shippingSettings, setShippingSettings] = useState(null);
  const [selectedCourierId, setSelectedCourierId] = useState('');
  const [courierFilter, setCourierFilter] = useState('all'); // 'all' | '1kg'
  const skipCartRedirectRef = useRef(false);
  const urlCouponAppliedRef = useRef('');

  useEffect(() => {
    getSettings()
      .then((s) => {
        if (s) setShippingSettings(s);
      })
      .catch(() => {});
  }, []);

  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      if (typeof window !== 'undefined' && window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const subtotal = getSubtotal();
  const previewBreakdown = previewDeliveryCharge({
    items,
    settings: shippingSettings || deliveryInfo || null,
  });
  const activeDeliveryBreakdown = deliveryInfo?.deliveryBreakdown || previewBreakdown;
  const freeShippingEnabled = Boolean(
    activeDeliveryBreakdown?.freeShippingEnabled ?? shippingSettings?.freeShippingEnabled ?? true
  );
  const freeShippingThreshold = Number(
    activeDeliveryBreakdown?.freeShippingThreshold ??
      deliveryInfo?.freeShippingThreshold ??
      shippingSettings?.freeShippingThreshold ??
      0
  );
  const shippingChargeModeLabel =
    activeDeliveryBreakdown?.shippingChargeModeLabel ||
    deliveryInfo?.shippingChargeModeLabel ||
    'Per Product Unit';
  const isFreeShipping =
    items.length === 0 ? true : Boolean(activeDeliveryBreakdown?.isFreeShipping);
  const availableCouriers = Array.isArray(deliveryInfo?.availableCouriers)
    ? deliveryInfo.availableCouriers
    : [];
  const activeCourier =
    availableCouriers.find((c) => String(c.courierId) === String(selectedCourierId)) ||
    deliveryInfo?.selectedCourier ||
    availableCouriers[0] ||
    null;
  const shippingCharge =
    items.length === 0 ? 0 : Number(activeDeliveryBreakdown?.deliveryCharge ?? 0);
  const discountAmount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const grandTotal = Math.max(0, subtotal - discountAmount + shippingCharge);
  const amountRemainingForFreeShipping = freeShippingEnabled
    ? Math.max(0, Number(activeDeliveryBreakdown?.amountRemainingForFreeShipping ?? (freeShippingThreshold - subtotal)))
    : 0;
  const lineBreakdownMap = new Map(
    (activeDeliveryBreakdown?.items || []).map((line) => [line.variantId || line.productId, line])
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    setValue,
    getValues,
  } = useForm({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      shippingAddress: '',
      city: '',
      state: 'Maharashtra',
      pincode: '',
      notes: '',
    },
  });

  const phoneValue = watch('customerPhone');
  const pincodeValue = watch('pincode');

  const runPincodeCheck = useCallback(
    async (pin, silent = false) => {
      const cleanPin = String(pin || '').trim();
      if (!/^\d{6}$/.test(cleanPin)) {
        if (!silent) toast.error('Please enter a valid 6-digit Indian PIN code.');
        return;
      }

      setCheckingPincode(true);
      try {
        const res = await calculateShippingRate({
          pincode: cleanPin,
          subtotal,
          paymentMethod: 'ONLINE',
          couponCode: appliedCoupon?.code || null,
          customerPhone: getValues('customerPhone') || null,
          items: items.map((i) => ({
            variantId: i.variantId,
            productId: i.productId,
            quantity: i.quantity || 1,
          })),
          courierId: selectedCourierId || null,
        });
        setDeliveryInfo(res);
        if (res?.courierId) {
          setSelectedCourierId(String(res.courierId));
        } else if (Array.isArray(res?.availableCouriers) && res.availableCouriers.length > 0) {
          setSelectedCourierId(String(res.availableCouriers[0].courierId));
        } else {
          setSelectedCourierId('');
        }

        if (res?.serviceable) {
          if (res.city && !getValues('city')?.trim()) {
            setValue('city', res.city, { shouldValidate: true });
          }
          if (res.state && INDIAN_STATES.includes(res.state)) {
            setValue('state', res.state, { shouldValidate: true });
          }
          if (!silent) {
            toast.success(`Delivery available to ${cleanPin} (${res.estimatedDays})`);
          }
        } else if (!silent) {
          toast.error(res?.message || `Delivery not available to PIN ${cleanPin}`);
        }
      } catch (err) {
        if (!silent) toast.error(err.message || 'Could not verify PIN code serviceability.');
      } finally {
        setCheckingPincode(false);
      }
    },
    [subtotal, items, selectedCourierId, appliedCoupon, getValues, setValue]
  );

  useEffect(() => {
    if (/^\d{6}$/.test(String(pincodeValue || '').trim())) {
      const timer = setTimeout(() => {
        runPincodeCheck(pincodeValue, true);
      }, 350);
      return () => clearTimeout(timer);
    } else {
      setDeliveryInfo(null);
    }
  }, [pincodeValue, subtotal, runPincodeCheck]);

  useEffect(() => {
    if (!authInitialized) return;
    if (!initialized) {
      hydrateSession();
    } else if (authAuthenticated && !isAuthenticated) {
      hydrateSession();
    } else if (!isAuthenticated && !authAuthenticated) {
      toast.info('Please sign in to your account to proceed to checkout.');
      router.replace('/login?redirect=/checkout');
    }
  }, [authInitialized, authAuthenticated, initialized, isAuthenticated, hydrateSession, router]);

  useEffect(() => {
    if (!customer) return;
    if (customer.name && !getValues('customerName')) setValue('customerName', customer.name);
    if (customer.phone && !getValues('customerPhone')) setValue('customerPhone', customer.phone);
    if (customer.email && !getValues('customerEmail')) setValue('customerEmail', customer.email);
    if (customer.address && !getValues('shippingAddress')) setValue('shippingAddress', customer.address);
    if (customer.city && !getValues('city')) setValue('city', customer.city);
    if (customer.state && INDIAN_STATES.includes(customer.state)) setValue('state', customer.state);
    if (customer.pincode && !getValues('pincode')) setValue('pincode', customer.pincode);
  }, [customer, getValues, setValue]);

  useEffect(() => {
    if (
      !skipCartRedirectRef.current &&
      cartInitialized &&
      !cartLoading &&
      !cartAdding &&
      !getPendingCartAction() &&
      items.length === 0 &&
      !isSubmitting
    ) {
      router.push('/cart');
    }
  }, [cartInitialized, cartLoading, cartAdding, items, router, isSubmitting]);

  useEffect(() => {
    if (typeof window === 'undefined' || !subtotal) return;
    const params = new URLSearchParams(window.location.search);
    const couponFromUrl = String(params.get('coupon') || '').trim().toUpperCase();
    if (!couponFromUrl || urlCouponAppliedRef.current === couponFromUrl) return;
    urlCouponAppliedRef.current = couponFromUrl;
    setCouponInput(couponFromUrl);
    validateCoupon(couponFromUrl, subtotal, phoneValue)
      .then((data) => {
        setAppliedCoupon(data);
        toast.success(`Offer ${data.code} applied! Saved ₹${data.discountAmount.toLocaleString('en-IN')}`);
      })
      .catch(() => {
        // Leave coupon prefilled cleanly if minimum order requirement isn't met yet
      });
  }, [subtotal, phoneValue]);

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!couponInput.trim()) return;

    setIsValidatingCoupon(true);
    try {
      const data = await validateCoupon(couponInput.trim(), subtotal, phoneValue);
      setAppliedCoupon(data);
      toast.success(`Coupon ${data.code} applied! Saved ₹${data.discountAmount.toLocaleString('en-IN')}`);
      setCouponInput('');
    } catch (err) {
      toast.error(err.message || 'Invalid coupon code');
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    toast.info('Coupon removed');
  };

  const onSubmit = async (formData) => {
    if (items.length === 0) {
      toast.error('Your shopping bag is empty');
      return;
    }

    if (deliveryInfo && deliveryInfo.serviceable === false) {
      toast.error(deliveryInfo.message || 'Please enter a serviceable Indian PIN code.');
      return;
    }

    setIsSubmitting(true);
    try {
      const isLoaded = await loadRazorpayScript();
      if (!isLoaded) {
        toast.error(
          'Unable to connect to Razorpay payment gateway. Please check your internet connection and try again.'
        );
        setIsSubmitting(false);
        return;
      }

      const orderPayload = {
        customerName: formData.customerName.trim(),
        customerPhone: formData.customerPhone.trim(),
        customerEmail: formData.customerEmail?.trim() || null,
        shippingAddress: formData.shippingAddress.trim(),
        city: formData.city.trim(),
        state: formData.state.trim(),
        pincode: formData.pincode.trim(),
        notes: formData.notes?.trim() || null,
        couponCode: appliedCoupon ? appliedCoupon.code : null,
        selectedCourierId: activeCourier?.courierId || selectedCourierId || null,
        paymentMethod: 'ONLINE',
        items: items.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
        })),
      };

      const session = await initiateRazorpayCheckout(orderPayload);
      if (!session?.razorpayOrderId || !session?.checkoutToken) {
        throw new Error('Could not start Razorpay payment session. Please try again.');
      }

      const keyId =
        session.keyId ||
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
        '';

      const cleanPhone = formData.customerPhone.trim();

      const razorpayOptions = {
        key: keyId,
        amount: session.amount || Math.round(Number(session.total) * 100),
        currency: session.currency || 'INR',
        name: 'Muskan Collection',
        description: "Luxury Indian Women's Ethnic & Bridal Wear",
        image: '/logo/muskan-logo-square.png',
        order_id: session.razorpayOrderId,
        prefill: {
          name: formData.customerName.trim(),
          contact: cleanPhone,
          email: formData.customerEmail?.trim() || '',
        },
        method: {
          upi: true,
          card: true,
          netbanking: true,
          wallet: true,
          emi: true,
          paylater: true,
          cod: false,
        },
        config: {
          display: {
            hide: [{ method: 'cod' }],
            preferences: {
              show_default_blocks: true,
            },
          },
        },
        theme: {
          color: '#C2185B',
        },
        modal: {
          ondismiss: function () {
            toast.info('Payment was cancelled. Complete payment to place your order.');
          },
        },
        handler: async function (response) {
          try {
            toast.loading('Verifying payment & confirming your order...', { id: 'rzp-verify' });
            const verified = await verifyRazorpayPayment({
              checkoutToken: session.checkoutToken,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
              paymentMethod: 'ONLINE',
            });
            skipCartRedirectRef.current = true;
            toast.success(
              `Payment verified! Order #${verified?.orderNumber || ''} confirmed.`,
              { id: 'rzp-verify' }
            );
            clearCart();
            router.replace('/');
          } catch (verifyErr) {
            console.error('[Verification Error]', verifyErr);
            toast.error(
              verifyErr.message || 'Payment verification failed. Please contact boutique support.',
              { id: 'rzp-verify' }
            );
          }
        },
      };

      const rzp = new window.Razorpay(razorpayOptions);
      rzp.on('payment.failed', function (failure) {
        toast.error(failure.error?.description || 'Payment was declined or cancelled.');
      });
      rzp.open();
      setIsSubmitting(false);
      return;
    } catch (err) {
      console.error('[Checkout Error]', err);
      toast.error(err.message || 'Failed to initiate payment. Please review your details and try again.');
      setIsSubmitting(false);
    }
  };

  if (!initialized || !isAuthenticated || items.length === 0) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center bg-[var(--bg)] text-[var(--text-primary)] py-12 px-4">
        <div className="text-center space-y-3">
          <Loader2 className="w-7 h-7 text-[var(--nav-burgundy)] animate-spin mx-auto" />
          <p className="text-xs uppercase tracking-[0.18em] text-[var(--text-muted)]">
            {!initialized
              ? 'Verifying account session...'
              : !isAuthenticated
                ? 'Redirecting to sign in...'
                : 'Redirecting to your shopping bag...'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--bg)] text-[var(--text-primary)] min-h-screen pt-8 pb-24 lg:py-14 transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
        {/* Page Header & Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-8 border-b border-[var(--line)]">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--nav-burgundy)] mb-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>Secure Boutique Checkout</span>
            </span>
            <h1 className="font-serif text-[clamp(28px,3.6vw,42px)] font-normal text-[var(--text-heading)] leading-[1.1]">
              Complete Your Order
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1.5">
              Signed in as <span className="font-medium text-[var(--text-primary)]">{customer?.name || 'Patron'}</span> · Pan-India insured dispatch
            </p>
          </div>

          <div className="inline-flex items-center gap-2 self-start sm:self-auto px-3.5 py-2 rounded-full bg-[var(--nav-bg)] border border-[var(--nav-border)] text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="w-4 h-4 text-[var(--nav-burgundy)]" />
            <span>
              {isFreeShipping
                ? 'Free Delivery Unlocked'
                : freeShippingEnabled && freeShippingThreshold > 0
                ? `Free delivery on orders above ${formatINR(freeShippingThreshold)}`
                : `Delivery: ${shippingChargeModeLabel}`}
            </span>
          </div>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-start"
        >
          {/* Left Column: Delivery Information + Payment Options */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            {/* Card 1: Contact & Delivery Information */}
            <section
              id="checkout-address"
              className="bg-[var(--surface)] rounded-2xl border border-[var(--border)] shadow-[0_6px_24px_-12px_rgba(17,17,17,0.08)] p-5 sm:p-7 space-y-6"
            >
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--line)]">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[var(--nav-blush-bg)] border border-[var(--nav-border)] text-[var(--nav-burgundy)] grid place-items-center shrink-0">
                    <MapPin className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="font-serif text-xl sm:text-2xl font-normal text-[var(--text-heading)]">
                      Delivery Information
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Enter recipient contact details and shipping address
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[11px] font-medium text-[var(--text-muted)]">
                  Step 1 of 2
                </span>
              </div>

              {/* Contact Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="checkout-name"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Full Name <span className="text-[var(--nav-burgundy)]">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="checkout-name"
                      type="text"
                      {...register('customerName')}
                      placeholder="Ananya Sharma"
                      className={`bg-[var(--input-bg)] text-[var(--input-text)] placeholder:text-[var(--input-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--input-ring)] transition-colors border w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm ${
                        errors.customerName
                          ? 'border-red-500 focus:border-red-600'
                          : 'border-[var(--input-border)] focus:border-[var(--input-border-focus)]'
                      }`}
                    />
                  </div>
                  {errors.customerName && (
                    <p className="text-xs text-red-600 mt-1">{errors.customerName.message}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Mobile Number <span className="text-[var(--nav-burgundy)]">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="checkout-phone"
                      type="tel"
                      maxLength={10}
                      {...register('customerPhone')}
                      placeholder="9890146340"
                      className={`bg-[var(--input-bg)] text-[var(--input-text)] placeholder:text-[var(--input-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--input-ring)] transition-colors border w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm ${
                        errors.customerPhone
                          ? 'border-red-500 focus:border-red-600'
                          : 'border-[var(--input-border)] focus:border-[var(--input-border-focus)]'
                      }`}
                    />
                  </div>
                  {errors.customerPhone && (
                    <p className="text-xs text-red-600 mt-1">{errors.customerPhone.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-email"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Email Address <span className="text-[var(--text-muted)] font-normal">(Optional — for order updates &amp; invoice)</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="checkout-email"
                      type="email"
                      {...register('customerEmail')}
                      placeholder="ananya@example.com"
                      className={`bg-[var(--input-bg)] text-[var(--input-text)] placeholder:text-[var(--input-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--input-ring)] transition-colors border w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm ${
                        errors.customerEmail
                          ? 'border-red-500 focus:border-red-600'
                          : 'border-[var(--input-border)] focus:border-[var(--input-border-focus)]'
                      }`}
                    />
                  </div>
                  {errors.customerEmail && (
                    <p className="text-xs text-red-600 mt-1">{errors.customerEmail.message}</p>
                  )}
                </div>
              </div>

              {/* Address Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--line)]">
                <div>
                  <label
                    htmlFor="checkout-pincode"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Delivery Pincode <span className="text-[var(--nav-burgundy)]">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="checkout-pincode"
                      type="text"
                      maxLength={6}
                      {...register('pincode')}
                      placeholder="400001"
                      className={`bg-[var(--input-bg)] text-[var(--input-text)] placeholder:text-[var(--input-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--input-ring)] transition-colors border flex-1 min-w-0 px-3.5 py-2.5 rounded-xl text-sm ${
                        errors.pincode
                          ? 'border-red-500 focus:border-red-600'
                          : 'border-[var(--input-border)] focus:border-[var(--input-border-focus)]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => runPincodeCheck(pincodeValue, false)}
                      disabled={checkingPincode || !/^\d{6}$/.test(String(pincodeValue || '').trim())}
                      className="px-4 py-2.5 rounded-xl border border-[#C2185B] text-[#C2185B] hover:bg-[#C2185B] hover:text-white disabled:opacity-45 text-xs font-semibold uppercase tracking-[0.12em] transition-colors shrink-0"
                    >
                      {checkingPincode ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        'Check'
                      )}
                    </button>
                  </div>
                  {errors.pincode && (
                    <p className="text-xs text-red-600 mt-1">{errors.pincode.message}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-city"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    City <span className="text-[var(--nav-burgundy)]">*</span>
                  </label>
                  <input
                    id="checkout-city"
                    type="text"
                    {...register('city')}
                    placeholder="Mumbai"
                    className={`bg-[var(--input-bg)] text-[var(--input-text)] placeholder:text-[var(--input-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--input-ring)] transition-colors border w-full px-3.5 py-2.5 rounded-xl text-sm ${
                      errors.city
                        ? 'border-red-500 focus:border-red-600'
                        : 'border-[var(--input-border)] focus:border-[var(--input-border-focus)]'
                    }`}
                  />
                  {errors.city && (
                    <p className="text-xs text-red-600 mt-1">{errors.city.message}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-state"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    State <span className="text-[var(--nav-burgundy)]">*</span>
                  </label>
                  <select
                    id="checkout-state"
                    {...register('state')}
                    className="bg-[var(--input-bg)] text-[var(--input-text)] focus:outline-none focus:ring-2 focus:ring-[var(--input-ring)] transition-colors border border-[var(--input-border)] focus:border-[var(--input-border-focus)] w-full px-3.5 py-2.5 rounded-xl text-sm"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="checkout-address-input"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    House / Street Address <span className="text-[var(--nav-burgundy)]">*</span>
                  </label>
                  <input
                    id="checkout-address-input"
                    type="text"
                    {...register('shippingAddress')}
                    placeholder="Flat 402, Linking Road, Bandra"
                    className={`bg-[var(--input-bg)] text-[var(--input-text)] placeholder:text-[var(--input-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--input-ring)] transition-colors border w-full px-3.5 py-2.5 rounded-xl text-sm ${
                      errors.shippingAddress
                        ? 'border-red-500 focus:border-red-600'
                        : 'border-[var(--input-border)] focus:border-[var(--input-border-focus)]'
                    }`}
                  />
                  {errors.shippingAddress && (
                    <p className="text-xs text-red-600 mt-1">{errors.shippingAddress.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-notes"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Delivery or Tailoring Notes <span className="text-[var(--text-muted)] font-normal">(Optional)</span>
                  </label>
                  <input
                    id="checkout-notes"
                    type="text"
                    {...register('notes')}
                    placeholder="Call before delivery, sleeve or blouse measurement notes..."
                    className="bg-[var(--input-bg)] text-[var(--input-text)] placeholder:text-[var(--input-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--input-ring)] transition-colors border border-[var(--input-border)] focus:border-[var(--input-border-focus)] w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>
              </div>

              {/* Show alert only if entered PIN code is unserviceable (internal courier list stays hidden from customers) */}
              {deliveryInfo && !deliveryInfo.serviceable && (
                <div className="rounded-xl border border-red-200 bg-red-50 text-red-800 p-4 text-xs flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <p className="font-semibold">
                    {deliveryInfo.message || `PIN ${deliveryInfo.pincode} is currently unserviceable.`}
                  </p>
                </div>
              )}
            </section>

            {/* Card 2: Online Payment via Razorpay (COD Removed) */}
            <section
              id="checkout-payment"
              className="bg-[var(--surface)] rounded-2xl border border-[var(--border)] shadow-[0_6px_24px_-12px_rgba(17,17,17,0.08)] p-5 sm:p-7 space-y-5"
            >
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--line)]">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[var(--nav-blush-bg)] border border-[var(--nav-border)] text-[var(--nav-burgundy)] grid place-items-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="font-serif text-xl sm:text-2xl font-normal text-[var(--text-heading)]">
                      Payment Method
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Secure online checkout powered by Razorpay (Online payment only)
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[11px] font-medium text-[var(--text-muted)]">
                  Step 2 of 2
                </span>
              </div>

              <div className="rounded-xl border border-[#F3DCE3] dark:border-[#5C2438] bg-[#FDF2F5] dark:bg-[#23181C] p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-[#C2185B] text-white grid place-items-center shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-heading)]">
                        Pay Online via Razorpay
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        UPI (QR &amp; Intent), Cards, Netbanking, Wallets, EMI &amp; Pay Later supported
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#FCE8F0] dark:bg-[#C2185B]/20 border border-[#F3DCE3] dark:border-[#78172F] text-[10px] font-semibold uppercase tracking-wider text-[#8C4A5E] dark:text-[#F9A8D4]">
                    100% Online Only
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ONLINE_METHOD_HIGHLIGHTS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 p-3 rounded-lg border border-[var(--border)] bg-[var(--surface)]"
                      >
                        <span className="w-8 h-8 rounded-lg bg-[var(--bg)] border border-[var(--line)] text-[var(--nav-burgundy)] grid place-items-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">
                            {item.sub}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Sticky Order Summary Card */}
          <aside className="lg:col-span-5 xl:col-span-4">
            <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border)] shadow-[0_10px_30px_-14px_rgba(17,17,17,0.12)] p-5 sm:p-7 lg:sticky lg:top-24 space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-[var(--line)]">
                <div className="flex items-center gap-2.5">
                  <ShoppingBag className="w-4 h-4 text-[var(--nav-burgundy)]" />
                  <h2 className="font-serif text-xl font-normal text-[var(--text-heading)]">
                    Order Summary
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--nav-blush-bg)] border border-[var(--nav-border)] text-[11px] font-medium text-[var(--nav-burgundy)]">
                    {items.reduce((sum, i) => sum + (i.quantity || 1), 0)}
                  </span>
                </div>
                <Link
                  href="/cart"
                  className="text-xs font-medium text-[var(--nav-burgundy)] hover:underline underline-offset-4"
                >
                  Edit bag
                </Link>
              </div>

              {/* Cart Items List */}
              <div className="space-y-3.5 max-h-72 overflow-y-auto pr-1">
                {items.map((item) => (
                  <div
                    key={item.variantId}
                    className="flex items-center gap-3.5 pb-3.5 border-b border-[var(--line)] last:border-b-0 last:pb-0"
                  >
                    <div className="relative w-14 h-[72px] rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] shrink-0 overflow-hidden">
                      <Image
                        src={item.image || '/logo/muskan-logo.webp'}
                        alt={item.title || item.name}
                        fill
                        unoptimized={(item.image || '').startsWith('/uploads')}
                        className="object-cover object-top"
                        sizes="56px"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs sm:text-sm font-medium text-[var(--text-primary)] line-clamp-1">
                        {item.title || item.name}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        Size: <span className="text-[var(--text-primary)] font-medium">{item.sizeName || item.size || 'Std'}</span> · Qty:{' '}
                        <span className="text-[var(--text-primary)] font-medium">{item.quantity}</span>
                      </p>
                      <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] mt-1">
                        {formatINR(item.price * item.quantity)}
                      </p>
                      {(() => {
                        const lineInfo = lineBreakdownMap.get(item.variantId) || lineBreakdownMap.get(item.productId);
                        if (!lineInfo) return null;
                        if (lineInfo.reason === 'PRODUCT_FREE_DELIVERY') {
                          return <p className="text-[11px] font-medium text-emerald-700 mt-0.5">Free Delivery</p>;
                        }
                        if (lineInfo.reason === 'DELIVERY_CHARGE_DISABLED') {
                          return <p className="text-[11px] text-[var(--text-muted)] mt-0.5">No delivery charge</p>;
                        }
                        if (isFreeShipping) {
                          return <p className="text-[11px] font-medium text-emerald-700 mt-0.5">Delivery: FREE (₹0)</p>;
                        }
                        if (activeDeliveryBreakdown?.shippingChargeMode === 'PER_ORDER') {
                          return <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Eligible for order delivery charge</p>;
                        }
                        return (
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            Delivery: +{formatINRPrecise(lineInfo.effectiveDeliveryCharge ?? lineInfo.deliveryCharge ?? 0)}
                          </p>
                        );
                      })()}
                    </div>
                  </div>
                ))}
              </div>

              {/* Coupon Input */}
              <div className="pt-4 border-t border-[var(--line)]">
                <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] mb-2">
                  Have a Promo / Coupon Code?
                </label>
                {appliedCoupon ? (
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-emerald-800 uppercase tracking-wider">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>
                        {appliedCoupon.code} (−{formatINR(discountAmount)})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      aria-label="Remove coupon"
                      className="p-1 rounded-full text-emerald-700 hover:bg-emerald-100 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Tag className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="Enter coupon code"
                        className="bg-[var(--input-bg)] text-[var(--input-text)] placeholder:text-[var(--input-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--input-ring)] transition-colors border border-[var(--input-border)] focus:border-[var(--input-border-focus)] w-full pl-9 pr-3 py-2.5 rounded-xl text-xs uppercase"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      disabled={isValidatingCoupon || !couponInput.trim()}
                      className="px-4 py-2.5 rounded-xl border border-[#C2185B] bg-[var(--surface)] hover:bg-[#C2185B] hover:text-white disabled:opacity-40 text-xs font-semibold uppercase tracking-[0.12em] text-[#C2185B] transition-colors shrink-0"
                    >
                      {isValidatingCoupon ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        'Apply'
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Financial Breakdown */}
              <div className="pt-4 border-t border-[var(--line)] space-y-2.5 text-xs sm:text-sm">
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Subtotal</span>
                  <span className="font-medium text-[var(--text-primary)]">{formatINR(subtotal)}</span>
                </div>
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Discount</span>
                  <span className={discountAmount > 0 ? 'font-medium text-emerald-700' : 'text-[var(--text-primary)]'}>
                    {discountAmount > 0 ? `−${formatINR(discountAmount)}` : '₹0'}
                  </span>
                </div>
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>
                    Delivery Charges
                    {!isFreeShipping && activeDeliveryBreakdown?.shippingChargeModeLabel
                      ? ` (${activeDeliveryBreakdown.shippingChargeModeLabel})`
                      : ''}
                  </span>
                  <span className={isFreeShipping ? 'font-semibold text-emerald-700' : 'font-medium text-[var(--text-primary)]'}>
                    {formatDeliveryLabel(shippingCharge)}
                  </span>
                </div>
                {freeShippingEnabled && !isFreeShipping && amountRemainingForFreeShipping > 0 && (
                  <p className="text-[11px] text-[var(--nav-burgundy)] bg-[var(--nav-blush-bg)] border border-[var(--nav-border)] rounded-lg px-2.5 py-1.5">
                    Add {formatINR(amountRemainingForFreeShipping)} more for free delivery
                  </p>
                )}
                {isFreeShipping && activeDeliveryBreakdown?.freeShippingReason === 'THRESHOLD' && (
                  <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                    Free delivery unlocked (order is {formatINR(freeShippingThreshold)} or above)
                  </p>
                )}

                <div className="flex justify-between items-baseline pt-3.5 border-t border-[var(--line)]">
                  <div>
                    <span className="text-sm font-semibold text-[var(--text-primary)] block">
                      Total Payable
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Inclusive of all taxes (GST)
                    </span>
                  </div>
                  <span className="font-serif text-2xl font-normal text-[var(--text-heading)]">
                    {formatINR(grandTotal)}
                  </span>
                </div>
              </div>

              {/* Mandatory No Return / No Exchange Policy Notice */}
              <div
                id="checkout-no-return-notice"
                role="note"
                className="rounded-xl border border-[#F3DCE3] bg-[#FDF2F5] dark:bg-[#23181C] dark:border-[#5C2438] p-3.5 flex items-start gap-3 transition-colors"
              >
                <AlertTriangle className="w-4 h-4 text-[#C2185B] dark:text-[#F472B6] shrink-0 mt-0.5" />
                <p className="text-xs leading-relaxed text-[#4A2030] dark:text-[#F5E6EC]">
                  <strong className="font-semibold text-[#C2185B] dark:text-[#F472B6]">
                    IMPORTANT:
                  </strong>{' '}
                  <span className="font-semibold text-[#C2185B] dark:text-[#F472B6]">
                    No Return or Exchange
                  </span>{' '}
                  is available on any purchased product. Please carefully check the product details,
                  size, color, and order information before placing your order.
                </p>
              </div>

              {/* Prominent Place Order Button */}
              <button
                type="submit"
                disabled={isSubmitting || Boolean(deliveryInfo && !deliveryInfo.serviceable)}
                className="w-full py-3.5 px-6 rounded-xl bg-[#C2185B] hover:bg-[#9E144A] disabled:opacity-45 text-white text-xs font-semibold uppercase tracking-[0.18em] shadow-sm transition-all flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Processing Order...</span>
                  </>
                ) : (
                  <>
                    <span>{`Pay & Place Order · ${formatINR(grandTotal)}`}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--text-muted)] pt-1">
                <Sparkles className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                <span>256-bit SSL encrypted · Verified Muskan Collection checkout</span>
              </div>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}
