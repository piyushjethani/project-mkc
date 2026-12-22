import { z } from 'zod';

const slugifyInput = (val) => {
  if (val === undefined || val === null) return undefined;
  const trimmed = String(val).trim();
  if (!trimmed) return '';
  const cleaned = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/(^-|-$)+/g, '');
  // Preserve invalid sentinel when non-blank input had no valid alphanumeric characters
  return cleaned || '__invalid_slug__';
};

const optionalNormalizedSlug = z.preprocess(
  slugifyInput,
  z
    .string()
    .refine((v) => v === '' || (v !== '__invalid_slug__' && v.length >= 2 && /^[a-z0-9-]+$/.test(v)), {
      message: 'Slug must be at least 2 lowercase alphanumeric characters or hyphens',
    })
    .optional()
);

// Category schemas
export const createCategorySchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(120),
    slug: optionalNormalizedSlug,
    description: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    imageUrl: z.string().nullable().optional(),
    displayOrder: z.coerce.number().int().min(0).default(0).optional(),
    isActive: z.boolean().default(true).optional(),
    hsnCode: z.string().max(32).trim().optional(),
    gstRate: z.coerce.number().min(0).max(28).optional(),
  }),
};

export const updateCategorySchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(120).optional(),
    slug: z.preprocess(
      slugifyInput,
      z
        .string()
        .min(2, 'Slug must be at least 2 characters')
        .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens')
        .optional()
    ),
    description: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    imageUrl: z.string().nullable().optional(),
    displayOrder: z.coerce.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
    hsnCode: z.string().max(32).trim().optional(),
    gstRate: z.coerce.number().min(0).max(28).optional(),
  }),
};

// Subcategory schemas
export const createSubcategorySchema = {
  body: z.object({
    categoryId: z.string().min(1, 'Category ID is required'),
    name: z.string().trim().min(2, 'Subcategory name must be at least 2 characters').max(120),
    slug: optionalNormalizedSlug,
    description: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    imageUrl: z.string().nullable().optional(),
    displayOrder: z.coerce.number().int().min(0).default(0).optional(),
    isActive: z.boolean().default(true).optional(),
  }),
};

export const updateSubcategorySchema = {
  body: z.object({
    categoryId: z.string().min(1).optional(),
    name: z.string().trim().min(2, 'Subcategory name must be at least 2 characters').max(120).optional(),
    slug: z.preprocess(
      slugifyInput,
      z
        .string()
        .min(2, 'Slug must be at least 2 characters')
        .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens')
        .optional()
    ),
    description: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    imageUrl: z.string().nullable().optional(),
    displayOrder: z.coerce.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
  }),
};

// Color schemas
export const createColorSchema = {
  body: z.object({
    name: z.string().min(2, 'Color name is required').trim(),
    hex: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Must be a valid hex color code (e.g. #B76E79)').trim(),
  }),
};

export const updateColorSchema = {
  body: z.object({
    name: z.string().min(2).trim().optional(),
    hex: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/).trim().optional(),
  }),
};

// Size schemas
export const createSizeSchema = {
  body: z.object({
    name: z.string().min(1, 'Size name is required').trim(),
    displayOrder: z.number().int().default(0).optional(),
  }),
};

export const updateSizeSchema = {
  body: z.object({
    name: z.string().min(1).trim().optional(),
    displayOrder: z.number().int().optional(),
  }),
};
