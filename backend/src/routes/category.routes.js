import { Router } from 'express';
import {
  getCategories,
  getCategoryBySlug,
  getSubcategories,
  createCategory,
  updateCategory,
  deleteCategory,
  createSubcategory,
  updateSubcategory,
  deleteSubcategory,
} from '../controllers/category.controller.js';
import { requireAuth, requireAdmin, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createCategorySchema,
  updateCategorySchema,
  createSubcategorySchema,
  updateSubcategorySchema,
} from '../validators/catalog.validator.js';

// Public routes: /api/categories
const router = Router();
router.get('/', getCategories);
router.get('/:slug', getCategoryBySlug);

// Public subcategories route: /api/subcategories
export const subcategoryRouter = Router();
subcategoryRouter.get('/', getSubcategories);

// Admin Category routes: /api/admin/categories (mounted behind /api/admin but enforce admin here too)
export const adminCategoryRouter = Router();
adminCategoryRouter.use(requireAuth, requireAdmin);
adminCategoryRouter.post('/', validate(createCategorySchema), createCategory);
adminCategoryRouter.put('/:id', validate(updateCategorySchema), updateCategory);
adminCategoryRouter.delete('/:id', requireRole('SUPER_ADMIN'), deleteCategory);

// Admin Subcategory routes: /api/admin/subcategories
export const adminSubcategoryRouter = Router();
adminSubcategoryRouter.use(requireAuth, requireAdmin);
adminSubcategoryRouter.post('/', validate(createSubcategorySchema), createSubcategory);
adminSubcategoryRouter.put('/:id', validate(updateSubcategorySchema), updateSubcategory);
adminSubcategoryRouter.delete('/:id', requireRole('SUPER_ADMIN'), deleteSubcategory);

export default router;
