import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/products
 * Public: Filterable product listing with facet/query support
 */
export const getProducts = async (req, res, next) => {
  try {
    const {
      category,
      subcategory,
      minPrice,
      maxPrice,
      color,
      size,
      occasion,
      festival,
      isNew,
      isTrending,
      isFeatured,
      inStock,
      discount,
      sort = 'newest',
      search,
      page = 1,
      limit = 12,
    } = req.query;

    const take = Math.min(parseInt(limit, 10) || 12, 60);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = {
      status: 'PUBLISHED',
      deletedAt: null,
    };

    // Category & Subcategory filter
    if (category) {
      const catList = category.split(',').map((c) => c.trim()).filter(Boolean);
      if (catList.length > 1) {
        where.category = { slug: { in: catList } };
      } else if (catList.length === 1) {
        where.category = { slug: catList[0] };
      }
    }
    if (subcategory) {
      where.subcategory = { slug: subcategory };
    }

    // Price range filter
    if (minPrice || maxPrice) {
      where.basePrice = {};
      if (minPrice) where.basePrice.gte = parseFloat(minPrice);
      if (maxPrice) where.basePrice.lte = parseFloat(maxPrice);
    }

    // Color filter (via variants or images)
    if (color) {
      where.variants = {
        some: {
          color: {
            OR: [
              { name: { equals: color } },
              { hex: { equals: color } },
            ],
          },
        },
      };
    }

    // Size filter
    if (size) {
      where.variants = {
        ...(where.variants || {}),
        some: {
          ...(where.variants?.some || {}),
          size: { name: { equals: size } },
        },
      };
    }

    // Stock availability filter
    if (inStock === 'true') {
      where.variants = {
        ...(where.variants || {}),
        some: {
          ...(where.variants?.some || {}),
          stock: { gt: 0 },
        },
      };
    }

    // Occasion filter
    if (occasion) {
      where.occasions = {
        some: {
          occasion: { slug: occasion },
        },
      };
    }

    // Festival filter
    if (festival) {
      where.festivals = {
        some: {
          festival: { slug: festival },
        },
      };
    }

    // Boolean flags
    if (isNew === 'true') {
      where.isNewArrival = true;
    }
    if (isTrending === 'true') {
      where.isTrending = true;
    }
    if (isFeatured === 'true') {
      where.isFeatured = true;
    }
    if (discount === 'true') {
      where.discountType = { not: 'NONE' };
    }

    // Search query across name, sku, fabric, description
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q } },
        { sku: { contains: q } },
        { shortDescription: { contains: q } },
        { fabric: { contains: q } },
        { embroidery: { contains: q } },
      ];
    }

    // Sorting
    let orderBy = { createdAt: 'desc' };
    if (sort === 'oldest') orderBy = { createdAt: 'asc' };
    if (sort === 'price_asc') orderBy = { basePrice: 'asc' };
    if (sort === 'price_desc') orderBy = { basePrice: 'desc' };
    if (sort === 'popular') orderBy = { soldCount: 'desc' };

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        take,
        skip,
        orderBy,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          subcategory: { select: { id: true, name: true, slug: true } },
          images: {
            orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
          },
          variants: {
            include: {
              color: true,
              size: true,
            },
          },
        },
      }),
      prisma.product.count({ where }),
    ]);

    return sendSuccess(res, {
      message: 'Products retrieved successfully.',
      data: products,
      meta: {
        total,
        page: currentPage,
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/products/facets
 * Public: Returns filter facets (category counts, price range, colors, sizes, occasions)
 */
export const getProductFacets = async (req, res, next) => {
  try {
    const { category } = req.query;

    const baseWhere = {
      status: 'PUBLISHED',
      deletedAt: null,
    };

    if (category) {
      baseWhere.category = { slug: category };
    }

    const [categories, colors, sizes, occasions, priceAgg] = await Promise.all([
      prisma.category.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          slug: true,
          _count: {
            select: {
              products: { where: { status: 'PUBLISHED', deletedAt: null } },
            },
          },
        },
      }),
      prisma.color.findMany({
        select: {
          id: true,
          name: true,
          hex: true,
          _count: {
            select: {
              variants: {
                where: { product: baseWhere },
              },
            },
          },
        },
      }),
      prisma.size.findMany({
        orderBy: { displayOrder: 'asc' },
        select: {
          id: true,
          name: true,
          _count: {
            select: {
              variants: {
                where: { product: baseWhere },
              },
            },
          },
        },
      }),
      prisma.occasion.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          slug: true,
          _count: {
            select: {
              products: { where: { product: baseWhere } },
            },
          },
        },
      }),
      prisma.product.aggregate({
        where: baseWhere,
        _min: { basePrice: true },
        _max: { basePrice: true },
      }),
    ]);

    return sendSuccess(res, {
      message: 'Product facets retrieved successfully.',
      data: {
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          count: c._count.products,
        })),
        colors: colors
          .filter((col) => col._count.variants > 0)
          .map((col) => ({
            id: col.id,
            name: col.name,
            hex: col.hex,
            count: col._count.variants,
          })),
        sizes: sizes.map((s) => ({
          id: s.id,
          name: s.name,
          count: s._count.variants,
        })),
        occasions: occasions.map((o) => ({
          id: o.id,
          name: o.name,
          slug: o.slug,
          count: o._count.products,
        })),
        priceRange: {
          min: Number(priceAgg._min.basePrice) || 5000,
          max: Number(priceAgg._max.basePrice) || 200000,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/products/search-suggestions?q=
 * Public: Fast debounced search suggestions
 */
export const getSearchSuggestions = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) {
      return sendSuccess(res, { data: { products: [], categories: [] } });
    }

    const query = q.trim();

    const [products, categories] = await Promise.all([
      prisma.product.findMany({
        where: {
          status: 'PUBLISHED',
          deletedAt: null,
          OR: [
            { name: { contains: query } },
            { fabric: { contains: query } },
          ],
        },
        take: 6,
        select: {
          id: true,
          name: true,
          slug: true,
          basePrice: true,
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { url: true },
          },
          category: { select: { name: true, slug: true } },
        },
      }),
      prisma.category.findMany({
        where: {
          isActive: true,
          name: { contains: query },
        },
        take: 3,
        select: { id: true, name: true, slug: true },
      }),
    ]);

    return sendSuccess(res, {
      message: 'Search suggestions retrieved.',
      data: { products, categories },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/products/:slug
 * Public: Product Detail Page with variants, stock, colors, sizes, and related products
 */
export const getProductBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;

    const product = await prisma.product.findUnique({
      where: { slug },
      include: {
        category: true,
        subcategory: true,
        images: {
          orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
          include: { color: true },
        },
        videos: {
          orderBy: { displayOrder: 'asc' },
        },
        variants: {
          include: {
            color: true,
            size: true,
          },
        },
        festivals: {
          include: { festival: true },
        },
        occasions: {
          include: { occasion: true },
        },
      },
    });

    if (!product || product.deletedAt || product.status !== 'PUBLISHED') {
      return sendError(res, { message: 'Product not found.', statusCode: 404 });
    }

    // Increment view count asynchronously
    prisma.product.update({
      where: { id: product.id },
      data: { viewCount: { increment: 1 } },
    }).catch((err) => console.error('Failed to increment viewCount:', err));

    // Fetch related products (same category or occasion, excluding this product)
    const relatedProducts = await prisma.product.findMany({
      where: {
        status: 'PUBLISHED',
        deletedAt: null,
        categoryId: product.categoryId,
        id: { not: product.id },
      },
      take: 4,
      include: {
        images: {
          orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
          take: 2,
        },
        category: { select: { name: true, slug: true } },
      },
    });

    // Extract unique available colors and sizes
    const colorsMap = new Map();
    const sizesMap = new Map();

    product.variants.forEach((v) => {
      if (v.color && !colorsMap.has(v.color.id)) {
        colorsMap.set(v.color.id, v.color);
      }
      if (v.size && !sizesMap.has(v.size.id)) {
        sizesMap.set(v.size.id, v.size);
      }
    });

    return sendSuccess(res, {
      message: 'Product retrieved successfully.',
      data: {
        ...product,
        availableColors: Array.from(colorsMap.values()),
        availableSizes: Array.from(sizesMap.values()).sort(
          (a, b) => a.displayOrder - b.displayOrder
        ),
        relatedProducts,
      },
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN CONTROLLERS: PRODUCT & INVENTORY MANAGEMENT
// =========================================================================

/**
 * GET /api/admin/products
 * Admin: Filterable and paginated product list with stock sums and full statuses
 */
export const getAdminProducts = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      search,
      category,
      status,
      sort = 'newest',
    } = req.query;

    const take = Math.min(parseInt(limit, 10) || 10, 50);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = {
      deletedAt: null,
    };

    if (search) {
      where.OR = [
        { name: { contains: search.trim() } },
        { sku: { contains: search.trim() } },
      ];
    }

    if (category) {
      where.categoryId = category;
    }

    if (status) {
      where.status = status;
    }

    let orderBy = { createdAt: 'desc' };
    if (sort === 'oldest') orderBy = { createdAt: 'asc' };
    if (sort === 'price_asc') orderBy = { basePrice: 'asc' };
    if (sort === 'price_desc') orderBy = { basePrice: 'desc' };
    if (sort === 'popular') orderBy = { soldCount: 'desc' };

    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        take,
        skip,
        orderBy,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          subcategory: { select: { id: true, name: true, slug: true } },
          images: {
            orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
            take: 2,
            select: { id: true, url: true, isPrimary: true },
          },
          variants: {
            select: {
              id: true,
              sku: true,
              stock: true,
              priceOverride: true,
              color: { select: { id: true, name: true, hex: true } },
              size: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    const formattedProducts = products.map((p) => {
      const totalStock = p.variants.reduce((sum, v) => sum + (v.stock || 0), 0);
      const primaryImage = p.images.find((img) => img.isPrimary)?.url || p.images[0]?.url || '/logo/logo.png';

      return {
        id: p.id,
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        category: p.category,
        subcategory: p.subcategory,
        basePrice: Number(p.basePrice),
        discountType: p.discountType,
        discountValue: Number(p.discountValue),
        status: p.status,
        isNew: p.isNewArrival,
        isNewArrival: p.isNewArrival,
        isTrending: p.isTrending,
        isFeatured: p.isFeatured,
        soldCount: p.soldCount,
        viewCount: p.viewCount,
        totalStock,
        variantsCount: p.variants.length,
        primaryImage,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      };
    });

    return sendSuccess(res, {
      message: 'Admin products retrieved successfully.',
      data: formattedProducts,
      meta: {
        total,
        page: currentPage,
        limit: take,
        totalPages: Math.ceil(total / take) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/products/:id
 * Admin: Get complete product details for edit view
 */
export const getAdminProductById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        subcategory: true,
        images: {
          orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
          include: { color: true },
        },
        videos: {
          orderBy: { displayOrder: 'asc' },
        },
        variants: {
          include: {
            color: true,
            size: true,
          },
        },
        festivals: {
          include: { festival: true },
        },
        occasions: {
          include: { occasion: true },
        },
      },
    });

    if (!product || product.deletedAt) {
      return sendError(res, { message: 'Product not found.', statusCode: 404 });
    }

    return sendSuccess(res, {
      message: 'Product retrieved successfully.',
      data: {
        ...product,
        basePrice: Number(product.basePrice),
        discountValue: Number(product.discountValue),
        variants: product.variants.map((v) => ({
          ...v,
          priceOverride: v.priceOverride ? Number(v.priceOverride) : null,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/products
 * Admin: Create a product atomically with variants, images, and relations
 */
export const createAdminProduct = async (req, res, next) => {
  try {
    const {
      name,
      slug: customSlug,
      sku,
      categoryId,
      subcategoryId,
      shortDescription,
      description,
      fabric,
      embroidery,
      careInstructions,
      basePrice,
      discountType = 'NONE',
      discountValue = 0,
      hsnCode = '6204',
      gstRate = 5,
      status = 'PUBLISHED',
      isNew = false,
      isNewArrival = false,
      isTrending = false,
      isFeatured = false,
      images = [],
      videos = [],
      videoUrl = null,
      variants = [],
      occasionIds = [],
      festivalIds = [],
    } = req.body;

    if (!name || !sku || !categoryId || basePrice === undefined) {
      return sendError(res, {
        message: 'Name, SKU, Category, and Base Price are required.',
        statusCode: 400,
      });
    }

    const slug = (
      customSlug ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '')
    ) + (customSlug ? '' : `-${Date.now().toString().slice(-4)}`);

    const result = await prisma.$transaction(async (tx) => {
      // 1. Create base product
      const product = await tx.product.create({
        data: {
          name: name.trim(),
          slug,
          sku: sku.trim().toUpperCase(),
          categoryId,
          subcategoryId: subcategoryId || null,
          shortDescription: shortDescription || null,
          description: description || null,
          fabric: fabric || null,
          embroidery: embroidery || null,
          careInstructions: careInstructions || null,
          basePrice: parseFloat(basePrice),
          discountType,
          discountValue: parseFloat(discountValue) || 0,
          hsnCode: String(hsnCode || '6204').trim() || '6204',
          gstRate: gstRate !== undefined && gstRate !== '' ? parseFloat(gstRate) : 5,
          status,
          isNewArrival: Boolean(isNew || isNewArrival),
          isTrending: Boolean(isTrending),
          isFeatured: Boolean(isFeatured),
        },
      });

      // 2. Create images if provided (Enforce max 5 images per product)
      const safeImages = (Array.isArray(images) ? images : []).slice(0, 5);
      if (safeImages.length > 0) {
        await tx.productImage.createMany({
          data: safeImages.map((img, idx) => ({
            productId: product.id,
            url: img.url,
            altText: img.altText || `${name} view`,
            colorId: img.colorId || null,
            isPrimary: img.isPrimary !== undefined ? Boolean(img.isPrimary) : idx === 0,
            displayOrder: img.displayOrder !== undefined ? parseInt(img.displayOrder, 10) : idx,
          })),
        });
      }

      // 3. Create product video if provided (Enforce max 1 video per product)
      let videoRecords = [];
      if (Array.isArray(videos) && videos.length > 0) {
        const v = videos[0];
        if (v && (typeof v === 'string' ? v.trim() : v.url?.trim())) {
          videoRecords.push({
            productId: product.id,
            url: typeof v === 'string' ? v.trim() : v.url.trim(),
            thumbnail: (typeof v === 'object' && v.thumbnail) || null,
            title: (typeof v === 'object' && v.title) || `${name} Video`,
            displayOrder: 0,
          });
        }
      } else if (videoUrl && typeof videoUrl === 'string' && videoUrl.trim()) {
        videoRecords.push({
          productId: product.id,
          url: videoUrl.trim(),
          thumbnail: null,
          title: `${name} Video`,
          displayOrder: 0,
        });
      }

      if (videoRecords.length > 0) {
        await tx.productVideo.createMany({
          data: videoRecords,
        });
      }

      // 4. Create variants if provided
      if (variants && variants.length > 0) {
        await tx.productVariant.createMany({
          data: variants.map((v, idx) => ({
            productId: product.id,
            sku: v.sku || `${product.sku}-${idx + 1}`,
            colorId: v.colorId || null,
            sizeId: v.sizeId || null,
            stock: parseInt(v.stock, 10) || 0,
            priceOverride: v.priceOverride ? parseFloat(v.priceOverride) : null,
          })),
        });
      }

      // 4. Link occasions
      if (occasionIds && occasionIds.length > 0) {
        await tx.productOccasion.createMany({
          data: occasionIds.map((occId) => ({
            productId: product.id,
            occasionId: occId,
          })),
        });
      }

      // 5. Link festivals
      if (festivalIds && festivalIds.length > 0) {
        await tx.productFestival.createMany({
          data: festivalIds.map((festId) => ({
            productId: product.id,
            festivalId: festId,
          })),
        });
      }

      return product;
    });

    return sendSuccess(res, {
      message: 'Product created successfully.',
      statusCode: 201,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/products/:id
 * Admin: Update a product and sync its variants, images, and relations atomically
 */
export const updateAdminProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      name,
      slug,
      sku,
      categoryId,
      subcategoryId,
      shortDescription,
      description,
      fabric,
      embroidery,
      careInstructions,
      basePrice,
      discountType,
      discountValue,
      hsnCode,
      gstRate,
      status,
      isNew,
      isNewArrival,
      isTrending,
      isFeatured,
      images,
      videos,
      videoUrl,
      variants,
      occasionIds,
      festivalIds,
    } = req.body;

    const existing = await prisma.product.findUnique({
      where: { id },
    });

    if (!existing || existing.deletedAt) {
      return sendError(res, { message: 'Product not found.', statusCode: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      // 1. Update basic product fields
      const updateData = {};
      if (name !== undefined) updateData.name = name.trim();
      if (slug !== undefined) updateData.slug = slug.trim();
      if (sku !== undefined) updateData.sku = sku.trim().toUpperCase();
      if (categoryId !== undefined) updateData.categoryId = categoryId;
      if (subcategoryId !== undefined) updateData.subcategoryId = subcategoryId || null;
      if (shortDescription !== undefined) updateData.shortDescription = shortDescription;
      if (description !== undefined) updateData.description = description;
      if (fabric !== undefined) updateData.fabric = fabric;
      if (embroidery !== undefined) updateData.embroidery = embroidery;
      if (careInstructions !== undefined) updateData.careInstructions = careInstructions;
      if (basePrice !== undefined) updateData.basePrice = parseFloat(basePrice);
      if (discountType !== undefined) updateData.discountType = discountType;
      if (discountValue !== undefined) updateData.discountValue = parseFloat(discountValue) || 0;
      if (hsnCode !== undefined) updateData.hsnCode = String(hsnCode || '6204').trim() || '6204';
      if (gstRate !== undefined && gstRate !== '') updateData.gstRate = parseFloat(gstRate);
      if (status !== undefined) updateData.status = status;
      if (isNew !== undefined || isNewArrival !== undefined) {
        updateData.isNewArrival = Boolean(isNew !== undefined ? isNew : isNewArrival);
      }
      if (isTrending !== undefined) updateData.isTrending = Boolean(isTrending);
      if (isFeatured !== undefined) updateData.isFeatured = Boolean(isFeatured);

      const product = await tx.product.update({
        where: { id },
        data: updateData,
      });

      // 2. Sync images if provided (Enforce max 5 images per product)
      if (images !== undefined && Array.isArray(images)) {
        const safeImages = images.slice(0, 5);
        await tx.productImage.deleteMany({ where: { productId: id } });
        if (safeImages.length > 0) {
          await tx.productImage.createMany({
            data: safeImages.map((img, idx) => ({
              productId: id,
              url: img.url,
              altText: img.altText || `${product.name} image`,
              colorId: img.colorId || null,
              isPrimary: img.isPrimary !== undefined ? Boolean(img.isPrimary) : idx === 0,
              displayOrder: img.displayOrder !== undefined ? parseInt(img.displayOrder, 10) : idx,
            })),
          });
        }
      }

      // 3. Sync product video if provided (Enforce max 1 video per product)
      if (videos !== undefined || videoUrl !== undefined) {
        await tx.productVideo.deleteMany({ where: { productId: id } });
        let videoRecords = [];
        if (Array.isArray(videos) && videos.length > 0) {
          const v = videos[0];
          if (v && (typeof v === 'string' ? v.trim() : v.url?.trim())) {
            videoRecords.push({
              productId: id,
              url: typeof v === 'string' ? v.trim() : v.url.trim(),
              thumbnail: (typeof v === 'object' && v.thumbnail) || null,
              title: (typeof v === 'object' && v.title) || `${product.name} Video`,
              displayOrder: 0,
            });
          }
        } else if (videoUrl && typeof videoUrl === 'string' && videoUrl.trim()) {
          videoRecords.push({
            productId: id,
            url: videoUrl.trim(),
            thumbnail: null,
            title: `${product.name} Video`,
            displayOrder: 0,
          });
        }

        if (videoRecords.length > 0) {
          await tx.productVideo.createMany({
            data: videoRecords,
          });
        }
      }

      // 4. Sync variants if provided
      if (variants !== undefined && Array.isArray(variants)) {
        await tx.productVariant.deleteMany({ where: { productId: id } });
        if (variants.length > 0) {
          await tx.productVariant.createMany({
            data: variants.map((v, idx) => ({
              productId: id,
              sku: v.sku || `${product.sku}-${idx + 1}`,
              colorId: v.colorId || null,
              sizeId: v.sizeId || null,
              stock: parseInt(v.stock, 10) || 0,
              priceOverride: v.priceOverride ? parseFloat(v.priceOverride) : null,
            })),
          });
        }
      }

      // 4. Sync occasions if provided
      if (occasionIds !== undefined && Array.isArray(occasionIds)) {
        await tx.productOccasion.deleteMany({ where: { productId: id } });
        if (occasionIds.length > 0) {
          await tx.productOccasion.createMany({
            data: occasionIds.map((occId) => ({
              productId: id,
              occasionId: occId,
            })),
          });
        }
      }

      // 5. Sync festivals if provided
      if (festivalIds !== undefined && Array.isArray(festivalIds)) {
        await tx.productFestival.deleteMany({ where: { productId: id } });
        if (festivalIds.length > 0) {
          await tx.productFestival.createMany({
            data: festivalIds.map((festId) => ({
              productId: id,
              festivalId: festId,
            })),
          });
        }
      }

      return product;
    });

    return sendSuccess(res, {
      message: 'Product updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/products/:id
 * Admin: Soft delete product
 */
export const deleteAdminProduct = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await prisma.product.findUnique({
      where: { id },
    });

    if (!existing || existing.deletedAt) {
      return sendError(res, { message: 'Product not found.', statusCode: 404 });
    }

    await prisma.product.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: 'DRAFT',
      },
    });

    return sendSuccess(res, {
      message: 'Product archived successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/admin/inventory/:variantId
 * Admin: Quick stock update for variant
 */
export const updateVariantStock = async (req, res, next) => {
  try {
    const { variantId } = req.params;
    const { stock } = req.body;

    if (stock === undefined || isNaN(stock)) {
      return sendError(res, { message: 'Valid stock number is required.', statusCode: 400 });
    }

    const updated = await prisma.productVariant.update({
      where: { id: variantId },
      data: {
        stock: parseInt(stock, 10),
      },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        color: { select: { id: true, name: true } },
        size: { select: { id: true, name: true } },
      },
    });

    return sendSuccess(res, {
      message: 'Variant stock updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};
