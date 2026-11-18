import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';

/** Quita credenciales de cualquier texto antes de imprimirlo. */
const mask = (text: string): string => text.replace(/\/\/[^@/\s]+@/g, '//***:***@');

interface ServerDescriptionLike {
  type?: string;
  error?: (Error & { cause?: unknown; code?: unknown }) | null;
}
interface SelectionErrorLike extends Error {
  code?: unknown;
  reason?: { type?: string; setName?: string | null; servers?: Map<string, ServerDescriptionLike> };
}

function printDetail(err: unknown): void {
  const e = err as SelectionErrorLike;
  console.error(`[check-db] ERROR (${e?.name ?? 'Error'}${e?.code ? `, code=${String(e.code)}` : ''}):`, mask(e?.message ?? String(err)));

  const servers = e?.reason?.servers;
  if (!servers || servers.size === 0) {
    console.error('[check-db] Sin detalle por servidor (el fallo ocurrió antes de contactar a los hosts, p. ej. en la resolución SRV).');
    return;
  }
  console.error(`[check-db] Topología: ${e.reason?.type ?? '?'}${e.reason?.setName ? ` · replicaSet=${e.reason.setName}` : ''}`);
  for (const [host, desc] of servers) {
    const error = desc.error;
    const cause = error?.cause instanceof Error ? ` | causa: ${error.cause.message}` : '';
    const code = error?.code ? ` [${String(error.code)}]` : '';
    console.error(`  - ${host} (${desc.type ?? '?'}): ${error ? mask(error.message) + code + mask(cause) : 'sin error registrado'}`);
  }
}

try {
  await connectDB({ serverSelectionTimeoutMS: 15_000 });
  const ping = await mongoose.connection.db!.admin().ping();
  const cols = await mongoose.connection.db!.listCollections().toArray();
  console.log('[check-db] ping:', ping, '· colecciones:', cols.map((c) => c.name));
  await disconnectDB();
  process.exit(0);
} catch (err) {
  printDetail(err);
  process.exit(1);
}
