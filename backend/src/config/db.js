import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

let replicaSetSupported = false;

export async function connectDatabase(uri = env.mongodbUri) {
  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10000
  });

  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    replicaSetSupported = Boolean(hello.setName || hello.isreplicaset);
  } catch {
    replicaSetSupported = false;
  }

  logger.info('MongoDB connected', {
    dbName: mongoose.connection.name,
    replicaSetSupported
  });

  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function isReplicaSetSupported() {
  return replicaSetSupported;
}
