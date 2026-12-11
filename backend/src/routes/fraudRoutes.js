import { Router } from 'express';
import {
  getFraudAlertDetail,
  listFraudAlerts,
  listFraudRules,
  reviewAlert,
  updateFraudRule
} from '../controllers/fraudController.js';
import { authenticateJwt, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { reviewFraudAlertSchema, updateFraudRuleSchema } from '../validators/schemas.js';

const router = Router();

router.get('/alerts', authenticateJwt, requireRole('merchant', 'admin'), listFraudAlerts);
router.get('/alerts/:alertId', authenticateJwt, requireRole('merchant', 'admin'), getFraudAlertDetail);
router.patch(
  '/alerts/:alertId/review',
  authenticateJwt,
  requireRole('admin'),
  validate(reviewFraudAlertSchema),
  reviewAlert
);

router.get('/rules', authenticateJwt, requireRole('merchant', 'admin'), listFraudRules);
router.patch(
  '/rules/:code',
  authenticateJwt,
  requireRole('admin'),
  validate(updateFraudRuleSchema),
  updateFraudRule
);

export default router;
