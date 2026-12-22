import { Router } from 'express';
import {
  createReview,
  getAdminReviews,
  updateAdminReview,
  deleteAdminReview,
} from '../controllers/review.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Public Submit Review
router.post('/', createReview);

// Admin Protected Reviews Routes
export const adminReviewRouter = Router();
adminReviewRouter.use(requireAuth, requireAdmin);

adminReviewRouter.get('/', getAdminReviews);
adminReviewRouter.patch('/:id', updateAdminReview);
adminReviewRouter.delete('/:id', deleteAdminReview);

export default router;
