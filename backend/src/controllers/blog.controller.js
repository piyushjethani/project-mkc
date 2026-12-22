import sanitizeHtml from 'sanitize-html';
import prisma from '../config/prisma.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { deleteCloudinaryAsset } from './media.controller.js';
import { slugifyText } from '../validators/blog.validator.js';

const DEFAULT_BLOG_CATEGORIES = [
  {
    name: 'Bridal Couture',
    slug: 'bridal-couture',
    description: 'Royal lehenga trends, bridal trousseau curation, and heritage embroidery stories.',
  },
  {
    name: 'Trends & Styling',
    slug: 'trends-and-styling',
    description: 'Modern silhouettes, saree draping guides, and effortless festive outfit inspiration.',
  },
  {
    name: 'Seasonal Edits',
    slug: 'seasonal-edits',
    description: 'Curated looks for weddings, Diwali, Eid, Sangeet, and summer celebrations.',
  },
  {
    name: 'Fabric & Craft',
    slug: 'fabric-and-craft',
    description: 'Inside Banarasi weaves, hand-embroidered zardozi, and couture care manuals.',
  },
];

let categoriesSeededOnce = false;

export async function ensureDefaultBlogCategories() {
  if (categoriesSeededOnce) return;
  const count = await prisma.blogCategory.count();
  if (count === 0) {
    await prisma.blogCategory.createMany({
      data: DEFAULT_BLOG_CATEGORIES,
      skipDuplicates: true,
    });
  }
  categoriesSeededOnce = true;
}

export async function promoteDueScheduledBlogs() {
  const now = new Date();
  await prisma.blog.updateMany({
    where: {
      status: 'scheduled',
      publishedAt: { lte: now },
    },
    data: {
      status: 'published',
    },
  });
}

export function sanitizeBlogContent(rawHtml = '') {
  return sanitizeHtml(String(rawHtml || ''), {
    allowedTags: [
      'h1',
      'h2',
      'h3',
      'h4',
      'p',
      'br',
      'hr',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'blockquote',
      'ul',
      'ol',
      'li',
      'a',
      'figure',
      'figcaption',
      'img',
      'video',
      'source',
      'div',
      'span',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel', 'title'],
      img: ['src', 'alt', 'title', 'width', 'height', 'class', 'loading'],
      video: [
        'src',
        'poster',
        'controls',
        'playsinline',
        'preload',
        'muted',
        'loop',
        'width',
        'height',
        'class',
      ],
      source: ['src', 'type'],
      p: ['style', 'class'],
      h1: ['style', 'class'],
      h2: ['style', 'class'],
      h3: ['style', 'class'],
      h4: ['style', 'class'],
      figure: ['style', 'class', 'data-media-type'],
      figcaption: ['style', 'class'],
      div: ['style', 'class'],
      span: ['style', 'class'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    allowedStyles: {
      '*': {
        'text-align': [/^left$/, /^right$/, /^center$/, /^justify$/],
      },
    },
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          rel: 'noopener noreferrer',
        },
      }),
    },
  });
}

function estimateReadTimeMinutes(html = '') {
  const plainText = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const wordCount = plainText ? plainText.split(' ').length : 0;
  return Math.max(1, Math.ceil(wordCount / 190));
}

function serializeBlog(blog) {
  if (!blog) return null;
  const tags = (blog.tags || []).map((pt) => pt.tag).filter(Boolean);
  return {
    id: blog.id,
    title: blog.title,
    slug: blog.slug,
    shortDescription: blog.shortDescription,
    content: blog.content,
    authorName: blog.authorName,
    categoryId: blog.categoryId,
    category: blog.category || null,
    mediaType: blog.mediaType,
    heroBannerUrl: blog.heroBannerUrl,
    heroBannerPublicId: blog.heroBannerPublicId,
    featuredMediaUrl: blog.featuredMediaUrl,
    featuredMediaPublicId: blog.featuredMediaPublicId,
    metaTitle: blog.metaTitle,
    metaDescription: blog.metaDescription,
    isFeatured: blog.isFeatured,
    status: blog.status,
    publishedAt: blog.publishedAt,
    createdAt: blog.createdAt,
    updatedAt: blog.updatedAt,
    media: (blog.media || []).sort((a, b) => a.displayOrder - b.displayOrder),
    tags,
    readTimeMinutes: estimateReadTimeMinutes(blog.content),
  };
}

