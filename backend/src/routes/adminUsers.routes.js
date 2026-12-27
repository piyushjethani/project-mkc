import { Router } from 'express';
import {
  listAdminUsers,
  listUserSessionsAdmin,
  revokeSingleSessionAdmin,
  revokeUserSessionsAdmin,
  updateAdminUserRole,
  updateAdminUserStatus,
} from '../controllers/supabaseAuth.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { updateUserRoleSchema } from '../validators/supabaseAuth.validator.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/', listAdminUsers);
router.patch('/:id/role', validate(updateUserRoleSchema), updateAdminUserRole);
router.patch('/:id/status', updateAdminUserStatus);
router.get('/:id/sessions', listUserSessionsAdmin);
router.post('/:id/revoke-sessions', revokeUserSessionsAdmin);
router.delete('/sessions/:sessionId', revokeSingleSessionAdmin);

export default router;
