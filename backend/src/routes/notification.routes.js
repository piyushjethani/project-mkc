import { Router } from 'express';
import {
  clearAllMyNotifications,
  clickMyNotification,
  createAdminNotification,
  deleteAdminNotification,
  deleteMyNotification,
  getAdminLowStockNotifications,
  getAdminLowStockUnread,
  getAdminNotificationAnalytics,
  getAdminNotificationById,
  getAdminNotificationMeta,
  getAdminNotifications,
  getMyNotifications,
  getMyUnreadCount,
  markAdminLowStockRead,
  markAllAdminLowStockRead,
  publishAdminNotification,
  readAllMyNotifications,
  readMyNotification,
  retryAdminLowStockEmails,
  updateAdminNotification,
  updateAdminNotificationStatus,
} from '../controllers/notification.controller.js';
import { requireAdmin, requireAuth, requireCustomerAuth } from '../middleware/auth.js';

const router = Router();

// Customer Notification Endpoints (strictly authenticated customer's own records)
router.use(requireCustomerAuth);
router.get('/', getMyNotifications);
router.get('/unread-count', getMyUnreadCount);
router.post('/read-all', readAllMyNotifications);
router.patch('/read-all', readAllMyNotifications);
router.post('/:id/read', readMyNotification);
router.patch('/:id/read', readMyNotification);
router.post('/:id/click', clickMyNotification);
router.delete('/clear-all', clearAllMyNotifications);
router.delete('/:id', deleteMyNotification);

// Admin Notification Management Endpoints
export const adminNotificationRouter = Router();
adminNotificationRouter.use(requireAuth, requireAdmin);

adminNotificationRouter.get('/', getAdminNotifications);
adminNotificationRouter.get('/low-stock', getAdminLowStockNotifications);
adminNotificationRouter.get('/low-stock/unread-count', getAdminLowStockUnread);
adminNotificationRouter.patch('/low-stock/read-all', markAllAdminLowStockRead);
adminNotificationRouter.patch('/low-stock/:id/read', markAdminLowStockRead);
adminNotificationRouter.post('/low-stock/retry-emails', retryAdminLowStockEmails);
adminNotificationRouter.get('/analytics', getAdminNotificationAnalytics);
adminNotificationRouter.get('/meta', getAdminNotificationMeta);
adminNotificationRouter.get('/:id', getAdminNotificationById);
adminNotificationRouter.post('/', createAdminNotification);
adminNotificationRouter.put('/:id', updateAdminNotification);
adminNotificationRouter.patch('/:id/status', updateAdminNotificationStatus);
adminNotificationRouter.post('/:id/publish', publishAdminNotification);
adminNotificationRouter.delete('/:id', deleteAdminNotification);

export default router;