// =========================================================================
// PUBLIC BLOG ENDPOINTS
// =========================================================================

export const getPublicBlogs = async (req, res, next) => {
  try {
    await ensureDefaultBlogCategories();
    await promoteDueScheduledBlogs();

    const search = String(req.query.search || '').trim();
    const categorySlug = String(req.query.category || '').trim();
    const tagSlug = String(req.query.tag || '').trim();
    const featuredOnly = req.query.featured === 'true';
    const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(30, Math.max(1, parseInt(req.query.limit || '9', 10) || 9));
    const skip = (page - 1) * limit;

    const where = {
      status: 'published',
      OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }],
    };

    if (featuredOnly) {
      where.isFeatured = true;
    }
    if (categorySlug) {
      where.category = { slug: categorySlug };
    }
    if (tagSlug) {
      where.tags = { some: { tag: { slug: tagSlug } } };
    }
    if (search) {
      where.AND = [
        {
          OR: [
            { title: { contains: search } },
            { shortDescription: { contains: search } },
            { authorName: { contains: search } },
          ],
        },
      ];
    }

    const [total, blogs, featuredSpotlight] = await Promise.all([
      prisma.blog.count({ where }),
      prisma.blog.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
        include: {
          category: true,
          media: { orderBy: { displayOrder: 'asc' } },
          tags: { include: { tag: true } },
        },
      }),
      page === 1 && !search && !categorySlug && !tagSlug
        ? prisma.blog.findFirst({
            where: {
              status: 'published',
              isFeatured: true,
              OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }],
            },
            orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
            include: {
              category: true,
              media: { orderBy: { displayOrder: 'asc' } },
              tags: { include: { tag: true } },
            },
          })
        : null,
    ]);

    return sendSuccess(res, {
      data: {
        blogs: blogs.map(serializeBlog),
        featuredBlog: serializeBlog(featuredSpotlight || blogs[0] || null),
      },
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPublicBlogCategories = async (req, res, next) => {
  try {
    await ensureDefaultBlogCategories();
    await promoteDueScheduledBlogs();

    const categories = await prisma.blogCategory.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: {
            blogs: {
              where: { status: 'published' },
            },
          },
        },
      },
    });

    return sendSuccess(res, {
      data: {
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description,
          postCount: c._count.blogs,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPublicBlogBySlug = async (req, res, next) => {
  try {
    await promoteDueScheduledBlogs();
    const slug = String(req.params.slug || '').trim();

    const blog = await prisma.blog.findFirst({
      where: {
        slug,
        status: 'published',
        OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }],
      },
      include: {
        category: true,
        media: { orderBy: { displayOrder: 'asc' } },
        tags: { include: { tag: true } },
      },
    });

    if (!blog) {
      return sendError(res, { message: 'Blog article not found.', statusCode: 404 });
    }

    const relatedRaw = await prisma.blog.findMany({
      where: {
        id: { not: blog.id },
        status: 'published',
        OR: [{ categoryId: blog.categoryId }, { status: 'published' }],
      },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      take: 3,
      include: {
        category: true,
        media: { orderBy: { displayOrder: 'asc' } },
        tags: { include: { tag: true } },
      },
    });

    return sendSuccess(res, {
      data: {
        blog: serializeBlog(blog),
        relatedBlogs: relatedRaw.map(serializeBlog),
      },
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN BLOG MANAGEMENT ENDPOINTS
// =========================================================================

export const getAdminBlogs = async (req, res, next) => {
  try {
    await ensureDefaultBlogCategories();
    await promoteDueScheduledBlogs();

    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const categoryId = req.query.categoryId ? parseInt(req.query.categoryId, 10) : null;
    const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || '15', 10) || 15));
    const skip = (page - 1) * limit;

    const where = {};
    if (['draft', 'published', 'scheduled'].includes(status)) {
      where.status = status;
    }
    if (categoryId && !Number.isNaN(categoryId)) {
      where.categoryId = categoryId;
    }
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { shortDescription: { contains: search } },
        { authorName: { contains: search } },
      ];
    }

    const [total, blogs, statusCounts] = await Promise.all([
      prisma.blog.count({ where }),
      prisma.blog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          category: true,
          media: { orderBy: { displayOrder: 'asc' } },
          tags: { include: { tag: true } },
        },
      }),
      prisma.blog.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const counts = { all: 0, published: 0, draft: 0, scheduled: 0 };
    for (const row of statusCounts) {
      counts[row.status] = row._count._all;
      counts.all += row._count._all;
    }

    return sendSuccess(res, {
      data: {
        blogs: blogs.map(serializeBlog),
        counts,
      },
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminBlogById = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return sendError(res, { message: 'Invalid blog ID.', statusCode: 400 });
    }

    const blog = await prisma.blog.findUnique({
      where: { id },
      include: {
        category: true,
        media: { orderBy: { displayOrder: 'asc' } },
        tags: { include: { tag: true } },
      },
    });

    if (!blog) {
      return sendError(res, { message: 'Blog not found.', statusCode: 404 });
    }

    return sendSuccess(res, { data: { blog: serializeBlog(blog) } });
  } catch (error) {
    next(error);
  }
};

