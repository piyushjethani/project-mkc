import { Router } from 'express';
import { validateCart } from '../controllers/cart.controller.js';

const router = Router();
router.post('/validate', validateCart);

export default router;
