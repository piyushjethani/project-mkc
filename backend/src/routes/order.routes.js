import { Router } from 'express';
import { createOrder, trackOrder } from '../controllers/order.controller.js';
import { orderLimiter, lookupLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { createOrderSchema } from '../validators/order.validator.js';

const router = Router();

router.post('/', orderLimiter, validate(createOrderSchema), createOrder);
router.get('/track', lookupLimiter, trackOrder);

export default router;
