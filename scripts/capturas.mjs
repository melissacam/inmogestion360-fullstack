// Set final de capturas de InmoGestión 360 → docs/capturas/ (se ejecuta en la Fase 9).
//
// Requisitos: `npm run dev` en marcha (API :3000 + web :4200) y la semilla cargada (`npm run seed`).
// Usa playwright-core con el navegador ya instalado en el equipo (Edge por defecto; no descarga navegadores).
//
//   npm run capturas                      → todas las escenas
//   npm run capturas -- --solo=catalogo   → sólo las escenas cuyo nombre empieza por "catalogo"
//   npm run capturas -- --canal=chrome    → usar Google Chrome en lugar de Edge
//   npm run capturas -- --out=otra/carpeta
//
// Cada escena se define abajo (nombre, ruta, anchos, tema y una acción opcional que
// prepara el estado antes de la foto). Para añadir pantallas nuevas basta con añadir escenas.
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright-core';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v = 'true'] = a.replace(/^--/, '').split('=');
    return [k, v];
  }),
);
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(RAIZ, args.out ?? 'docs/capturas');
const WEB = args.web ?? 'http://localhost:4200';
const API = args.api ?? 'http://localhost:3000/api';

const ANCHOS = { escritorio: 1440, laptop: 1024, tablet: 768, movil: 390 };
const TODOS = Object.keys(ANCHOS);

// ── Utilidades para preparar estados ──
const api = async (ruta) => (await fetch(API + ruta)).json();
/** Id de un inmueble por referencia (los _id cambian con cada `npm run seed`). */
const idDe = async (referencia) => {
  const { data } = await api('/inmuebles');
  const i = data.find((x) => x.referencia === referencia);
  if (!i) throw new Error(`No existe ${referencia}: ¿se ejecutó npm run seed?`);
  return i._id;
};
/** Espera a que la vista haya pintado datos (sin skeletons) y a que carguen todas las imágenes (o caigan al placeholder). */
const esperarVista = async (page) => {
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]') && !!document.querySelector('main *'), null, { timeout: 60000 }).catch(() => undefined);
  await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = 'eager')));
  await page
    .waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 90000 })
    .catch(() => console.warn('  (aviso) alguna imagen no terminó de cargar a tiempo'));
};

