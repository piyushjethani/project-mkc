import { Router } from 'express';
import multer from 'multer';
import {
  createReview,
  deleteAdminReview,
  getAdminReviews,
  getMyReviews,
  updateAdminReview,
  uploadCustomerReviewImage,
} from '../controllers/review.controller.js';
import { requireAdmin, requireAuth, requireCustomerAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const reviewUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    if (!allowed.has(String(file?.mimetype || '').toLowerCase())) {
      return cb(new AppError('Only JPG, PNG, and WebP images are allowed.', 400));
    }
    cb(null, true);
  },
});

const handleReviewImageUpload = (req, res, next) => {
  reviewUpload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof AppError) return next(err);
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Review image must be 5 MB or smaller.'
        : err.message || 'Invalid review image upload.';
    return next(new AppError(msg, 400));
  });
};

const router = Router();

// Private Customer Review Endpoints (authenticated customers only; never public)
router.use(requireCustomerAuth);
router.post('/upload-image', handleReviewImageUpload, uploadCustomerReviewImage);
router.post('/', createReview);
router.get('/my', getMyReviews);

// Admin Protected Reviews Routes
export const adminReviewRouter = Router();
adminReviewRouter.use(requireAuth, requireAdmin);

adminReviewRouter.get('/', getAdminReviews);
adminReviewRouter.patch('/:id', updateAdminReview);
adminReviewRouter.delete('/:id', deleteAdminReview);

export default router;
