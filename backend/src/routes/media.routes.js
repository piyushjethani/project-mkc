import { Router } from 'express';
import {
  getUploadSignature,
  getMediaList,
  saveMediaRecord,
  deleteMediaRecord,
} from '../controllers/media.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Protect all media endpoints for authenticated admins
router.use(requireAuth);

router.post('/signature', getUploadSignature);
router.get('/', getMediaList);
router.post('/', saveMediaRecord);
router.delete('/:id', deleteMediaRecord);

export default router;
