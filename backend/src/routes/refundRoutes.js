import { Router } from 'express';
import { issueRefund, listRefunds } from '../controllers/refundController.js';
import { authenticateJwtOrApiKey, requireApiScope } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createRefundSchema } from '../validators/schemas.js';

const router = Router();

router.get(
  '/',
  authenticateJwtOrApiKey,
  requireApiScope('payments:read'),
  listRefunds
);
router.post(
  '/:orderId',
  authenticateJwtOrApiKey,
  requireApiScope('refunds:write'),
  validate(createRefundSchema),
  issueRefund
);

export default router;
