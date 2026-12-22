import { Router } from 'express';
import {
  createEnquiry,
  getAdminEnquiries,
  updateEnquiryStatus,
  deleteEnquiry,
} from '../controllers/enquiry.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { enquiryLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Public Submit Enquiry
router.post('/', enquiryLimiter, createEnquiry);

// Admin Protected Enquiry Routes
export const adminEnquiryRouter = Router();
adminEnquiryRouter.use(requireAuth, requireAdmin);

adminEnquiryRouter.get('/', getAdminEnquiries);
adminEnquiryRouter.patch('/:id', updateEnquiryStatus);
adminEnquiryRouter.delete('/:id', deleteEnquiry);

export default router;
