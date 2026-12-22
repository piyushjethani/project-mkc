import prisma from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  emitNotificationCountUpdate,
  emitNotificationToCustomers,
} from './socket.service.js';

const VALID_TYPES = new Set([
  'NEW_PRODUCT',
  'SALE',
  'OFFER',
  'FESTIVAL',
  'COUPON',
  'COLLECTION',
  'CUSTOM',
]);

const VALID_AUDIENCES = new Set([
  'ALL_USERS',
  'LOGGED_IN_USERS',
  'NEW_CUSTOMERS',
  'SELECTED_USERS',
]);

const VALID_STATUSES = new Set(['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED']);

const DEFAULT_CTA_BY_TYPE = {
  NEW_PRODUCT: 'View Product',
  SALE: 'Shop Sale',
  OFFER: 'View Offer',
  COUPON: 'Use Offer',
  FESTIVAL: 'Shop Sale',
  COLLECTION: 'Explore Collection',
  CUSTOM: 'Explore Now',
};

let schedulerHandle = null;
let dailyCleanupTimeoutHandle = null;
let dailyCleanupIntervalHandle = null;

export const DEFAULT_NOTIFICATION_EXPIRY_DAYS = 15;

export function computeDefaultExpiryDate(baseDate = new Date()) {
  const base = baseDate instanceof Date && !Number.isNaN(baseDate.getTime())
    ? baseDate
    : new Date();
  return new Date(base.getTime() + DEFAULT_NOTIFICATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
}

export function computeEffectiveNotificationStatus(notification, now = new Date()) {
  if (!notification) return 'UNPUBLISHED';
  if (notification.expiresAt && new Date(notification.expiresAt) <= now) {
    return 'EXPIRED';
  }
  if (notification.status === 'PUBLISHED') {
    if (notification.startAt && new Date(notification.startAt) > now) {
      return 'SCHEDULED';
    }
    return 'ACTIVE';
  }
  if (notification.status === 'SCHEDULED') {
    return 'SCHEDULED';
  }
  return 'UNPUBLISHED';
}

function normalizeEnum(val, allowedSet, fallback) {
  const upper = String(val || '')
    .trim()
    .toUpperCase();
  return allowedSet.has(upper) ? upper : fallback;
}

function sanitizeUrl(url, fallback = '/collections') {
  const raw = String(url || '').trim();
  if (!raw) return fallback;
  if (raw.startsWith('/')) return raw;
  try {
    const parsed = new URL(raw);
    if (['http:', 'https:'].includes(parsed.protocol)) {
      return raw;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function isCustomerNew(customer, now = new Date()) {
  if (!customer) return false;
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  return new Date(customer.createdAt) >= thirtyDaysAgo;
}

function isNotificationCurrentlyLive(notification, now = new Date()) {
  if (!notification || notification.status !== 'PUBLISHED') return false;
  if (notification.startAt && new Date(notification.startAt) > now) return false;
  if (notification.expiresAt && new Date(notification.expiresAt) <= now) return false;
  return true;
}

function isCustomerEligibleForNotification(notification, customer, now = new Date()) {
  if (!isNotificationCurrentlyLive(notification, now)) return false;
  if (!customer?.id) return false;

  const audience = notification.targetAudience || 'ALL_USERS';
  if (audience === 'ALL_USERS' || audience === 'LOGGED_IN_USERS') {
    return true;
  }
  if (audience === 'NEW_CUSTOMERS') {
    return isCustomerNew(customer, now);
  }
  if (audience === 'SELECTED_USERS') {
    const list = Array.isArray(notification.targetCustomerIds)
      ? notification.targetCustomerIds
      : [];
    return list.includes(customer.id);
  }
  return false;
}

/**
 * Resolve target customer IDs for a published notification and insert missing UserNotification rows.
 */
export async function distributeNotificationToUsers(notification) {
  const now = new Date();
  if (!isNotificationCurrentlyLive(notification, now)) {
    return { deliveredCount: 0, customerIds: [] };
  }

  let customers = [];
  const audience = notification.targetAudience || 'ALL_USERS';

  if (audience === 'SELECTED_USERS') {
    const ids = Array.isArray(notification.targetCustomerIds)
      ? notification.targetCustomerIds.filter(Boolean)
      : [];
    if (ids.length === 0) return { deliveredCount: 0, customerIds: [] };
    customers = await prisma.customer.findMany({
      where: { id: { in: ids } },
      select: { id: true, createdAt: true },
    });
  } else if (audience === 'NEW_CUSTOMERS') {
    const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    customers = await prisma.customer.findMany({
      where: { createdAt: { gte: cutoff } },
      select: { id: true, createdAt: true },
    });
  } else {
    customers = await prisma.customer.findMany({
      select: { id: true, createdAt: true },
    });
  }

  const targetIds = customers.map((c) => c.id);
  if (targetIds.length === 0) {
    return { deliveredCount: 0, customerIds: [] };
  }

  await prisma.userNotification.createMany({
    data: targetIds.map((customerId) => ({
      notificationId: notification.id,
      customerId,
    })),
    skipDuplicates: true,
  });

  emitNotificationToCustomers(targetIds, {
    notification: {
      id: notification.id,
      title: notification.title,
      message: notification.message,
      notificationType: notification.notificationType,
      imageUrl: notification.imageUrl || null,
      redirectUrl: notification.redirectUrl,
      ctaLabel: notification.ctaLabel,
      relatedProductId: notification.relatedProductId,
      relatedOfferId: notification.relatedOfferId,
      relatedCouponId: notification.relatedCouponId,
      relatedFestivalId: notification.relatedFestivalId,
      startAt: notification.startAt,
      expiresAt: notification.expiresAt,
      publishedAt: notification.publishedAt || notification.createdAt,
    },
  });

  return { deliveredCount: targetIds.length, customerIds: targetIds };
}

/**
 * Promote any SCHEDULED notifications whose startAt <= now to PUBLISHED.
 */
export async function processDueScheduledNotifications() {
  const now = new Date();
  const dueList = await prisma.notification.findMany({
    where: {
      status: 'SCHEDULED',
      OR: [{ startAt: null }, { startAt: { lte: now } }],
      AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
    },
    take: 25,
  });

  for (const notif of dueList) {
    const updated = await prisma.notification.update({
      where: { id: notif.id },
      data: {
        status: 'PUBLISHED',
        publishedAt: notif.publishedAt || now,
      },
    });
    await distributeNotificationToUsers(updated);
  }
  return dueList.length;
}

export async function purgeExpiredNotifications(now = new Date()) {
  const result = await prisma.notification.deleteMany({
    where: {
      expiresAt: {
        not: null,
        lte: now,
      },
    },
  });
  return result.count;
}

function getMsUntilNext2AM(now = new Date()) {
  const next = new Date(now);
  next.setHours(2, 0, 0, 0);
  if (next <= now) {
    next.setDate(next.getDate() + 1);
  }
  return next.getTime() - now.getTime();
}

export function startNotificationScheduler() {
  if (process.env.NODE_ENV === 'test') return;

  if (!schedulerHandle) {
    schedulerHandle = setInterval(() => {
      processDueScheduledNotifications().catch((err) => {
        console.warn('[Notifications] Scheduled processor failed:', err.message);
      });
    }, 60 * 1000);
    if (typeof schedulerHandle.unref === 'function') {
      schedulerHandle.unref();
    }
  }

  // Daily 2:00 AM automatic cleanup of expired notifications (15-day lifecycle)
  if (!dailyCleanupTimeoutHandle && !dailyCleanupIntervalHandle) {
    purgeExpiredNotifications()
      .then((deletedCount) => {
        if (deletedCount > 0) {
          console.log(`[Notifications] Startup cleanup removed ${deletedCount} expired notification(s).`);
        }
      })
      .catch((err) => {
        console.warn('[Notifications] Startup expiry cleanup failed:', err.message);
      });

    const delayMs = getMsUntilNext2AM();
    dailyCleanupTimeoutHandle = setTimeout(() => {
      purgeExpiredNotifications()
        .then((deletedCount) => {
          console.log(`[Notifications] 2:00 AM cleanup removed ${deletedCount} expired notification(s).`);
        })
        .catch((err) => {
          console.warn('[Notifications] 2:00 AM cleanup failed:', err.message);
        });

      dailyCleanupIntervalHandle = setInterval(() => {
        purgeExpiredNotifications()
          .then((deletedCount) => {
            console.log(`[Notifications] Daily 2:00 AM cleanup removed ${deletedCount} expired notification(s).`);
          })
          .catch((err) => {
            console.warn('[Notifications] Daily 2:00 AM cleanup failed:', err.message);
          });
      }, 24 * 60 * 60 * 1000);
      if (typeof dailyCleanupIntervalHandle.unref === 'function') {
        dailyCleanupIntervalHandle.unref();
      }
    }, delayMs);

    if (typeof dailyCleanupTimeoutHandle.unref === 'function') {
      dailyCleanupTimeoutHandle.unref();
    }
  }
}

/**
 * Sync any active published notifications into a customer's inbox (covers offline / newly registered users).
 */
export async function syncEligibleNotificationsForCustomer(customerId) {
  if (!customerId) return;
  await processDueScheduledNotifications().catch(() => {});

  const now = new Date();
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true, createdAt: true },
  });
  if (!customer) return;

  const activePublished = await prisma.notification.findMany({
    where: {
      status: 'PUBLISHED',
      OR: [{ startAt: null }, { startAt: { lte: now } }],
      AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
    },
    orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
    take: 100,
  });

  const eligibleIds = activePublished
    .filter((n) => isCustomerEligibleForNotification(n, customer, now))
    .map((n) => n.id);

  if (eligibleIds.length === 0) return;

  await prisma.userNotification.createMany({
    data: eligibleIds.map((notificationId) => ({
      notificationId,
      customerId,
    })),
    skipDuplicates: true,
  });
}

function buildActiveExpirationWhere(now = new Date()) {
  return {
    status: 'PUBLISHED',
    OR: [{ startAt: null }, { startAt: { lte: now } }],
    AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
  };
}

export async function getCustomerNotifications(
  customerId,
  { page = 1, limit = 15, filter = 'all' } = {}
) {
  await syncEligibleNotificationsForCustomer(customerId);

  const now = new Date();
  const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const skip = (safePage - 1) * safeLimit;

  const baseWhere = {
    customerId,
    isDismissed: false,
    notification: buildActiveExpirationWhere(now),
  };

  if (filter === 'unread') baseWhere.isRead = false;
  if (filter === 'read') baseWhere.isRead = true;

  const [rows, total, unreadCount] = await Promise.all([
    prisma.userNotification.findMany({
      where: baseWhere,
      include: {
        notification: {
          select: {
            id: true,
            title: true,
            message: true,
            notificationType: true,
            imageUrl: true,
            redirectUrl: true,
            ctaLabel: true,
            relatedProductId: true,
            relatedOfferId: true,
            relatedCouponId: true,
            relatedFestivalId: true,
            targetAudience: true,
            startAt: true,
            expiresAt: true,
            publishedAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: [
        { notification: { publishedAt: 'desc' } },
        { notification: { createdAt: 'desc' } },
        { createdAt: 'desc' },
      ],
      skip,
      take: safeLimit,
    }),
    prisma.userNotification.count({ where: baseWhere }),
    prisma.userNotification.count({
      where: {
        customerId,
        isDismissed: false,
        isRead: false,
        notification: buildActiveExpirationWhere(now),
      },
    }),
  ]);

  const notifications = rows.map((row) => ({
    id: row.id,
    notificationId: row.notificationId,
    title: row.notification.title,
    message: row.notification.message,
    notificationType: row.notification.notificationType,
    imageUrl: row.notification.imageUrl,
    redirectUrl: row.notification.redirectUrl,
    ctaLabel:
      row.notification.ctaLabel ||
      DEFAULT_CTA_BY_TYPE[row.notification.notificationType] ||
      'Explore',
    relatedProductId: row.notification.relatedProductId,
    relatedOfferId: row.notification.relatedOfferId,
    relatedCouponId: row.notification.relatedCouponId,
    relatedFestivalId: row.notification.relatedFestivalId,
    expiresAt: row.notification.expiresAt,
    publishedAt: row.notification.publishedAt || row.notification.createdAt,
    isRead: row.isRead,
    readAt: row.readAt,
    isClicked: row.isClicked,
    clickedAt: row.clickedAt,
    createdAt: row.createdAt,
  }));

  return {
    notifications,
    unreadCount,
    meta: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function getCustomerUnreadCount(customerId) {
  await syncEligibleNotificationsForCustomer(customerId);
  const now = new Date();
  const unreadCount = await prisma.userNotification.count({
    where: {
      customerId,
      isDismissed: false,
      isRead: false,
      notification: buildActiveExpirationWhere(now),
    },
  });
  return unreadCount;
}

export async function markUserNotificationAsRead(customerId, userNotificationId) {
  const row = await prisma.userNotification.findFirst({
    where: {
      customerId,
      OR: [{ id: userNotificationId }, { notificationId: userNotificationId }],
      isDismissed: false,
    },
  });
  if (!row) {
    throw new AppError('Notification not found.', 404);
  }

  const now = new Date();
  const updated = row.isRead
    ? row
    : await prisma.userNotification.update({
        where: { id: row.id },
        data: { isRead: true, readAt: now },
      });

  const unreadCount = await prisma.userNotification.count({
    where: {
      customerId,
      isDismissed: false,
      isRead: false,
      notification: buildActiveExpirationWhere(now),
    },
  });
  emitNotificationCountUpdate(customerId, unreadCount);
  return { notification: updated, unreadCount };
}

export async function trackUserNotificationClick(customerId, userNotificationId) {
  const row = await prisma.userNotification.findFirst({
    where: {
      customerId,
      OR: [{ id: userNotificationId }, { notificationId: userNotificationId }],
      isDismissed: false,
    },
  });
  if (!row) {
    throw new AppError('Notification not found.', 404);
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.userNotification.update({
      where: { id: row.id },
      data: {
        isRead: true,
        readAt: row.readAt || now,
        isClicked: true,
        clickedAt: row.clickedAt || now,
      },
    });
    if (!row.isClicked) {
      await tx.notification.update({
        where: { id: row.notificationId },
        data: { clickCount: { increment: 1 } },
      });
    }
  });

  const unreadCount = await prisma.userNotification.count({
    where: {
      customerId,
      isDismissed: false,
      isRead: false,
      notification: buildActiveExpirationWhere(now),
    },
  });
  emitNotificationCountUpdate(customerId, unreadCount);
  return { unreadCount };
}

export async function markAllUserNotificationsAsRead(customerId) {
  const now = new Date();
  const res = await prisma.userNotification.updateMany({
    where: {
      customerId,
      isDismissed: false,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: now,
    },
  });
  emitNotificationCountUpdate(customerId, 0);
  return { updatedCount: res.count, unreadCount: 0 };
}

export async function dismissUserNotification(customerId, userNotificationId) {
  const row = await prisma.userNotification.findFirst({
    where: {
      customerId,
      OR: [{ id: userNotificationId }, { notificationId: userNotificationId }],
    },
  });
  if (!row) {
    throw new AppError('Notification not found.', 404);
  }
  const now = new Date();
  await prisma.userNotification.update({
    where: { id: row.id },
    data: {
      isDismissed: true,
      dismissedAt: now,
    },
  });
  const unreadCount = await prisma.userNotification.count({
    where: {
      customerId,
      isDismissed: false,
      isRead: false,
      notification: buildActiveExpirationWhere(now),
    },
  });
  emitNotificationCountUpdate(customerId, unreadCount);
  return { unreadCount };
}

export async function clearAllUserNotifications(customerId) {
  const now = new Date();
  const res = await prisma.userNotification.updateMany({
    where: {
      customerId,
      isDismissed: false,
    },
    data: {
      isDismissed: true,
      dismissedAt: now,
    },
  });
  emitNotificationCountUpdate(customerId, 0);
  return { clearedCount: res.count, unreadCount: 0 };
}

// =========================================================================
// ADMIN CRUD, PUBLISHING & ANALYTICS
// =========================================================================

export async function createAdminNotificationService(payload = {}, adminId = null) {
  const title = String(payload.title || '').trim();
  const message = String(payload.message || '').trim();
  if (!title || !message) {
    throw new AppError('Notification title and message are required.', 400);
  }

  const notificationType = normalizeEnum(payload.notificationType, VALID_TYPES, 'CUSTOM');
  const targetAudience = normalizeEnum(payload.targetAudience, VALID_AUDIENCES, 'ALL_USERS');
  const requestedStatus = normalizeEnum(payload.status, VALID_STATUSES, 'DRAFT');

  const now = new Date();
  const startAt = payload.startAt ? new Date(payload.startAt) : null;
  let expiresAt = payload.expiresAt ? new Date(payload.expiresAt) : null;
  if (startAt && Number.isNaN(startAt.getTime())) {
    throw new AppError('Invalid start date.', 400);
  }
  if (expiresAt && Number.isNaN(expiresAt.getTime())) {
    throw new AppError('Invalid expiry date.', 400);
  }
  // Automatically set expiry to 15 days from creation/publication if omitted
  if (!expiresAt) {
    const baseDate = startAt && startAt > now ? startAt : now;
    expiresAt = computeDefaultExpiryDate(baseDate);
  }
  if (startAt && expiresAt && expiresAt <= startAt) {
    throw new AppError('Expiry date must be later than start date.', 400);
  }

  let status = requestedStatus;
  if (status === 'PUBLISHED' && startAt && startAt > new Date()) {
    status = 'SCHEDULED';
  }

  const targetCustomerIds =
    targetAudience === 'SELECTED_USERS' && Array.isArray(payload.targetCustomerIds)
      ? [...new Set(payload.targetCustomerIds.filter(Boolean))]
      : null;

  if (targetAudience === 'SELECTED_USERS' && (!targetCustomerIds || targetCustomerIds.length === 0)) {
    throw new AppError('Select at least one customer for Selected Users audience.', 400);
  }

  const redirectUrl = sanitizeUrl(payload.redirectUrl, '/collections');
  const ctaLabel =
    String(payload.ctaLabel || '').trim() ||
    DEFAULT_CTA_BY_TYPE[notificationType] ||
    'Explore Now';

  const created = await prisma.notification.create({
    data: {
      title: title.slice(0, 250),
      message,
      notificationType,
      imageUrl: payload.imageUrl ? sanitizeUrl(payload.imageUrl, null) : null,
      redirectUrl,
      ctaLabel: ctaLabel.slice(0, 80),
      relatedProductId: payload.relatedProductId || null,
      relatedOfferId: payload.relatedOfferId || null,
      relatedCouponId: payload.relatedCouponId || null,
      relatedFestivalId: payload.relatedFestivalId || null,
      relatedBannerId: payload.relatedBannerId || null,
      targetAudience,
      targetCustomerIds,
      triggerKey: payload.triggerKey || null,
      startAt,
      expiresAt,
      status,
      publishedAt: status === 'PUBLISHED' ? now : null,
      createdByAdminId: adminId || null,
    },
  });

  if (created.status === 'PUBLISHED') {
    await distributeNotificationToUsers(created);
  }

  return created;
}

export async function updateAdminNotificationService(id, payload = {}) {
  const existing = await prisma.notification.findUnique({ where: { id } });
  if (!existing) throw new AppError('Notification not found.', 404);

  const data = {};
  if (payload.title !== undefined) {
    const clean = String(payload.title || '').trim();
    if (!clean) throw new AppError('Title cannot be empty.', 400);
    data.title = clean.slice(0, 250);
  }
  if (payload.message !== undefined) {
    const cleanMsg = String(payload.message || '').trim();
    if (!cleanMsg) throw new AppError('Message cannot be empty.', 400);
    data.message = cleanMsg;
  }
  if (payload.notificationType !== undefined) {
    data.notificationType = normalizeEnum(payload.notificationType, VALID_TYPES, existing.notificationType);
  }
  if (payload.targetAudience !== undefined) {
    data.targetAudience = normalizeEnum(payload.targetAudience, VALID_AUDIENCES, existing.targetAudience);
  }
  if (payload.targetCustomerIds !== undefined) {
    data.targetCustomerIds = Array.isArray(payload.targetCustomerIds)
      ? [...new Set(payload.targetCustomerIds.filter(Boolean))]
      : null;
  }
  if (payload.imageUrl !== undefined) {
    data.imageUrl = payload.imageUrl ? sanitizeUrl(payload.imageUrl, null) : null;
  }
  if (payload.redirectUrl !== undefined) {
    data.redirectUrl = sanitizeUrl(payload.redirectUrl, existing.redirectUrl);
  }
  if (payload.ctaLabel !== undefined) {
    data.ctaLabel = String(payload.ctaLabel || '').trim().slice(0, 80) || existing.ctaLabel;
  }
  if (payload.relatedProductId !== undefined) data.relatedProductId = payload.relatedProductId || null;
  if (payload.relatedOfferId !== undefined) data.relatedOfferId = payload.relatedOfferId || null;
  if (payload.relatedCouponId !== undefined) data.relatedCouponId = payload.relatedCouponId || null;
  if (payload.relatedFestivalId !== undefined) data.relatedFestivalId = payload.relatedFestivalId || null;
  if (payload.startAt !== undefined) data.startAt = payload.startAt ? new Date(payload.startAt) : null;
  if (payload.expiresAt !== undefined) data.expiresAt = payload.expiresAt ? new Date(payload.expiresAt) : null;

  if (payload.status !== undefined) {
    let nextStatus = normalizeEnum(payload.status, VALID_STATUSES, existing.status);
    const effectiveStart = data.startAt !== undefined ? data.startAt : existing.startAt;
    if (nextStatus === 'PUBLISHED' && effectiveStart && effectiveStart > new Date()) {
      nextStatus = 'SCHEDULED';
    }
    data.status = nextStatus;
    if (nextStatus === 'PUBLISHED' && !existing.publishedAt) {
      data.publishedAt = new Date();
    }
  }

  const updated = await prisma.notification.update({
    where: { id },
    data,
  });

  if (existing.status !== 'PUBLISHED' && updated.status === 'PUBLISHED') {
    await distributeNotificationToUsers(updated);
  }

  return updated;
}

export async function publishAdminNotificationService(id) {
  const existing = await prisma.notification.findUnique({ where: { id } });
  if (!existing) throw new AppError('Notification not found.', 404);

  const now = new Date();
  const nextExpiry =
    existing.expiresAt && new Date(existing.expiresAt) > now
      ? existing.expiresAt
      : computeDefaultExpiryDate(now);

  const updated = await prisma.notification.update({
    where: { id },
    data: {
      status: 'PUBLISHED',
      startAt: existing.startAt && existing.startAt > now ? now : existing.startAt,
      publishedAt: existing.publishedAt || now,
      expiresAt: nextExpiry,
    },
  });

  const delivery = await distributeNotificationToUsers(updated);
  return { notification: updated, delivery };
}

export async function getAdminNotificationByIdService(id) {
  const existing = await prisma.notification.findUnique({ where: { id } });
  if (!existing) throw new AppError('Notification not found.', 404);

  const [deliveredCount, readCount] = await Promise.all([
    prisma.userNotification.count({ where: { notificationId: id } }),
    prisma.userNotification.count({ where: { notificationId: id, isRead: true } }),
  ]);

  return {
    ...existing,
    effectiveStatus: computeEffectiveNotificationStatus(existing),
    deliveredCount,
    readCount,
    readRate: deliveredCount > 0 ? Number(((readCount / deliveredCount) * 100).toFixed(1)) : 0,
  };
}

export async function updateAdminNotificationStatusService(id, rawStatus) {
  const existing = await prisma.notification.findUnique({ where: { id } });
  if (!existing) throw new AppError('Notification not found.', 404);

  const upper = String(rawStatus || '').trim().toUpperCase();
  if (upper === 'PUBLISHED' || upper === 'ACTIVE' || upper === 'PUBLISH') {
    return publishAdminNotificationService(id);
  }

  if (upper === 'UNPUBLISHED' || upper === 'UNPUBLISH' || upper === 'DRAFT' || upper === 'ARCHIVED') {
    const targetStatus = upper === 'ARCHIVED' ? 'ARCHIVED' : 'DRAFT';
    const updated = await prisma.notification.update({
      where: { id },
      data: { status: targetStatus },
    });
    return { notification: updated, delivery: { deliveredCount: 0, customerIds: [] } };
  }

  throw new AppError("Status must be 'PUBLISHED', 'UNPUBLISHED', 'DRAFT', or 'ARCHIVED'.", 400);
}

export async function listAdminNotifications({
  page = 1,
  limit = 15,
  status = 'all',
  type = 'all',
  search = '',
} = {}) {
  await processDueScheduledNotifications().catch(() => {});

  const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const skip = (safePage - 1) * safeLimit;

  const now = new Date();
  const where = {};
  const andConditions = [];
  const upperStatus = String(status || 'all').trim().toUpperCase();
  if (upperStatus === 'ACTIVE' || upperStatus === 'PUBLISHED') {
    where.status = 'PUBLISHED';
    andConditions.push({ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] });
  } else if (upperStatus === 'EXPIRED') {
    where.expiresAt = { not: null, lte: now };
  } else if (upperStatus === 'UNPUBLISHED' || upperStatus === 'DRAFT') {
    where.status = { in: ['DRAFT', 'ARCHIVED'] };
  } else if (upperStatus !== 'ALL' && VALID_STATUSES.has(upperStatus)) {
    where.status = upperStatus;
  }
  if (type && type !== 'all' && VALID_TYPES.has(type.toUpperCase())) {
    where.notificationType = type.toUpperCase();
  }
  if (search && search.trim()) {
    andConditions.push({
      OR: [
        { title: { contains: search.trim() } },
        { message: { contains: search.trim() } },
      ],
    });
  }
  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [
        { notification: { publishedAt: 'desc' } },
        { notification: { createdAt: 'desc' } },
        { createdAt: 'desc' },
      ],
      skip,
      take: safeLimit,
    }),
    prisma.notification.count({ where }),
  ]);

  const ids = notifications.map((n) => n.id);
  const deliveryStatsMap = new Map();
  if (ids.length > 0) {
    const [deliveredGroups, readGroups] = await Promise.all([
      prisma.userNotification.groupBy({
        by: ['notificationId'],
        where: { notificationId: { in: ids } },
        _count: { _all: true },
      }),
      prisma.userNotification.groupBy({
        by: ['notificationId'],
        where: { notificationId: { in: ids }, isRead: true },
        _count: { _all: true },
      }),
    ]);
    for (const g of deliveredGroups) {
      deliveryStatsMap.set(g.notificationId, { delivered: g._count._all, read: 0 });
    }
    for (const g of readGroups) {
      const prev = deliveryStatsMap.get(g.notificationId) || { delivered: 0, read: 0 };
      prev.read = g._count._all;
      deliveryStatsMap.set(g.notificationId, prev);
    }
  }

  const enriched = notifications.map((n) => {
    const st = deliveryStatsMap.get(n.id) || { delivered: 0, read: 0 };
    return {
      ...n,
      effectiveStatus: computeEffectiveNotificationStatus(n, now),
      deliveredCount: st.delivered,
      readCount: st.read,
      readRate: st.delivered > 0 ? Number(((st.read / st.delivered) * 100).toFixed(1)) : 0,
    };
  });

  return {
    notifications: enriched,
    meta: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function getAdminNotificationAnalyticsService() {
  await processDueScheduledNotifications().catch(() => {});

  const [
    totalNotifications,
    publishedCount,
    scheduledCount,
    draftCount,
    totalDeliveries,
    totalRead,
    totalClicksAgg,
    topClicked,
  ] = await Promise.all([
    prisma.notification.count(),
    prisma.notification.count({ where: { status: 'PUBLISHED' } }),
    prisma.notification.count({ where: { status: 'SCHEDULED' } }),
    prisma.notification.count({ where: { status: 'DRAFT' } }),
    prisma.userNotification.count({ where: { isDismissed: false } }),
    prisma.userNotification.count({ where: { isDismissed: false, isRead: true } }),
    prisma.notification.aggregate({ _sum: { clickCount: true } }),
    prisma.notification.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: [{ clickCount: 'desc' }, { publishedAt: 'desc' }],
      take: 5,
      select: {
        id: true,
        title: true,
        notificationType: true,
        clickCount: true,
        publishedAt: true,
        redirectUrl: true,
      },
    }),
  ]);

  const totalUnread = Math.max(0, totalDeliveries - totalRead);
  const readRate =
    totalDeliveries > 0 ? Number(((totalRead / totalDeliveries) * 100).toFixed(1)) : 0;

  return {
    totalNotifications,
    publishedCount,
    scheduledCount,
    draftCount,
    totalTargeted: totalDeliveries,
    totalRead,
    totalUnread,
    readRate,
    totalClicks: Number(totalClicksAgg?._sum?.clickCount || 0),
    topClicked,
  };
}

