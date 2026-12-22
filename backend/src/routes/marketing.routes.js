import { Router } from 'express';
import {
  deleteAdminMarketingCampaign,
  getAdminMarketingAnalyticsReport,
  getAdminMarketingCampaignById,
  getAdminMarketingCampaigns,
  getAdminMarketingCustomers,
  getAdminMarketingOverview,
  getAdminMarketingSettings,
  getUnsubscribeInfo,
  patchAdminCustomerConsent,
  postBulkAdminCustomerConsent,
  postAdminMarketingCampaign,
  postPreviewCampaignAudience,
  postPreviewCampaignMessage,
  postRetryFailedCampaign,
  postTestCampaignMessage,
  putAdminMarketingSettings,
  putAdminNotificationTemplate,
  submitUnsubscribe,
  trackEmailClick,
} from '../controllers/marketing.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

// Public email link click tracking & one-click unsubscribe
router.get('/track/click/:recipientId', trackEmailClick);
router.get('/unsubscribe', getUnsubscribeInfo);
router.post('/unsubscribe', submitUnsubscribe);

// Admin Customer Notification & Marketing Automation Suite
export const adminMarketingRouter = Router();
adminMarketingRouter.use(requireAuth, requireAdmin);

adminMarketingRouter.get('/overview', getAdminMarketingOverview);
adminMarketingRouter.get('/settings', getAdminMarketingSettings);
adminMarketingRouter.put('/settings', putAdminMarketingSettings);
adminMarketingRouter.put('/templates/:eventKey', putAdminNotificationTemplate);

adminMarketingRouter.get('/customers', getAdminMarketingCustomers);
adminMarketingRouter.post('/customers/bulk-consent', postBulkAdminCustomerConsent);
adminMarketingRouter.patch('/customers/:customerId/consent', patchAdminCustomerConsent);

adminMarketingRouter.post('/campaigns/preview-audience', postPreviewCampaignAudience);
adminMarketingRouter.post('/campaigns/preview-message', postPreviewCampaignMessage);
adminMarketingRouter.post('/campaigns/test', postTestCampaignMessage);
adminMarketingRouter.post('/campaigns', postAdminMarketingCampaign);
adminMarketingRouter.get('/campaigns', getAdminMarketingCampaigns);
adminMarketingRouter.get('/campaigns/:id', getAdminMarketingCampaignById);
adminMarketingRouter.post('/campaigns/:id/retry-failed', postRetryFailedCampaign);
adminMarketingRouter.delete('/campaigns/:id', deleteAdminMarketingCampaign);

adminMarketingRouter.get('/analytics', getAdminMarketingAnalyticsReport);

export default router;
