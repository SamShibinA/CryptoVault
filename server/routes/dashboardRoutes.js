import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getDashboardSummary,
  getMyFiles,
  getSharedFiles,
  getActivityLogs,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../controllers/dashboardController.js';

const router = Router();

router.use(protect);

router.get('/summary', getDashboardSummary);
router.get('/files', getMyFiles);
router.get('/shared-files', getSharedFiles);
router.get('/activity', getActivityLogs);
router.get('/notifications', getNotifications);
router.patch('/notifications/read-all', markAllNotificationsRead);
router.patch('/notifications/:id/read', markNotificationRead);

export default router;

