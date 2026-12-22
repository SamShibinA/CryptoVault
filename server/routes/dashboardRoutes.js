import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getDashboardSummary,
  getMyFiles,
  getSharedFiles,
  getActivityLogs,
  getNotifications,
} from '../controllers/dashboardController.js';

const router = Router();

router.use(protect);

router.get('/summary', getDashboardSummary);
router.get('/files', getMyFiles);
router.get('/shared-files', getSharedFiles);
router.get('/activity', getActivityLogs);
router.get('/notifications', getNotifications);

export default router;

