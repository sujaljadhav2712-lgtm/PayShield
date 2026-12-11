import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { swaggerSpec } from './config/swagger.js';
import { requestContext } from './middleware/requestContext.js';
import { sanitizeInput } from './middleware/sanitize.js';
import { createApiRateLimiter, createAuthRateLimiter } from './middleware/rateLimiter.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { buildApiRouter } from './routes/index.js';

export function createApp({
  apiLimiter = createApiRateLimiter(),
  authLimiter = createAuthRateLimiter()
} = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestContext);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
  );

  const allowedOrigins = env.clientUrl.split(',').map((origin) => origin.trim());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('CORS origin not allowed'));
      },
      credentials: true
    })
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  app.use(sanitizeInput);

  if (apiLimiter) {
    app.use(env.apiPrefix, apiLimiter);
  }

  app.use(`${env.apiPrefix}/docs`, swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.get(`${env.apiPrefix}/openapi.json`, (_req, res) => res.json(swaggerSpec));

  const noopLimiter = (_req, _res, next) => next();
  app.use(
    env.apiPrefix,
    buildApiRouter({
      authRateLimiter: authLimiter || noopLimiter
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
