import prisma from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';

export const VALID_SECTION_KEYS = ['TRENDING_NOW', 'WEDDING_EDIT', 'BESTSELLERS'];

const DEFAULT_SECTIONS = [
  {
    sectionKey: 'TRENDING_NOW',
    isEnabled: true,
    heading: 'Trending Now',
    accentWord: null,
    subtitle: 'Curated boutique pieces capturing the spotlight this season.',
    viewAllLabel: 'View All Trending',
    viewAllUrl: '/trending',
    displayOrder: 1,
    desktopLimit: 4,
    mobileLimit: 4,
    seededDefaults: true,
  },
  {
    sectionKey: 'WEDDING_EDIT',
    isEnabled: true,
    heading: 'The Wedding Edit',
    accentWord: 'Edit',
    subtitle: null,
    viewAllLabel: 'ALL FUNCTIONS',
    viewAllUrl: '/collections',
    displayOrder: 2,
    desktopLimit: 4,
    mobileLimit: 4,
    seededDefaults: false,
  },
  {
    sectionKey: 'BESTSELLERS',
    isEnabled: true,
    heading: 'Our Bestsellers',
    accentWord: null,
    subtitle: 'Signature silhouettes most cherished by Muskan Collection patrons.',
    viewAllLabel: 'View All Bestsellers',
    viewAllUrl: '/shop?isBestSeller=true',
    displayOrder: 3,
    desktopLimit: 4,
    mobileLimit: 4,
    seededDefaults: true,
  },
];

const DEFAULT_WEDDING_CARDS = [
  {
    label: 'MORNING, DAY ONE',
    title: 'Haldi & Mehndi',
    description: 'Colour you can sit cross-legged in.',
    imageUrl: '/images/in-mc/ananya-navya.jpg',
    destinationType: 'COLLECTION',
    destinationUrl: '/collections',
    displayOrder: 0,
    isActive: true,
  },
  {
    label: 'NIGHT OF THE WEDDING',
    title: 'Sangeet & Phere',
    description: 'Twirl first, then tradition.',
    imageUrl: '/images/in-mc/sharvari-wagh.jpg',
    destinationType: 'CATEGORY',
    destinationUrl: '/category/bridal',
    displayOrder: 1,
    isActive: true,
  },
  {
    label: 'AFTER THE VOWS',
    title: 'Reception & Cocktail',
    description: 'The statement look.',
    imageUrl: '/images/in-mc/vaani-kapoor.jpg',
    destinationType: 'COLLECTION',
    destinationUrl: '/collections',
    displayOrder: 2,
    isActive: true,
  },
  {
    label: 'GOLDEN HOUR',
    title: 'Sundowner',
    description: 'Pastels and easy drapes.',
    imageUrl:
      'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1000&h=1333&q=85',
    destinationType: 'COLLECTION',
    destinationUrl: '/new-arrivals',
    displayOrder: 3,
    isActive: true,
  },
];

function serializeProductForSection(p) {
  if (!p) return null;
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku,
    shortDescription: p.shortDescription,
    basePrice: Number(p.basePrice),
    discountType: p.discountType,
    discountValue: Number(p.discountValue),
    showDiscountOnScreen: p.showDiscountOnScreen !== false,
    offerCouponCode: p.offerCouponCode || null,
    offerStripText: p.offerStripText || null,
    status: p.status,
    isNew: p.isNewArrival,
    isNewArrival: p.isNewArrival,
    isTrending: p.isTrending,
    isBestSeller: Boolean(p.isBestSeller),
    isFeatured: p.isFeatured,
    category: p.category || null,
    images: p.images || [],
  };
}

/**
 * Ensure section settings & initial 4 Wedding Edit default editorial cards exist once.
 */
export async function ensureHomepageSectionsInitialized() {
  for (const def of DEFAULT_SECTIONS) {
    await prisma.homepageSectionSetting.upsert({
      where: { sectionKey: def.sectionKey },
      update: {},
      create: def,
    });
  }

  const weddingSetting = await prisma.homepageSectionSetting.findUnique({
    where: { sectionKey: 'WEDDING_EDIT' },
  });

  if (weddingSetting && !weddingSetting.seededDefaults) {
    const existingCount = await prisma.weddingEditCard.count();
    if (existingCount === 0) {
      await prisma.weddingEditCard.createMany({
        data: DEFAULT_WEDDING_CARDS,
      });
    }
    await prisma.homepageSectionSetting.update({
      where: { sectionKey: 'WEDDING_EDIT' },
      data: { seededDefaults: true },
    });
  }
}

