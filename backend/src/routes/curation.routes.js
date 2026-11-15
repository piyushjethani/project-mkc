import { Router } from 'express';
import {
  getFestivals,
  getFestivalBySlug,
  getOccasions,
  getOccasionBySlug,
} from '../controllers/curation.controller.js';

export const festivalRouter = Router();
festivalRouter.get('/', getFestivals);
festivalRouter.get('/:slug', getFestivalBySlug);

export const occasionRouter = Router();
occasionRouter.get('/', getOccasions);
occasionRouter.get('/:slug', getOccasionBySlug);
