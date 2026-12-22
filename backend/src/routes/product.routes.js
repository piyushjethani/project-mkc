import { Router } from 'express';
import {
  getProducts,
  getProductFacets,
  getSearchSuggestions,
  getProductBySlug,
  getAdminProducts,
  getAdminProductById,
  createAdminProduct,
  updateAdminProduct,
  deleteAdminProduct,
  getAdminInventory,
  updateVariantStock,
} from '../controllers/product.controller.js';
import { requireAuth, requireAdmin, requireRole } from '../middleware/auth.js';

const router = Router();

// Public Routes
router.get('/facets', getProductFacets);
router.get('/search-suggestions', getSearchSuggestions);
router.get('/:slug', getProductBySlug);
router.get('/', getProducts);

// Admin Product Routes (/api/admin/products)
export const adminProductRouter = Router();
adminProductRouter.use(requireAuth, requireAdmin);

adminProductRouter.get('/', getAdminProducts);
adminProductRouter.get('/:id', getAdminProductById);
adminProductRouter.post('/', createAdminProduct);
adminProductRouter.put('/:id', updateAdminProduct);
adminProductRouter.delete('/:id', requireRole('SUPER_ADMIN'), deleteAdminProduct);

// Admin Inventory Routes (/api/admin/inventory)
export const adminInventoryRouter = Router();
adminInventoryRouter.use(requireAuth, requireAdmin);

adminInventoryRouter.get('/', getAdminInventory);
adminInventoryRouter.patch('/:variantId', updateVariantStock);

export default router;
