import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { AppError } from '../middleware/errorHandler.js';
import { buildCloudinaryDeliveryUrls } from '../services/cloudinary.service.js';
import { normalizeProductShippingFlags } from '../services/deliveryCharge.service.js';

const MAX_PRODUCT_IMAGES = 25;

function normalizeProductImages(images, productName) {
  const safeImages = (Array.isArray(images) ? images : [])
    .filter((img) => img && typeof img.url === 'string' && img.url.trim().length > 0)
    .slice(0, MAX_PRODUCT_IMAGES);

  if (safeImages.length === 0) return [];
  const hasPrimary = safeImages.some((img) => Boolean(img.isPrimary));

  return safeImages.map((img, idx) => ({
    url: img.url.trim(),
    publicId: img.publicId ? String(img.publicId).trim() : null,
    altText: (img.altText && String(img.altText).trim()) || `${productName} view`,
    colorId: img.colorId || null,
    isPrimary: hasPrimary ? Boolean(img.isPrimary) : idx === 0,
    displayOrder: idx,
  }));
}

function buildNormalizedVideoRecord(rawVideo, productName) {
  if (!rawVideo) return null;
  const url = typeof rawVideo === 'string' ? rawVideo.trim() : String(rawVideo.url || '').trim();
  if (!url) return null;
  const publicId =
    typeof rawVideo === 'object' && rawVideo.publicId ? String(rawVideo.publicId).trim() : null;
  const explicitThumb =
    typeof rawVideo === 'object' && rawVideo.thumbnail ? String(rawVideo.thumbnail).trim() : '';
  const delivery = buildCloudinaryDeliveryUrls(url, publicId || '', 'video');
  return {
    url,
    publicId,
    thumbnail: explicitThumb || delivery.thumbnailUrl || null,
    title:
      (typeof rawVideo === 'object' && rawVideo.title && String(rawVideo.title).trim()) ||
      `${productName} Video`,
    displayOrder: 0,
  };
}

function slugifyText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

async function generateUniqueColorSlug(tx, desiredBase, productId, colorId) {
  const cleanBase = slugifyText(desiredBase) || `variant-${String(colorId || '').slice(-4)}`;
  let candidate = cleanBase;
  let counter = 2;

  while (true) {
    const [existingColorVar, existingProduct] = await Promise.all([
      tx.productColorVariant.findUnique({
        where: { slug: candidate },
        select: { productId: true, colorId: true },
      }),
      tx.product.findUnique({
        where: { slug: candidate },
        select: { id: true },
      }),
    ]);

    const takenByOtherColor =
      existingColorVar && !(existingColorVar.productId === productId && existingColorVar.colorId === colorId);
    const takenByProduct = Boolean(existingProduct);

    if (!takenByOtherColor && !takenByProduct) {
      return candidate;
    }
    candidate = `${cleanBase}-${counter++}`;
  }
}

