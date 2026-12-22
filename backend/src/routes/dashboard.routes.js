import { Router } from 'express';
import { getDashboardStats, getSalesAnalytics } from '../controllers/dashboard.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Protect dashboard stats for authenticated admins
router.use(requireAuth, requireAdmin);

router.get('/stats', getDashboardStats);
router.get('/sales-analytics', getSalesAnalytics);

export default router;
