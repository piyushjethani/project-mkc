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
import { requireAuth, requireRole } from '../middleware/auth.js';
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

// Admin Category routes: /api/admin/categories
export const adminCategoryRouter = Router();
adminCategoryRouter.post('/', requireAuth, validate(createCategorySchema), createCategory);
adminCategoryRouter.put('/:id', requireAuth, validate(updateCategorySchema), updateCategory);
adminCategoryRouter.delete('/:id', requireAuth, requireRole('SUPER_ADMIN'), deleteCategory);

// Admin Subcategory routes: /api/admin/subcategories
export const adminSubcategoryRouter = Router();
adminSubcategoryRouter.post('/', requireAuth, validate(createSubcategorySchema), createSubcategory);
adminSubcategoryRouter.put('/:id', requireAuth, validate(updateSubcategorySchema), updateSubcategory);
adminSubcategoryRouter.delete('/:id', requireAuth, requireRole('SUPER_ADMIN'), deleteSubcategory);

export default router;