async function syncProductColorVariants(tx, { product, colorDetails = [], variants = [] }) {
  const detailsByColor = new Map();
  const orderedColorIds = [];

  (Array.isArray(colorDetails) ? colorDetails : []).forEach((cd) => {
    const cid = String(cd?.colorId || '').trim();
    if (!cid || detailsByColor.has(cid)) return;
    detailsByColor.set(cid, {
      title: cd?.title !== undefined && cd?.title !== null ? String(cd.title).trim() : '',
      shortDescription:
        cd?.shortDescription !== undefined && cd?.shortDescription !== null
          ? String(cd.shortDescription).trim()
          : '',
      slug: cd?.slug ? String(cd.slug).trim() : '',
    });
    orderedColorIds.push(cid);
  });

  (Array.isArray(variants) ? variants : []).forEach((v) => {
    const cid = String(v?.colorId || '').trim();
    if (cid && !orderedColorIds.includes(cid)) {
      orderedColorIds.push(cid);
    }
  });

  if (orderedColorIds.length === 0) {
    await tx.productColorVariant.deleteMany({ where: { productId: product.id } });
    return;
  }

  const [colorRows, existingColorVariants] = await Promise.all([
    tx.color.findMany({
      where: { id: { in: orderedColorIds } },
      select: { id: true, name: true, hex: true },
    }),
    tx.productColorVariant.findMany({
      where: { productId: product.id },
    }),
  ]);

  const colorMap = new Map(colorRows.map((c) => [c.id, c]));
  const existingMap = new Map(existingColorVariants.map((cv) => [cv.colorId, cv]));

  const removedIds = existingColorVariants
    .filter((cv) => !orderedColorIds.includes(cv.colorId))
    .map((cv) => cv.id);

  if (removedIds.length > 0) {
    await tx.productColorVariant.deleteMany({
      where: { id: { in: removedIds } },
    });
  }

  for (let idx = 0; idx < orderedColorIds.length; idx++) {
    const colorId = orderedColorIds[idx];
    const colorObj = colorMap.get(colorId);
    if (!colorObj) continue;

    const detail = detailsByColor.get(colorId) || {};
    const existingRow = existingMap.get(colorId);

    const effectiveTitle = detail.title || `${product.name} – ${colorObj.name}`;
    const effectiveShortDesc = detail.shortDescription || null;
    const desiredSlug =
      detail.slug ||
      (existingRow?.slug && detail.title === existingRow?.title
        ? existingRow.slug
        : `${product.slug}-${colorObj.name}`);
    const uniqueSlug =
      existingRow?.slug && desiredSlug === existingRow.slug
        ? existingRow.slug
        : await generateUniqueColorSlug(tx, desiredSlug, product.id, colorId);

    if (existingRow) {
      await tx.productColorVariant.update({
        where: { id: existingRow.id },
        data: {
          title: effectiveTitle,
          slug: uniqueSlug,
          shortDescription: effectiveShortDesc,
          displayOrder: idx,
        },
      });
    } else {
      await tx.productColorVariant.create({
        data: {
          productId: product.id,
          colorId,
          title: effectiveTitle,
          slug: uniqueSlug,
          shortDescription: effectiveShortDesc,
          displayOrder: idx,
        },
      });
    }
  }
}

function buildOrderedProductColors(product) {
  const colorMap = new Map();

  (product.colorVariants || []).forEach((cv) => {
    if (cv?.color && !colorMap.has(cv.colorId)) {
      colorMap.set(cv.colorId, { color: cv.color, colorVariant: cv });
    }
  });

  (product.variants || []).forEach((v) => {
    if (v?.color && !colorMap.has(v.colorId)) {
      colorMap.set(v.colorId, { color: v.color, colorVariant: null });
    }
  });

  return Array.from(colorMap.values());
}

