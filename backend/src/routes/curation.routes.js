import { Router } from 'express';
import {
  getFestivals,
  getFestivalBySlug,
  getOccasions,
  getOccasionBySlug,
  getAdminFestivals,
  createAdminFestival,
  updateAdminFestival,
  updateAdminFestivalProducts,
  deleteAdminFestival,
  getAdminOccasions,
  createAdminOccasion,
  updateAdminOccasion,
  deleteAdminOccasion,
} from '../controllers/curation.controller.js';
import { requireAuth } from '../middleware/auth.js';

// Public Festival Router
export const festivalRouter = Router();
festivalRouter.get('/:slug', getFestivalBySlug);
festivalRouter.get('/', getFestivals);

// Public Occasion Router
export const occasionRouter = Router();
occasionRouter.get('/:slug', getOccasionBySlug);
occasionRouter.get('/', getOccasions);

// Admin Festival Router
export const adminFestivalRouter = Router();
adminFestivalRouter.use(requireAuth);
adminFestivalRouter.get('/', getAdminFestivals);
adminFestivalRouter.post('/', createAdminFestival);
adminFestivalRouter.put('/:id/products', updateAdminFestivalProducts);
adminFestivalRouter.put('/:id', updateAdminFestival);
adminFestivalRouter.delete('/:id', deleteAdminFestival);

// Admin Occasion Router
export const adminOccasionRouter = Router();
adminOccasionRouter.use(requireAuth);
adminOccasionRouter.get('/', getAdminOccasions);
adminOccasionRouter.post('/', createAdminOccasion);
adminOccasionRouter.put('/:id', updateAdminOccasion);
adminOccasionRouter.delete('/:id', deleteAdminOccasion);
