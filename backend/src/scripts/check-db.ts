import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';

try {
  await connectDB();
  const ping = await mongoose.connection.db!.admin().ping();
  const cols = await mongoose.connection.db!.listCollections().toArray();
  console.log('[check-db] ping:', ping, '· colecciones:', cols.map((c) => c.name));
  await disconnectDB();
  process.exit(0);
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('[check-db] ERROR de conexión:', msg.replace(/\/\/[^@]+@/, '//***@'));
  process.exit(1);
}
