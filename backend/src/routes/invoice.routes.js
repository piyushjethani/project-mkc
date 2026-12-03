import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth, requireCustomerAuth, requireRole } from '../middleware/auth.js';
import {
  downloadAdminInvoicePdf,
  downloadCustomerInvoicePdf,
  generateAdminInvoiceForOrder,
  getAdminInvoiceDetail,
  getAdminStoreSettings,
  getCustomerInvoiceByOrder,
  listAdminInvoices,
  resendAdminInvoiceEmail,
  resendCustomerInvoiceEmail,
  storeAssetUpload,
  updateAdminStoreSettings,
  uploadAdminStoreAsset,
} from '../controllers/invoice.controller.js';

const resendRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // Max 3 resends per hour per invoice
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `invoice_resend:${req.params.id}:${req.customer?.id || req.ip}`,
  message: {
    success: false,
    message: 'Too many invoice resend requests for this invoice. Please try again in an hour.',
  },
});

const router = Router();
router.use(requireCustomerAuth);
router.get('/order/:orderId', getCustomerInvoiceByOrder);
router.get('/:id/download', downloadCustomerInvoicePdf);
router.post('/:id/resend', resendRateLimiter, resendCustomerInvoiceEmail);

export const adminInvoiceRouter = Router();
adminInvoiceRouter.use(requireAuth, requireRole('SUPER_ADMIN', 'STAFF'));
adminInvoiceRouter.get('/', listAdminInvoices);
adminInvoiceRouter.get('/:id', getAdminInvoiceDetail);
adminInvoiceRouter.get('/:id/download', downloadAdminInvoicePdf);
adminInvoiceRouter.post('/:id/resend', resendAdminInvoiceEmail);
adminInvoiceRouter.post('/order/:orderId/generate', generateAdminInvoiceForOrder);

export const adminStoreSettingsRouter = Router();
adminStoreSettingsRouter.use(requireAuth, requireRole('SUPER_ADMIN', 'STAFF'));
adminStoreSettingsRouter.get('/', getAdminStoreSettings);
adminStoreSettingsRouter.put('/', updateAdminStoreSettings);
adminStoreSettingsRouter.post(
  '/upload-asset',
  storeAssetUpload.single('file'),
  uploadAdminStoreAsset
);

export default router;
