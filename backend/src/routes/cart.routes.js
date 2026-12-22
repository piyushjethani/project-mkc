import { Router } from 'express';
import {
  getCustomerCart,
  addCustomerCartItem,
  updateCustomerCartItem,
  removeCustomerCartItem,
  clearCustomerCart,
  validateCart,
} from '../controllers/cart.controller.js';
import { requireCustomerAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  addCartItemSchema,
  updateCartItemSchema,
  removeCartItemSchema,
} from '../validators/cart.validator.js';

const router = Router();

// Protected authenticated customer cart endpoints
router.get('/', requireCustomerAuth, getCustomerCart);
router.post('/items', requireCustomerAuth, validate(addCartItemSchema), addCustomerCartItem);
router.patch('/items/:variantId', requireCustomerAuth, validate(updateCartItemSchema), updateCustomerCartItem);
router.delete('/items/:variantId', requireCustomerAuth, validate(removeCartItemSchema), removeCustomerCartItem);
router.delete('/', requireCustomerAuth, clearCustomerCart);

// Price & stock verification helper
router.post('/validate', validateCart);

export default router;