/**
 * Synchronize Product -> HomepageSectionProduct when a product's isTrending or isBestSeller changes.
 */
export async function syncProductHomepageSectionFlags(product) {
  if (!product?.id) return;
  await ensureHomepageSectionsInitialized();

  const shouldInclude = product.status === 'PUBLISHED' && !product.deletedAt;

  // 1. Bestsellers sync
  if (shouldInclude && product.isBestSeller) {
    const existing = await prisma.homepageSectionProduct.findFirst({
      where: { sectionKey: 'BESTSELLERS', productId: product.id },
    });
    if (!existing) {
      const maxOrder = await prisma.homepageSectionProduct.aggregate({
        where: { sectionKey: 'BESTSELLERS' },
        _max: { displayOrder: true },
      });
      await prisma.homepageSectionProduct.create({
        data: {
          sectionKey: 'BESTSELLERS',
          productId: product.id,
          itemType: 'PRODUCT',
          displayOrder: (maxOrder._max.displayOrder ?? -1) + 1,
          isActive: true,
        },
      });
    }
  } else {
    await prisma.homepageSectionProduct.deleteMany({
      where: { sectionKey: 'BESTSELLERS', productId: product.id },
    });
  }

  // 2. Trending Now sync
  if (shouldInclude && product.isTrending) {
    const existing = await prisma.homepageSectionProduct.findFirst({
      where: { sectionKey: 'TRENDING_NOW', productId: product.id },
    });
    if (!existing) {
      const maxOrder = await prisma.homepageSectionProduct.aggregate({
        where: { sectionKey: 'TRENDING_NOW' },
        _max: { displayOrder: true },
      });
      await prisma.homepageSectionProduct.create({
        data: {
          sectionKey: 'TRENDING_NOW',
          productId: product.id,
          itemType: 'PRODUCT',
          displayOrder: (maxOrder._max.displayOrder ?? -1) + 1,
          isActive: true,
        },
      });
    }
  } else {
    await prisma.homepageSectionProduct.deleteMany({
      where: { sectionKey: 'TRENDING_NOW', productId: product.id },
    });
  }
}

async function fetchSectionItems(sectionKey, { includeUnpublished = false } = {}) {
  const curatedRows = await prisma.homepageSectionProduct.findMany({
    where: {
      sectionKey,
      ...(includeUnpublished ? {} : { isActive: true }),
    },
    orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
    include: {
      product: {
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }] },
        },
      },
    },
  });

  // Also capture any product marked isBestSeller/isTrending directly in DB if not yet queued
  const flagWhere =
    sectionKey === 'BESTSELLERS'
      ? { isBestSeller: true, status: 'PUBLISHED', deletedAt: null }
      : sectionKey === 'TRENDING_NOW'
      ? { isTrending: true, status: 'PUBLISHED', deletedAt: null }
      : null;

  const curatedProductIds = new Set(curatedRows.map((r) => r.productId).filter(Boolean));
  let missingFlagged = [];
  if (flagWhere) {
    missingFlagged = await prisma.product.findMany({
      where: {
        ...flagWhere,
        id: { notIn: [...curatedProductIds] },
      },
      orderBy: [{ updatedAt: 'desc' }],
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }] },
      },
    });
  }

  const items = [];
  for (const row of curatedRows) {
    if (row.product) {
      if (!includeUnpublished && (row.product.status !== 'PUBLISHED' || row.product.deletedAt)) {
        continue;
      }
      if (!includeUnpublished && sectionKey === 'BESTSELLERS' && !row.product.isBestSeller) {
        continue;
      }
      if (!includeUnpublished && sectionKey === 'TRENDING_NOW' && !row.product.isTrending) {
        continue;
      }
      items.push({
        id: row.id,
        sectionKey: row.sectionKey,
        itemType: row.itemType,
        displayOrder: row.displayOrder,
        isActive: row.isActive,
        productId: row.productId,
        product: serializeProductForSection(row.product),
        customTitle: row.customTitle,
        customSubtitle: row.customSubtitle,
        customImageUrl: row.customImageUrl,
        customLinkUrl: row.customLinkUrl,
      });
    } else if (row.itemType === 'COLLECTION' || row.customTitle) {
      items.push({
        id: row.id,
        sectionKey: row.sectionKey,
        itemType: 'COLLECTION',
        displayOrder: row.displayOrder,
        isActive: row.isActive,
        productId: null,
        product: null,
        customTitle: row.customTitle,
        customSubtitle: row.customSubtitle,
        customImageUrl: row.customImageUrl,
        customLinkUrl: row.customLinkUrl || '/collections',
      });
    }
  }

  for (const extraProd of missingFlagged) {
    items.push({
      id: `flag_${extraProd.id}`,
      sectionKey,
      itemType: 'PRODUCT',
      displayOrder: items.length,
      isActive: true,
      productId: extraProd.id,
      product: serializeProductForSection(extraProd),
      customTitle: null,
      customSubtitle: null,
      customImageUrl: null,
      customLinkUrl: null,
    });
  }

  return items;
}

