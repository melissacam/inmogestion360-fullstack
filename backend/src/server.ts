import { crearApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';

try {
  await connectDB();
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('[server] No se pudo conectar a MongoDB:', msg.replace(/\/\/[^@/\s]+@/g, '//***:***@'));
  console.error('[server] Ejecuta "npm run check:db" para ver el detalle por servidor.');
  process.exit(1);
}

const server = crearApp().listen(env.port, () => {
  console.log(`[server] API de InmoGestión 360 en http://localhost:${env.port}/api (CORS: ${env.corsOrigin})`);
});

const cerrar = (senal: string) => {
  console.log(`[server] ${senal} recibido, cerrando…`);
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
};
process.on('SIGINT', () => cerrar('SIGINT'));
process.on('SIGTERM', () => cerrar('SIGTERM'));
