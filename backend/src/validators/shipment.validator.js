import { z } from 'zod';

export const checkOrderServiceabilitySchema = {
  body: z
    .object({
      courierId: z.string().trim().optional().nullable(),
    })
    .optional(),
};

export const createShipmentSchema = {
  body: z.object({
    courierId: z.union([z.string(), z.number()]).optional().nullable(),
    force: z.boolean().optional().default(false),
  }),
};

export const cancelShipmentSchema = {
  body: z.object({
    reason: z.string().trim().max(300).optional().default('Cancelled from Shipping Management'),
  }),
};

export const ndrActionSchema = {
  body: z.object({
    action: z.enum(['re-attempt', 'return', 'rto']),
    comments: z.string().trim().max(300).optional().default(''),
    deferredDate: z.string().trim().max(40).optional().default(''),
    phone: z.string().trim().max(20).optional().default(''),
    address: z.string().trim().max(400).optional().default(''),
  }),
};
