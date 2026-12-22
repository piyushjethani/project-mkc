import { Router } from 'express';
import {
  getActivePublicCoupons,
  validateCoupon,
  getAdminCoupons,
  createAdminCoupon,
  updateAdminCoupon,
  deleteAdminCoupon,
} from '../controllers/coupon.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Public Coupon Endpoints
router.get('/active', getActivePublicCoupons);
router.post('/validate', validateCoupon);

// Admin Protected Coupon Routes
export const adminCouponRouter = Router();
adminCouponRouter.use(requireAuth, requireAdmin);

adminCouponRouter.get('/', getAdminCoupons);
adminCouponRouter.post('/', createAdminCoupon);
adminCouponRouter.put('/:id', updateAdminCoupon);
adminCouponRouter.delete('/:id', deleteAdminCoupon);

export default router;
