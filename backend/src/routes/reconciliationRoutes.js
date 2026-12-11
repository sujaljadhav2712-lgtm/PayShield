import { Router } from 'express';
import {
  getReconciliationReport,
  listReconciliationReports,
  triggerReconciliation
} from '../controllers/reconciliationController.js';
import { authenticateJwt, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { runReconciliationSchema } from '../validators/schemas.js';

const router = Router();

router.post(
  '/run',
  authenticateJwt,
  requireRole('admin'),
  validate(runReconciliationSchema),
  triggerReconciliation
);
router.get('/reports', authenticateJwt, requireRole('admin'), listReconciliationReports);
router.get('/reports/:reportId', authenticateJwt, requireRole('admin'), getReconciliationReport);

export default router;
