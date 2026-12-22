import { Router } from 'express';
import multer from 'multer';
import { protect } from '../middleware/authMiddleware.js';
import { uploadSingleFile, MAX_FILE_SIZE_BYTES } from '../middleware/uploadMiddleware.js';
import {
  uploadEncryptedFile,
  listMyFiles,
  getFileDetails,
  viewFile,
  downloadFile,
  editFile,
  replaceFile,
  deleteFile,
  bulkDeleteFiles,
} from '../controllers/fileController.js';

const router = Router();

router.use(protect);

const handleMulterUpload = (req, res, next) => {
  uploadSingleFile(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          status: 'error',
          message: `File exceeds the maximum allowed size of ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.`,
        });
      }
      return res.status(err.status || 400).json({
        status: 'error',
        message: err.message || 'File upload failed.',
      });
    }
    return next();
  });
};

router.get('/', listMyFiles);
router.post('/bulk-delete', bulkDeleteFiles);
router.get('/:id', getFileDetails);
router.get('/:id/view', viewFile);
router.get('/:id/download', downloadFile);
router.put('/:id/edit', editFile);
router.put('/:id/replace', handleMulterUpload, replaceFile);
router.delete('/:id', deleteFile);
router.post('/upload', handleMulterUpload, uploadEncryptedFile);

export default router;