/**
 * Public Homepage Sections Payload (returns enabled sections ordered by displayOrder).
 */
export async function getPublicHomepageSections() {
  await ensureHomepageSectionsInitialized();

  const [sectionRows, trendingItems, bestsellersItems, weddingCards] = await Promise.all([
    prisma.homepageSectionSetting.findMany({
      where: { isEnabled: true },
      orderBy: [{ displayOrder: 'asc' }],
    }),
    fetchSectionItems('TRENDING_NOW', { includeUnpublished: false }),
    fetchSectionItems('BESTSELLERS', { includeUnpublished: false }),
    prisma.weddingEditCard.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
    }),
  ]);

  const sections = sectionRows.map((sec) => {
    if (sec.sectionKey === 'TRENDING_NOW') {
      return {
        ...sec,
        items: trendingItems.slice(0, sec.desktopLimit || 8),
      };
    }
    if (sec.sectionKey === 'WEDDING_EDIT') {
      return {
        ...sec,
        cards: weddingCards,
      };
    }
    if (sec.sectionKey === 'BESTSELLERS') {
      return {
        ...sec,
        items: bestsellersItems.slice(0, sec.desktopLimit || 8),
      };
    }
    return sec;
  });

  return sections;
}

/**
 * Admin Homepage Management Payload (returns all 3 sections regardless of enabled state + picker options).
 */
export async function getAdminHomepageManagementData() {
  await ensureHomepageSectionsInitialized();

  const [settingsRows, trendingItems, bestsellersItems, weddingCards, products, categories, festivals, occasions] =
    await Promise.all([
      prisma.homepageSectionSetting.findMany({ orderBy: { displayOrder: 'asc' } }),
      fetchSectionItems('TRENDING_NOW', { includeUnpublished: true }),
      fetchSectionItems('BESTSELLERS', { includeUnpublished: true }),
      prisma.weddingEditCard.findMany({
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.product.findMany({
        where: { deletedAt: null },
        orderBy: [{ createdAt: 'desc' }],
        take: 100,
        select: {
          id: true,
          name: true,
          slug: true,
          sku: true,
          basePrice: true,
          discountType: true,
          discountValue: true,
          showDiscountOnScreen: true,
          status: true,
          isTrending: true,
          isBestSeller: true,
          category: { select: { id: true, name: true, slug: true } },
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
        },
      }),
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
        select: { id: true, name: true, slug: true, image: true },
      }),
      prisma.festival.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
        select: { id: true, name: true, slug: true, banner: true },
      }),
      prisma.occasion.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
        select: { id: true, name: true, slug: true, image: true },
      }),
    ]);

  return {
    sections: settingsRows,
    trendingItems,
    bestsellersItems,
    weddingCards,
    catalogOptions: {
      products: products.map((p) => ({
        ...p,
        basePrice: Number(p.basePrice),
        discountValue: Number(p.discountValue),
        showDiscountOnScreen: p.showDiscountOnScreen !== false,
        primaryImage: p.images?.[0]?.url || null,
      })),
      categories,
      festivals,
      occasions,
    },
  };
}

