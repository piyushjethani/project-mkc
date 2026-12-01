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
import { orderLimiter, lookupLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { createOrderSchema } from '../validators/order.validator.js';
import { requireAuth, optionalCustomerAuth } from '../middleware/auth.js';

const router = Router();

// Public Routes (attach customer session if logged in)
router.post('/', orderLimiter, optionalCustomerAuth, validate(createOrderSchema), createOrder);
router.get('/track', lookupLimiter, trackOrder);

// Admin Protected Order Routes
export const adminOrderRouter = Router();
adminOrderRouter.use(requireAuth);

adminOrderRouter.get('/', getAdminOrders);
adminOrderRouter.get('/:id', getAdminOrderById);
adminOrderRouter.patch('/:id/status', updateOrderStatus);
adminOrderRouter.patch('/:id/tracking', updateOrderTracking);
adminOrderRouter.patch('/:id/notes', updateOrderNotes);
adminOrderRouter.post('/:id/shipment', createAdminOrderShipment);
adminOrderRouter.post('/:id/simulate-webhook', simulateAdminCourierWebhook);

export default router;
