import { Router } from 'express';
import { validateCoupon } from '../controllers/coupon.controller.js';
import { lookupLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { validateCouponSchema } from '../validators/order.validator.js';

const router = Router();
router.post('/validate', lookupLimiter, validate(validateCouponSchema), validateCoupon);

export default router;
