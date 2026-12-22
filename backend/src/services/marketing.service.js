import crypto from 'crypto';
import prisma from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  buildMarketingEmailHtml,
  getEmailProviderInfo,
  sendMarketingEmail,
} from './marketingEmail.service.js';
import {
  isWhatsappConfigured,
  normalizeWhatsappPhone,
  sendWhatsappCloudMessage,
} from './whatsapp.service.js';

const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [60 * 1000, 5 * 60 * 1000, 15 * 60 * 1000];
let marketingWorkerTimer = null;

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function getBackendPublicBaseUrl() {
  return (process.env.BACKEND_PUBLIC_URL || `http://localhost:${process.env.PORT || 5000}`).replace(
    /\/+$/,
    ''
  );
}

function getFrontendBaseUrl() {
  return (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

function resolveAbsoluteStoreUrl(url = '/collections') {
  const clean = String(url || '').trim();
  if (!clean) return `${getFrontendBaseUrl()}/collections`;
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${getFrontendBaseUrl()}${clean.startsWith('/') ? '' : '/'}${clean}`;
}

export function mapTypeToCategoryKey(notificationType, triggerSource = null) {
  if (triggerSource === 'AUTO_PRODUCT' || notificationType === 'NEW_PRODUCT') return 'NEW_PRODUCT';
  if (triggerSource === 'AUTO_OFFER' || notificationType === 'SPECIAL_OFFER') return 'NEW_OFFER';
  if (triggerSource === 'AUTO_SALE' || notificationType === 'SEASONAL_SALE') return 'SALE';
  return 'PROMO';
}

// =========================================================================
// 1. MASTER & INDIVIDUAL SETTINGS + AUDIT LOGGING
// =========================================================================

export async function getMarketingSettings() {
  let settings = await prisma.marketingNotificationSetting.findUnique({
    where: { id: 'default' },
  });

  if (!settings) {
    settings = await prisma.marketingNotificationSetting.create({
      data: {
        id: 'default',
        masterAutoEnabled: true,
        newProductEmailEnabled: true,
        newProductWhatsappEnabled: false,
        newOfferEmailEnabled: true,
        newOfferWhatsappEnabled: false,
        saleEmailEnabled: true,
        saleWhatsappEnabled: false,
      },
    });
  }

  // Ensure default templates exist cleanly
  const defaultTemplates = [
    {
      eventKey: 'NEW_PRODUCT_WHATSAPP',
      channel: 'WHATSAPP',
      name: 'New Product Published WhatsApp',
      templateName: process.env.WHATSAPP_TEMPLATE_NEW_PRODUCT?.trim() || 'muskan_new_product',
      languageCode: 'en_US',
      bodyPreview: 'New arrival {{1}} is now live at Muskan Collection! Shop now: {{2}}',
      isApproved: Boolean(process.env.WHATSAPP_TEMPLATE_NEW_PRODUCT?.trim()),
    },
    {
      eventKey: 'NEW_OFFER_WHATSAPP',
      channel: 'WHATSAPP',
      name: 'New Offer Published WhatsApp',
      templateName: process.env.WHATSAPP_TEMPLATE_NEW_OFFER?.trim() || 'muskan_new_offer',
      languageCode: 'en_US',
      bodyPreview: 'Exclusive Offer: {{1}}. Apply code at Muskan Collection: {{2}}',
      isApproved: Boolean(process.env.WHATSAPP_TEMPLATE_NEW_OFFER?.trim()),
    },
    {
      eventKey: 'SALE_WHATSAPP',
      channel: 'WHATSAPP',
      name: 'Sale Announcement WhatsApp',
      templateName: process.env.WHATSAPP_TEMPLATE_SALE?.trim() || 'muskan_sale_live',
      languageCode: 'en_US',
      bodyPreview: '{{1}} is now LIVE at Muskan Collection! Explore now: {{2}}',
      isApproved: Boolean(process.env.WHATSAPP_TEMPLATE_SALE?.trim()),
    },
    {
      eventKey: 'MANUAL_CAMPAIGN_WHATSAPP',
      channel: 'WHATSAPP',
      name: 'Manual Campaign WhatsApp',
      templateName: process.env.WHATSAPP_TEMPLATE_CAMPAIGN?.trim() || 'muskan_campaign_promo',
      languageCode: 'en_US',
      bodyPreview: '{{1}} — {{2}}. Shop now at Muskan Collection: {{3}}',
      isApproved: Boolean(process.env.WHATSAPP_TEMPLATE_CAMPAIGN?.trim()),
    },
  ];

  for (const tpl of defaultTemplates) {
    await prisma.notificationTemplate.upsert({
      where: { eventKey: tpl.eventKey },
      update: {},
      create: tpl,
    });
  }

  return settings;
}

const SETTING_KEYS = [
  'masterAutoEnabled',
  'newProductEmailEnabled',
  'newProductWhatsappEnabled',
  'newOfferEmailEnabled',
  'newOfferWhatsappEnabled',
  'saleEmailEnabled',
  'saleWhatsappEnabled',
];

export async function updateMarketingSettings(payload = {}, admin = null, reason = null) {
  const current = await getMarketingSettings();
  const data = {};
  const audits = [];

  for (const key of SETTING_KEYS) {
    if (typeof payload[key] === 'boolean' && payload[key] !== current[key]) {
      data[key] = payload[key];
      audits.push({
        settingKey: key,
        previousValue: String(current[key]),
        newValue: String(payload[key]),
        reason: reason ? String(reason).slice(0, 250) : null,
        adminId: admin?.id ? String(admin.id) : null,
        adminEmail: admin?.email || null,
      });
    }
  }

  if (Object.keys(data).length === 0) {
    return current;
  }

  data.updatedByAdminId = admin?.id ? String(admin.id) : null;
  data.updatedByEmail = admin?.email || null;

  const updated = await prisma.$transaction(async (tx) => {
    const nextRow = await tx.marketingNotificationSetting.update({
      where: { id: 'default' },
      data,
    });

    if (audits.length > 0) {
      await tx.notificationSettingAuditLog.createMany({ data: audits });
    }

    // Master switched OFF -> immediately pause queued unsent AUTO_* campaigns & recipients
    if (data.masterAutoEnabled === false) {
      const autoCampaigns = await tx.marketingCampaign.findMany({
        where: {
          triggerSource: { in: ['AUTO_PRODUCT', 'AUTO_OFFER', 'AUTO_SALE'] },
          status: { in: ['QUEUED', 'SENDING', 'SCHEDULED'] },
        },
        select: { id: true },
      });
      const autoIds = autoCampaigns.map((c) => c.id);
      if (autoIds.length > 0) {
        await tx.marketingCampaignRecipient.updateMany({
          where: {
            campaignId: { in: autoIds },
            status: 'PENDING',
          },
          data: { status: 'PAUSED_BY_MASTER' },
        });
        await tx.marketingCampaign.updateMany({
          where: { id: { in: autoIds } },
          data: { status: 'PAUSED_BY_MASTER' },
        });
      }
    }

    return nextRow;
  });

  return updated;
}

export async function getSettingAuditLogs(limit = 30) {
  return prisma.notificationSettingAuditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: Math.min(100, Math.max(1, parseInt(limit, 10) || 30)),
  });
}

/**
 * Check real-time runtime permission before queueing or sending any automatic campaign item.
 */
export function isAutoEventChannelAllowed(settings, triggerSource, channel) {
  if (!settings || !settings.masterAutoEnabled) return false;
  if (triggerSource === 'AUTO_PRODUCT') {
    return channel === 'WHATSAPP'
      ? Boolean(settings.newProductWhatsappEnabled)
      : Boolean(settings.newProductEmailEnabled);
  }
  if (triggerSource === 'AUTO_OFFER') {
    return channel === 'WHATSAPP'
      ? Boolean(settings.newOfferWhatsappEnabled)
      : Boolean(settings.newOfferEmailEnabled);
  }
  if (triggerSource === 'AUTO_SALE') {
    return channel === 'WHATSAPP'
      ? Boolean(settings.saleWhatsappEnabled)
      : Boolean(settings.saleEmailEnabled);
  }
  return false;
}

// =========================================================================
// 2. CUSTOMER CONSENT, OPT-OUT & AUDIENCE RESOLUTION
// =========================================================================

export async function ensureCustomerUnsubscribeToken(customerId) {
  const existing = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { unsubscribeToken: true },
  });
  if (existing?.unsubscribeToken) return existing.unsubscribeToken;

  const token = crypto.randomBytes(24).toString('hex');
  await prisma.customer.update({
    where: { id: customerId },
    data: { unsubscribeToken: token },
  });
  return token;
}

export function evaluateCustomerChannelEligibility(customer, channel, categoryKey = 'PROMO') {
  if (!customer) {
    return { eligible: false, destination: null, reason: 'Customer record missing.' };
  }

  if (channel === 'EMAIL') {
    const email = String(customer.email || '').trim();
    if (!isValidEmail(email)) {
      return { eligible: false, destination: null, reason: 'Invalid or missing email address.' };
    }
    if (customer.emailUnsubscribedAt) {
      return { eligible: false, destination: email, reason: 'Unsubscribed from promotional emails.' };
    }
    let consented = false;
    if (categoryKey === 'NEW_PRODUCT') {
      consented = Boolean(customer.notifyEmailNewProduct);
    } else if (categoryKey === 'NEW_OFFER') {
      consented = Boolean(customer.notifyEmailNewOffer);
    } else {
      consented = Boolean(customer.notifyEmailPromo);
    }
    if (!consented) {
      return {
        eligible: false,
        destination: email,
        reason: 'Customer has not opted in to Email notifications for this category.',
      };
    }
    return { eligible: true, destination: email, reason: null };
  }

  // WHATSAPP
  const rawPhone = customer.whatsappNumber || customer.phone || '';
  const waPhone = normalizeWhatsappPhone(rawPhone);
  if (!waPhone) {
    return { eligible: false, destination: null, reason: 'Invalid or missing WhatsApp number.' };
  }
  if (customer.whatsappOptOutAt) {
    return { eligible: false, destination: waPhone, reason: 'Customer opted out of WhatsApp.' };
  }
  let waConsented = false;
  if (categoryKey === 'NEW_PRODUCT') {
    waConsented = Boolean(customer.notifyWhatsappNewProduct);
  } else if (categoryKey === 'NEW_OFFER') {
    waConsented = Boolean(customer.notifyWhatsappNewOffer);
  } else {
    waConsented = Boolean(customer.notifyWhatsappPromo);
  }
  if (!waConsented) {
    return {
      eligible: false,
      destination: waPhone,
      reason: 'Customer has not opted in to WhatsApp notifications for this category.',
    };
  }
  return { eligible: true, destination: waPhone, reason: null };
}

export async function getCustomerManagementList({
  search = '',
  filter = 'all',
  page = 1,
  limit = 25,
} = {}) {
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  const safePage = Math.max(1, parseInt(page, 10) || 1);

  const where = {};
  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { name: { contains: q } },
      { email: { contains: q } },
      { phone: { contains: q } },
      { whatsappNumber: { contains: q } },
    ];
  }

  if (filter === 'email_eligible') {
    where.email = { not: null };
    where.emailUnsubscribedAt = null;
    where.OR = [
      { notifyEmailNewProduct: true },
      { notifyEmailNewOffer: true },
      { notifyEmailPromo: true },
    ];
  } else if (filter === 'whatsapp_eligible') {
    where.whatsappOptOutAt = null;
    where.OR = [
      { notifyWhatsappNewProduct: true },
      { notifyWhatsappNewOffer: true },
      { notifyWhatsappPromo: true },
    ];
  } else if (filter === 'previous_buyers') {
    where.orders = { some: { paymentStatus: 'PAID' } };
  } else if (filter === 'unsubscribed') {
    where.OR = [{ emailUnsubscribedAt: { not: null } }, { whatsappOptOutAt: { not: null } }];
  }

  const [allMatched, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        whatsappNumber: true,
        notifyOffers: true,
        notifyEmailNewProduct: true,
        notifyEmailNewOffer: true,
        notifyEmailPromo: true,
        notifyWhatsappNewProduct: true,
        notifyWhatsappNewOffer: true,
        notifyWhatsappPromo: true,
        emailUnsubscribedAt: true,
        whatsappOptOutAt: true,
        createdAt: true,
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { createdAt: true },
        },
        _count: { select: { orders: true } },
      },
    }),
    prisma.customer.count({ where }),
  ]);

  const customers = allMatched.map((c) => {
    const hasEmailConsent =
      !c.emailUnsubscribedAt &&
      isValidEmail(c.email) &&
      (c.notifyEmailNewProduct || c.notifyEmailNewOffer || c.notifyEmailPromo);
    const waNum = normalizeWhatsappPhone(c.whatsappNumber || c.phone || '');
    const hasWhatsappConsent =
      !c.whatsappOptOutAt &&
      Boolean(waNum) &&
      (c.notifyWhatsappNewProduct || c.notifyWhatsappNewOffer || c.notifyWhatsappPromo);

    return {
      id: c.id,
      name: c.name || 'Boutique Patron',
      email: c.email || null,
      phone: c.phone || null,
      whatsappNumber: c.whatsappNumber || c.phone || null,
      normalizedWhatsapp: waNum,
      registrationDate: c.createdAt,
      lastPurchaseDate: c.orders?.[0]?.createdAt || null,
      ordersCount: c._count?.orders || 0,
      emailUnsubscribedAt: c.emailUnsubscribedAt,
      whatsappOptOutAt: c.whatsappOptOutAt,
      notifyEmailNewProduct: c.notifyEmailNewProduct,
      notifyEmailNewOffer: c.notifyEmailNewOffer,
      notifyEmailPromo: c.notifyEmailPromo,
      notifyWhatsappNewProduct: c.notifyWhatsappNewProduct,
      notifyWhatsappNewOffer: c.notifyWhatsappNewOffer,
      notifyWhatsappPromo: c.notifyWhatsappPromo,
      emailConsent: hasEmailConsent,
      whatsappConsent: hasWhatsappConsent,
    };
  });

  const [eligibleEmailTotal, eligibleWhatsappTotal] = await Promise.all([
    prisma.customer.count({
      where: {
        email: { not: null },
        emailUnsubscribedAt: null,
        OR: [
          { notifyEmailNewProduct: true },
          { notifyEmailNewOffer: true },
          { notifyEmailPromo: true },
        ],
      },
    }),
    prisma.customer.count({
      where: {
        whatsappOptOutAt: null,
        OR: [
          { notifyWhatsappNewProduct: true },
          { notifyWhatsappNewOffer: true },
          { notifyWhatsappPromo: true },
        ],
      },
    }),
  ]);

  return {
    customers,
    summary: {
      total,
      eligibleEmailCount: eligibleEmailTotal,
      eligibleWhatsappCount: eligibleWhatsappTotal,
    },
    meta: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function resolveAudienceTargets({
  audienceType = 'ALL_ELIGIBLE',
  targetCustomerIds = [],
  channel = 'EMAIL',
  notificationType = 'CUSTOM_ANNOUNCEMENT',
  triggerSource = 'MANUAL',
}) {
  const categoryKey = mapTypeToCategoryKey(notificationType, triggerSource);
  const where = {};

  if (audienceType === 'SELECTED_CUSTOMERS') {
    const cleanIds = Array.isArray(targetCustomerIds) ? [...new Set(targetCustomerIds.filter(Boolean))] : [];
    where.id = { in: cleanIds };
  } else if (audienceType === 'PREVIOUS_BUYERS') {
    where.orders = { some: { status: { not: 'CANCELLED' } } };
  } else if (audienceType === 'CUSTOMER_GROUP') {
    // Active / repeat patrons
    where.orders = { some: { paymentStatus: 'PAID' } };
  }

  const customers = await prisma.customer.findMany({
    where,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      whatsappNumber: true,
      notifyEmailNewProduct: true,
      notifyEmailNewOffer: true,
      notifyEmailPromo: true,
      notifyWhatsappNewProduct: true,
      notifyWhatsappNewOffer: true,
      notifyWhatsappPromo: true,
      emailUnsubscribedAt: true,
      whatsappOptOutAt: true,
    },
  });

  const channels = channel === 'BOTH' ? ['EMAIL', 'WHATSAPP'] : [channel];
  const recipients = [];
  const excluded = [];
  let eligibleEmailCount = 0;
  let eligibleWhatsappCount = 0;

  for (const customer of customers) {
    for (const ch of channels) {
      const check = evaluateCustomerChannelEligibility(customer, ch, categoryKey);
      if (check.eligible) {
        if (ch === 'EMAIL') eligibleEmailCount += 1;
        if (ch === 'WHATSAPP') eligibleWhatsappCount += 1;
        recipients.push({
          customerId: customer.id,
          customerName: customer.name || 'Patron',
          channel: ch,
          destination: check.destination,
        });
      } else {
        excluded.push({
          customerId: customer.id,
          customerName: customer.name || 'Patron',
          channel: ch,
          reason: check.reason,
        });
      }
    }
  }

  return {
    totalSelectedCustomers: customers.length,
    eligibleEmailCount,
    eligibleWhatsappCount,
    estimatedMessages: recipients.length,
    recipients,
    excluded,
  };
}

// =========================================================================
// 3. AUTOMATIC CAMPAIGN TRIGGERS (RESPECTS MASTER & INDIVIDUAL SETTINGS)
// =========================================================================

async function queueAutomaticCampaign({
  triggerSource,
  notificationType,
  idempotencyKey,
  campaignName,
  title,
  message,
  imageUrl = null,
  productUrl = null,
  offerUrl = null,
  relatedProductId = null,
  relatedCouponId = null,
  relatedFestivalId = null,
  metadata = null,
}) {
  const settings = await getMarketingSettings();

  // Critical Backend Protection: Do NOT create or queue any automatic campaign if Master is OFF
  if (!settings.masterAutoEnabled) {
    return { skipped: true, reason: 'MASTER_OFF' };
  }

  const emailAllowed = isAutoEventChannelAllowed(settings, triggerSource, 'EMAIL');
  const waAllowed = isAutoEventChannelAllowed(settings, triggerSource, 'WHATSAPP');
  if (!emailAllowed && !waAllowed) {
    return { skipped: true, reason: 'ALL_CHANNELS_DISABLED' };
  }

  const existing = idempotencyKey
    ? await prisma.marketingCampaign.findUnique({ where: { idempotencyKey } })
    : null;
  if (existing) {
    return { skipped: true, reason: 'DUPLICATE_IDEMPOTENCY', campaign: existing };
  }

  const channel = emailAllowed && waAllowed ? 'BOTH' : emailAllowed ? 'EMAIL' : 'WHATSAPP';
  const resolution = await resolveAudienceTargets({
    audienceType: 'ALL_ELIGIBLE',
    channel,
    notificationType,
    triggerSource,
  });

  if (resolution.recipients.length === 0) {
    return {
      skipped: true,
      reason: 'NO_ELIGIBLE_RECIPIENTS',
      totalEligible: 0,
      eligibleEmailCount: 0,
      eligibleWhatsappCount: 0,
      excludedCount: resolution.excluded?.length || 0,
    };
  }

  try {
    const campaign = await prisma.$transaction(async (tx) => {
      const created = await tx.marketingCampaign.create({
        data: {
          campaignName: campaignName.slice(0, 250),
          title: title.slice(0, 250),
          message,
          imageUrl,
          triggerSource,
          notificationType,
          channel,
          audienceType: 'ALL_ELIGIBLE',
          productUrl,
          offerUrl,
          relatedProductId,
          relatedCouponId,
          relatedFestivalId,
          metadata,
          idempotencyKey,
          status: 'QUEUED',
          checklistConfirmed: true,
          totalRecipients: resolution.recipients.length,
          eligibleEmailCount: resolution.eligibleEmailCount,
          eligibleWhatsappCount: resolution.eligibleWhatsappCount,
          pendingCount: resolution.recipients.length,
        },
      });

      await tx.marketingCampaignRecipient.createMany({
        data: resolution.recipients.map((r) => ({
          campaignId: created.id,
          customerId: r.customerId,
          channel: r.channel,
          destination: r.destination,
          status: 'PENDING',
          nextRetryAt: new Date(),
        })),
        skipDuplicates: true,
      });

      return created;
    });

    // Trigger immediate async worker tick without blocking HTTP response
    setImmediate(() => {
      processDueMarketingDeliveries().catch(() => {});
    });

    return {
      skipped: false,
      campaign,
      totalEligible: resolution.recipients.length,
      eligibleEmailCount: resolution.eligibleEmailCount,
      eligibleWhatsappCount: resolution.eligibleWhatsappCount,
      excludedCount: resolution.excluded?.length || 0,
    };
  } catch (err) {
    if (err?.code === 'P2002') {
      return { skipped: true, reason: 'DUPLICATE_IDEMPOTENCY' };
    }
    throw err;
  }
}

export async function triggerAutoProductMarketing(product) {
  if (!product?.id || product.status !== 'PUBLISHED') {
    return { skipped: true, reason: 'NOT_PUBLISHED' };
  }

  const primaryImage =
    Array.isArray(product.images) && product.images.length > 0
      ? product.images[0]?.url || product.images[0]?.imageUrl || null
      : null;

  const basePrice = Number(product.basePrice || 0);
  const discVal = Number(product.discountValue || 0);
  let discountedPrice = basePrice;
  let discountLabel = null;
  if (product.discountType === 'PERCENT' && discVal > 0) {
    discountedPrice = Math.max(0, Math.round(basePrice - (basePrice * discVal) / 100));
    discountLabel = `${discVal}% OFF`;
  } else if (product.discountType === 'FIXED' && discVal > 0) {
    discountedPrice = Math.max(0, Math.round(basePrice - discVal));
    discountLabel = `₹${discVal} OFF`;
  }

  const productLink = `/product/${product.slug}`;
  return queueAutomaticCampaign({
    triggerSource: 'AUTO_PRODUCT',
    notificationType: 'NEW_PRODUCT',
    idempotencyKey: `auto:product:${product.id}`,
    campaignName: `Auto New Product — ${product.name}`,
    title: `New Arrival: ${product.name}`,
    message:
      product.shortDescription ||
      `Explore our newly launched luxury ${product.name} in the Muskan Collection boutique.`,
    imageUrl: primaryImage,
    productUrl: productLink,
    relatedProductId: product.id,
    metadata: {
      ctaLabel: 'View Product',
      emailSubject: 'New Arrival at Muskan Collection!',
      regularPrice: basePrice,
      discountedPrice,
      discountLabel,
    },
  });
}

export async function triggerAutoOfferMarketing(coupon) {
  if (!coupon?.id || !coupon.isActive) {
    return { skipped: true, reason: 'NOT_ACTIVE' };
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt) <= new Date()) {
    return { skipped: true, reason: 'EXPIRED' };
  }

  const discountLabel =
    coupon.discountType === 'PERCENT'
      ? `${Number(coupon.discountValue)}% OFF`
      : `₹${Number(coupon.discountValue)} OFF`;

  const validityText = coupon.expiresAt
    ? `Valid until ${new Date(coupon.expiresAt).toLocaleDateString('en-IN')}`
    : null;

  return queueAutomaticCampaign({
    triggerSource: 'AUTO_OFFER',
    notificationType: 'SPECIAL_OFFER',
    idempotencyKey: `auto:offer:${coupon.id}`,
    campaignName: `Auto Offer — ${coupon.code}`,
    title: `Exclusive Offer: ${discountLabel} with Code ${coupon.code}`,
    message:
      coupon.description ||
      `Apply coupon code ${coupon.code} at checkout to enjoy ${discountLabel} on our handcrafted collections.`,
    offerUrl: `/checkout?coupon=${encodeURIComponent(coupon.code)}`,
    relatedCouponId: coupon.id,
    metadata: {
      ctaLabel: 'Shop Now',
      discountLabel,
      couponCode: coupon.code,
      validityText,
    },
  });
}

export async function triggerAutoSaleMarketing(festival) {
  if (!festival?.id || !festival.isActive) {
    return { skipped: true, reason: 'NOT_ACTIVE' };
  }
  if (festival.endDate && new Date(festival.endDate) <= new Date()) {
    return { skipped: true, reason: 'EXPIRED' };
  }

  const validityText =
    festival.startDate || festival.endDate
      ? `${festival.startDate ? new Date(festival.startDate).toLocaleDateString('en-IN') : 'Now'} – ${
          festival.endDate ? new Date(festival.endDate).toLocaleDateString('en-IN') : 'Limited Time'
        }`
      : null;

  return queueAutomaticCampaign({
    triggerSource: 'AUTO_SALE',
    notificationType: 'SEASONAL_SALE',
    idempotencyKey: `auto:sale:${festival.id}`,
    campaignName: `Auto Sale — ${festival.name}`,
    title: `${festival.name} is Now Live!`,
    message:
      festival.description ||
      `Discover curated ${festival.name} bridal and festive wear at Muskan Collection.`,
    imageUrl: festival.banner || null,
    offerUrl: `/festival/${festival.slug}`,
    relatedFestivalId: festival.id,
    metadata: {
      ctaLabel: 'Shop Sale',
      validityText,
    },
  });
}

// =========================================================================
// 4. MANUAL CAMPAIGNS, PREVIEWS & TEST MESSAGES
// =========================================================================

export function buildPreviewPayload(payload = {}) {
  const targetUrl = resolveAbsoluteStoreUrl(
    payload.productUrl || payload.offerUrl || '/collections'
  );
  const ctaLabel =
    payload.ctaLabel ||
    (payload.notificationType === 'SEASONAL_SALE'
      ? 'Shop Sale'
      : payload.notificationType === 'NEW_PRODUCT'
      ? 'View Product'
      : 'Shop Now');

  const emailHtml = buildMarketingEmailHtml({
    campaignName: payload.campaignName || 'Manual Campaign',
    title: payload.title || 'Muskan Collection Update',
    message: payload.message || '',
    imageUrl: payload.imageUrl || null,
    notificationType: payload.notificationType || 'CUSTOM_ANNOUNCEMENT',
    ctaLabel,
    targetUrl,
    unsubscribeUrl: `${getFrontendBaseUrl()}/unsubscribe`,
    metadata: payload.metadata || {},
  });

  const whatsappPreview = {
    headerImage: payload.imageUrl || null,
    title: payload.title || 'Muskan Collection Update',
    body: `${payload.title ? `*${payload.title}*\n\n` : ''}${payload.message || ''}\n\n${ctaLabel}: ${targetUrl}`,
    buttonText: ctaLabel,
    buttonUrl: targetUrl,
  };

  return { emailHtml, whatsappPreview };
}

export async function sendTestMarketingNotification(payload = {}) {
  const channel = String(payload.channel || 'EMAIL').toUpperCase();
  const preview = buildPreviewPayload(payload);
  const results = {};

  if (channel === 'EMAIL' || channel === 'BOTH') {
    const testEmail = String(payload.testEmail || '').trim();
    if (!isValidEmail(testEmail)) {
      throw new AppError('Please provide a valid test recipient email address.', 400);
    }
    results.email = await sendMarketingEmail({
      to: testEmail,
      subject: `[TEST] ${payload.title || 'Muskan Collection Campaign'}`,
      html: preview.emailHtml,
      text: `${payload.title}\n\n${payload.message}`,
    });
  }

  if (channel === 'WHATSAPP' || channel === 'BOTH') {
    const testPhone = String(payload.testWhatsapp || '').trim();
    if (!normalizeWhatsappPhone(testPhone)) {
      throw new AppError('Please provide a valid 10-digit or E.164 WhatsApp number.', 400);
    }
    const tpl = await prisma.notificationTemplate.findUnique({
      where: { eventKey: 'MANUAL_CAMPAIGN_WHATSAPP' },
    });
    results.whatsapp = await sendWhatsappCloudMessage({
      to: testPhone,
      templateName: tpl?.isApproved ? tpl.templateName : null,
      languageCode: tpl?.languageCode || 'en_US',
      imageUrl: payload.imageUrl || null,
      bodyParams: [payload.title, payload.message, preview.whatsappPreview.buttonUrl],
      fallbackText: preview.whatsappPreview.body,
      allowFreeformText: !tpl?.isApproved,
    });
  }

  return results;
}

export async function createOrSaveManualCampaign(payload = {}, adminId = null) {
  const campaignName = String(payload.campaignName || payload.title || '').trim();
  const title = String(payload.title || '').trim();
  const message = String(payload.message || '').trim();
  if (!campaignName || !title || !message) {
    throw new AppError('Campaign name, title, and message are required.', 400);
  }

  const channel = ['EMAIL', 'WHATSAPP', 'BOTH'].includes(String(payload.channel || '').toUpperCase())
    ? String(payload.channel).toUpperCase()
    : 'EMAIL';

  const audienceType = [
    'ALL_ELIGIBLE',
    'REGISTERED_CUSTOMERS',
    'PREVIOUS_BUYERS',
    'CUSTOMER_GROUP',
    'SELECTED_CUSTOMERS',
  ].includes(String(payload.audienceType || '').toUpperCase())
    ? String(payload.audienceType).toUpperCase()
    : 'ALL_ELIGIBLE';

  const notificationType = [
    'NEW_COLLECTION',
    'NEW_PRODUCT',
    'SPECIAL_OFFER',
    'FESTIVAL_GREETINGS',
    'SEASONAL_SALE',
    'CUSTOM_ANNOUNCEMENT',
  ].includes(String(payload.notificationType || '').toUpperCase())
    ? String(payload.notificationType).toUpperCase()
    : 'CUSTOM_ANNOUNCEMENT';

  const action = String(payload.action || 'DRAFT').toUpperCase(); // DRAFT | SCHEDULE | SEND_NOW
  const scheduledAt = payload.scheduledAt ? new Date(payload.scheduledAt) : null;
  if (action === 'SCHEDULE' && (!scheduledAt || Number.isNaN(scheduledAt.getTime()))) {
    throw new AppError('Please provide a valid future schedule date and time.', 400);
  }

  if ((action === 'SEND_NOW' || action === 'SCHEDULE') && payload.checklistConfirmed !== true) {
    throw new AppError(
      'Please verify and confirm the Pre-Send Checklist before sending or scheduling this campaign.',
      400
    );
  }

  const resolution = await resolveAudienceTargets({
    audienceType,
    targetCustomerIds: payload.targetCustomerIds || [],
    channel,
    notificationType,
    triggerSource: 'MANUAL',
  });

  if (action !== 'DRAFT' && resolution.recipients.length === 0) {
    throw new AppError(
      'No eligible consented customers match the selected audience and channel(s).',
      400
    );
  }

  const nextStatus =
    action === 'SEND_NOW' ? 'QUEUED' : action === 'SCHEDULE' ? 'SCHEDULED' : 'DRAFT';

  const campaign = await prisma.$transaction(async (tx) => {
    const data = {
      campaignName: campaignName.slice(0, 250),
      title: title.slice(0, 250),
      message,
      imageUrl: payload.imageUrl || null,
      triggerSource: 'MANUAL',
      notificationType,
      channel,
      audienceType,
      targetCustomerIds:
        audienceType === 'SELECTED_CUSTOMERS'
          ? [...new Set((payload.targetCustomerIds || []).filter(Boolean))]
          : null,
      productUrl: payload.productUrl || null,
      offerUrl: payload.offerUrl || null,
      status: nextStatus,
      scheduledAt: action === 'SCHEDULE' ? scheduledAt : null,
      checklistConfirmed: Boolean(payload.checklistConfirmed),
      totalRecipients: resolution.recipients.length,
      eligibleEmailCount: resolution.eligibleEmailCount,
      eligibleWhatsappCount: resolution.eligibleWhatsappCount,
      pendingCount: nextStatus === 'DRAFT' ? 0 : resolution.recipients.length,
      createdByAdminId: adminId || null,
    };

    const row = payload.id
      ? await tx.marketingCampaign.update({ where: { id: payload.id }, data })
      : await tx.marketingCampaign.create({ data });

    if (nextStatus !== 'DRAFT' && resolution.recipients.length > 0) {
      await tx.marketingCampaignRecipient.deleteMany({
        where: { campaignId: row.id, status: 'PENDING' },
      });
      await tx.marketingCampaignRecipient.createMany({
        data: resolution.recipients.map((r) => ({
          campaignId: row.id,
          customerId: r.customerId,
          channel: r.channel,
          destination: r.destination,
          status: 'PENDING',
          nextRetryAt: action === 'SCHEDULE' ? scheduledAt : new Date(),
        })),
        skipDuplicates: true,
      });
    }

    return row;
  });

  if (action === 'SEND_NOW') {
    await processDueMarketingDeliveries().catch(() => {});
  }

  const refreshed = await prisma.marketingCampaign.findUnique({ where: { id: campaign.id } });
  return { campaign: refreshed || campaign, audienceSummary: resolution };
}

// =========================================================================
// 5. CONCURRENCY-SAFE DELIVERY WORKER (RE-CHECKS MASTER SWITCH EVERY JOB)
// =========================================================================

async function recomputeCampaignCounts(campaignId) {
  const grouped = await prisma.marketingCampaignRecipient.groupBy({
    by: ['status'],
    where: { campaignId },
    _count: { _all: true },
  });

  let sentCount = 0;
  let deliveredCount = 0;
  let failedCount = 0;
  let pendingCount = 0;
  let pausedCount = 0;

  for (const row of grouped) {
    const cnt = row._count._all;
    if (['SENT'].includes(row.status)) sentCount += cnt;
    if (['DELIVERED', 'READ', 'OPENED', 'CLICKED'].includes(row.status)) {
      sentCount += cnt;
      deliveredCount += cnt;
    }
    if (row.status === 'FAILED') failedCount += cnt;
    if (['PENDING', 'PROCESSING'].includes(row.status)) pendingCount += cnt;
    if (row.status === 'PAUSED_BY_MASTER') pausedCount += cnt;
  }

  let status = 'QUEUED';
  if (pendingCount > 0) {
    status = sentCount > 0 ? 'SENDING' : 'QUEUED';
  } else if (pausedCount > 0 && sentCount === 0) {
    status = 'PAUSED_BY_MASTER';
  } else if (failedCount > 0 && sentCount === 0) {
    status = 'FAILED';
  } else if (failedCount > 0 && sentCount > 0) {
    status = 'PARTIAL';
  } else {
    status = 'SENT';
  }

  await prisma.marketingCampaign.update({
    where: { id: campaignId },
    data: {
      sentCount,
      deliveredCount,
      failedCount,
      pendingCount,
      status,
      ...(pendingCount === 0 && sentCount > 0 ? { sentAt: new Date() } : {}),
    },
  });
}

async function resolveWhatsappTemplateForCampaign(campaign) {
  const eventKey =
    campaign.triggerSource === 'AUTO_PRODUCT'
      ? 'NEW_PRODUCT_WHATSAPP'
      : campaign.triggerSource === 'AUTO_OFFER'
      ? 'NEW_OFFER_WHATSAPP'
      : campaign.triggerSource === 'AUTO_SALE'
      ? 'SALE_WHATSAPP'
      : 'MANUAL_CAMPAIGN_WHATSAPP';

  return prisma.notificationTemplate.findUnique({ where: { eventKey } });
}

export async function processDueMarketingDeliveries() {
  const now = new Date();

  // Promote SCHEDULED campaigns whose scheduledAt <= now
  const dueScheduled = await prisma.marketingCampaign.findMany({
    where: { status: 'SCHEDULED', scheduledAt: { lte: now } },
    select: { id: true, triggerSource: true },
  });

  if (dueScheduled.length > 0) {
    const settingsSnapshot = await getMarketingSettings();
    for (const sc of dueScheduled) {
      const isAuto = sc.triggerSource !== 'MANUAL';
      if (isAuto && !settingsSnapshot.masterAutoEnabled) {
        await prisma.marketingCampaign.update({
          where: { id: sc.id },
          data: { status: 'PAUSED_BY_MASTER' },
        });
        await prisma.marketingCampaignRecipient.updateMany({
          where: { campaignId: sc.id, status: 'PENDING' },
          data: { status: 'PAUSED_BY_MASTER' },
        });
      } else {
        await prisma.marketingCampaign.update({
          where: { id: sc.id },
          data: { status: 'QUEUED' },
        });
      }
    }
  }

  const dueRecipients = await prisma.marketingCampaignRecipient.findMany({
    where: {
      status: 'PENDING',
      attempts: { lt: MAX_ATTEMPTS },
      OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
    },
    include: {
      campaign: true,
      customer: true,
    },
    orderBy: [{ createdAt: 'asc' }],
    take: 25,
  });

  const touchedCampaignIds = new Set();

  for (const recipient of dueRecipients) {
    // Atomic claim to prevent duplicate execution across concurrent workers
    const claimed = await prisma.marketingCampaignRecipient.updateMany({
      where: { id: recipient.id, status: 'PENDING' },
      data: { status: 'PROCESSING', attempts: { increment: 1 } },
    });
    if (claimed.count === 0) continue;

    touchedCampaignIds.add(recipient.campaignId);
    const campaign = recipient.campaign;
    const customer = recipient.customer;
    const isAuto = campaign.triggerSource !== 'MANUAL';

    try {
      // CRITICAL RUNTIME PROTECTION: recheck live Master & Individual settings before sending
      if (isAuto) {
        const liveSettings = await getMarketingSettings();
        if (
          !liveSettings.masterAutoEnabled ||
          !isAutoEventChannelAllowed(liveSettings, campaign.triggerSource, recipient.channel)
        ) {
          await prisma.marketingCampaignRecipient.update({
            where: { id: recipient.id },
            data: {
              status: 'PAUSED_BY_MASTER',
              errorMessage: 'Paused by global Master Notification or channel toggle.',
            },
          });
          await prisma.notificationDeliveryLog.create({
            data: {
              campaignId: campaign.id,
              recipientId: recipient.id,
              customerId: customer.id,
              channel: recipient.channel,
              provider: recipient.channel === 'EMAIL' ? getEmailProviderInfo().provider : 'WHATSAPP_CLOUD',
              eventType: 'PAUSED',
              detail: 'Skipped unsent automatic notification because Master or channel toggle is OFF.',
            },
          });
          continue;
        }
      }

      // Live consent check right before dispatch (handles mid-queue opt-outs / unsubscribes)
      const categoryKey = mapTypeToCategoryKey(campaign.notificationType, campaign.triggerSource);
      const consentCheck = evaluateCustomerChannelEligibility(
        customer,
        recipient.channel,
        categoryKey
      );
      if (!consentCheck.eligible) {
        await prisma.marketingCampaignRecipient.update({
          where: { id: recipient.id },
          data: {
            status: 'SKIPPED_NO_CONSENT',
            errorMessage: consentCheck.reason,
          },
        });
        continue;
      }

      const rawStoreUrl = resolveAbsoluteStoreUrl(
        campaign.productUrl || campaign.offerUrl || '/collections'
      );

      if (recipient.channel === 'EMAIL') {
        const unsubToken = await ensureCustomerUnsubscribeToken(customer.id);
        const unsubscribeUrl = `${getFrontendBaseUrl()}/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
        const trackedUrl = `${getBackendPublicBaseUrl()}/api/marketing/track/click/${encodeURIComponent(
          recipient.id
        )}?url=${encodeURIComponent(rawStoreUrl)}`;

        const meta = campaign.metadata && typeof campaign.metadata === 'object' ? campaign.metadata : {};
        const html = buildMarketingEmailHtml({
          campaignName: campaign.campaignName,
          title: campaign.title,
          message: campaign.message,
          imageUrl: campaign.imageUrl,
          notificationType: campaign.notificationType,
          ctaLabel: meta.ctaLabel || 'Shop Now',
          targetUrl: trackedUrl,
          unsubscribeUrl,
          metadata: meta,
        });

        const sendRes = await sendMarketingEmail({
          to: consentCheck.destination,
          subject: meta.emailSubject || campaign.title,
          html,
          text: `${campaign.title}\n\n${campaign.message}\n\nShop Now: ${rawStoreUrl}\nUnsubscribe: ${unsubscribeUrl}`,
        });

        await prisma.marketingCampaignRecipient.update({
          where: { id: recipient.id },
          data: {
            status: 'SENT',
            providerMessageId: sendRes.messageId || null,
            sentAt: new Date(),
            errorMessage: null,
          },
        });

        await prisma.notificationDeliveryLog.create({
          data: {
            campaignId: campaign.id,
            recipientId: recipient.id,
            customerId: customer.id,
            channel: 'EMAIL',
            provider: sendRes.provider,
            eventType: 'SENT',
            providerMessageId: sendRes.messageId || null,
            statusCode: sendRes.statusCode || 250,
            detail: `Sent email to ${consentCheck.destination}`,
            rawPayload: sendRes.rawResponse || null,
          },
        });
      } else {
        // WHATSAPP
        const tpl = await resolveWhatsappTemplateForCampaign(campaign);
        const sendRes = await sendWhatsappCloudMessage({
          to: consentCheck.destination,
          templateName: tpl?.isApproved ? tpl.templateName : null,
          languageCode: tpl?.languageCode || 'en_US',
          imageUrl: campaign.imageUrl || null,
          bodyParams: [campaign.title, campaign.message, rawStoreUrl],
          buttonUrlSuffix: (campaign.productUrl || campaign.offerUrl || '/collections').replace(/^\//, ''),
          fallbackText: `${campaign.title}\n\n${campaign.message}\n\n${rawStoreUrl}`,
          allowFreeformText: false,
        });

        await prisma.marketingCampaignRecipient.update({
          where: { id: recipient.id },
          data: {
            status: 'SENT',
            providerMessageId: sendRes.messageId || null,
            sentAt: new Date(),
            errorMessage: null,
          },
        });

        await prisma.notificationDeliveryLog.create({
          data: {
            campaignId: campaign.id,
            recipientId: recipient.id,
            customerId: customer.id,
            channel: 'WHATSAPP',
            provider: 'WHATSAPP_CLOUD',
            eventType: 'SENT',
            providerMessageId: sendRes.messageId || null,
            statusCode: sendRes.statusCode || 200,
            detail: `Sent WhatsApp template message to ${consentCheck.destination}`,
            rawPayload: sendRes.rawResponse || null,
          },
        });
      }
    } catch (err) {
      const attemptNum = recipient.attempts + 1;
      const shouldRetry = attemptNum < MAX_ATTEMPTS && err?.statusCode !== 400;
      const delayMs = BACKOFF_MS[Math.min(attemptNum - 1, BACKOFF_MS.length - 1)];

      await prisma.marketingCampaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: shouldRetry ? 'PENDING' : 'FAILED',
          nextRetryAt: shouldRetry ? new Date(Date.now() + delayMs) : null,
          errorMessage: String(err.message || 'Delivery failed').slice(0, 900),
        },
      });

      await prisma.notificationDeliveryLog.create({
        data: {
          campaignId: campaign.id,
          recipientId: recipient.id,
          customerId: customer.id,
          channel: recipient.channel,
          provider: recipient.channel === 'EMAIL' ? getEmailProviderInfo().provider : 'WHATSAPP_CLOUD',
          eventType: shouldRetry ? 'RETRY' : 'FAILED',
          statusCode: err?.statusCode || 500,
          detail: String(err.message || 'Delivery failed').slice(0, 900),
        },
      });
    }
  }

  for (const cId of touchedCampaignIds) {
    await recomputeCampaignCounts(cId).catch(() => {});
  }

  return { processedCount: dueRecipients.length };
}

