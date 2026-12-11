import { Router } from 'express';
import {
  forgotPassword,
  getMe,
  login,
  logout,
  refresh,
  register,
  resetUserPassword,
  updateProfile
} from '../controllers/authController.js';
import { authenticateJwt } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema
} from '../validators/schemas.js';

export function createAuthRouter(authRateLimiter) {
  const router = Router();

  router.post('/register', authRateLimiter, validate(registerSchema), register);
  router.post('/login', authRateLimiter, validate(loginSchema), login);
  router.post('/refresh', refresh);
  router.post('/logout', logout);
  router.post('/forgot-password', authRateLimiter, validate(forgotPasswordSchema), forgotPassword);
  router.post('/reset-password', authRateLimiter, validate(resetPasswordSchema), resetUserPassword);
  router.get('/me', authenticateJwt, getMe);
  router.patch('/me', authenticateJwt, validate(updateProfileSchema), updateProfile);

  return router;
}
