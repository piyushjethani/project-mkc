import { Router } from 'express';
import { checkDelivery } from '../controllers/delivery.controller.js';
import { lookupLimiter } from '../middleware/rateLimiter.js';

const router = Router();
router.get('/check', lookupLimiter, checkDelivery);

export default router;
