/**
 * `npm run check:db`: comprueba la conexión a MongoDB Atlas con la URI de `backend/.env`.
 * Imprime ping, base y colecciones con su número de documentos; si falla, el detalle por servidor
 * (la URI siempre enmascarada).
 */
import mongoose from 'mongoose';

interface DescripcionServidor {
  type?: string;
  error?: (Error & { cause?: unknown; code?: unknown }) | null;
}
interface ErrorSeleccion extends Error {
  code?: unknown;
  reason?: { type?: string; setName?: string | null; servers?: Map<string, DescripcionServidor> };
}

const mascara = (texto: string): string => texto.replace(/\/\/[^@/\s]+@/g, '//***:***@');

function imprimirDetalle(err: unknown): void {
  const e = err as ErrorSeleccion;
  console.error(`[check-db] ERROR (${e?.name ?? 'Error'}${e?.code ? `, code=${String(e.code)}` : ''}):`, mascara(e?.message ?? String(err)));
  const servidores = e?.reason?.servers;
  if (!servidores || servidores.size === 0) {
    console.error('[check-db] Sin detalle por servidor (el fallo ocurrió antes de contactar a los hosts, p. ej. en la resolución SRV).');
    return;
  }
  console.error(`[check-db] Topología: ${e.reason?.type ?? '?'}${e.reason?.setName ? ` · replicaSet=${e.reason.setName}` : ''}`);
  for (const [host, desc] of servidores) {
    const error = desc.error;
    const causa = error?.cause instanceof Error ? ` | causa: ${error.cause.message}` : '';
    const codigo = error?.code ? ` [${String(error.code)}]` : '';
    console.error(`  - ${host} (${desc.type ?? '?'}): ${error ? mascara(error.message) + codigo + mascara(causa) : 'sin error registrado'}`);
  }
}

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('[check-db] Falta MONGODB_URI (copie backend/.env.example como backend/.env y complételo).');
  process.exit(1);
}

try {
  console.log(`[check-db] Conectando a ${mascara(uri)}…`);
  const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });
  const db = conn.connection.db!;
  const ping = await db.admin().ping();
  const colecciones = await db.listCollections().toArray();
  const conteos = await Promise.all(colecciones.map(async (c) => `${c.name}=${await db.collection(c.name).estimatedDocumentCount()}`));
  console.log(`[check-db] ping: ${JSON.stringify(ping)} · base: ${conn.connection.name}`);
  console.log(`[check-db] colecciones (${colecciones.length}): ${conteos.sort().join(' · ') || '(ninguna: ejecute npm run seed)'}`);
  await mongoose.disconnect();
  process.exit(0);
} catch (err) {
  imprimirDetalle(err);
  process.exit(1);
}
