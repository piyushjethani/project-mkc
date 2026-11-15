import { Router } from 'express';
import {
  validateCoupon,
  getAdminCoupons,
  createAdminCoupon,
  updateAdminCoupon,
  deleteAdminCoupon,
} from '../controllers/coupon.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Public Coupon Validation
router.post('/validate', validateCoupon);

// Admin Protected Coupon Routes
export const adminCouponRouter = Router();
adminCouponRouter.use(requireAuth);

adminCouponRouter.get('/', getAdminCoupons);
adminCouponRouter.post('/', createAdminCoupon);
adminCouponRouter.put('/:id', updateAdminCoupon);
adminCouponRouter.delete('/:id', deleteAdminCoupon);

export default router;