export async function updateAdminHomepageSectionSetting(sectionKey, payload = {}, adminId = null) {
  if (!VALID_SECTION_KEYS.includes(sectionKey)) {
    throw new AppError('Invalid homepage section key.', 400);
  }
  await ensureHomepageSectionsInitialized();

  const data = {};
  if (typeof payload.isEnabled === 'boolean') data.isEnabled = payload.isEnabled;
  if (payload.heading !== undefined) {
    const clean = String(payload.heading || '').trim();
    if (!clean) throw new AppError('Section heading is required.', 400);
    data.heading = clean.slice(0, 190);
  }
  if (payload.accentWord !== undefined) {
    data.accentWord = payload.accentWord ? String(payload.accentWord).trim().slice(0, 80) : null;
  }
  if (payload.subtitle !== undefined) {
    data.subtitle = payload.subtitle ? String(payload.subtitle).trim() : null;
  }
  if (payload.viewAllLabel !== undefined) {
    data.viewAllLabel = payload.viewAllLabel ? String(payload.viewAllLabel).trim().slice(0, 80) : null;
  }
  if (payload.viewAllUrl !== undefined) {
    data.viewAllUrl = payload.viewAllUrl ? String(payload.viewAllUrl).trim().slice(0, 250) : null;
  }
  if (payload.displayOrder !== undefined) {
    data.displayOrder = Math.max(1, parseInt(payload.displayOrder, 10) || 1);
  }
  if (payload.desktopLimit !== undefined) {
    data.desktopLimit = Math.min(24, Math.max(1, parseInt(payload.desktopLimit, 10) || 4));
  }
  if (payload.mobileLimit !== undefined) {
    data.mobileLimit = Math.min(24, Math.max(1, parseInt(payload.mobileLimit, 10) || 4));
  }
  data.updatedByAdminId = adminId ? String(adminId) : null;

  return prisma.homepageSectionSetting.update({
    where: { sectionKey },
    data,
  });
}

export async function addHomepageSectionItem(sectionKey, payload = {}) {
  if (!['TRENDING_NOW', 'BESTSELLERS'].includes(sectionKey)) {
    throw new AppError('Section must be TRENDING_NOW or BESTSELLERS.', 400);
  }
  await ensureHomepageSectionsInitialized();

  const itemType = String(payload.itemType || 'PRODUCT').toUpperCase();
  const maxOrder = await prisma.homepageSectionProduct.aggregate({
    where: { sectionKey },
    _max: { displayOrder: true },
  });
  const nextOrder = (maxOrder._max.displayOrder ?? -1) + 1;

  if (itemType === 'COLLECTION') {
    const title = String(payload.customTitle || '').trim();
    const link = String(payload.customLinkUrl || '').trim();
    const image = String(payload.customImageUrl || '').trim();
    if (!title || !image) {
      throw new AppError('Collection title and image are required.', 400);
    }
    return prisma.homepageSectionProduct.create({
      data: {
        sectionKey,
        itemType: 'COLLECTION',
        customTitle: title,
        customSubtitle: payload.customSubtitle ? String(payload.customSubtitle).trim() : null,
        customImageUrl: image,
        customLinkUrl: link || '/collections',
        displayOrder: nextOrder,
        isActive: true,
      },
    });
  }

  const productId = String(payload.productId || '').trim();
  if (!productId) throw new AppError('Product ID is required.', 400);

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.deletedAt) throw new AppError('Product not found.', 404);

  const existing = await prisma.homepageSectionProduct.findFirst({
    where: { sectionKey, productId },
  });

  return prisma.$transaction(async (tx) => {
    // Synchronize Product boolean flag smoothly in both directions
    await tx.product.update({
      where: { id: productId },
      data:
        sectionKey === 'BESTSELLERS'
          ? { isBestSeller: true }
          : { isTrending: true },
    });

    if (existing) {
      return tx.homepageSectionProduct.update({
        where: { id: existing.id },
        data: { isActive: true },
      });
    }

    return tx.homepageSectionProduct.create({
      data: {
        sectionKey,
        productId,
        itemType: 'PRODUCT',
        displayOrder: nextOrder,
        isActive: true,
      },
    });
  });
}

