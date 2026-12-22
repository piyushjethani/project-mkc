import prisma from '../config/prisma.js';
import {
  getAdminLowStockUnreadCount,
  listAdminLowStockNotifications,
  markAllAdminLowStockNotificationsRead,
  markAdminLowStockNotificationRead,
  retryFailedLowStockEmails,
} from '../services/lowStockAlert.service.js';
import { sendError, sendSuccess } from '../utils/response.js';
import {
  clearAllUserNotifications,
  createAdminNotificationService,
  dismissUserNotification,
  getAdminNotificationAnalyticsService,
  getAdminNotificationByIdService,
  getCustomerNotifications,
  getCustomerUnreadCount,
  listAdminNotifications,
  markAllUserNotificationsAsRead,
  markUserNotificationAsRead,
  publishAdminNotificationService,
  trackUserNotificationClick,
  updateAdminNotificationService,
  updateAdminNotificationStatusService,
} from '../services/notification.service.js';

// =========================================================================
// CUSTOMER / USER ENDPOINTS (Protected by requireCustomerAuth)
// =========================================================================

export const getMyNotifications = async (req, res, next) => {
  try {
    const customerId = req.customer?.id;
    const { page = 1, limit = 15, filter = 'all' } = req.query;
    const result = await getCustomerNotifications(customerId, { page, limit, filter });

    return sendSuccess(res, {
      message: 'Notifications retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getMyUnreadCount = async (req, res, next) => {
  try {
    const customerId = req.customer?.id;
    const unreadCount = await getCustomerUnreadCount(customerId);
    return sendSuccess(res, {
      message: 'Unread count retrieved.',
      data: { unreadCount },
    });
  } catch (error) {
    next(error);
  }
};

export const readMyNotification = async (req, res, next) => {
  try {
    const customerId = req.customer?.id;
    const { id } = req.params;
    const result = await markUserNotificationAsRead(customerId, id);
    return sendSuccess(res, {
      message: 'Notification marked as read.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const clickMyNotification = async (req, res, next) => {
  try {
    const customerId = req.customer?.id;
    const { id } = req.params;
    const result = await trackUserNotificationClick(customerId, id);
    return sendSuccess(res, {
      message: 'Notification click recorded.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const readAllMyNotifications = async (req, res, next) => {
  try {
    const customerId = req.customer?.id;
    const result = await markAllUserNotificationsAsRead(customerId);
    return sendSuccess(res, {
      message: 'All notifications marked as read.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteMyNotification = async (req, res, next) => {
  try {
    const customerId = req.customer?.id;
    const { id } = req.params;
    const result = await dismissUserNotification(customerId, id);
    return sendSuccess(res, {
      message: 'Notification dismissed.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const clearAllMyNotifications = async (req, res, next) => {
  try {
    const customerId = req.customer?.id;
    const result = await clearAllUserNotifications(customerId);
    return sendSuccess(res, {
      message: 'All notifications cleared.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN ENDPOINTS (Protected by requireAuth + requireAdmin)
// =========================================================================

export const getAdminNotifications = async (req, res, next) => {
  try {
    const { page = 1, limit = 15, status = 'all', type = 'all', search = '' } = req.query;
    const result = await listAdminNotifications({ page, limit, status, type, search });
    return sendSuccess(res, {
      message: 'Admin notifications retrieved.',
      data: result.notifications,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminNotificationAnalytics = async (req, res, next) => {
  try {
    const analytics = await getAdminNotificationAnalyticsService();
    return sendSuccess(res, {
      message: 'Notification analytics retrieved.',
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminNotificationMeta = async (req, res, next) => {
  try {
    const [products, coupons, festivals, customers] = await Promise.all([
      prisma.product.findMany({
        where: { deletedAt: null, status: 'PUBLISHED' },
        orderBy: { createdAt: 'desc' },
        take: 60,
        select: {
          id: true,
          name: true,
          slug: true,
          shortDescription: true,
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
        },
      }),
      prisma.coupon.findMany({
        orderBy: { createdAt: 'desc' },
        take: 40,
        select: {
          id: true,
          code: true,
          description: true,
          discountType: true,
          discountValue: true,
          isActive: true,
          expiresAt: true,
        },
      }),
      prisma.festival.findMany({
        orderBy: { displayOrder: 'asc' },
        take: 40,
        select: {
          id: true,
          name: true,
          slug: true,
          banner: true,
          isActive: true,
        },
      }),
      prisma.customer.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
        },
      }),
    ]);

    return sendSuccess(res, {
      message: 'Notification composer options retrieved.',
      data: { products, coupons, festivals, customers },
    });
  } catch (error) {
    next(error);
  }
};

export const createAdminNotification = async (req, res, next) => {
  try {
    const adminId = req.admin?.id ? String(req.admin.id) : null;
    const created = await createAdminNotificationService(req.body, adminId);
    return sendSuccess(res, {
      message:
        created.status === 'PUBLISHED'
          ? 'Notification created and published to users.'
          : created.status === 'SCHEDULED'
          ? 'Notification scheduled.'
          : 'Notification saved as draft.',
      statusCode: 201,
      data: created,
    });
  } catch (error) {
    next(error);
  }
};

export const updateAdminNotification = async (req, res, next) => {
  try {
    const updated = await updateAdminNotificationService(req.params.id, req.body);
    return sendSuccess(res, {
      message: 'Notification updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const publishAdminNotification = async (req, res, next) => {
  try {
    const result = await publishAdminNotificationService(req.params.id);
    return sendSuccess(res, {
      message: `Notification published (${result.delivery?.deliveredCount || 0} recipient(s)).`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminNotificationById = async (req, res, next) => {
  try {
    const notification = await getAdminNotificationByIdService(req.params.id);
    return sendSuccess(res, {
      message: 'Notification retrieved successfully.',
      data: notification,
    });
  } catch (error) {
    next(error);
  }
};

export const updateAdminNotificationStatus = async (req, res, next) => {
  try {
    const result = await updateAdminNotificationStatusService(req.params.id, req.body?.status);
    return sendSuccess(res, {
      message:
        result.notification?.status === 'PUBLISHED'
          ? `Notification published (${result.delivery?.deliveredCount || 0} recipient(s)).`
          : 'Notification unpublished.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAdminNotification = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'Notification not found.', statusCode: 404 });
    }
    await prisma.notification.delete({ where: { id } });
    return sendSuccess(res, {
      message: 'Notification deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminLowStockNotifications = async (req, res, next) => {
  try {
    const limit = req.query?.limit ? parseInt(req.query.limit, 10) : 25;
    const unreadOnly = String(req.query?.unreadOnly || '').toLowerCase() === 'true';
    const data = await listAdminLowStockNotifications({ limit, unreadOnly });
    return sendSuccess(res, {
      message: 'Low-stock notifications retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminLowStockUnread = async (req, res, next) => {
  try {
    const unreadCount = await getAdminLowStockUnreadCount();
    return sendSuccess(res, {
      message: 'Low-stock unread count retrieved.',
      data: { unreadCount },
    });
  } catch (error) {
    next(error);
  }
};

export const markAdminLowStockRead = async (req, res, next) => {
  try {
    const adminId = req.admin?.id || req.user?.id || null;
    const result = await markAdminLowStockNotificationRead(req.params.id, adminId);
    if (!result) {
      return sendError(res, { message: 'Low-stock notification not found.', statusCode: 404 });
    }
    return sendSuccess(res, {
      message: 'Low-stock notification marked as read.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const markAllAdminLowStockRead = async (req, res, next) => {
  try {
    const adminId = req.admin?.id || req.user?.id || null;
    const result = await markAllAdminLowStockNotificationsRead(adminId);
    return sendSuccess(res, {
      message: 'All low-stock notifications marked as read.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const retryAdminLowStockEmails = async (req, res, next) => {
  try {
    const results = await retryFailedLowStockEmails();
    return sendSuccess(res, {
      message: 'Low-stock email retry completed.',
      data: { results },
    });
  } catch (error) {
    next(error);
  }
};
