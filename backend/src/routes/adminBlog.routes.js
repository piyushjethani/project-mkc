import { Router } from 'express';
import {
  getAdminBlogs,
  getAdminBlogById,
  createAdminBlog,
  updateAdminBlog,
  updateAdminBlogStatus,
  deleteAdminBlog,
  getAdminBlogCategories,
  createAdminBlogCategory,
  deleteAdminBlogCategory,
} from '../controllers/blog.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  blogCategorySchema,
  createBlogSchema,
  updateBlogSchema,
  updateBlogStatusSchema,
} from '../validators/blog.validator.js';

const router = Router();

router.use(requireAuth, requireAdmin);

// Categories (registered before :id)
router.get('/categories/all', getAdminBlogCategories);
router.post('/categories', validate(blogCategorySchema), createAdminBlogCategory);
router.delete('/categories/:id', deleteAdminBlogCategory);

// Blogs CRUD
router.get('/', getAdminBlogs);
router.get('/:id', getAdminBlogById);
router.post('/', validate(createBlogSchema), createAdminBlog);
router.put('/:id', validate(updateBlogSchema), updateAdminBlog);
router.patch('/:id/status', validate(updateBlogStatusSchema), updateAdminBlogStatus);
router.delete('/:id', deleteAdminBlog);

export default router;
