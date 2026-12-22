import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugifyText(input = '') {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export const blogCategorySchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Category name is required.').max(120),
    slug: z
      .string()
      .trim()
      .optional()
      .transform((val) => (val ? slugifyText(val) : '')),
    description: z.string().trim().max(500).optional().nullable(),
  }),
};

const blogMediaItemSchema = z.object({
  mediaType: z.enum(['image', 'video']),
  cloudinaryUrl: z.string().trim().min(1, 'Media URL is required.'),
  cloudinaryPublicId: z.string().trim().optional().default(''),
  thumbnailUrl: z.string().trim().optional().nullable(),
  altText: z.string().trim().max(255).optional().nullable(),
  caption: z.string().trim().max(500).optional().nullable(),
  displayOrder: z.coerce.number().int().min(0).optional().default(0),
});

const blogBodySchema = z
  .object({
    title: z.string().trim().min(3, 'Blog title must be at least 3 characters.').max(240),
    slug: z
      .string()
      .trim()
      .optional()
      .transform((val) => (val ? slugifyText(val) : '')),
    shortDescription: z
      .string()
      .trim()
      .min(10, 'Short description must be at least 10 characters.')
      .max(600),
    content: z.string().trim().min(20, 'Blog content cannot be empty.'),
    authorName: z
      .string()
      .trim()
      .min(2, 'Author name is required.')
      .max(120)
      .default('Muskan Collection Editorial'),
    categoryId: z.coerce.number().int().positive('Please select a valid blog category.'),
    mediaType: z.enum(['image', 'video', 'both']).default('image'),
    heroBannerUrl: z.string().trim().optional().nullable(),
    heroBannerPublicId: z.string().trim().optional().nullable(),
    featuredMediaUrl: z.string().trim().optional().nullable(),
    featuredMediaPublicId: z.string().trim().optional().nullable(),
    metaTitle: z.string().trim().max(240).optional().nullable(),
    metaDescription: z.string().trim().max(500).optional().nullable(),
    isFeatured: z.boolean().optional().default(false),
    status: z.enum(['draft', 'published', 'scheduled']).default('draft'),
    publishedAt: z.string().trim().optional().nullable(),
    tags: z.array(z.string().trim().min(1).max(60)).optional().default([]),
    media: z.array(blogMediaItemSchema).optional().default([]),
  })
  .superRefine((data, ctx) => {
    if (data.slug && !slugRegex.test(data.slug)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['slug'],
        message: 'Slug can only contain lowercase letters, numbers, and hyphens.',
      });
    }
    if (data.status === 'scheduled') {
      if (!data.publishedAt || Number.isNaN(Date.parse(data.publishedAt))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['publishedAt'],
          message: 'Please select a valid future publish date/time for scheduled blogs.',
        });
      }
    }
    if (data.mediaType === 'image' && data.media.some((m) => m.mediaType === 'video')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['media'],
        message: 'Video files are not allowed when Media Option is set to "Image Only".',
      });
    }
  });

export const createBlogSchema = { body: blogBodySchema };
export const updateBlogSchema = { body: blogBodySchema };

export const updateBlogStatusSchema = {
  body: z.object({
    status: z.enum(['draft', 'published', 'scheduled']),
    publishedAt: z.string().trim().optional().nullable(),
  }),
};
