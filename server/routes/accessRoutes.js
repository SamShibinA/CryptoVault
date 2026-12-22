import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getFilePolicies,
  shareFile,
  updatePolicy,
  revokePolicy,
  getSharedWithMe,
} from '../controllers/accessController.js';

const router = Router();

router.use(protect);

router.get('/shared-with-me', getSharedWithMe);
router.get('/file/:fileId', getFilePolicies);
router.post('/share', shareFile);
router.put('/:policyId', updatePolicy);
router.delete('/:policyId', revokePolicy);

export default router;

