import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { listAuditLogs } from '../controllers/auditController.js';

const router = Router();

// Strict read-only access: no POST/PUT/PATCH/DELETE routes exposed
router.use(protect);
router.get('/', listAuditLogs);

export default router;

