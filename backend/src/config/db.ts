import mongoose, { type ConnectOptions } from 'mongoose';
import { env, maskedUri } from './env.js';

export async function connectDB(options: ConnectOptions = {}): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 15_000, ...options });
  console.log(`[db] Conectado a MongoDB (${maskedUri()}) · base: ${conn.connection.name}`);
  return conn;
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
