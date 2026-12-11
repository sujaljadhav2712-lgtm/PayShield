import { Router } from 'express';
import {
  getCustomerWallet,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  topupCustomerWallet
} from '../controllers/customerController.js';
import { authenticateJwt, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { walletTopupSchema } from '../validators/schemas.js';

const router = Router();

router.get('/wallet', authenticateJwt, requireRole('customer'), getCustomerWallet);
router.post(
  '/wallet/topup',
  authenticateJwt,
  requireRole('customer'),
  validate(walletTopupSchema),
  topupCustomerWallet
);
router.get('/notifications', authenticateJwt, listMyNotifications);
router.patch('/notifications/read-all', authenticateJwt, markAllNotificationsRead);
router.patch('/notifications/:id/read', authenticateJwt, markNotificationRead);

export default router;