async function resolveUniqueSlug(candidateSlug, excludeId = null) {
  const base = slugifyText(candidateSlug) || `muskan-journal-${Date.now()}`;
  const existing = await prisma.blog.findUnique({ where: { slug: base } });
  if (!existing || existing.id === excludeId) return base;
  return null;
}

async function upsertAndLinkTags(tx, blogId, rawTags = []) {
  await tx.blogPostTag.deleteMany({ where: { blogId } });

  const cleanTags = Array.from(
    new Map(
      (rawTags || [])
        .map((t) => String(t || '').trim())
        .filter(Boolean)
        .map((name) => [slugifyText(name), name])
    ).entries()
  ).filter(([slug]) => Boolean(slug));

  for (const [slug, name] of cleanTags) {
    const tagRow = await tx.blogTag.upsert({
      where: { slug },
      update: { name },
      create: { name, slug },
    });
    await tx.blogPostTag.create({
      data: { blogId, tagId: tagRow.id },
    });
  }
}

export const createAdminBlog = async (req, res, next) => {
  try {
    const {
      title,
      slug: requestedSlug,
      shortDescription,
      content,
      authorName,
      categoryId,
      mediaType,
      heroBannerUrl,
      heroBannerPublicId,
      featuredMediaUrl,
      featuredMediaPublicId,
      metaTitle,
      metaDescription,
      isFeatured,
      status,
      publishedAt,
      tags,
      media,
    } = req.body;

    const baseSlug = requestedSlug || slugifyText(title);
    const resolvedSlug = await resolveUniqueSlug(baseSlug);
    if (!resolvedSlug) {
      return sendError(res, {
        message: 'A blog with this URL slug already exists. Please choose a unique slug.',
        statusCode: 409,
      });
    }

    const cat = await prisma.blogCategory.findUnique({ where: { id: categoryId } });
    if (!cat) {
      return sendError(res, { message: 'Selected blog category does not exist.', statusCode: 400 });
    }

    const sanitizedHtml = sanitizeBlogContent(content);
    const computedPublishedAt =
      status === 'published'
        ? publishedAt
          ? new Date(publishedAt)
          : new Date()
        : status === 'scheduled' && publishedAt
        ? new Date(publishedAt)
        : null;

    const primaryMedia = (media || [])[0] || null;
    const resolvedFeaturedUrl =
      featuredMediaUrl ||
      heroBannerUrl ||
      primaryMedia?.thumbnailUrl ||
      primaryMedia?.cloudinaryUrl ||
      null;
    const resolvedFeaturedPublicId =
      featuredMediaPublicId || heroBannerPublicId || primaryMedia?.cloudinaryPublicId || null;

    const created = await prisma.$transaction(async (tx) => {
      const blog = await tx.blog.create({
        data: {
          title,
          slug: resolvedSlug,
          shortDescription,
          content: sanitizedHtml,
          authorName,
          categoryId,
          mediaType,
          heroBannerUrl: heroBannerUrl || null,
          heroBannerPublicId: heroBannerPublicId || null,
          featuredMediaUrl: resolvedFeaturedUrl,
          featuredMediaPublicId: resolvedFeaturedPublicId,
          metaTitle: metaTitle || title,
          metaDescription: metaDescription || shortDescription,
          isFeatured: Boolean(isFeatured),
          status,
          publishedAt: computedPublishedAt,
        },
      });

      if (media?.length) {
        await tx.blogMedia.createMany({
          data: media.map((m, idx) => ({
            blogId: blog.id,
            mediaType: m.mediaType,
            cloudinaryUrl: m.cloudinaryUrl,
            cloudinaryPublicId: m.cloudinaryPublicId || '',
            thumbnailUrl: m.thumbnailUrl || null,
            altText: m.altText || null,
            caption: m.caption || null,
            displayOrder: m.displayOrder ?? idx,
          })),
        });
      }

      await upsertAndLinkTags(tx, blog.id, tags);

      return tx.blog.findUnique({
        where: { id: blog.id },
        include: {
          category: true,
          media: { orderBy: { displayOrder: 'asc' } },
          tags: { include: { tag: true } },
        },
      });
    });

    return sendSuccess(res, {
      statusCode: 201,
      message:
        status === 'published'
          ? 'Blog published successfully!'
          : status === 'scheduled'
          ? 'Blog scheduled successfully!'
          : 'Blog saved as draft.',
      data: { blog: serializeBlog(created) },
    });
  } catch (error) {
    next(error);
  }
};

