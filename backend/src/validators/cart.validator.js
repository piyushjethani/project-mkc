import { z } from 'zod';

export const addCartItemSchema = {
  body: z.object({
    variantId: z.string().trim().min(1, 'Variant ID is required'),
    productId: z.string().trim().optional(),
    quantity: z.coerce
      .number()
      .int('Quantity must be a whole number')
      .min(1, 'Minimum quantity is 1')
      .max(20, 'Maximum 20 units per item allowed')
      .default(1),
  }),
};

export const updateCartItemSchema = {
  params: z.object({
    variantId: z.string().trim().min(1, 'Variant ID is required'),
  }),
  body: z.object({
    quantity: z.coerce
      .number()
      .int('Quantity must be a whole number')
      .min(0, 'Quantity cannot be negative')
      .max(20, 'Maximum 20 units per item allowed'),
  }),
};

export const removeCartItemSchema = {
  params: z.object({
    variantId: z.string().trim().min(1, 'Variant ID is required'),
  }),
};