// ── Escenas ──
/** @type {{ nombre: string, ruta: string | (() => Promise<string>), anchos?: string[], tema?: 'light'|'dark', completa?: boolean, preparar?: (page) => Promise<void> }[]} */
const ESCENAS = [
  // Dashboard y navegación
  { nombre: 'dashboard', ruta: '/dashboard', anchos: TODOS },
  { nombre: 'dashboard-oscuro', ruta: '/dashboard', anchos: ['escritorio', 'movil'], tema: 'dark' },

  // Catálogo (Fase 4)
  { nombre: 'catalogo-tarjetas', ruta: '/catalogo', anchos: TODOS, preparar: (p) => vista(p, 'Tarjetas') },
  { nombre: 'catalogo-tabla', ruta: '/catalogo', anchos: ['escritorio', 'movil'], preparar: (p) => vista(p, 'Tabla') },
  {
    nombre: 'catalogo-orden-venta',
    ruta: '/catalogo',
    anchos: ['escritorio'],
    preparar: async (p) => {
      await vista(p, 'Tabla');
      await p.selectOption('#orden-catalogo', 'venta-asc');
      await p.getByRole('button', { name: 'Página 2' }).click().catch(() => undefined);
    },
  },
  {
    nombre: 'catalogo-sin-resultados',
    ruta: '/catalogo',
    anchos: ['escritorio', 'movil'],
    preparar: async (p) => {
      await p.fill('#buscar-catalogo', 'xyz-sin-coincidencias');
      await p.waitForSelector('text=No encontramos inmuebles');
    },
  },
  { nombre: 'catalogo-oscuro', ruta: '/catalogo', anchos: ['escritorio'], tema: 'dark', preparar: (p) => vista(p, 'Tarjetas') },
  { nombre: 'detalle', ruta: async () => `/catalogo/${await idDe('INM-MCH-002')}`, anchos: TODOS },
  {
    nombre: 'detalle-lightbox-imagen-rota',
    ruta: async () => `/catalogo/${await idDe('INM-MCH-002')}`,
    anchos: ['escritorio', 'movil'],
    completa: false,
    preparar: async (p) => {
      await p.locator('.det-galeria__item').nth(2).click();
      await p.waitForSelector('.lb__img.is-fallback');
    },
  },
  { nombre: 'detalle-no-encontrado', ruta: '/catalogo/000000000000000000000000', anchos: ['escritorio'] },

  // Mantenimiento (Fase 3)
  { nombre: 'mantenimiento-inmuebles', ruta: '/mantenimiento/inmuebles', anchos: ['escritorio', 'movil'] },
  {
    nombre: 'mantenimiento-formulario-errores',
    ruta: '/mantenimiento/inmuebles/nuevo',
    anchos: ['escritorio', 'movil'],
    preparar: async (p) => {
      await p.getByRole('radio', { name: /^Villa/ }).check();
      await p.click('button[type=submit]');
    },
  },

  // Fases siguientes (visitas, consultas, reportes): se fotografían tal como estén
  { nombre: 'visitas', ruta: '/visitas', anchos: ['escritorio', 'movil'] },
  { nombre: 'consultas', ruta: '/consultas', anchos: ['escritorio', 'movil'] },
  { nombre: 'reportes', ruta: '/reportes', anchos: ['escritorio'] },
  { nombre: 'ficha', ruta: async () => `/reportes/ficha/${await idDe('INM-MCH-002')}`, anchos: ['escritorio'] },

  // Estados especiales
  { nombre: '404', ruta: '/ruta-que-no-existe', anchos: ['escritorio', 'movil'] },
  {
    nombre: 'sin-conexion',
    ruta: '/catalogo',
    anchos: ['escritorio'],
    // 1.º visita normal (llena la caché local); 2.º recarga con la API bloqueada → modo solo lectura
    preparar: async (p) => {
      await p.route('**/api/**', (r) => r.abort('connectionrefused'));
      await p.reload({ waitUntil: 'domcontentloaded' });
    },
  },
];

async function vista(page, nombre) {
  await page.getByRole('button', { name: nombre, exact: true }).click();
}

// ── Ejecución ──
const escenas = ESCENAS.filter((e) => !args.solo || e.nombre.startsWith(args.solo));
if (!escenas.length) throw new Error(`Ninguna escena empieza por "${args.solo}".`);
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ channel: args.canal ?? 'msedge', headless: true });
const fallos = [];
let total = 0;
for (const escena of escenas) {
  for (const ancho of escena.anchos ?? ['escritorio']) {
    const movil = ancho === 'movil';
    const ctx = await browser.newContext({
      viewport: { width: ANCHOS[ancho], height: movil ? 844 : 900 },
      deviceScaleFactor: movil ? 3 : 1,
      isMobile: movil,
      hasTouch: movil,
      colorScheme: escena.tema ?? 'light',
      reducedMotion: 'reduce',
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    const archivo = path.join(OUT, `${escena.nombre}-${ancho}-${ANCHOS[ancho]}.png`);
    try {
      const ruta = typeof escena.ruta === 'function' ? await escena.ruta() : escena.ruta;
      await page.goto(WEB + ruta, { waitUntil: 'domcontentloaded' });
      await esperarVista(page);
      await escena.preparar?.(page);
      await page.waitForTimeout(300);
      await esperarVista(page);
      await page.screenshot({ path: archivo, fullPage: escena.completa ?? true });
      total++;
      console.log('✔', path.relative(RAIZ, archivo));
    } catch (e) {
      fallos.push(`${escena.nombre} (${ancho}): ${e.message.split('\n')[0]}`);
      console.error('✘', escena.nombre, ancho, '→', e.message.split('\n')[0]);
    } finally {
      await ctx.close();
    }
  }
}
await browser.close();
console.log(`\n${total} capturas en ${path.relative(RAIZ, OUT) || '.'}${fallos.length ? ` · ${fallos.length} fallidas` : ''}`);
if (fallos.length) process.exitCode = 1;
