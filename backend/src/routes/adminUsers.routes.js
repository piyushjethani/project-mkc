import { Router } from 'express';
import { listAdminUsers, updateAdminUserRole } from '../controllers/supabaseAuth.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { updateUserRoleSchema } from '../validators/supabaseAuth.validator.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/', listAdminUsers);
router.patch('/:id/role', validate(updateUserRoleSchema), updateAdminUserRole);

export default router;
