import { Router } from 'express';
import { z } from 'zod';
import {
  getRazorpayConfig,
  initiateCheckoutPayment,
  createPaymentOrder,
  verifyPayment,
} from '../controllers/payment.controller.js';
import { orderLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { createOrderSchema } from '../validators/order.validator.js';
import { optionalCustomerAuth } from '../middleware/auth.js';

const createPaymentOrderSchema = {
  body: z.object({
    orderNumber: z.string().trim().min(3).max(64),
    customerPhone: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
    paymentMethod: z.string().optional(),
    paymentOption: z.string().optional(),
  }),
};

const verifyPaymentSchema = {
  body: z.object({
    orderNumber: z.string().trim().min(3).max(64).optional(),
    checkoutToken: z.string().trim().min(20).optional(),
    razorpayOrderId: z.string().trim().min(5).max(128).optional(),
    razorpayPaymentId: z.string().trim().min(5).max(128).optional(),
    razorpaySignature: z.string().trim().min(20).max(256).optional(),
    paymentMethod: z.string().optional(),
    paymentOption: z.string().optional(),
  }).refine((v) => Boolean(v.orderNumber || v.checkoutToken), {
    message: 'orderNumber or checkoutToken is required.',
  }),
};

const router = Router();

// Public routes for payment checkout and verification
router.get('/config', getRazorpayConfig);
router.post('/initiate', orderLimiter, optionalCustomerAuth, validate(createOrderSchema), initiateCheckoutPayment);
router.post('/create-order', orderLimiter, optionalCustomerAuth, validate(createPaymentOrderSchema), createPaymentOrder);
router.post('/verify', orderLimiter, optionalCustomerAuth, validate(verifyPaymentSchema), verifyPayment);

export default router;
