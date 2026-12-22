import { Router } from 'express';
import {
  getBanners,
  getAdminBanners,
  createAdminBanner,
  updateAdminBanner,
  deleteAdminBanner,
} from '../controllers/banner.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Public Banner route
router.get('/', getBanners);

// Admin Protected Banner Routes
export const adminBannerRouter = Router();
adminBannerRouter.use(requireAuth, requireAdmin);

adminBannerRouter.get('/', getAdminBanners);
adminBannerRouter.post('/', createAdminBanner);
adminBannerRouter.put('/:id', updateAdminBanner);
adminBannerRouter.delete('/:id', deleteAdminBanner);

export default router;
