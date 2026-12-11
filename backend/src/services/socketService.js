import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Merchant } from '../models/index.js';

let io = null;

export function initSocketServer(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: env.clientUrl.split(',').map((s) => s.trim()),
      credentials: true
    }
  });

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

      if (!token) {
        return next(new Error('Authentication required for WebSocket connection'));
      }

      const decoded = jwt.verify(token, env.jwtAccessSecret);
      socket.user = {
        userId: decoded.sub,
        role: decoded.role
      };

      if (decoded.role === 'merchant') {
        const merchant = await Merchant.findOne({ userId: decoded.sub }).select('_id').lean();
        if (merchant) {
          socket.user.merchantId = String(merchant._id);
        }
      }

      return next();
    } catch (err) {
      return next(new Error('Invalid WebSocket token'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, role, merchantId } = socket.user;
    socket.join(`user:${userId}`);
    if (role === 'admin') {
      socket.join('admins');
    }
    if (merchantId) {
      socket.join(`merchant:${merchantId}`);
    }

    logger.debug('Socket connected', { userId, role, merchantId });

    socket.on('disconnect', () => {
      logger.debug('Socket disconnected', { userId });
    });
  });

  return io;
}

export function getSocketServer() {
  return io;
}

export function emitSocketEvent({ userId, merchantId, notifyAdmins = false, event, payload }) {
  if (!io) return;
  try {
    if (userId) {
      io.to(`user:${userId}`).emit(event, payload);
    }
    if (merchantId) {
      io.to(`merchant:${merchantId}`).emit(event, payload);
    }
    if (notifyAdmins) {
      io.to('admins').emit(event, payload);
    }
  } catch (err) {
    logger.warn('Socket emit failed', { event, error: err.message });
  }
}
