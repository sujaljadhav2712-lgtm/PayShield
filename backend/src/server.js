import http from 'http';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { connectRedis, disconnectRedis } from './config/redis.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';
import { initSocketServer } from './services/socketService.js';
import { ensureDefaultFraudRules } from './services/fraudService.js';
import { startWebhookWorker, stopWebhookWorker } from './jobs/webhookWorker.js';

async function bootstrap() {
  await connectDatabase();
  await connectRedis();
  await ensureDefaultFraudRules();

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);

  if (env.webhookWorkerEnabled) {
    startWebhookWorker(5000);
  }

  server.listen(env.port, () => {
    logger.info(`PayShield API listening on port ${env.port}`, {
      env: env.nodeEnv,
      docs: `http://localhost:${env.port}${env.apiPrefix}/docs`
    });
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}; shutting down gracefully`);
    stopWebhookWorker();
    server.close(async () => {
      await disconnectRedis();
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Fatal server startup error', { error: err.message, stack: err.stack });
  process.exit(1);
});
