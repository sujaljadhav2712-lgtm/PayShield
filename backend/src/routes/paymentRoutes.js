import { Router } from 'express';
import {
  cancelOrder,
  createOrder,
  executePayment,
  getTransactionDetail,
  listPaymentOrders,
  listTransactions
} from '../controllers/paymentController.js';
import { authenticateJwtOrApiKey, requireApiScope } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  cancelPaymentSchema,
  createPaymentOrderSchema,
  processPaymentSchema
} from '../validators/schemas.js';

const router = Router();

router.post(
  '/orders',
  authenticateJwtOrApiKey,
  requireApiScope('payments:write'),
  validate(createPaymentOrderSchema),
  createOrder
);
router.get(
  '/orders',
  authenticateJwtOrApiKey,
  requireApiScope('payments:read'),
  listPaymentOrders
);
router.post(
  '/orders/:orderId/process',
  authenticateJwtOrApiKey,
  requireApiScope('payments:write'),
  validate(processPaymentSchema),
  executePayment
);
router.post(
  '/orders/:orderId/cancel',
  authenticateJwtOrApiKey,
  requireApiScope('payments:write'),
  validate(cancelPaymentSchema),
  cancelOrder
);

router.get(
  '/transactions',
  authenticateJwtOrApiKey,
  requireApiScope('payments:read'),
  listTransactions
);
router.get(
  '/transactions/:id',
  authenticateJwtOrApiKey,
  requireApiScope('payments:read'),
  getTransactionDetail
);

export default router;
