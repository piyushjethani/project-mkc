import { Router } from 'express';
import {
  getCloudinaryStatus,
  getUploadSignature,
  getMediaList,
  saveMediaRecord,
  getMediaUsage,
  replaceMediaAsset,
  deleteMediaRecord,
  uploadMediaDirect,
  upload,
} from '../controllers/media.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

const handleSingleUpload = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof AppError) return next(err);
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 100 MB server limit.'
        : err.message || 'Invalid file upload request.';
    return next(new AppError(msg, 400));
  });
};

// Protect all media endpoints strictly for authenticated admins
router.use(requireAuth, requireAdmin);

router.get('/status', getCloudinaryStatus);
router.post('/signature', getUploadSignature);
router.post('/upload', handleSingleUpload, uploadMediaDirect);
router.get('/', getMediaList);
router.post('/', saveMediaRecord);
router.get('/:id/usage', getMediaUsage);
router.put('/:id/replace', handleSingleUpload, replaceMediaAsset);
router.delete('/:id', deleteMediaRecord);

export default router;
