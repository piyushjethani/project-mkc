import { Router } from 'express';
import {
  getAdminShippingSettings,
  updateAdminShippingSettings,
} from '../controllers/shippingSettings.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { updateShippingSettingsSchema } from '../validators/shippingSettings.validator.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/', getAdminShippingSettings);
router.put('/', validate(updateShippingSettingsSchema), updateAdminShippingSettings);

export default router;