// =========================================================================
// SAFE AUTOMATIC NOTIFICATION TRIGGERS (IDEMPOTENT VIA triggerKey)
// =========================================================================

async function createIdempotentAutoNotification({
  triggerKey,
  title,
  message,
  notificationType,
  imageUrl = null,
  redirectUrl = '/collections',
  ctaLabel,
  relatedProductId = null,
  relatedOfferId = null,
  relatedCouponId = null,
  relatedFestivalId = null,
  relatedBannerId = null,
  startAt = null,
  expiresAt = null,
}) {
  if (!triggerKey) return null;
  try {
    const existing = await prisma.notification.findUnique({ where: { triggerKey } });
    if (existing) return existing;

    return await createAdminNotificationService({
      triggerKey,
      title,
      message,
      notificationType,
      imageUrl,
      redirectUrl,
      ctaLabel,
      relatedProductId,
      relatedOfferId,
      relatedCouponId,
      relatedFestivalId,
      relatedBannerId,
      targetAudience: 'ALL_USERS',
      status: 'PUBLISHED',
      startAt,
      expiresAt,
    });
  } catch (err) {
    if (err?.code === 'P2002') return null;
    console.warn('[Notifications] Auto-trigger skipped:', err.message);
    return null;
  }
}

export async function triggerProductPublishedNotification(product) {
  if (!product?.id || product.status !== 'PUBLISHED') return null;
  const primaryImage =
    Array.isArray(product.images) && product.images.length > 0
      ? product.images[0]?.url || product.images[0]?.imageUrl || null
      : null;

  const hasDiscount =
    product.discountType && product.discountType !== 'NONE' && Number(product.discountValue) > 0;

  return createIdempotentAutoNotification({
    triggerKey: `product:published:${product.id}`,
    title: hasDiscount
      ? `New Arrival Offer: ${product.name}`
      : `New Product Arrived: ${product.name}`,
    message:
      product.shortDescription ||
      `Explore our latest handcrafted ${product.name} in the Muskan Collection boutique.`,
    notificationType: hasDiscount ? 'OFFER' : 'NEW_PRODUCT',
    imageUrl: primaryImage,
    redirectUrl: `/product/${product.slug}`,
    ctaLabel: 'View Product',
    relatedProductId: product.id,
  });
}

