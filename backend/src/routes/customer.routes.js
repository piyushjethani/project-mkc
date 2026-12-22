import { Router } from 'express';
import {
  getAdminCustomers,
  getAdminCustomerById,
} from '../controllers/customer.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/', getAdminCustomers);
router.get('/:id', getAdminCustomerById);

export default router;
