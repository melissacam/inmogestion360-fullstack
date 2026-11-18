import dns from 'node:dns';
import mongoose from 'mongoose';
import { env, maskedUri } from './env.js';

/**
 * En algunos equipos Windows (adaptadores virtuales VMware/VirtualBox) el primer DNS
 * que ve Node rechaza consultas SRV y `mongodb+srv://` falla con `querySrv ECONNREFUSED`.
 * Si la resolución SRV falla, se cambia a DNS públicos (o los de DNS_SERVERS).
 */
async function ensureSrvResolution(uri: string): Promise<void> {
  if (!uri.startsWith('mongodb+srv://')) return;
  const host = new URL(uri.replace('mongodb+srv://', 'http://')).hostname;
  const custom = process.env.DNS_SERVERS?.split(',').map((s) => s.trim()).filter(Boolean);
  if (custom?.length) {
    dns.setServers(custom);
    return;
  }
  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${host}`);
  } catch {
    dns.setServers(['1.1.1.1', '8.8.8.8']);
    console.warn('[db] El DNS del sistema no resolvió SRV; usando DNS públicos (1.1.1.1, 8.8.8.8)');
  }
}

export async function connectDB(): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  await ensureSrvResolution(env.mongodbUri);
  const conn = await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 10_000 });
  console.log(`[db] Conectado a MongoDB (${maskedUri()}) · base: ${conn.connection.name}`);
  return conn;
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
