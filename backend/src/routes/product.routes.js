import { Router } from 'express';
import {
  getProducts,
  getProductFacets,
  getSearchSuggestions,
  getProductBySlug,
} from '../controllers/product.controller.js';

const router = Router();

router.get('/facets', getProductFacets);
router.get('/search-suggestions', getSearchSuggestions);
router.get('/:slug', getProductBySlug);
router.get('/', getProducts);

export default router;
