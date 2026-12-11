import { Router } from 'express';
import {
  listAllMerchants,
  listAuditLogs,
  listPlatformLedger,
  listUsers,
  updateMerchantAdmin,
  updateUserStatus
} from '../controllers/adminController.js';
import { authenticateJwt, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { adminUpdateMerchantSchema, adminUpdateUserSchema } from '../validators/schemas.js';

const router = Router();

router.use(authenticateJwt, requireRole('admin'));

router.get('/users', listUsers);
router.patch('/users/:id/status', validate(adminUpdateUserSchema), updateUserStatus);
router.get('/merchants', listAllMerchants);
router.patch('/merchants/:id', validate(adminUpdateMerchantSchema), updateMerchantAdmin);
router.get('/audit-logs', listAuditLogs);
router.get('/ledger', listPlatformLedger);

export default router;
