import { Router } from 'express';
import {
  register,
  login,
  forgotPassword,
  resetPassword,
  syncSession,
  sessionStatus,
  refreshSession,
  me,
  logout,
} from '../controllers/supabaseAuth.controller.js';
import {
  forgotPasswordSendOtp,
  forgotPasswordVerifyOtp,
  registerWithOtp,
  resetPasswordWithOtp,
  sendLinkPhoneOtp,
  sendOtp,
  verifyLinkPhoneOtp,
  verifyOtp,
} from '../controllers/otpAuth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter, forgotPasswordLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import {
  supabaseRegisterSchema,
  supabaseLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  syncSessionSchema,
} from '../validators/supabaseAuth.validator.js';
import {
  forgotPasswordSendOtpSchema,
  forgotPasswordVerifyOtpSchema,
  otpResetPasswordSchema,
  sendOtpSchema,
  verifyOtpSchema,
  whatsappRegisterSchema,
} from '../validators/otpAuth.validator.js';

const router = Router();

// Public Supabase + MySQL Auth routes (/api/auth/*)
router.post('/register', authLimiter, validate(supabaseRegisterSchema), register);
router.post('/login', authLimiter, validate(supabaseLoginSchema), login);
router.post(
  '/forgot-password',
  forgotPasswordLimiter,
  validate(forgotPasswordSchema),
  forgotPassword
);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), resetPassword);
router.post('/session', validate(syncSessionSchema), syncSession);
router.get('/session-status', sessionStatus);
router.post('/refresh', refreshSession);
router.post('/logout', logout);

// Protected current user profile + role
router.get('/me', requireAuth, me);

// Unified WhatsApp OTP & Email OTP Authentication Routes (/api/auth/whatsapp/* & /api/auth/otp/*)
router.post('/whatsapp/send-otp', authLimiter, validate(sendOtpSchema), sendOtp);
router.post('/whatsapp/verify-otp', authLimiter, validate(verifyOtpSchema), verifyOtp);
router.post('/whatsapp/register', authLimiter, validate(whatsappRegisterSchema), registerWithOtp);
router.post(
  '/whatsapp/forgot-password/send-otp',
  forgotPasswordLimiter,
  validate(forgotPasswordSendOtpSchema),
  forgotPasswordSendOtp
);
router.post(
  '/whatsapp/forgot-password/verify-otp',
  authLimiter,
  validate(forgotPasswordVerifyOtpSchema),
  forgotPasswordVerifyOtp
);
router.post(
  '/whatsapp/reset-password',
  authLimiter,
  validate(otpResetPasswordSchema),
  resetPasswordWithOtp
);

// Channel-agnostic aliases for Email OTP & WhatsApp OTP
router.post('/otp/send', authLimiter, validate(sendOtpSchema), sendOtp);
router.post('/otp/verify', authLimiter, validate(verifyOtpSchema), verifyOtp);
router.post('/otp/register', authLimiter, validate(whatsappRegisterSchema), registerWithOtp);
router.post(
  '/otp/forgot-password/send',
  forgotPasswordLimiter,
  validate(forgotPasswordSendOtpSchema),
  forgotPasswordSendOtp
);
router.post(
  '/otp/forgot-password/verify',
  authLimiter,
  validate(forgotPasswordVerifyOtpSchema),
  forgotPasswordVerifyOtp
);
router.post('/otp/reset-password', authLimiter, validate(otpResetPasswordSchema), resetPasswordWithOtp);

// Authenticated customer mobile linking via WhatsApp OTP
router.post('/link-phone/send-otp', requireAuth, authLimiter, sendLinkPhoneOtp);
router.post('/link-phone/verify-otp', requireAuth, authLimiter, verifyLinkPhoneOtp);

export default router;
