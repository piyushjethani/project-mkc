import { Router } from 'express';
import {
  handleCourierWebhook,
  handleEmailMarketingWebhook,
  handleRazorpayWebhook,
  handleWhatsappWebhookEvent,
  verifyWhatsappWebhookChallenge,
} from '../controllers/webhook.controller.js';

const router = Router();

// NimbusPost & Courier delivery status webhooks
router.post('/nimbuspost', handleCourierWebhook);
router.post('/courier', handleCourierWebhook);

// Razorpay payment verification webhook
router.post('/razorpay', handleRazorpayWebhook);

// Meta WhatsApp Business Cloud API webhook (verification + delivery status / opt-out)
router.get('/whatsapp', verifyWhatsappWebhookChallenge);
router.post('/whatsapp', handleWhatsappWebhookEvent);

// Email provider webhook (Resend / SMTP relay delivery, open, click, bounce)
router.post('/email', handleEmailMarketingWebhook);

export default router;
