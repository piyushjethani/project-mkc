import { Router } from 'express';
import { getPublicAboutPage } from '../controllers/about.controller.js';

const router = Router();

router.get('/', getPublicAboutPage);

export default router;
