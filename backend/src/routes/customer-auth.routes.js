import { Router } from 'express';
import {
  registerCustomer,
  loginCustomer,
  logoutCustomer,
  getCustomerMe,
  updateCustomerProfile,
} from '../controllers/customer-auth.controller.js';
import { requireCustomerAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Public customer auth routes
router.post('/register', authLimiter, registerCustomer);
router.post('/login', authLimiter, loginCustomer);
router.post('/logout', logoutCustomer);

// Protected customer routes
router.get('/me', requireCustomerAuth, getCustomerMe);
router.patch('/profile', requireCustomerAuth, updateCustomerProfile);

export default router;
