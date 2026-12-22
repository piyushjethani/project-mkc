import { Router } from 'express';
import {
  deleteAdminHomepageSectionItem,
  deleteAdminWeddingCard,
  getAdminHomepageSections,
  getHomepageSections,
  postAdminHomepageSectionItem,
  postAdminWeddingCard,
  putAdminHomepageSectionOrder,
  putAdminHomepageSectionSetting,
  putAdminWeddingCard,
  putAdminWeddingCardsOrder,
} from '../controllers/homepage.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

// Public Homepage Sections endpoint (returns only enabled sections + published products)
router.get('/', getHomepageSections);

// Admin Protected Homepage Management Endpoints
export const adminHomepageRouter = Router();
adminHomepageRouter.use(requireAuth, requireAdmin);

adminHomepageRouter.get('/', getAdminHomepageSections);
adminHomepageRouter.put('/:sectionKey/settings', putAdminHomepageSectionSetting);
adminHomepageRouter.post('/:sectionKey/items', postAdminHomepageSectionItem);
adminHomepageRouter.delete('/items/:itemId', deleteAdminHomepageSectionItem);
adminHomepageRouter.put('/:sectionKey/reorder', putAdminHomepageSectionOrder);

// Wedding Edit Editorial Cards
adminHomepageRouter.post('/wedding-cards', postAdminWeddingCard);
adminHomepageRouter.put('/wedding-cards/reorder', putAdminWeddingCardsOrder);
adminHomepageRouter.put('/wedding-cards/:id', putAdminWeddingCard);
adminHomepageRouter.delete('/wedding-cards/:id', deleteAdminWeddingCard);

export default router;
