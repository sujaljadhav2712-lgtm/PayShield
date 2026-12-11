import Redis from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

let redisClient = null;
let redisReady = false;

export async function connectRedis() {
  if (!env.redisEnabled) {
    logger.info('Redis disabled by configuration; using in-memory fallbacks');
    return null;
  }

  try {
    redisClient = new Redis(env.redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
      retryStrategy(times) {
        if (times > 3) return null;
        return Math.min(times * 250, 1500);
      }
    });

    redisClient.on('ready', () => {
      redisReady = true;
      logger.info('Redis connected');
    });

    redisClient.on('error', (err) => {
      redisReady = false;
      logger.warn('Redis error; falling back to in-memory store', { error: err.message });
    });

    redisClient.on('close', () => {
      redisReady = false;
    });

    await redisClient.connect();
    await redisClient.ping();
    redisReady = true;
    return redisClient;
  } catch (err) {
    redisReady = false;
    logger.warn('Redis unavailable; continuing with in-memory fallbacks', { error: err.message });
    if (redisClient) {
      try {
        redisClient.disconnect();
      } catch {
        // ignore
      }
      redisClient = null;
    }
    return null;
  }
}

export async function disconnectRedis() {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    redisReady = false;
  }
}

export function getRedisClient() {
  return redisReady ? redisClient : null;
}

export function isRedisReady() {
  return redisReady;
}
