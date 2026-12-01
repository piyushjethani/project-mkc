import { Router } from 'express';
import { handleCourierWebhook } from '../controllers/webhook.controller.js';

const router = Router();

// Courier delivery status updates (Shiprocket / Delhivery / BlueDart)
router.post('/courier', handleCourierWebhook);

export default router;
