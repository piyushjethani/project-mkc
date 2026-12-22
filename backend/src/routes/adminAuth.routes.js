import { Router } from 'express';
import { login, logout, me, changePassword } from '../controllers/auth.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, changePasswordSchema } from '../validators/auth.validator.js';

const router = Router();

// Legacy Admin Portal routes (/api/admin/auth/*)
router.post('/login', authLimiter, validate(loginSchema), login);
router.post('/logout', logout);
router.get('/me', requireAuth, requireAdmin, me);
router.post(
  '/change-password',
  requireAuth,
  requireAdmin,
  validate(changePasswordSchema),
  changePassword
);


export default router;