export async function triggerCouponActivatedNotification(coupon) {
  if (!coupon?.id || !coupon.isActive) return null;
  if (coupon.expiresAt && new Date(coupon.expiresAt) <= new Date()) return null;

  const benefitText =
    coupon.discountType === 'PERCENT'
      ? `${Number(coupon.discountValue)}% OFF`
      : `₹${Number(coupon.discountValue)} OFF`;

  return createIdempotentAutoNotification({
    triggerKey: `coupon:activated:${coupon.id}`,
    title: `Special Offer: ${benefitText} with code ${coupon.code}`,
    message:
      coupon.description ||
      `Apply coupon code ${coupon.code} at checkout${
        Number(coupon.minOrderAmount) > 0
          ? ` on orders above ₹${Number(coupon.minOrderAmount).toLocaleString('en-IN')}`
          : ''
      }.`,
    notificationType: 'COUPON',
    redirectUrl: `/checkout?coupon=${encodeURIComponent(coupon.code)}`,
    ctaLabel: 'Use Offer',
    relatedCouponId: coupon.id,
    relatedOfferId: coupon.id,
    startAt: coupon.startsAt || null,
    expiresAt: coupon.expiresAt || null,
  });
}

export async function triggerFestivalPublishedNotification(festival) {
  if (!festival?.id || !festival.isActive) return null;
  if (festival.endDate && new Date(festival.endDate) <= new Date()) return null;

  const isSale = /sale|offer|discount|clearance/i.test(
    `${festival.name} ${festival.description || ''}`
  );

  return createIdempotentAutoNotification({
    triggerKey: `festival:published:${festival.id}`,
    title: isSale ? `${festival.name} is Live!` : `New Festive Collection: ${festival.name}`,
    message:
      festival.description ||
      `Shop ${festival.name} luxury ethnic wear curations at Muskan Collection.`,
    notificationType: isSale ? 'SALE' : 'FESTIVAL',
    imageUrl: festival.banner || null,
    redirectUrl: `/festival/${festival.slug}`,
    ctaLabel: 'Shop Sale',
    relatedFestivalId: festival.id,
    startAt: festival.startDate || null,
    expiresAt: festival.endDate || null,
  });
}

