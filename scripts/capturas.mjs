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
  {
    nombre: 'dashboard-tablas',
    ruta: '/dashboard',
    anchos: ['escritorio'],
    preparar: async (p) => {
      for (const b of await p.locator('.tg__tabla-btn').all()) await b.click();
    },
  },
  {
    nombre: 'dashboard-validacion',
    ruta: '/dashboard',
    anchos: ['escritorio'],
    preparar: async (p) => {
      await p.getByRole('button', { name: 'Comparar ahora' }).click();
      await p.waitForSelector('.validacion__ok');
      await p.locator('.validacion__detalle summary').click();
    },
  },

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

  // Visitas (Fase 5)
  { nombre: 'visitas-lista', ruta: '/visitas', anchos: ['escritorio', 'tablet', 'movil'] },
  {
    nombre: 'visitas-formulario-franjas',
    ruta: async () => `/visitas?nueva=1&inmuebleId=${await idDe('INM-MCH-002')}`,
    anchos: ['escritorio', 'movil'],
    completa: false,
    preparar: (p) => prepararFormulario(p, false),
  },
  {
    nombre: 'visitas-conflicto-409',
    ruta: async () => `/visitas?nueva=1&inmuebleId=${await idDe('INM-MCH-002')}`,
    anchos: ['escritorio', 'movil'],
    completa: false,
    preparar: (p) => prepararFormulario(p, true),
  },
  {
    nombre: 'visitas-marcar-realizada',
    ruta: '/visitas',
    anchos: ['escritorio'],
    completa: false,
    preparar: async (p) => {
      await p.locator('.vl-acc--ok:not(:disabled)').first().click();
      await p.fill('#va-comentario', 'Le gustó la luz natural; pide una segunda visita con su familia.');
      await p.locator('input[data-estrellas="4"]').check({ force: true });
    },
  },
  { nombre: 'visitas-historial-inmueble', ruta: async () => `/visitas/historial/inmueble?id=${await idDe('INM-MCH-002')}`, anchos: ['escritorio', 'movil'] },
  { nombre: 'visitas-historial-cliente', ruta: async () => `/visitas/historial/cliente?id=${await clienteConMasVisitas()}`, anchos: ['escritorio', 'movil'] },

  // Consultas (Fase 6)
  { nombre: 'consultas', ruta: '/consultas', anchos: ['escritorio', 'tablet', 'movil'] },
  { nombre: 'consultas-filtros-chips', ruta: '/consultas?ciudad=Machala&modalidad=alquiler&pmin=300&pmax=1000&estado=disponible', anchos: ['escritorio'] },
  ...[1, 2, 3, 4, 5, 6].map((n) => ({
    nombre: `consultas-caso-${n}`,
    ruta: '/consultas',
    anchos: n <= 3 ? ['escritorio', 'movil'] : ['escritorio'],
    preparar: async (p) => {
      await p.locator('.cs-caso').nth(n - 1).click();
      await p.waitForSelector('.cd__frase');
    },
  })),
  {
    nombre: 'consultas-hoja-inferior',
    ruta: '/consultas?tipo=villa&equip=piscina',
    anchos: ['movil'],
    completa: false,
    preparar: async (p) => {
      await p.getByRole('button', { name: /^Filtros/ }).click();
      await p.waitForSelector('dialog.cs-hoja #cf-ciudad');
    },
  },
  {
    nombre: 'consultas-filtros-guardados',
    ruta: '/consultas',
    anchos: ['escritorio'],
    preparar: async (p) => {
      for (const [n, nombre] of [[1, 'Casas en Machala'], [3, 'Alquileres baratos']]) {
        await p.locator('.cs-caso').nth(n - 1).click();
        await p.fill('#fg-nombre', nombre);
        await p.getByRole('button', { name: 'Guardar', exact: true }).click();
      }
    },
  },

  // Reportes y extras (Fase 8)
  { nombre: 'reportes', ruta: '/reportes', anchos: ['escritorio', 'movil'] },
  { nombre: 'reportes-resumen-agrupado', ruta: '/reportes?ciudad=Machala&agrupar=tipo', anchos: ['escritorio'] },
  { nombre: 'ficha', ruta: async () => `/reportes/ficha/${await idDe('INM-MCH-002')}`, anchos: ['escritorio', 'movil'] },
  { nombre: 'ficha-oscuro', ruta: async () => `/reportes/ficha/${await idDe('INM-MCH-002')}`, anchos: ['escritorio'], tema: 'dark' },
  { nombre: 'ficha-no-encontrada', ruta: '/reportes/ficha/000000000000000000000000', anchos: ['escritorio'] },
  {
    nombre: 'catalogo-favoritos',
    ruta: '/catalogo',
    anchos: ['escritorio'],
    preparar: async (p) => {
      for (const ref of ['INM-MCH-001', 'INM-GYE-001']) await p.getByRole('button', { name: `Añadir a favoritos: ${ref}` }).click();
      await p.getByRole('button', { name: /Solo favoritos/ }).click();
    },
  },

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

/** Cliente con más visitas (los _id cambian con cada `npm run seed`). */
async function clienteConMasVisitas() {
  const { data } = await api('/visitas');
  const conteo = new Map();
  for (const v of data) conteo.set(v.clienteId, (conteo.get(v.clienteId) ?? 0) + 1);
  return [...conteo.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/**
 * Formulario de visita sobre INM-MCH-002: cliente + fecha de una visita ya programada
 * (para que se vean franjas ocupadas). Con `conflicto`, elige la franja ocupada y envía → panel 409.
 */
async function prepararFormulario(page, conflicto) {
  const { data: visitas } = await api('/visitas');
  const inm = await idDe('INM-MCH-002');
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
  const ocupada = visitas.find((v) => v.inmuebleId === inm && v.estado === 'programada' && v.fecha > hoy);
  const otro = visitas.find((v) => v.clienteId !== ocupada.clienteId)?.clienteId;
  const { data: clientes } = await api('/clientes');
  const cliente = clientes.find((c) => c._id === otro);
  await page.fill('#vf-cliente', cliente.cedula);
  await page.press('#vf-cliente', 'Enter');
  await page.fill('#vf-fecha', ocupada.fecha);
  await page.locator('#vf-fecha').blur();
  await page.waitForSelector('.fr__item--ocupada');
  if (conflicto) {
    await page.locator(`.fr__item:has(input[value="${ocupada.hora}"])`).click();
    await page.getByRole('button', { name: 'Programar visita', exact: true }).click();
    await page.waitForSelector('#vf-error');
  } else {
    await page.locator('.fr__item--libre').nth(6).click();
    await page.waitForSelector('.vf-verif .field__ok');
  }
}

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
