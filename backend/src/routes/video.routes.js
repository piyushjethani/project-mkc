import { Router } from 'express';
import {
  getVideos,
  getAdminVideos,
  createAdminVideo,
  updateAdminVideo,
  deleteAdminVideo,
} from '../controllers/video.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Public Videos route
router.get('/', getVideos);

// Admin Protected Video Routes
export const adminVideoRouter = Router();
adminVideoRouter.use(requireAuth);

adminVideoRouter.get('/', getAdminVideos);
adminVideoRouter.post('/', createAdminVideo);
adminVideoRouter.put('/:id', updateAdminVideo);
adminVideoRouter.delete('/:id', deleteAdminVideo);

export default router;
