import { z } from 'zod';

export const updateSettingsSchema = {
  body: z.object({
    shopName: z.string().min(1, 'Shop name is required').optional(),
    founderName: z.string().min(1, 'Founder name is required').optional(),
    tagline: z.string().optional(),
    sinceYear: z.string().optional(),
    phone: z.string().min(5, 'Valid phone is required').optional(),
    alternatePhone: z.string().nullable().optional(),
    whatsappNumber: z.string().min(5, 'Valid WhatsApp number is required').optional(),
    email: z.string().email('Valid email is required').optional(),
    address: z.string().min(5, 'Address is required').optional(),
    city: z.string().min(2, 'City is required').optional(),
    state: z.string().min(2, 'State is required').optional(),
    pincode: z.string().regex(/^\d{6}$/, 'PIN code must be 6 digits').optional(),
    googleMapsEmbedUrl: z.string().nullable().optional(),
    googleMapsDirectionsUrl: z.string().nullable().optional(),
    announcementText: z.string().optional(),
    announcementActive: z.boolean().optional(),
    trustStrip: z.array(z.object({
      title: z.string(),
      subtitle: z.string(),
      icon: z.string(),
    })).optional(),
    freeShippingThreshold: z.number().positive().optional(),
    standardShippingCharge: z.number().nonnegative().optional(),
    instagramUrl: z.string().nullable().optional(),
    facebookUrl: z.string().nullable().optional(),
    youtubeUrl: z.string().nullable().optional(),
    pinterestUrl: z.string().nullable().optional(),
    blockedPincodes: z.array(z.string()).optional(),
    extraChargePincodes: z.array(z.object({
      prefix: z.string(),
      charge: z.number(),
    })).optional(),
    footerAboutText: z.string().nullable().optional(),
  }),
};
