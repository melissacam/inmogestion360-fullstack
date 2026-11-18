/**
 * `npm run verify:images` — hace una petición HEAD a cada imagen de la semilla.
 * Todas deben responder 200 image/*, excepto la URL rota intencional (debe fallar).
 */
import { URL_ROTA, inmuebles } from './seed-data.js';

const urls = new Set<string>();
for (const i of inmuebles) {
  urls.add(i.data.imagenPrincipal);
  for (const g of i.data.galeria) urls.add(g.url);
}

let fallos = 0;
const resultados = await Promise.all(
  [...urls].map(async (url) => {
    try {
      const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(15_000) });
      return { url, status: r.status, tipo: r.headers.get('content-type') ?? '' };
    } catch (e) {
      return { url, status: 0, tipo: e instanceof Error ? e.message : 'error' };
    }
  }),
);

for (const { url, status, tipo } of resultados) {
  const ok = status === 200 && tipo.startsWith('image/');
  const esperadaRota = url === URL_ROTA;
  const correcto = esperadaRota ? !ok : ok;
  if (!correcto) fallos++;
  console.log(`${correcto ? '✔' : '✘'} ${status} ${esperadaRota ? '(rota a propósito) ' : ''}${url.replace('https://images.unsplash.com/', '')}`);
}
console.log(`\n${resultados.length} URLs verificadas · ${fallos} con problemas`);
process.exit(fallos ? 1 : 0);
