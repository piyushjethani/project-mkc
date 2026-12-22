import { Router } from 'express';
import {
  createOrder,
  trackOrder,
  getAdminOrders,
  getAdminOrderById,
  updateOrderStatus,
  updateOrderTracking,
  updateOrderNotes,
  createAdminOrderShipment,
  simulateAdminCourierWebhook,
} from '../controllers/order.controller.js';
import {
  getCustomerOrders,
  getCustomerOrderDetail,
  getCustomerOrderTracking,
  getCustomerOrderInvoiceEndpoint,
  cancelCustomerOrder,
  reorderCustomerOrder,
} from '../controllers/account.controller.js';
import { orderLimiter, lookupLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { createOrderSchema } from '../validators/order.validator.js';
import { requireAuth, requireAdmin, optionalCustomerAuth, requireCustomerAuth } from '../middleware/auth.js';

const router = Router();

// Public Routes (attach customer session if logged in)
router.post('/', orderLimiter, optionalCustomerAuth, validate(createOrderSchema), createOrder);
router.get('/track', lookupLimiter, trackOrder);

// Authenticated Customer Order Management Endpoints (Amazon-inspired My Orders & Order Details)
router.get('/my-orders', requireCustomerAuth, getCustomerOrders);
router.get('/:orderId/tracking', requireCustomerAuth, getCustomerOrderTracking);
router.get('/:orderId/invoice', requireCustomerAuth, getCustomerOrderInvoiceEndpoint);
router.post('/:orderId/cancel', requireCustomerAuth, cancelCustomerOrder);
router.post('/:orderId/reorder', requireCustomerAuth, reorderCustomerOrder);
router.get('/:orderId', requireCustomerAuth, getCustomerOrderDetail);

// Admin Protected Order Routes
export const adminOrderRouter = Router();
adminOrderRouter.use(requireAuth, requireAdmin);

adminOrderRouter.get('/', getAdminOrders);
adminOrderRouter.get('/:id', getAdminOrderById);
adminOrderRouter.patch('/:id/status', updateOrderStatus);
adminOrderRouter.patch('/:id/tracking', updateOrderTracking);
adminOrderRouter.patch('/:id/notes', updateOrderNotes);
adminOrderRouter.post('/:id/shipment', createAdminOrderShipment);
adminOrderRouter.post('/:id/simulate-webhook', simulateAdminCourierWebhook);

export default router;
