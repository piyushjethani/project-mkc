import { z } from 'zod';

// Category schemas
export const createCategorySchema = {
  body: z.object({
    name: z.string().min(2, 'Category name must be at least 2 characters').trim(),
    slug: z.string().min(2, 'Slug is required').regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens').trim(),
    description: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    displayOrder: z.number().int().default(0).optional(),
    isActive: z.boolean().default(true).optional(),
    hsnCode: z.string().max(32).trim().optional(),
    gstRate: z.number().min(0).max(28).optional(),
  }),
};

export const updateCategorySchema = {
  body: z.object({
    name: z.string().min(2).trim().optional(),
    slug: z.string().min(2).regex(/^[a-z0-9-]+$/).trim().optional(),
    description: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    displayOrder: z.number().int().optional(),
    isActive: z.boolean().optional(),
    hsnCode: z.string().max(32).trim().optional(),
    gstRate: z.number().min(0).max(28).optional(),
  }),
};

// Subcategory schemas
export const createSubcategorySchema = {
  body: z.object({
    categoryId: z.string().min(1, 'Category ID is required'),
    name: z.string().min(2, 'Subcategory name must be at least 2 characters').trim(),
    slug: z.string().min(2, 'Slug is required').regex(/^[a-z0-9-]+$/).trim(),
    description: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    displayOrder: z.number().int().default(0).optional(),
    isActive: z.boolean().default(true).optional(),
  }),
};

export const updateSubcategorySchema = {
  body: z.object({
    categoryId: z.string().min(1).optional(),
    name: z.string().min(2).trim().optional(),
    slug: z.string().min(2).regex(/^[a-z0-9-]+$/).trim().optional(),
    description: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    displayOrder: z.number().int().optional(),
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