function buildSizesForColor(variants = [], colorId) {
  const sizesMap = new Map();
  variants.forEach((v) => {
    if (v.colorId === colorId && v.size && !sizesMap.has(v.size.id)) {
      sizesMap.set(v.size.id, v.size);
    }
  });
  return Array.from(sizesMap.values()).sort(
    (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
  );
}

function getImagesForColor(allImages = [], colorId) {
  const exact = allImages.filter((img) => img.colorId === colorId);
  if (exact.length > 0) return exact;
  const general = allImages.filter((img) => !img.colorId);
  return general.length > 0 ? general : allImages;
}

function normalizeAndValidateVariants(variants, baseSku) {
  if (!Array.isArray(variants) || variants.length === 0) return [];

  const comboSeen = new Set();
  const skuSeen = new Set();
  const normalized = [];

  for (let idx = 0; idx < variants.length; idx++) {
    const v = variants[idx] || {};
    const colorId = String(v.colorId || '').trim();
    const sizeId = String(v.sizeId || '').trim();

    if (!colorId || !sizeId) {
      throw new AppError(
        `Variant row #${idx + 1} must specify both a Color and a Size.`,
        400
      );
    }

    const comboKey = `${colorId}::${sizeId}`;
    if (comboSeen.has(comboKey)) {
      throw new AppError(
        'Duplicate Color and Size variant combination found. Please keep each combination unique.',
        400
      );
    }
    comboSeen.add(comboKey);

    const parsedStock =
      v.stock === '' || v.stock === null || v.stock === undefined ? 0 : Number(v.stock);
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      throw new AppError(
        `Variant row #${idx + 1} stock must be a non-negative whole number.`,
        400
      );
    }

    const variantSku = String(v.sku || `${baseSku}-${idx + 1}`).trim().toUpperCase();
    if (!variantSku) {
      throw new AppError(`Variant row #${idx + 1} requires a SKU.`, 400);
    }
    if (skuSeen.has(variantSku)) {
      throw new AppError(
        `Duplicate variant SKU "${variantSku}". Every variant must have a unique SKU.`,
        400
      );
    }
    skuSeen.add(variantSku);

    const parsedPrice =
      v.priceOverride !== undefined && v.priceOverride !== null && String(v.priceOverride).trim() !== ''
        ? parseFloat(v.priceOverride)
        : null;
    if (parsedPrice !== null && (Number.isNaN(parsedPrice) || parsedPrice < 0)) {
      throw new AppError(`Variant "${variantSku}" has an invalid price override.`, 400);
    }

    normalized.push({
      sku: variantSku,
      colorId,
      sizeId,
      stock: parsedStock,
      priceOverride: parsedPrice,
    });
  }

  return normalized;
}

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
      isBestSeller,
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
    if (isBestSeller === 'true') {
      where.isBestSeller = true;
    }
    if (isFeatured === 'true') {
      where.isFeatured = true;
    }
    if (discount === 'true') {
      where.discountType = { not: 'NONE' };
    }

    // Search query across name, sku, fabric, description, and color variant titles/colors
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q } },
        { sku: { contains: q } },
        { shortDescription: { contains: q } },
        { fabric: { contains: q } },
        { embroidery: { contains: q } },
        { colorVariants: { some: { title: { contains: q } } } },
        { colorVariants: { some: { shortDescription: { contains: q } } } },
        { variants: { some: { color: { name: { contains: q } } } } },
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
        totalPages: Math.max(1, Math.ceil(total / take)),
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
            { colorVariants: { some: { title: { contains: query } } } },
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
            take: 3,
            select: { url: true, colorId: true },
          },
          colorVariants: {
            orderBy: { displayOrder: 'asc' },
            select: { title: true, slug: true, colorId: true },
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

    const normalizedSuggestions = products.map((p) => {
      const matchedColorVar =
        p.colorVariants?.find((cv) =>
          String(cv.title || '').toLowerCase().includes(query.toLowerCase())
        ) || p.colorVariants?.[0];
      const matchedImg =
        (matchedColorVar
          ? p.images?.find((img) => img.colorId === matchedColorVar.colorId)
          : null) || p.images?.[0];
      return {
        ...p,
        name: matchedColorVar?.title || p.name,
        slug: matchedColorVar?.slug || p.slug,
        images: matchedImg ? [{ url: matchedImg.url }] : p.images,
      };
    });

    return sendSuccess(res, {
      message: 'Search suggestions retrieved.',
      data: { products: normalizedSuggestions, categories },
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
    const requestedColor = req.query.color ? String(req.query.color).trim() : '';

    const productInclude = {
      category: true,
      subcategory: true,
      images: {
        orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
        include: { color: true },
      },
      videos: {
        orderBy: { displayOrder: 'asc' },
      },
      colorVariants: {
        orderBy: { displayOrder: 'asc' },
        include: { color: true },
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
    };

    let matchedColorVar = null;
    let product = await prisma.product.findUnique({
      where: { slug },
      include: productInclude,
    });

    if (!product) {
      matchedColorVar = await prisma.productColorVariant.findUnique({
        where: { slug },
        select: { productId: true, colorId: true },
      });

      if (matchedColorVar) {
        product = await prisma.product.findUnique({
          where: { id: matchedColorVar.productId },
          include: productInclude,
        });
      }
    }

    if (!product || product.deletedAt || product.status !== 'PUBLISHED') {
      return sendError(res, { message: 'Product not found.', statusCode: 404 });
    }

    // Increment view count asynchronously
    prisma.product.update({
      where: { id: product.id },
      data: { viewCount: { increment: 1 } },
    }).catch((err) => console.error('Failed to increment viewCount:', err));

    // Fetch related products (same category, excluding this parent product)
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
        variants: {
          include: { color: true, size: true },
        },
        category: { select: { name: true, slug: true } },
      },
    });

    // Extract unique available colors, color-wise metadata, and sizes
    const orderedColors = buildOrderedProductColors(product);
    const availableColors = orderedColors.map((entry) => entry.color);

    const sizesMap = new Map();
    product.variants.forEach((v) => {
      if (v.size && !sizesMap.has(v.size.id)) {
        sizesMap.set(v.size.id, v.size);
      }
    });

    const colorVariantsSummary = orderedColors.map(({ color, colorVariant }) => {
      const colorImages = getImagesForColor(product.images || [], color.id);
      const colorSizes = buildSizesForColor(product.variants || [], color.id);
      return {
        id: colorVariant?.id || null,
        colorId: color.id,
        color,
        title:
          colorVariant?.title ||
          (orderedColors.length > 1 ? `${product.name} – ${color.name}` : product.name),
        slug: colorVariant?.slug || `${product.slug}?color=${encodeURIComponent(color.id)}`,
        shortDescription: colorVariant?.shortDescription || product.shortDescription || null,
        primaryImage: colorImages[0]?.url || null,
        availableSizes: colorSizes,
      };
    });

    let initialColorId = matchedColorVar?.colorId || null;
    if (!initialColorId && requestedColor) {
      const byQuery = availableColors.find(
        (c) =>
          c.id === requestedColor ||
          String(c.name || '').toLowerCase() === requestedColor.toLowerCase()
      );
      if (byQuery) initialColorId = byQuery.id;
    }
    if (!initialColorId) {
      const firstInStock = product.variants?.find((v) => (v.stock || 0) > 0);
      initialColorId = firstInStock?.colorId || availableColors[0]?.id || null;
    }

    return sendSuccess(res, {
      message: 'Product retrieved successfully.',
      data: {
        ...product,
        initialColorId,
        colorVariants: colorVariantsSummary,
        availableColors,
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
      const primaryImage = p.images.find((img) => img.isPrimary)?.url || p.images[0]?.url || '/logo/muskan-logo.webp';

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
        showDiscountOnScreen: p.showDiscountOnScreen !== false,
        offerCouponCode: p.offerCouponCode || null,
        offerStripText: p.offerStripText || null,
        status: p.status,
        applyDeliveryCharge: p.freeDelivery ? false : p.applyDeliveryCharge !== false,
        freeDelivery: Boolean(p.freeDelivery),
        isNew: p.isNewArrival,
        isNewArrival: p.isNewArrival,
        isTrending: p.isTrending,
        isBestSeller: Boolean(p.isBestSeller),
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
        colorVariants: {
          orderBy: { displayOrder: 'asc' },
          include: { color: true },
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
        showDiscountOnScreen: product.showDiscountOnScreen !== false,
        offerCouponCode: product.offerCouponCode || null,
        offerStripText: product.offerStripText || null,
        applyDeliveryCharge: product.freeDelivery ? false : product.applyDeliveryCharge !== false,
        freeDelivery: Boolean(product.freeDelivery),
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
      showDiscountOnScreen = true,
      offerCouponCode = null,
      offerStripText = null,
      hsnCode = '6204',
      gstRate = 5,
      applyDeliveryCharge,
      freeDelivery,
      weightGrams = 800,
      lengthCm = 35,
      breadthCm = 25,
      heightCm = 5,
      status = 'PUBLISHED',
      isNew = false,
      isNewArrival = false,
      isTrending = false,
      isBestSeller = false,
      isFeatured = false,
      images = [],
      videos = [],
      videoUrl = null,
      colorDetails = [],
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

    const normalizedSku = sku.trim().toUpperCase();
    const shippingFlags = normalizeProductShippingFlags({
      applyDeliveryCharge,
      freeDelivery,
      existingApplyDeliveryCharge: true,
      existingFreeDelivery: false,
    });
    const validatedImages = normalizeProductImages(images, name.trim());
    const validatedVariants = normalizeAndValidateVariants(variants, normalizedSku);

async function ensureVariantSkusAvailable(tx, variants = [], excludeProductId = null) {
  const skus = Array.from(new Set((variants || []).map((v) => v.sku).filter(Boolean)));
  if (skus.length === 0) return;

  const conflicts = await tx.productVariant.findMany({
    where: {
      sku: { in: skus },
      ...(excludeProductId ? { productId: { not: excludeProductId } } : {}),
    },
    include: {
      product: { select: { id: true, name: true, sku: true, deletedAt: true } },
    },
  });

  for (const conflict of conflicts) {
    if (conflict.product?.deletedAt) {
      await tx.productVariant.update({
        where: { id: conflict.id },
        data: { sku: `ARCHIVED-${conflict.id.slice(-8)}-${conflict.sku}`.slice(0, 120) },
      });
    } else {
      throw new AppError(
        `Variant SKU "${conflict.sku}" is already used by "${conflict.product?.name || 'another product'}" (${conflict.product?.sku || ''}). Please use a unique variant SKU.`,
        409
      );
    }
  }
}

const result = await prisma.$transaction(async (tx) => {
      await ensureVariantSkusAvailable(tx, validatedVariants, null);
      // 1. Create base product
      const product = await tx.product.create({
        data: {
          name: name.trim(),
          slug,
          sku: normalizedSku,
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
          showDiscountOnScreen: showDiscountOnScreen !== false,
          offerCouponCode: offerCouponCode ? String(offerCouponCode).trim().toUpperCase().slice(0, 100) : null,
          offerStripText: offerStripText ? String(offerStripText).trim().slice(0, 255) : null,
          hsnCode: String(hsnCode || '6204').trim() || '6204',
          gstRate: gstRate !== undefined && gstRate !== '' ? parseFloat(gstRate) : 5,
          applyDeliveryCharge: shippingFlags.applyDeliveryCharge,
          freeDelivery: shippingFlags.freeDelivery,
          weightGrams: parseInt(weightGrams, 10) > 0 ? parseInt(weightGrams, 10) : 800,
          lengthCm: parseFloat(lengthCm) > 0 ? parseFloat(lengthCm) : 35,
          breadthCm: parseFloat(breadthCm) > 0 ? parseFloat(breadthCm) : 25,
          heightCm: parseFloat(heightCm) > 0 ? parseFloat(heightCm) : 5,
          status,
          isNewArrival: Boolean(isNew || isNewArrival),
          isTrending: Boolean(isTrending),
          isBestSeller: Boolean(isBestSeller),
          isFeatured: Boolean(isFeatured),
        },
      });

      // 2. Create images if provided (supports multi-color gallery up to 25 images)
      if (validatedImages.length > 0) {
        await tx.productImage.createMany({
          data: validatedImages.map((img) => ({
            ...img,
            productId: product.id,
          })),
        });
      }

      // 3. Create product video if provided (Enforce max 1 video per product)
      let videoRecords = [];
      if (Array.isArray(videos) && videos.length > 0) {
        const rec = buildNormalizedVideoRecord(videos[0], name);
        if (rec) videoRecords.push({ productId: product.id, ...rec });
      } else if (videoUrl && typeof videoUrl === 'string' && videoUrl.trim()) {
        const rec = buildNormalizedVideoRecord(videoUrl, name);
        if (rec) videoRecords.push({ productId: product.id, ...rec });
      }

      if (videoRecords.length > 0) {
        await tx.productVideo.createMany({
          data: videoRecords,
        });
      }

      // 4. Create color-wise title/description/slug records
      await syncProductColorVariants(tx, {
        product,
        colorDetails,
        variants: validatedVariants,
      });

      // 5. Create variants if provided
      if (validatedVariants.length > 0) {
        await tx.productVariant.createMany({
          data: validatedVariants.map((v) => ({
            ...v,
            productId: product.id,
          })),
        });
      }

      // 6. Link occasions
      if (occasionIds && occasionIds.length > 0) {
        await tx.productOccasion.createMany({
          data: occasionIds.map((occId) => ({
            productId: product.id,
            occasionId: occId,
          })),
        });
      }

      // 7. Link festivals
      if (festivalIds && festivalIds.length > 0) {
        await tx.productFestival.createMany({
          data: festivalIds.map((festId) => ({
            productId: product.id,
            festivalId: festId,
          })),
        });
      }

      return tx.product.findUnique({
        where: { id: product.id },
        include: {
          images: { orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }] },
          colorVariants: { orderBy: { displayOrder: 'asc' }, include: { color: true } },
          variants: { include: { color: true, size: true } },
        },
      });
    });

    const { syncProductHomepageSectionFlags } = await import('../services/homepage.service.js');
    await syncProductHomepageSectionFlags(result).catch(() => { });

    const createdVariantIds = (result?.variants || []).map((v) => v.id).filter(Boolean);
    if (createdVariantIds.length > 0) {
      import('../services/lowStockAlert.service.js')
        .then(({ evaluateLowStockForVariants }) => evaluateLowStockForVariants(createdVariantIds))
        .catch((err) => console.warn('[LowStockAlert] Product create hook error:', err?.message));
    }

    let notificationSummary = null;
    if (result?.status === 'PUBLISHED') {
      const [{ triggerProductPublishedNotification }, { triggerAutoProductMarketing }] = await Promise.all([
        import('../services/notification.service.js'),
        import('../services/marketing.service.js'),
      ]);
      const [, mktRes] = await Promise.allSettled([
        triggerProductPublishedNotification(result),
        triggerAutoProductMarketing(result),
      ]);
      if (mktRes.status === 'fulfilled') {
        notificationSummary = mktRes.value;
      } else {
        notificationSummary = {
          skipped: true,
          reason: 'TRIGGER_ERROR',
          error: mktRes.reason?.message || 'Failed to trigger New Product notification.',
        };
      }
    }

    return sendSuccess(res, {
      message: 'Product created successfully.',
      statusCode: 201,
      data: {
        ...result,
        notificationSummary,
      },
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
      showDiscountOnScreen,
      offerCouponCode,
      offerStripText,
      hsnCode,
      gstRate,
      applyDeliveryCharge,
      freeDelivery,
      weightGrams,
      lengthCm,
      breadthCm,
      heightCm,
      status,
      isNew,
      isNewArrival,
      isTrending,
      isBestSeller,
      isFeatured,
      images,
      videos,
      videoUrl,
      colorDetails,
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

    const effectiveSku = (sku !== undefined ? sku.trim() : existing.sku).toUpperCase();
    const effectiveName = name !== undefined ? name.trim() : existing.name;
    const validatedImages =
      images !== undefined && Array.isArray(images)
        ? normalizeProductImages(images, effectiveName)
        : undefined;
    const validatedVariants =
      variants !== undefined && Array.isArray(variants)
        ? normalizeAndValidateVariants(variants, effectiveSku)
        : undefined;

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
      if (showDiscountOnScreen !== undefined) updateData.showDiscountOnScreen = Boolean(showDiscountOnScreen);
      if (offerCouponCode !== undefined) {
        updateData.offerCouponCode = offerCouponCode
          ? String(offerCouponCode).trim().toUpperCase().slice(0, 100)
          : null;
      }
      if (offerStripText !== undefined) {
        updateData.offerStripText = offerStripText
          ? String(offerStripText).trim().slice(0, 255)
          : null;
      }
      if (hsnCode !== undefined) updateData.hsnCode = String(hsnCode || '6204').trim() || '6204';
      if (gstRate !== undefined && gstRate !== '') updateData.gstRate = parseFloat(gstRate);
      if (applyDeliveryCharge !== undefined || freeDelivery !== undefined) {
        const nextFlags = normalizeProductShippingFlags({
          applyDeliveryCharge,
          freeDelivery,
          existingApplyDeliveryCharge: existing.applyDeliveryCharge,
          existingFreeDelivery: existing.freeDelivery,
        });
        updateData.applyDeliveryCharge = nextFlags.applyDeliveryCharge;
        updateData.freeDelivery = nextFlags.freeDelivery;
      }
      if (weightGrams !== undefined && weightGrams !== '') {
        updateData.weightGrams = Math.max(100, parseInt(weightGrams, 10) || 800);
      }
      if (lengthCm !== undefined && lengthCm !== '') updateData.lengthCm = Math.max(1, parseFloat(lengthCm) || 35);
      if (breadthCm !== undefined && breadthCm !== '') updateData.breadthCm = Math.max(1, parseFloat(breadthCm) || 25);
      if (heightCm !== undefined && heightCm !== '') updateData.heightCm = Math.max(1, parseFloat(heightCm) || 5);
      if (status !== undefined) updateData.status = status;
      if (isNew !== undefined || isNewArrival !== undefined) {
        updateData.isNewArrival = Boolean(isNew !== undefined ? isNew : isNewArrival);
      }
      if (isTrending !== undefined) updateData.isTrending = Boolean(isTrending);
      if (isBestSeller !== undefined) updateData.isBestSeller = Boolean(isBestSeller);
      if (isFeatured !== undefined) updateData.isFeatured = Boolean(isFeatured);

      const product = await tx.product.update({
        where: { id },
        data: updateData,
      });

      // 2. Sync images if provided (supports multi-color gallery up to 25 images)
      if (validatedImages !== undefined) {
        await tx.productImage.deleteMany({ where: { productId: id } });
        if (validatedImages.length > 0) {
          await tx.productImage.createMany({
            data: validatedImages.map((img) => ({
              ...img,
              productId: id,
            })),
          });
        }
      }

      // 3. Sync product video if provided (Enforce max 1 video per product)
      if (videos !== undefined || videoUrl !== undefined) {
        await tx.productVideo.deleteMany({ where: { productId: id } });
        let videoRecords = [];
        if (Array.isArray(videos) && videos.length > 0) {
          const rec = buildNormalizedVideoRecord(videos[0], product.name);
          if (rec) videoRecords.push({ productId: id, ...rec });
        } else if (videoUrl && typeof videoUrl === 'string' && videoUrl.trim()) {
          const rec = buildNormalizedVideoRecord(videoUrl, product.name);
          if (rec) videoRecords.push({ productId: id, ...rec });
        }

        if (videoRecords.length > 0) {
          await tx.productVideo.createMany({
            data: videoRecords,
          });
        }
      }

      // 4. Sync variants in-place by (colorId, sizeId) so existing cart references stay intact
      if (validatedVariants !== undefined) {
        await ensureVariantSkusAvailable(tx, validatedVariants, id);

        const existingVariants = await tx.productVariant.findMany({
          where: { productId: id },
        });
        const existingByCombo = new Map(
          existingVariants.map((ev) => [`${ev.colorId}::${ev.sizeId}`, ev])
        );
        const keepIds = new Set();
        const toUpdate = [];
        const toCreate = [];

        for (const v of validatedVariants) {
          const match = existingByCombo.get(`${v.colorId}::${v.sizeId}`);
          if (match) {
            keepIds.add(match.id);
            toUpdate.push({ match, v });
          } else {
            toCreate.push({ ...v, productId: id });
          }
        }

        // Delete removed variants FIRST so their SKUs are freed before updates/inserts
        const removeIds = existingVariants
          .filter((ev) => !keepIds.has(ev.id))
          .map((ev) => ev.id);

        if (removeIds.length > 0) {
          await tx.productVariant.deleteMany({
            where: { id: { in: removeIds } },
          });
        }

        // Park changing SKUs temporarily if any target SKU collides with another kept variant's old SKU
        const oldKeptSkus = new Set(toUpdate.map(({ match }) => match.sku));
        const needsPark = toUpdate.filter(
          ({ match, v }) => match.sku !== v.sku && oldKeptSkus.has(v.sku)
        );
        for (const { match } of needsPark) {
          await tx.productVariant.update({
            where: { id: match.id },
            data: { sku: `__TMP_${match.id}` },
          });
        }

        for (const { match, v } of toUpdate) {
          await tx.productVariant.update({
            where: { id: match.id },
            data: {
              sku: v.sku,
              stock: v.stock,
              priceOverride: v.priceOverride,
            },
          });
        }

        if (toCreate.length > 0) {
          await tx.productVariant.createMany({
            data: toCreate,
          });
        }
      }

      // 5. Sync color-wise product details (title, short description, slug)
      if (colorDetails !== undefined || validatedVariants !== undefined) {
        const latestVariants =
          validatedVariants !== undefined
            ? validatedVariants
            : await tx.productVariant.findMany({ where: { productId: id } });
        await syncProductColorVariants(tx, {
          product,
          colorDetails: colorDetails !== undefined ? colorDetails : [],
          variants: latestVariants,
        });
      }

      // 6. Sync occasions if provided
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

      return tx.product.findUnique({
        where: { id: product.id },
        include: {
          images: { orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }] },
          colorVariants: { orderBy: { displayOrder: 'asc' }, include: { color: true } },
          variants: { include: { color: true, size: true } },
        },
      });
    });

    const { syncProductHomepageSectionFlags } = await import('../services/homepage.service.js');
    await syncProductHomepageSectionFlags(updated).catch(() => { });

    const updatedVariantIds = (updated?.variants || []).map((v) => v.id).filter(Boolean);
    if (updatedVariantIds.length > 0) {
      import('../services/lowStockAlert.service.js')
        .then(({ evaluateLowStockForVariants }) => evaluateLowStockForVariants(updatedVariantIds))
        .catch((err) => console.warn('[LowStockAlert] Product update hook error:', err?.message));
    }

    if (existing.status !== 'PUBLISHED' && updated?.status === 'PUBLISHED') {
      const [{ triggerProductPublishedNotification }, { triggerAutoProductMarketing }] = await Promise.all([
        import('../services/notification.service.js'),
        import('../services/marketing.service.js'),
      ]);
      await Promise.allSettled([
        triggerProductPublishedNotification(updated),
        triggerAutoProductMarketing(updated),
      ]);
    }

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
 * GET /api/admin/inventory
 * Admin: Variant-level inventory listing filterable by product, color, size, and stock status
 */
export const getAdminInventory = async (req, res, next) => {
  try {
    const {
      search = '',
      productId = '',
      colorId = '',
      sizeId = '',
      stockStatus = 'ALL',
    } = req.query;

    const variantWhere = {
      product: { deletedAt: null },
    };
    if (productId) variantWhere.productId = String(productId);
    if (colorId) variantWhere.colorId = String(colorId);
    if (sizeId) variantWhere.sizeId = String(sizeId);

    if (stockStatus === 'OUT') {
      variantWhere.stock = { lte: 0 };
    } else if (stockStatus === 'LOW') {
      variantWhere.stock = { gt: 0, lte: 5 };
    } else if (stockStatus === 'IN') {
      variantWhere.stock = { gt: 0 };
    }

    const q = String(search || '').trim();
    if (q) {
      variantWhere.OR = [
        { sku: { contains: q } },
        { product: { name: { contains: q } } },
        { product: { sku: { contains: q } } },
      ];
    }

    const [variants, allVariantCounts, products, colors, sizes] = await Promise.all([
      prisma.productVariant.findMany({
        where: variantWhere,
        include: {
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              sku: true,
              status: true,
              images: {
                where: { isPrimary: true },
                take: 1,
                select: { url: true },
              },
            },
          },
          color: { select: { id: true, name: true, hex: true } },
          size: { select: { id: true, name: true, displayOrder: true } },
        },
        orderBy: [{ stock: 'asc' }, { updatedAt: 'desc' }],
      }),
      prisma.productVariant.findMany({
        where: { product: { deletedAt: null } },
        select: { stock: true },
      }),
      prisma.product.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true, sku: true },
        orderBy: { name: 'asc' },
      }),
      prisma.color.findMany({
        select: { id: true, name: true, hex: true },
        orderBy: { name: 'asc' },
      }),
      prisma.size.findMany({
        select: { id: true, name: true, displayOrder: true },
        orderBy: { displayOrder: 'asc' },
      }),
    ]);

    const lowStockCount = allVariantCounts.filter((v) => v.stock > 0 && v.stock <= 5).length;
    const outOfStockCount = allVariantCounts.filter((v) => v.stock <= 0).length;
    const totalUnits = allVariantCounts.reduce((s, v) => s + Math.max(0, v.stock || 0), 0);

    return sendSuccess(res, {
      message: 'Inventory retrieved successfully.',
      data: {
        variants: variants.map((v) => ({
          id: v.id,
          productId: v.productId,
          sku: v.sku,
          stock: v.stock,
          priceOverride: v.priceOverride ? Number(v.priceOverride) : null,
          updatedAt: v.updatedAt,
          product: v.product,
          color: v.color,
          size: v.size,
        })),
        summary: {
          totalVariants: allVariantCounts.length,
          filteredVariants: variants.length,
          lowStockCount,
          outOfStockCount,
          totalUnits,
        },
        filters: {
          products,
          colors,
          sizes,
        },
      },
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

    const parsed = Number(stock);
    if (stock === undefined || stock === '' || !Number.isInteger(parsed) || parsed < 0) {
      return sendError(res, {
        message: 'Stock quantity must be a valid non-negative integer.',
        statusCode: 400,
      });
    }

    const updated = await prisma.productVariant.update({
      where: { id: variantId },
      data: {
        stock: parsed,
      },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        color: { select: { id: true, name: true } },
        size: { select: { id: true, name: true } },
      },
    });

    await import('../services/lowStockAlert.service.js')
      .then(({ evaluateLowStockForVariants }) => evaluateLowStockForVariants([updated.id]))
      .catch((err) => console.warn('[LowStockAlert] Variant stock update hook error:', err?.message));

    return sendSuccess(res, {
      message: 'Variant stock updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};
