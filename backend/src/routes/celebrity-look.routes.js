import { Router } from 'express';
import {
  getCelebrityLooks,
  getAdminCelebrityLooks,
  createAdminCelebrityLook,
  updateAdminCelebrityLook,
  deleteAdminCelebrityLook,
} from '../controllers/celebrity-look.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Public route: fetch active looks for "In MC" section
router.get('/', getCelebrityLooks);

// Admin Protected Routes
export const adminCelebrityLookRouter = Router();
adminCelebrityLookRouter.use(requireAuth, requireAdmin);

adminCelebrityLookRouter.get('/', getAdminCelebrityLooks);
adminCelebrityLookRouter.post('/', createAdminCelebrityLook);
adminCelebrityLookRouter.put('/:id', updateAdminCelebrityLook);
adminCelebrityLookRouter.delete('/:id', deleteAdminCelebrityLook);

export default router;
