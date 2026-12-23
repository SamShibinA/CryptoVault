import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getSettingsOverview,
  updateProfile,
  changePassword,
  listSessions,
  revokeSession,
  revokeOtherSessions,
  updateNotificationPreferences,
  updateAppPreferences,
  deleteAccount,
} from '../controllers/settingsController.js';

const router = Router();

router.use(protect);

router.get('/', getSettingsOverview);
router.patch('/profile', updateProfile);
router.put('/password', changePassword);
router.get('/sessions', listSessions);
router.delete('/sessions/:sessionId', revokeSession);
router.post('/sessions/revoke-others', revokeOtherSessions);
router.put('/notifications', updateNotificationPreferences);
router.put('/preferences', updateAppPreferences);
router.delete('/account', deleteAccount);

export default router;

