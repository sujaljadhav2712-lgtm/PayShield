import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { env } from '../config/env.js';
import { getRedisClient } from '../config/redis.js';

function createStore(prefix) {
  const redis = getRedisClient();
  if (!redis) return undefined;
  return new RedisStore({
    prefix,
    sendCommand: (...args) => redis.call(...args)
  });
}

export function buildRateLimiter({ windowMs, max, prefix = 'rl:api:', message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    store: createStore(prefix),
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: message || 'Too many requests, please try again later.'
        },
        requestId: req.requestId
      });
    }
  });
}

export function createApiRateLimiter() {
  return buildRateLimiter({
    windowMs: env.rateLimitWindowMs,
    max: env.rateLimitMaxRequests,
    prefix: 'rl:api:',
    message: 'API rate limit exceeded. Please slow down.'
  });
}

export function createAuthRateLimiter() {
  return buildRateLimiter({
    windowMs: env.rateLimitWindowMs,
    max: env.authRateLimitMaxRequests,
    prefix: 'rl:auth:',
    message: 'Too many authentication attempts. Please try again later.'
  });
}
