import { z } from 'zod';

const ALLOWED_PAYMENT_METHODS = [
  'ONLINE',
  'RAZORPAY',
  'UPI',
  'CARD',
  'CREDIT_CARD',
  'DEBIT_CARD',
  'NETBANKING',
  'WALLET',
  'EMI',
  'PAYLATER',
];
const DISALLOWED_PAYMENT_MESSAGE =
  'Cash on Delivery (COD) is not available. Only online payments via Razorpay (UPI, Cards, Netbanking, Wallets, EMI, Pay Later) are accepted.';

export const createOrderSchema = {
  body: z.object({
    customerName: z.string().min(2, 'Full Name is required').trim(),
    customerPhone: z.string().regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian mobile number').trim(),
    customerEmail: z.string().email('Please enter a valid email address').nullable().optional().or(z.literal('')),
    shippingAddress: z.string().min(5, 'Complete shipping address is required').trim(),
    city: z.string().min(2, 'City is required').trim(),
    state: z.string().min(2, 'State is required').trim(),
    pincode: z.string().regex(/^\d{6}$/, 'PIN code must be exactly 6 digits').trim(),
    notes: z.string().max(500).nullable().optional(),
    couponCode: z.string().nullable().optional(),
    selectedCourierId: z.string().nullable().optional(),
    paymentMethod: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine((val) => ALLOWED_PAYMENT_METHODS.includes(val), {
        message: DISALLOWED_PAYMENT_MESSAGE,
      })
      .optional()
      .default('ONLINE'),
    paymentOption: z
      .string()
      .trim()
      .transform((val) => val.toLowerCase())
      .refine((val) => val !== 'cod' && val !== 'cash_on_delivery', {
        message: DISALLOWED_PAYMENT_MESSAGE,
      })
      .nullable()
      .optional(),
    items: z.array(
      z.object({
        variantId: z.string().min(1, 'Variant ID is required'),
        quantity: z.number().int().positive('Quantity must be at least 1'),
      })
    ).min(1, 'At least one item is required in the order'),
  }),
};

export const validateCouponSchema = {
  body: z.object({
    code: z.string().min(1, 'Coupon code is required').trim(),
    subtotal: z.number().nonnegative('Subtotal must be non-negative'),
    customerPhone: z.string().optional(),
  }),
};