export const updateAdminBlog = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return sendError(res, { message: 'Invalid blog ID.', statusCode: 400 });
    }

    const existing = await prisma.blog.findUnique({
      where: { id },
      include: { media: true },
    });
    if (!existing) {
      return sendError(res, { message: 'Blog not found.', statusCode: 404 });
    }

    const {
      title,
      slug: requestedSlug,
      shortDescription,
      content,
      authorName,
      categoryId,
      mediaType,
      heroBannerUrl,
      heroBannerPublicId,
      featuredMediaUrl,
      featuredMediaPublicId,
      metaTitle,
      metaDescription,
      isFeatured,
      status,
      publishedAt,
      tags,
      media,
    } = req.body;

    const baseSlug = requestedSlug || slugifyText(title);
    const resolvedSlug = await resolveUniqueSlug(baseSlug, id);
    if (!resolvedSlug) {
      return sendError(res, {
        message: 'Another blog already uses this URL slug.',
        statusCode: 409,
      });
    }

    const sanitizedHtml = sanitizeBlogContent(content);
    const computedPublishedAt =
      status === 'published'
        ? existing.publishedAt || (publishedAt ? new Date(publishedAt) : new Date())
        : status === 'scheduled' && publishedAt
        ? new Date(publishedAt)
        : null;

    const primaryMedia = (media || [])[0] || null;
    const resolvedFeaturedUrl =
      featuredMediaUrl ||
      heroBannerUrl ||
      primaryMedia?.thumbnailUrl ||
      primaryMedia?.cloudinaryUrl ||
      null;
    const resolvedFeaturedPublicId =
      featuredMediaPublicId || heroBannerPublicId || primaryMedia?.cloudinaryPublicId || null;

    // Identify Cloudinary assets removed in this update for cleanup
    const newPublicIds = new Set([
      heroBannerPublicId,
      resolvedFeaturedPublicId,
      ...(media || []).map((m) => m.cloudinaryPublicId),
    ]);
    const assetsToDelete = [];
    if (existing.heroBannerPublicId && !newPublicIds.has(existing.heroBannerPublicId)) {
      assetsToDelete.push({ publicId: existing.heroBannerPublicId, resourceType: 'image' });
    }
    for (const oldM of existing.media || []) {
      if (oldM.cloudinaryPublicId && !newPublicIds.has(oldM.cloudinaryPublicId)) {
        assetsToDelete.push({ publicId: oldM.cloudinaryPublicId, resourceType: oldM.mediaType });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.blog.update({
        where: { id },
        data: {
          title,
          slug: resolvedSlug,
          shortDescription,
          content: sanitizedHtml,
          authorName,
          categoryId,
          mediaType,
          heroBannerUrl: heroBannerUrl || null,
          heroBannerPublicId: heroBannerPublicId || null,
          featuredMediaUrl: resolvedFeaturedUrl,
          featuredMediaPublicId: resolvedFeaturedPublicId,
          metaTitle: metaTitle || title,
          metaDescription: metaDescription || shortDescription,
          isFeatured: Boolean(isFeatured),
          status,
          publishedAt: computedPublishedAt,
        },
      });

      await tx.blogMedia.deleteMany({ where: { blogId: id } });
      if (media?.length) {
        await tx.blogMedia.createMany({
          data: media.map((m, idx) => ({
            blogId: id,
            mediaType: m.mediaType,
            cloudinaryUrl: m.cloudinaryUrl,
            cloudinaryPublicId: m.cloudinaryPublicId || '',
            thumbnailUrl: m.thumbnailUrl || null,
            altText: m.altText || null,
            caption: m.caption || null,
            displayOrder: m.displayOrder ?? idx,
          })),
        });
      }

      await upsertAndLinkTags(tx, id, tags);

      return tx.blog.findUnique({
        where: { id },
        include: {
          category: true,
          media: { orderBy: { displayOrder: 'asc' } },
          tags: { include: { tag: true } },
        },
      });
    });

    // Clean up orphaned assets in Cloudinary asynchronously
    await Promise.allSettled(
      assetsToDelete.map((a) => deleteCloudinaryAsset(a.publicId, a.resourceType))
    );

    return sendSuccess(res, {
      message: 'Blog updated successfully.',
      data: { blog: serializeBlog(updated) },
    });
  } catch (error) {
    next(error);
  }
};

