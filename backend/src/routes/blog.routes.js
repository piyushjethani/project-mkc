import { Router } from 'express';
import {
  getPublicBlogs,
  getPublicBlogCategories,
  getPublicBlogBySlug,
} from '../controllers/blog.controller.js';

const router = Router();

router.get('/', getPublicBlogs);
router.get('/categories', getPublicBlogCategories);
router.get('/:slug', getPublicBlogBySlug);

export default router;
