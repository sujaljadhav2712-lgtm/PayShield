import { Router } from 'express';
import mongoose from 'mongoose';
import { isRedisReady } from '../config/redis.js';
import { isReplicaSetSupported } from '../config/db.js';
import { createAuthRouter } from './authRoutes.js';
import merchantRoutes from './merchantRoutes.js';
import customerRoutes from './customerRoutes.js';
import paymentRoutes from './paymentRoutes.js';
import refundRoutes from './refundRoutes.js';
import fraudRoutes from './fraudRoutes.js';
import webhookRoutes from './webhookRoutes.js';
import analyticsRoutes from './analyticsRoutes.js';
import reconciliationRoutes from './reconciliationRoutes.js';
import adminRoutes from './adminRoutes.js';

export function buildApiRouter({ authRateLimiter }) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      success: true,
      service: 'PayShield API',
      version: 'v1',
      status: 'healthy',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      replicaSet: isReplicaSetSupported(),
      redis: isRedisReady() ? 'connected' : 'fallback_memory',
      timestamp: new Date().toISOString()
    });
  });

  router.use('/auth', createAuthRouter(authRateLimiter));
  router.use('/merchants', merchantRoutes);
  router.use('/customers', customerRoutes);
  router.use('/payments', paymentRoutes);
  router.use('/refunds', refundRoutes);
  router.use('/fraud', fraudRoutes);
  router.use('/webhooks', webhookRoutes);
  router.use('/analytics', analyticsRoutes);
  router.use('/reconciliation', reconciliationRoutes);
  router.use('/admin', adminRoutes);

  return router;
}
