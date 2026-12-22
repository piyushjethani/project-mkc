import { Router } from 'express';
import {
  getAdminAboutOverview,
  getAdminAboutSeo,
  updateAdminAboutSeo,
  getAdminAboutSections,
  createAdminAboutSection,
  updateAdminAboutSection,
  publishAdminAboutSection,
  duplicateAdminAboutSection,
  deleteAdminAboutSection,
  reorderAdminAboutSections,
  getAdminAboutPillars,
  createAdminAboutPillar,
  updateAdminAboutPillar,
  deleteAdminAboutPillar,
  reorderAdminAboutPillars,
  getAdminAboutMilestones,
  createAdminAboutMilestone,
  updateAdminAboutMilestone,
  deleteAdminAboutMilestone,
  reorderAdminAboutMilestones,
  getAdminAboutValues,
  createAdminAboutValue,
  updateAdminAboutValue,
  deleteAdminAboutValue,
  reorderAdminAboutValues,
  getAdminAboutMedia,
  getAdminMediaLibraryChoices,
  createAdminAboutMedia,
  updateAdminAboutMedia,
  deleteAdminAboutMedia,
  reorderAdminAboutMedia,
} from '../controllers/about.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createSectionSchema,
  updateSectionSchema,
  publishSectionSchema,
  reorderIdsSchema,
  pillarSchema,
  milestoneSchema,
  brandValueSchema,
  aboutMediaSchema,
  updateAboutMediaSchema,
  aboutSeoSchema,
} from '../validators/about.validator.js';

const router = Router();

router.use(requireAuth, requireAdmin);

// Overview & SEO
router.get('/overview', getAdminAboutOverview);
router.get('/seo', getAdminAboutSeo);
router.put('/seo', validate(aboutSeoSchema), updateAdminAboutSeo);

// Sections (reorder before :id)
router.get('/sections', getAdminAboutSections);
router.patch('/sections/reorder', validate(reorderIdsSchema), reorderAdminAboutSections);
router.post('/sections', validate(createSectionSchema), createAdminAboutSection);
router.put('/sections/:id', validate(updateSectionSchema), updateAdminAboutSection);
router.patch('/sections/:id/publish', validate(publishSectionSchema), publishAdminAboutSection);
router.post('/sections/:id/duplicate', duplicateAdminAboutSection);
router.delete('/sections/:id', deleteAdminAboutSection);

// Pillars
router.get('/pillars', getAdminAboutPillars);
router.patch('/pillars/reorder', validate(reorderIdsSchema), reorderAdminAboutPillars);
router.post('/pillars', validate(pillarSchema), createAdminAboutPillar);
router.put('/pillars/:id', validate({ body: pillarSchema.body.partial() }), updateAdminAboutPillar);
router.delete('/pillars/:id', deleteAdminAboutPillar);

// Journey Milestones
router.get('/milestones', getAdminAboutMilestones);
router.patch('/milestones/reorder', validate(reorderIdsSchema), reorderAdminAboutMilestones);
router.post('/milestones', validate(milestoneSchema), createAdminAboutMilestone);
router.put('/milestones/:id', validate({ body: milestoneSchema.body.partial() }), updateAdminAboutMilestone);
router.delete('/milestones/:id', deleteAdminAboutMilestone);

// Brand Values
router.get('/values', getAdminAboutValues);
router.patch('/values/reorder', validate(reorderIdsSchema), reorderAdminAboutValues);
router.post('/values', validate(brandValueSchema), createAdminAboutValue);
router.put('/values/:id', validate({ body: brandValueSchema.body.partial() }), updateAdminAboutValue);
router.delete('/values/:id', deleteAdminAboutValue);

// Media Manager & Library
router.get('/media', getAdminAboutMedia);
router.get('/media/library', getAdminMediaLibraryChoices);
router.patch('/media/reorder', validate(reorderIdsSchema), reorderAdminAboutMedia);
router.post('/media', validate(aboutMediaSchema), createAdminAboutMedia);
router.put('/media/:id', validate(updateAboutMediaSchema), updateAdminAboutMedia);
router.delete('/media/:id', deleteAdminAboutMedia);

export default router;