export const updateAdminBlogStatus = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return sendError(res, { message: 'Invalid blog ID.', statusCode: 400 });
    }

    const { status, publishedAt } = req.body;
    const nextPublishedAt =
      status === 'published'
        ? new Date()
        : status === 'scheduled' && publishedAt
        ? new Date(publishedAt)
        : null;

    const updated = await prisma.blog.update({
      where: { id },
      data: {
        status,
        publishedAt: nextPublishedAt,
      },
      include: {
        category: true,
        media: { orderBy: { displayOrder: 'asc' } },
        tags: { include: { tag: true } },
      },
    });

    return sendSuccess(res, {
      message: `Blog status updated to ${status}.`,
      data: { blog: serializeBlog(updated) },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAdminBlog = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return sendError(res, { message: 'Invalid blog ID.', statusCode: 400 });
    }

    const existing = await prisma.blog.findUnique({
      where: { id },
      include: { media: true },
    });
    if (!existing) {
      return sendError(res, { message: 'Blog not found.', statusCode: 404 });
    }

    const assetsToDelete = [];
    if (existing.heroBannerPublicId) {
      assetsToDelete.push({ publicId: existing.heroBannerPublicId, resourceType: 'image' });
    }
    if (
      existing.featuredMediaPublicId &&
      existing.featuredMediaPublicId !== existing.heroBannerPublicId
    ) {
      assetsToDelete.push({
        publicId: existing.featuredMediaPublicId,
        resourceType: existing.mediaType === 'video' ? 'video' : 'image',
      });
    }
    for (const m of existing.media || []) {
      if (m.cloudinaryPublicId) {
        assetsToDelete.push({ publicId: m.cloudinaryPublicId, resourceType: m.mediaType });
      }
    }

    await prisma.blog.delete({ where: { id } });
    await Promise.allSettled(
      assetsToDelete.map((a) => deleteCloudinaryAsset(a.publicId, a.resourceType))
    );

    return sendSuccess(res, {
      message: 'Blog and its media assets deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN BLOG CATEGORIES
// =========================================================================

export const getAdminBlogCategories = async (req, res, next) => {
  try {
    await ensureDefaultBlogCategories();
    const categories = await prisma.blogCategory.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { blogs: true } },
      },
    });
    return sendSuccess(res, {
      data: {
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description,
          postCount: c._count.blogs,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createAdminBlogCategory = async (req, res, next) => {
  try {
    const { name, slug: rawSlug, description } = req.body;
    const slug = rawSlug || slugifyText(name);
    if (!slug) {
      return sendError(res, { message: 'Valid category slug is required.', statusCode: 400 });
    }

    const exists = await prisma.blogCategory.findUnique({ where: { slug } });
    if (exists) {
      return sendError(res, {
        message: 'A blog category with this name/slug already exists.',
        statusCode: 409,
      });
    }

    const created = await prisma.blogCategory.create({
      data: { name, slug, description: description || null },
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Blog category created.',
      data: { category: created },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAdminBlogCategory = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return sendError(res, { message: 'Invalid category ID.', statusCode: 400 });
    }

    const used = await prisma.blog.count({ where: { categoryId: id } });
    if (used > 0) {
      return sendError(res, {
        message: `Cannot delete: ${used} blog(s) currently belong to this category.`,
        statusCode: 400,
      });
    }

    await prisma.blogCategory.delete({ where: { id } });
    return sendSuccess(res, { message: 'Blog category removed.', data: null });
  } catch (error) {
    next(error);
  }
};