export function startMarketingWorker(intervalMs = 20000) {
  if (marketingWorkerTimer || process.env.NODE_ENV === 'test') return marketingWorkerTimer;
  marketingWorkerTimer = setInterval(() => {
    processDueMarketingDeliveries().catch((err) => {
      console.warn('[MarketingWorker] Tick failed:', err.message);
    });
  }, intervalMs);
  if (typeof marketingWorkerTimer.unref === 'function') {
    marketingWorkerTimer.unref();
  }
  console.log('✓ [MarketingWorker] Customer notification delivery worker active');
  return marketingWorkerTimer;
}

// =========================================================================
// 6. ANALYTICS, HISTORY & CAMPAIGN DETAIL REPORTS
// =========================================================================

export async function getMarketingHistoryList({
  page = 1,
  limit = 15,
  channel = 'all',
  status = 'all',
  triggerSource = 'all',
  period = 'all', // all | daily | monthly | yearly
  search = '',
} = {}) {
  const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const where = {};

  if (channel && channel !== 'all') {
    where.channel = channel.toUpperCase();
  }
  if (triggerSource && triggerSource !== 'all') {
    where.triggerSource = triggerSource.toUpperCase();
  }
  if (status && status !== 'all') {
    const up = status.toUpperCase();
    if (up === 'SUCCESSFUL') where.status = { in: ['SENT', 'PARTIAL'] };
    else if (up === 'FAILED') where.status = 'FAILED';
    else if (up === 'PENDING') where.status = { in: ['QUEUED', 'SENDING', 'SCHEDULED', 'PAUSED_BY_MASTER'] };
    else where.status = up;
  }
  if (period && period !== 'all') {
    const now = new Date();
    let since = null;
    if (period === 'daily') since = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (period === 'monthly') since = new Date(now.getFullYear(), now.getMonth(), 1);
    if (period === 'yearly') since = new Date(now.getFullYear(), 0, 1);
    if (since) where.createdAt = { gte: since };
  }
  if (search && search.trim()) {
    where.OR = [
      { campaignName: { contains: search.trim() } },
      { title: { contains: search.trim() } },
    ];
  }

  const [campaigns, total] = await Promise.all([
    prisma.marketingCampaign.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    }),
    prisma.marketingCampaign.count({ where }),
  ]);

  return {
    campaigns,
    meta: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function getMarketingCampaignDetail(campaignId) {
  const campaign = await prisma.marketingCampaign.findUnique({
    where: { id: campaignId },
    include: {
      recipients: {
        orderBy: [{ updatedAt: 'desc' }],
        take: 200,
        include: {
          customer: {
            select: { id: true, name: true, email: true, phone: true, whatsappNumber: true },
          },
        },
      },
      logs: {
        orderBy: { createdAt: 'desc' },
        take: 100,
      },
    },
  });
  if (!campaign) throw new AppError('Campaign not found.', 404);
  return campaign;
}

export async function getMarketingAnalytics(period = 'monthly') {
  const now = new Date();
  let since = new Date(now.getFullYear(), now.getMonth(), 1);
  if (period === 'daily') since = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  else if (period === 'weekly') since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  else if (period === 'yearly') since = new Date(now.getFullYear(), 0, 1);
  else if (period === 'all') since = new Date(2000, 0, 1);

  const [recipients, campaignCount, settings, customers] = await Promise.all([
    prisma.marketingCampaignRecipient.findMany({
      where: { createdAt: { gte: since } },
      select: {
        channel: true,
        status: true,
        openedAt: true,
        clickedAt: true,
        readAt: true,
        deliveredAt: true,
        createdAt: true,
      },
    }),
    prisma.marketingCampaign.count({ where: { createdAt: { gte: since } } }),
    getMarketingSettings(),
    prisma.customer.findMany({
      select: {
        id: true,
        email: true,
        phone: true,
        whatsappNumber: true,
        notifyEmailNewProduct: true,
        notifyEmailNewOffer: true,
        notifyEmailPromo: true,
        notifyWhatsappNewProduct: true,
        notifyWhatsappNewOffer: true,
        notifyWhatsappPromo: true,
        emailUnsubscribedAt: true,
        whatsappOptOutAt: true,
      },
    }),
  ]);

  let emailOptedInCustomers = 0;
  let whatsappOptedInCustomers = 0;
  let eligibleRecipients = 0;
  let excludedRecipients = 0;
  const exclusionBreakdown = {
    emailConsentNotProvided: 0,
    whatsappConsentNotProvided: 0,
    optedOutOfCategory: 0,
    invalidEmailOrPhone: 0,
  };

  for (const c of customers) {
    const validEmail = isValidEmail(c.email);
    const validWa = Boolean(normalizeWhatsappPhone(c.whatsappNumber || c.phone || ''));
    const hasEmailConsent = Boolean(
      c.notifyEmailNewProduct || c.notifyEmailNewOffer || c.notifyEmailPromo
    );
    const hasWaConsent = Boolean(
      c.notifyWhatsappNewProduct || c.notifyWhatsappNewOffer || c.notifyWhatsappPromo
    );
    const emailEligible = validEmail && !c.emailUnsubscribedAt && hasEmailConsent;
    const waEligible = validWa && !c.whatsappOptOutAt && hasWaConsent;

    if (emailEligible) emailOptedInCustomers += 1;
    if (waEligible) whatsappOptedInCustomers += 1;

    if (emailEligible || waEligible) {
      eligibleRecipients += 1;
    } else {
      excludedRecipients += 1;
    }

    if (!validEmail && !validWa) {
      exclusionBreakdown.invalidEmailOrPhone += 1;
    }
    if (c.emailUnsubscribedAt || c.whatsappOptOutAt) {
      exclusionBreakdown.optedOutOfCategory += 1;
    }
    if (validEmail && !c.emailUnsubscribedAt && !hasEmailConsent) {
      exclusionBreakdown.emailConsentNotProvided += 1;
    }
    if (validWa && !c.whatsappOptOutAt && !hasWaConsent) {
      exclusionBreakdown.whatsappConsentNotProvided += 1;
    }
  }

  let emailsSent = 0;
  let whatsappSent = 0;
  let successfulDeliveries = 0;
  let failedDeliveries = 0;
  let pendingNotifications = 0;
  let emailOpened = 0;
  let emailClicked = 0;
  let whatsappRead = 0;

  const trendMap = new Map();

  for (const r of recipients) {
    const dayKey = new Date(r.createdAt).toISOString().slice(0, 10);
    if (!trendMap.has(dayKey)) {
      trendMap.set(dayKey, { date: dayKey, email: 0, whatsapp: 0, failed: 0 });
    }
    const bucket = trendMap.get(dayKey);

    const isSentOrBetter = ['SENT', 'DELIVERED', 'OPENED', 'CLICKED', 'READ'].includes(r.status);
    if (r.channel === 'EMAIL' && isSentOrBetter) {
      emailsSent += 1;
      bucket.email += 1;
    }
    if (r.channel === 'WHATSAPP' && isSentOrBetter) {
      whatsappSent += 1;
      bucket.whatsapp += 1;
    }
    if (isSentOrBetter) successfulDeliveries += 1;
    if (r.status === 'FAILED') {
      failedDeliveries += 1;
      bucket.failed += 1;
    }
    if (['PENDING', 'PROCESSING', 'PAUSED_BY_MASTER'].includes(r.status)) {
      pendingNotifications += 1;
    }
    if (r.channel === 'EMAIL' && (r.openedAt || r.status === 'OPENED')) emailOpened += 1;
    if (r.channel === 'EMAIL' && (r.clickedAt || r.status === 'CLICKED')) emailClicked += 1;
    if (r.channel === 'WHATSAPP' && (r.readAt || r.status === 'READ')) whatsappRead += 1;
  }

  // Strictly report null when real tracking events haven't been reported by providers yet
  const emailOpenRate =
    emailsSent > 0 && emailOpened > 0
      ? Number(((emailOpened / emailsSent) * 100).toFixed(1))
      : null;
  const emailClickRate =
    emailsSent > 0
      ? Number(((emailClicked / emailsSent) * 100).toFixed(1))
      : null;
  const whatsappReadRate =
    whatsappSent > 0 && whatsappRead > 0
      ? Number(((whatsappRead / whatsappSent) * 100).toFixed(1))
      : null;

  return {
    period,
    totalCustomers: customers.length,
    emailOptedInCustomers,
    whatsappOptedInCustomers,
    eligibleRecipients,
    excludedRecipients,
    exclusionBreakdown,
    totalNotifications: campaignCount,
    totalRecipientAttempts: recipients.length,
    totalEmailsSent: emailsSent,
    totalWhatsappSent: whatsappSent,
    successfulDeliveries,
    failedDeliveries,
    pendingNotifications,
    emailOpenRate,
    emailClickRate,
    whatsappReadRate,
    emailOpenedCount: emailOpened,
    emailClickedCount: emailClicked,
    whatsappReadCount: whatsappRead,
    providerStatus: {
      email: getEmailProviderInfo(),
      whatsapp: { configured: isWhatsappConfigured() },
      masterAutoEnabled: settings.masterAutoEnabled,
    },
    chartSeries: Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
  };
}
