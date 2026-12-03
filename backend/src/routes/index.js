import { Router } from 'express';
import authRoutes from './auth.routes.js';
import settingsRoutes, { adminSettingsRouter } from './settings.routes.js';
import categoryRoutes, {
  subcategoryRouter,
  adminCategoryRouter,
  adminSubcategoryRouter,
} from './category.routes.js';
import {
  colorRouter,
  sizeRouter,
  adminColorRouter,
  adminSizeRouter,
} from './meta.routes.js';
import bannerRoutes, { adminBannerRouter } from './banner.routes.js';
import celebrityLookRoutes, { adminCelebrityLookRouter } from './celebrity-look.routes.js';
import {
  festivalRouter,
  occasionRouter,
  adminFestivalRouter,
  adminOccasionRouter,
} from './curation.routes.js';
import videoRoutes, { adminVideoRouter } from './video.routes.js';
import upcomingVideoRoutes, { adminUpcomingVideoRouter } from './upcoming-video.routes.js';
import productRoutes, {
  adminProductRouter,
  adminInventoryRouter,
} from './product.routes.js';
import deliveryRoutes from './delivery.routes.js';
import orderRoutes, { adminOrderRouter } from './order.routes.js';
import couponRoutes, { adminCouponRouter } from './coupon.routes.js';
import cartRoutes from './cart.routes.js';
import adminDashboardRouter from './dashboard.routes.js';
import adminMediaRouter from './media.routes.js';
import customerRoutes from './customer.routes.js';
import customerAuthRoutes from './customer-auth.routes.js';
import accountRoutes from './account.routes.js';
import enquiryRoutes, { adminEnquiryRouter } from './enquiry.routes.js';
import reviewRoutes, { adminReviewRouter } from './review.routes.js';
import paymentRoutes from './payment.routes.js';
import webhookRoutes from './webhook.routes.js';
import invoiceRoutes, {
  adminInvoiceRouter,
  adminStoreSettingsRouter,
} from './invoice.routes.js';

const router = Router();

// Public Routes
router.use('/auth', authRoutes);
router.use('/customer-auth', customerAuthRoutes);
router.use('/customer-account', accountRoutes);
router.use('/admin/auth', authRoutes);
router.use('/settings', settingsRoutes);
router.use('/categories', categoryRoutes);
router.use('/subcategories', subcategoryRouter);
router.use('/colors', colorRouter);
router.use('/sizes', sizeRouter);
router.use('/banners', bannerRoutes);
router.use('/celebrity-looks', celebrityLookRoutes);
router.use('/festivals', festivalRouter);
router.use('/occasions', occasionRouter);
router.use('/videos', videoRoutes);
router.use('/upcoming-videos', upcomingVideoRoutes);
router.use('/products', productRoutes);
router.use('/delivery', deliveryRoutes);
router.use('/orders', orderRoutes);
router.use('/coupons', couponRoutes);
router.use('/cart', cartRoutes);
router.use('/enquiries', enquiryRoutes);
router.use('/reviews', reviewRoutes);
router.use('/payment', paymentRoutes);
router.use('/webhooks', webhookRoutes);
router.use('/invoices', invoiceRoutes);

// Admin Protected Routes
router.use('/admin/dashboard', adminDashboardRouter);
router.use('/admin/settings', adminSettingsRouter);
router.use('/admin/store-settings', adminStoreSettingsRouter);
router.use('/admin/invoices', adminInvoiceRouter);
router.use('/admin/categories', adminCategoryRouter);
router.use('/admin/subcategories', adminSubcategoryRouter);
router.use('/admin/colors', adminColorRouter);
router.use('/admin/sizes', adminSizeRouter);
router.use('/admin/products', adminProductRouter);
router.use('/admin/inventory', adminInventoryRouter);
router.use('/admin/media', adminMediaRouter);
router.use('/admin/orders', adminOrderRouter);
router.use('/admin/customers', customerRoutes);
router.use('/admin/enquiries', adminEnquiryRouter);
router.use('/admin/coupons', adminCouponRouter);
router.use('/admin/banners', adminBannerRouter);
router.use('/admin/celebrity-looks', adminCelebrityLookRouter);
router.use('/admin/videos', adminVideoRouter);
router.use('/admin/upcoming-videos', adminUpcomingVideoRouter);
router.use('/admin/festivals', adminFestivalRouter);
router.use('/admin/occasions', adminOccasionRouter);
router.use('/admin/reviews', adminReviewRouter);

export default router;
