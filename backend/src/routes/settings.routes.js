import { Router } from 'express';
import { getSettings, updateSettings } from '../controllers/settings.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { updateSettingsSchema } from '../validators/settings.validator.js';

const router = Router();

// Public: GET /api/settings
router.get('/', getSettings);

// Admin: PUT / PATCH /api/admin/settings
export const adminSettingsRouter = Router();
adminSettingsRouter.put(
  '/',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  validate(updateSettingsSchema),
  updateSettings
);
adminSettingsRouter.patch(
  '/',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  validate(updateSettingsSchema),
  updateSettings
);

export default router;
