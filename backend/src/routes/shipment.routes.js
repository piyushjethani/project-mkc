import { Router } from 'express';
import {
  cancelAdminShipment,
  checkAdminOrderServiceability,
  createAdminShipment,
  generateAdminManifest,
  getAdminLabel,
  getAdminNdrs,
  getAdminShipmentDetail,
  getAdminShipments,
  getAdminShippingRateLogs,
  requestAdminPickup,
  submitAdminNdrAction,
  testAdminShippingRate,
  trackAdminShipment,
} from '../controllers/shipment.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  cancelShipmentSchema,
  createShipmentSchema,
  ndrActionSchema,
} from '../validators/shipment.validator.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/', getAdminShipments);
router.get('/ndr', getAdminNdrs);
router.get('/rate-logs', getAdminShippingRateLogs);
router.post('/test-rate', testAdminShippingRate);
router.get('/:orderId', getAdminShipmentDetail);
router.post('/:orderId/serviceability', checkAdminOrderServiceability);
router.post('/:orderId/create', validate(createShipmentSchema), createAdminShipment);
router.post('/:orderId/pickup', requestAdminPickup);
router.post('/:orderId/manifest', generateAdminManifest);
router.get('/:orderId/label', getAdminLabel);
router.post('/:orderId/track', trackAdminShipment);
router.post('/:orderId/cancel', validate(cancelShipmentSchema), cancelAdminShipment);
router.post('/:orderId/ndr-action', validate(ndrActionSchema), submitAdminNdrAction);

export default router;
