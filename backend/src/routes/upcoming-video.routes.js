import { Router } from 'express';
import {
  getUpcomingVideos,
  getAdminUpcomingVideos,
  createAdminUpcomingVideo,
  updateAdminUpcomingVideo,
  deleteAdminUpcomingVideo,
} from '../controllers/upcoming-video.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Public route: get active upcoming videos
router.get('/', getUpcomingVideos);

// Admin Protected Routes
export const adminUpcomingVideoRouter = Router();
adminUpcomingVideoRouter.use(requireAuth, requireAdmin);

adminUpcomingVideoRouter.get('/', getAdminUpcomingVideos);
adminUpcomingVideoRouter.post('/', createAdminUpcomingVideo);
adminUpcomingVideoRouter.put('/:id', updateAdminUpcomingVideo);
adminUpcomingVideoRouter.delete('/:id', deleteAdminUpcomingVideo);

export default router;
