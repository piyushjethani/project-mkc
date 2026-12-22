import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/festivals
 * Public: Retrieve active festive collections
 */
export const getFestivals = async (req, res, next) => {
  try {
    const festivals = await prisma.festival.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');

    return sendSuccess(res, {
      message: 'Festivals retrieved successfully.',
      data: festivals,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/festivals/:slug
 */
export const getFestivalBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;
    const festival = await prisma.festival.findUnique({
      where: { slug },
      include: {
        products: {
          include: {
            product: {
              include: {
                images: { where: { isPrimary: true }, take: 1 },
                category: { select: { id: true, name: true, slug: true } },
              },
            },
          },
        },
      },
    });

    if (!festival) {
      return sendError(res, { message: 'Festival collection not found.', statusCode: 404 });
    }

    return sendSuccess(res, {
      message: 'Festival retrieved successfully.',
      data: festival,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/occasions
 * Public: Retrieve occasions
 */
export const getOccasions = async (req, res, next) => {
  try {
    const occasions = await prisma.occasion.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    return sendSuccess(res, {
      message: 'Occasions retrieved successfully.',
      data: occasions,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/occasions/:slug
 */
export const getOccasionBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;
    const occasion = await prisma.occasion.findUnique({
      where: { slug },
      include: {
        products: {
          include: {
            product: {
              include: {
                images: { where: { isPrimary: true }, take: 1 },
                category: { select: { id: true, name: true, slug: true } },
              },
            },
          },
        },
      },
    });

    if (!occasion) {
      return sendError(res, { message: 'Occasion not found.', statusCode: 404 });
    }

    return sendSuccess(res, {
      message: 'Occasion retrieved successfully.',
      data: occasion,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN CONTROLLERS: FESTIVALS & OCCASIONS CRUD
// =========================================================================

export const getAdminFestivals = async (req, res, next) => {
  try {
    const festivals = await prisma.festival.findMany({
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
      include: {
        _count: { select: { products: true } },
        products: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                sku: true,
                basePrice: true,
                status: true,
                images: { where: { isPrimary: true }, take: 1 },
                category: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });
    return sendSuccess(res, { data: festivals });
  } catch (error) {
    next(error);
  }
};

export const createAdminFestival = async (req, res, next) => {
  try {
    const {
      name,
      slug,
      banner,
      description,
      startDate,
      endDate,
      displayOrder = 0,
      isActive = true,
      productIds = [],
    } = req.body;
    if (!name) return sendError(res, { message: 'Festival name is required.', statusCode: 400 });

    const baseSlug = (slug || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
    const existingSlug = await prisma.festival.findUnique({ where: { slug: baseSlug } });
    const festivalSlug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const cleanProductIds = Array.isArray(productIds)
      ? [...new Set(productIds.filter(Boolean))]
      : [];

    const festival = await prisma.$transaction(async (tx) => {
      const created = await tx.festival.create({
        data: {
          name: name.trim(),
          slug: festivalSlug,
          banner: banner || null,
          description: description || null,
          startDate: startDate ? new Date(startDate) : null,
          endDate: endDate ? new Date(endDate) : null,
          displayOrder: parseInt(displayOrder, 10) || 0,
          isActive: Boolean(isActive),
        },
      });

      if (cleanProductIds.length > 0) {
        await tx.productFestival.createMany({
          data: cleanProductIds.map((productId) => ({
            productId,
            festivalId: created.id,
          })),
          skipDuplicates: true,
        });
      }

      return tx.festival.findUnique({
        where: { id: created.id },
        include: {
          _count: { select: { products: true } },
          products: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  sku: true,
                  basePrice: true,
                  status: true,
                  images: { where: { isPrimary: true }, take: 1 },
                  category: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      });
    });

    if (festival?.isActive) {
      const [{ triggerFestivalPublishedNotification }, { triggerAutoSaleMarketing }] = await Promise.all([
        import('../services/notification.service.js'),
        import('../services/marketing.service.js'),
      ]);
      await Promise.allSettled([
        triggerFestivalPublishedNotification(festival),
        triggerAutoSaleMarketing(festival),
      ]);
    }

    return sendSuccess(res, { message: 'Festival created.', statusCode: 201, data: festival });
  } catch (error) {
    next(error);
  }
};

export const updateAdminFestival = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      name,
      slug,
      banner,
      description,
      startDate,
      endDate,
      displayOrder,
      isActive,
      productIds,
    } = req.body;

    const existing = await prisma.festival.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'Festival not found.', statusCode: 404 });
    }

    const updateData = {};
    if (name !== undefined) updateData.name = name.trim();
    if (slug !== undefined && slug.trim()) updateData.slug = slug.trim();
    if (banner !== undefined) updateData.banner = banner || null;
    if (description !== undefined) updateData.description = description || null;
    if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : null;
    if (endDate !== undefined) updateData.endDate = endDate ? new Date(endDate) : null;
    if (displayOrder !== undefined) updateData.displayOrder = parseInt(displayOrder, 10) || 0;
    if (isActive !== undefined) updateData.isActive = Boolean(isActive);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.festival.update({
        where: { id },
        data: updateData,
      });

      if (Array.isArray(productIds)) {
        const cleanProductIds = [...new Set(productIds.filter(Boolean))];
        await tx.productFestival.deleteMany({ where: { festivalId: id } });
        if (cleanProductIds.length > 0) {
          await tx.productFestival.createMany({
            data: cleanProductIds.map((productId) => ({
              productId,
              festivalId: id,
            })),
            skipDuplicates: true,
          });
        }
      }

      return tx.festival.findUnique({
        where: { id },
        include: {
          _count: { select: { products: true } },
          products: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  sku: true,
                  basePrice: true,
                  status: true,
                  images: { where: { isPrimary: true }, take: 1 },
                  category: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      });
    });

    if (!existing.isActive && updated?.isActive) {
      const [{ triggerFestivalPublishedNotification }, { triggerAutoSaleMarketing }] = await Promise.all([
        import('../services/notification.service.js'),
        import('../services/marketing.service.js'),
      ]);
      await Promise.allSettled([
        triggerFestivalPublishedNotification(updated),
        triggerAutoSaleMarketing(updated),
      ]);
    }

    return sendSuccess(res, { message: 'Festival updated.', data: updated });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/festivals/:id/products
 * Admin: Assign or remove dresses inside a festival curation
 */
export const updateAdminFestivalProducts = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { productIds } = req.body;

    if (!Array.isArray(productIds)) {
      return sendError(res, { message: 'productIds array is required.', statusCode: 400 });
    }

    const existing = await prisma.festival.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'Festival not found.', statusCode: 404 });
    }

    const cleanProductIds = [...new Set(productIds.filter(Boolean))];

    const updated = await prisma.$transaction(async (tx) => {
      await tx.productFestival.deleteMany({ where: { festivalId: id } });
      if (cleanProductIds.length > 0) {
        await tx.productFestival.createMany({
          data: cleanProductIds.map((productId) => ({
            productId,
            festivalId: id,
          })),
          skipDuplicates: true,
        });
      }

      return tx.festival.findUnique({
        where: { id },
        include: {
          _count: { select: { products: true } },
          products: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  sku: true,
                  basePrice: true,
                  status: true,
                  images: { where: { isPrimary: true }, take: 1 },
                  category: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      });
    });

    return sendSuccess(res, {
      message: `${cleanProductIds.length} dress(es) assigned to ${updated.name}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAdminFestival = async (req, res, next) => {
  try {
    const { id } = req.params;
    await prisma.festival.delete({ where: { id } });
    return sendSuccess(res, { message: 'Festival deleted.', data: null });
  } catch (error) {
    next(error);
  }
};

export const getAdminOccasions = async (req, res, next) => {
  try {
    const occasions = await prisma.occasion.findMany({
      orderBy: { displayOrder: 'asc' },
      include: { _count: { select: { products: true } } },
    });
    return sendSuccess(res, { data: occasions });
  } catch (error) {
    next(error);
  }
};

export const createAdminOccasion = async (req, res, next) => {
  try {
    const { name, slug, description, image, displayOrder = 0, isActive = true } = req.body;
    if (!name) return sendError(res, { message: 'Occasion name is required.', statusCode: 400 });

    const occasionSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

    const occasion = await prisma.occasion.create({
      data: {
        name: name.trim(),
        slug: occasionSlug,
        description: description || null,
        image: image || null,
        displayOrder: parseInt(displayOrder, 10) || 0,
        isActive: Boolean(isActive),
      },
    });

    if (occasion?.isActive) {
      const { triggerOccasionPublishedNotification } = await import('../services/notification.service.js');
      await triggerOccasionPublishedNotification(occasion).catch(() => {});
    }

    return sendSuccess(res, { message: 'Occasion created.', statusCode: 201, data: occasion });
  } catch (error) {
    next(error);
  }
};

export const updateAdminOccasion = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, slug, description, image, displayOrder, isActive } = req.body;

    const updateData = {};
    if (name !== undefined) updateData.name = name.trim();
    if (slug !== undefined) updateData.slug = slug.trim();
    if (description !== undefined) updateData.description = description || null;
    if (image !== undefined) updateData.image = image || null;
    if (displayOrder !== undefined) updateData.displayOrder = parseInt(displayOrder, 10) || 0;
    if (isActive !== undefined) updateData.isActive = Boolean(isActive);

    const prevOccasion = await prisma.occasion.findUnique({ where: { id }, select: { isActive: true } });

    const updated = await prisma.occasion.update({
      where: { id },
      data: updateData,
    });

    if (!prevOccasion?.isActive && updated?.isActive) {
      const { triggerOccasionPublishedNotification } = await import('../services/notification.service.js');
      await triggerOccasionPublishedNotification(updated).catch(() => {});
    }

    return sendSuccess(res, { message: 'Occasion updated.', data: updated });
  } catch (error) {
    next(error);
  }
};

export const deleteAdminOccasion = async (req, res, next) => {
  try {
    const { id } = req.params;
    await prisma.occasion.delete({ where: { id } });
    return sendSuccess(res, { message: 'Occasion deleted.', data: null });
  } catch (error) {
    next(error);
  }
};
