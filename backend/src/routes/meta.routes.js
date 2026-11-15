import { Router } from 'express';
import {
  getColors,
  createColor,
  updateColor,
  deleteColor,
  getSizes,
  createSize,
  updateSize,
  deleteSize,
} from '../controllers/meta.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createColorSchema,
  updateColorSchema,
  createSizeSchema,
  updateSizeSchema,
} from '../validators/catalog.validator.js';

// Public routes
export const colorRouter = Router();
colorRouter.get('/', getColors);

export const sizeRouter = Router();
sizeRouter.get('/', getSizes);

// Admin Color routes: /api/admin/colors
export const adminColorRouter = Router();
adminColorRouter.post('/', requireAuth, validate(createColorSchema), createColor);
adminColorRouter.put('/:id', requireAuth, validate(updateColorSchema), updateColor);
adminColorRouter.delete('/:id', requireAuth, requireRole('SUPER_ADMIN'), deleteColor);

// Admin Size routes: /api/admin/sizes
export const adminSizeRouter = Router();
adminSizeRouter.post('/', requireAuth, validate(createSizeSchema), createSize);
adminSizeRouter.put('/:id', requireAuth, validate(updateSizeSchema), updateSize);
adminSizeRouter.delete('/:id', requireAuth, requireRole('SUPER_ADMIN'), deleteSize);