export async function removeHomepageSectionItem(itemId) {
  if (String(itemId).startsWith('flag_')) {
    const prodId = String(itemId).slice(5);
    await prisma.product.updateMany({
      where: { id: prodId },
      data: { isBestSeller: false, isTrending: false },
    });
    return;
  }

  const item = await prisma.homepageSectionProduct.findUnique({ where: { id: itemId } });
  if (!item) throw new AppError('Section item not found.', 404);

  await prisma.$transaction(async (tx) => {
    await tx.homepageSectionProduct.delete({ where: { id: itemId } });
    if (item.productId) {
      await tx.product.updateMany({
        where: { id: item.productId },
        data:
          item.sectionKey === 'BESTSELLERS'
            ? { isBestSeller: false }
            : item.sectionKey === 'TRENDING_NOW'
            ? { isTrending: false }
            : {},
      });
    }
  });
}

export async function reorderHomepageSectionItems(sectionKey, orderedIds = []) {
  if (!['TRENDING_NOW', 'BESTSELLERS'].includes(sectionKey)) {
    throw new AppError('Invalid section key for reordering.', 400);
  }
  const cleanIds = Array.isArray(orderedIds) ? orderedIds.filter(Boolean) : [];
  await prisma.$transaction(
    cleanIds.map((id, index) =>
      prisma.homepageSectionProduct.updateMany({
        where: { id, sectionKey },
        data: { displayOrder: index },
      })
    )
  );
}

// =========================================================================
// WEDDING EDIT EDITORIAL CARDS CRUD
// =========================================================================

export async function createWeddingEditCardService(payload = {}) {
  await ensureHomepageSectionsInitialized();
  const label = String(payload.label || '').trim();
  const title = String(payload.title || '').trim();
  const description = String(payload.description || '').trim();
  const imageUrl = String(payload.imageUrl || '').trim();

  if (!label || !title || !imageUrl) {
    throw new AppError('Label, title, and image are required for a Wedding Edit card.', 400);
  }

  const maxOrder = await prisma.weddingEditCard.aggregate({ _max: { displayOrder: true } });

  return prisma.weddingEditCard.create({
    data: {
      label: label.slice(0, 115),
      title: title.slice(0, 185),
      description: description || '',
      imageUrl,
      publicId: payload.publicId ? String(payload.publicId).trim() : null,
      destinationType: String(payload.destinationType || 'CUSTOM').toUpperCase(),
      destinationUrl: String(payload.destinationUrl || '/collections').trim() || '/collections',
      displayOrder: (maxOrder._max.displayOrder ?? -1) + 1,
      isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
    },
  });
}

export async function updateWeddingEditCardService(id, payload = {}) {
  const existing = await prisma.weddingEditCard.findUnique({ where: { id } });
  if (!existing) throw new AppError('Wedding Edit card not found.', 404);

  const data = {};
  if (payload.label !== undefined) data.label = String(payload.label || '').trim().slice(0, 115);
  if (payload.title !== undefined) data.title = String(payload.title || '').trim().slice(0, 185);
  if (payload.description !== undefined) data.description = String(payload.description || '').trim();
  if (payload.imageUrl !== undefined) {
    const cleanImg = String(payload.imageUrl || '').trim();
    if (!cleanImg) throw new AppError('Card image cannot be empty.', 400);
    data.imageUrl = cleanImg;
  }
  if (payload.publicId !== undefined) data.publicId = payload.publicId || null;
  if (payload.destinationType !== undefined) {
    data.destinationType = String(payload.destinationType || 'CUSTOM').toUpperCase();
  }
  if (payload.destinationUrl !== undefined) {
    data.destinationUrl = String(payload.destinationUrl || '/collections').trim() || '/collections';
  }
  if (typeof payload.isActive === 'boolean') data.isActive = payload.isActive;
  if (payload.displayOrder !== undefined) data.displayOrder = parseInt(payload.displayOrder, 10) || 0;

  return prisma.weddingEditCard.update({ where: { id }, data });
}

export async function deleteWeddingEditCardService(id) {
  const existing = await prisma.weddingEditCard.findUnique({ where: { id } });
  if (!existing) throw new AppError('Wedding Edit card not found.', 404);
  await prisma.weddingEditCard.delete({ where: { id } });
}

export async function reorderWeddingEditCardsService(orderedIds = []) {
  const cleanIds = Array.isArray(orderedIds) ? orderedIds.filter(Boolean) : [];
  await prisma.$transaction(
    cleanIds.map((id, idx) =>
      prisma.weddingEditCard.updateMany({
        where: { id },
        data: { displayOrder: idx },
      })
    )
  );
}
