import { z } from 'zod';

const STATUS_ENUM = z.enum(['draft', 'published']);
const MEDIA_TYPE_ENUM = z.enum(['image', 'video']);

export const createSectionSchema = {
  body: z.object({
    sectionName: z.string().trim().min(1, 'Section name is required').max(190),
    sectionType: z.string().trim().min(1, 'Section type is required').max(80).default('custom'),
    title: z.string().trim().min(1, 'Section heading is required').max(255),
    subtitle: z.string().trim().max(255).optional().nullable(),
    shortDescription: z.string().trim().optional().nullable(),
    detailedDescription: z.string().trim().optional().nullable(),
    content: z.record(z.any()).optional().nullable(),
    layoutType: z.string().trim().max(60).default('text_only'),
    backgroundColor: z.string().trim().max(60).default('default'),
    textAlignment: z.enum(['left', 'center', 'right']).default('center'),
    displayOrder: z.coerce.number().int().min(0).optional(),
    isActive: z.boolean().default(true),
    status: STATUS_ENUM.default('published'),
  }),
};

export const updateSectionSchema = {
  body: createSectionSchema.body.partial(),
};

export const publishSectionSchema = {
  body: z.object({
    status: STATUS_ENUM.optional(),
    isActive: z.boolean().optional(),
  }),
};

export const reorderIdsSchema = {
  body: z.object({
    orderedIds: z.array(z.coerce.number().int().positive()).min(1, 'At least one ID required'),
  }),
};

export const pillarSchema = {
  body: z.object({
    sectionId: z.coerce.number().int().positive().optional().nullable(),
    iconName: z.string().trim().max(80).default('Sparkles'),
    imageUrl: z.string().trim().optional().nullable(),
    bgImageUrl: z.string().trim().optional().nullable(),
    title: z.string().trim().min(1, 'Pillar title is required').max(190),
    shortDescription: z.string().trim().min(1, 'Short description is required'),
    detailedDescription: z.string().trim().optional().nullable(),
    displayOrder: z.coerce.number().int().min(0).optional(),
    isActive: z.boolean().default(true),
  }),
};

export const milestoneSchema = {
  body: z.object({
    sectionId: z.coerce.number().int().positive().optional().nullable(),
    year: z.string().trim().min(1, 'Year is required').max(40),
    title: z.string().trim().min(1, 'Milestone title is required').max(255),
    subtitle: z.string().trim().max(255).optional().nullable(),
    description: z.string().trim().min(1, 'Description is required'),
    imageUrl: z.string().trim().optional().nullable(),
    videoUrl: z.string().trim().optional().nullable(),
    displayOrder: z.coerce.number().int().min(0).optional(),
    isActive: z.boolean().default(true),
  }),
};

export const brandValueSchema = {
  body: z.object({
    sectionId: z.coerce.number().int().positive().optional().nullable(),
    iconName: z.string().trim().max(80).default('ShieldCheck'),
    imageUrl: z.string().trim().optional().nullable(),
    title: z.string().trim().min(1, 'Value title is required').max(190),
    description: z.string().trim().min(1, 'Description is required'),
    displayOrder: z.coerce.number().int().min(0).optional(),
    isActive: z.boolean().default(true),
  }),
};

export const aboutMediaSchema = {
  body: z.object({
    sectionId: z.coerce.number().int().positive().optional().nullable(),
    category: z.string().trim().max(80).default('gallery'),
    mediaType: MEDIA_TYPE_ENUM.default('image'),
    mediaUrl: z.string().trim().min(1, 'Media URL is required'),
    cloudinaryPublicId: z.string().trim().max(255).optional().nullable(),
    thumbnailUrl: z.string().trim().optional().nullable(),
    title: z.string().trim().max(255).optional().nullable(),
    caption: z.string().trim().optional().nullable(),
    altText: z.string().trim().max(255).optional().nullable(),
    isFeatured: z.boolean().default(false),
    displayOrder: z.coerce.number().int().min(0).optional(),
  }),
};

export const updateAboutMediaSchema = {
  body: aboutMediaSchema.body.partial(),
};

export const aboutSeoSchema = {
  body: z.object({
    metaTitle: z.string().trim().max(255).optional().nullable(),
    metaDescription: z.string().trim().optional().nullable(),
    ogImageUrl: z.string().trim().optional().nullable(),
    canonicalUrl: z.string().trim().max(500).optional().nullable(),
  }),
};
