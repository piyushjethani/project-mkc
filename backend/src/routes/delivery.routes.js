import { Router } from 'express';
import { checkDelivery, calculateRate } from '../controllers/delivery.controller.js';
import { lookupLimiter } from '../middleware/rateLimiter.js';

const router = Router();
router.get('/check', lookupLimiter, checkDelivery);
router.post('/calculate-rate', lookupLimiter, calculateRate);

export default router;
