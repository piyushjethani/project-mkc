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
import bannerRoutes from './banner.routes.js';
import { festivalRouter, occasionRouter } from './curation.routes.js';
import videoRoutes from './video.routes.js';
import productRoutes, {
  adminProductRouter,
  adminInventoryRouter,
} from './product.routes.js';
import deliveryRoutes from './delivery.routes.js';
import orderRoutes from './order.routes.js';
import couponRoutes from './coupon.routes.js';
import cartRoutes from './cart.routes.js';
import adminDashboardRouter from './dashboard.routes.js';
import adminMediaRouter from './media.routes.js';

const router = Router();

// Public Routes
router.use('/auth', authRoutes);
router.use('/settings', settingsRoutes);
router.use('/categories', categoryRoutes);
router.use('/subcategories', subcategoryRouter);
router.use('/colors', colorRouter);
router.use('/sizes', sizeRouter);
router.use('/banners', bannerRoutes);
router.use('/festivals', festivalRouter);
router.use('/occasions', occasionRouter);
router.use('/videos', videoRoutes);
router.use('/products', productRoutes);
router.use('/delivery', deliveryRoutes);
router.use('/orders', orderRoutes);
router.use('/coupons', couponRoutes);
router.use('/cart', cartRoutes);

// Admin Protected Routes
router.use('/admin/dashboard', adminDashboardRouter);
router.use('/admin/settings', adminSettingsRouter);
router.use('/admin/categories', adminCategoryRouter);
router.use('/admin/subcategories', adminSubcategoryRouter);
router.use('/admin/colors', adminColorRouter);
router.use('/admin/sizes', adminSizeRouter);
router.use('/admin/products', adminProductRouter);
router.use('/admin/inventory', adminInventoryRouter);
router.use('/admin/media', adminMediaRouter);

export default router;
