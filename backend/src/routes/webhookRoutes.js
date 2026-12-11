import { Router } from 'express';
import {
  addEndpoint,
  deleteEndpoint,
  listEndpoints,
  listWebhookEvents,
  retryWebhookEvent,
  rotateEndpointSecret,
  sendTestWebhook,
  updateEndpoint
} from '../controllers/webhookController.js';
import { authenticateJwt, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createWebhookEndpointSchema,
  updateWebhookEndpointSchema
} from '../validators/schemas.js';

const router = Router();

router.get('/endpoints', authenticateJwt, requireRole('merchant', 'admin'), listEndpoints);
router.post(
  '/endpoints',
  authenticateJwt,
  requireRole('merchant'),
  validate(createWebhookEndpointSchema),
  addEndpoint
);
router.patch(
  '/endpoints/:id',
  authenticateJwt,
  requireRole('merchant'),
  validate(updateWebhookEndpointSchema),
  updateEndpoint
);
router.delete('/endpoints/:id', authenticateJwt, requireRole('merchant'), deleteEndpoint);
router.post(
  '/endpoints/:id/rotate-secret',
  authenticateJwt,
  requireRole('merchant'),
  rotateEndpointSecret
);
router.post('/endpoints/:id/test', authenticateJwt, requireRole('merchant'), sendTestWebhook);

router.get('/events', authenticateJwt, requireRole('merchant', 'admin'), listWebhookEvents);
router.post(
  '/events/:eventId/retry',
  authenticateJwt,
  requireRole('merchant', 'admin'),
  retryWebhookEvent
);

export default router;
