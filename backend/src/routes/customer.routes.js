import { Router } from 'express';
import {
  getAdminCustomers,
  getAdminCustomerById,
} from '../controllers/customer.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', getAdminCustomers);
router.get('/:id', getAdminCustomerById);

export default router;
