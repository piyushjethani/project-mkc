import { Router } from 'express';
import {
  getRazorpayConfig,
  createPaymentOrder,
  verifyPayment,
} from '../controllers/payment.controller.js';

const router = Router();

// Public routes for payment checkout and verification
router.get('/config', getRazorpayConfig);
router.post('/create-order', createPaymentOrder);
router.post('/verify', verifyPayment);

export default router;
