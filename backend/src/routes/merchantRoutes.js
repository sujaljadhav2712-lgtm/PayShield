import { Router } from 'express';
import {
  createApiKey,
  getMerchantLedger,
  getMerchantProfile,
  listActiveMerchants,
  listApiKeys,
  revokeApiKey,
  submitMerchantOnboarding
} from '../controllers/merchantController.js';
import { authenticateJwt, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createApiKeySchema, merchantOnboardingSchema } from '../validators/schemas.js';

const router = Router();

router.get('/directory', authenticateJwt, listActiveMerchants);
router.get('/me', authenticateJwt, requireRole('merchant'), getMerchantProfile);
router.put(
  '/me/onboarding',
  authenticateJwt,
  requireRole('merchant'),
  validate(merchantOnboardingSchema),
  submitMerchantOnboarding
);
router.get('/me/ledger', authenticateJwt, requireRole('merchant'), getMerchantLedger);

router.get('/me/api-keys', authenticateJwt, requireRole('merchant'), listApiKeys);
router.post(
  '/me/api-keys',
  authenticateJwt,
  requireRole('merchant'),
  validate(createApiKeySchema),
  createApiKey
);
router.delete('/me/api-keys/:id', authenticateJwt, requireRole('merchant'), revokeApiKey);

export default router;