export async function triggerOccasionPublishedNotification(occasion) {
  if (!occasion?.id || !occasion.isActive) return null;

  return createIdempotentAutoNotification({
    triggerKey: `occasion:published:${occasion.id}`,
    title: `New Occasion Collection: ${occasion.name}`,
    message:
      occasion.description ||
      `Discover curated ${occasion.name} bridal and festive ensembles.`,
    notificationType: 'COLLECTION',
    imageUrl: occasion.image || null,
    redirectUrl: `/occasion/${occasion.slug}`,
    ctaLabel: 'Explore Collection',
  });
}

export async function triggerBannerPublishedNotification(banner) {
  if (!banner?.id || !banner.isActive) return null;
  if (banner.endsAt && new Date(banner.endsAt) <= new Date()) return null;

  const isSaleOrOffer = /sale|offer|discount|festival|festive|off/i.test(
    `${banner.title} ${banner.subtitle || ''} ${banner.ctaUrl || ''}`
  );
  if (!isSaleOrOffer) return null;

  const isSale = /sale/i.test(`${banner.title} ${banner.ctaUrl || ''}`);

  return createIdempotentAutoNotification({
    triggerKey: `banner:published:${banner.id}`,
    title: banner.title,
    message:
      banner.subtitle || 'Limited-time festive and designer offers now live at Muskan Collection.',
    notificationType: isSale ? 'SALE' : 'OFFER',
    imageUrl: banner.imageUrl || null,
    redirectUrl: sanitizeUrl(banner.ctaUrl, '/sale'),
    ctaLabel: isSale ? 'Shop Sale' : 'View Offer',
    relatedBannerId: banner.id,
    startAt: banner.startsAt || null,
    expiresAt: banner.endsAt || null,
  });
}
