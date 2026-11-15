import { Router } from 'express';
import { getDashboardStats } from '../controllers/dashboard.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Protect dashboard stats for authenticated admins
router.use(requireAuth);

router.get('/stats', getDashboardStats);

export default router;
