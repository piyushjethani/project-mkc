import { Router } from 'express';
import { requireCustomerAuth } from '../middleware/auth.js';
import {
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  getCustomerOrders,
  getCustomerOrderDetail,
  cancelCustomerOrder,
  getCustomerWishlist,
  addWishlistProduct,
  syncCustomerWishlist,
  removeWishlistProduct,
  getRefundAccount,
  upsertRefundAccount,
  deleteRefundAccount,
  lookupIfscBank,
  updateAccountSettings,
  deleteCustomerAccount,
} from '../controllers/account.controller.js';

const router = Router();

// Public IFSC bank prefix helper
router.get('/ifsc/:ifsc', lookupIfscBank);

// Everything below requires an authenticated customer session
router.use(requireCustomerAuth);

// Saved Addresses
router.get('/addresses', getAddresses);
router.post('/addresses', createAddress);
router.patch('/addresses/:id', updateAddress);
router.delete('/addresses/:id', deleteAddress);

// Customer Orders & Cancellation
router.get('/orders', getCustomerOrders);
router.get('/orders/:orderNumber', getCustomerOrderDetail);
router.post('/orders/:orderNumber/cancel', cancelCustomerOrder);

// Customer Wishlist
router.get('/wishlist', getCustomerWishlist);
router.post('/wishlist', addWishlistProduct);
router.post('/wishlist/sync', syncCustomerWishlist);
router.delete('/wishlist/:productId', removeWishlistProduct);

// // COD Refund Account (encrypted at rest)
// router.get('/refund-account', getRefundAccount);
// router.put('/refund-account', upsertRefundAccount);
// router.delete('/refund-account', deleteRefundAccount);

// Preferences & Account Deletion
router.patch('/settings', updateAccountSettings);
router.delete('/account', deleteCustomerAccount);

export default router;
