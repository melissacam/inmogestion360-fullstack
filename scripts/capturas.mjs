// Set final de capturas de InmoGestión 360 → docs/capturas/NN-nombre.png (Fase 9).
//
// Requisitos: `npm run dev` en marcha (API :3000 + web :4200) y la semilla recién cargada (`npm run seed`).
// Usa playwright-core con el navegador ya instalado (Edge por defecto; no descarga navegadores).
//
//   npm run capturas                     → las 32 capturas
//   npm run capturas -- --solo=1         → sólo las que empiezan por «1» (10–19)
//   npm run capturas -- --canal=chrome   → Google Chrome en lugar de Edge
//
// Escritorio a 1440 px salvo indicación (tablet 768, móvil 390 a 2×). Los toasts se ocultan en las fotos
// (son avisos transitorios y podrían tapar contenido). Las escenas 02–03 crean un inmueble y lo eliminan al final.
//
// En las capturas de página completa los elementos «sticky» (panel de filtros, barra Guardar del formulario)
// se muestran en su posición natural: una imagen estática no tiene scroll y quedarían a mitad de la página o recortados.
const CSS_FOTO = `
  app-toast-container { display: none !important; }
  .skip-link { display: none !important; }
  .form-actions { position: static !important; }
  .cs-lateral, .rp-filtros { position: static !important; max-height: none !important; overflow: visible !important; }
`;
import { mkdir, readdir, unlink } from 'node:fs/promises';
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
const API = args.api ?? 'http://localhost:3000/api/v1';

const VIEWPORT = {
  escritorio: { width: 1440, height: 900, deviceScaleFactor: 1 },
  tablet: { width: 768, height: 1024, deviceScaleFactor: 1 },
  movil: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

// ── Utilidades ──
const api = async (ruta, init) => (await fetch(API + ruta, init)).json();
/** Id de un inmueble por referencia (los _id cambian con cada `npm run seed`). */
const idDe = async (referencia) => {
  const { data } = await api('/inmuebles');
  const i = data.find((x) => x.referencia === referencia);
  if (!i) throw new Error(`No existe ${referencia}: ¿se ejecutó npm run seed?`);
  return i._id;
};
/** Espera a que la vista pinte datos (sin skeletons) y a que carguen las imágenes (o caigan al placeholder). */
const esperarVista = async (page) => {
  // La página de la ruta ya está pintada (no sólo el <router-outlet>) y no quedan skeletons
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]') && !!document.querySelector('main .page, main app-not-found *'), null, { timeout: 60000 }).catch(() => undefined);
  await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = 'eager')));
  await page
    .waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 90000 })
    .catch(() => console.warn('  (aviso) alguna imagen no terminó de cargar a tiempo'));
  // «Cargada» no es «pintada»: se decodifica cada imagen y se dejan pasar dos fotogramas antes de la foto
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
};
const navegar = (page, nombre) => page.locator('app-navbar').getByRole('link', { name: nombre, exact: true }).click();

/** Formulario de visita sobre INM-MCH-002 en la fecha de una visita ya programada (se ven franjas ocupadas). */
async function prepararFormulario(page, conflicto) {
  const { data: visitas } = await api('/visitas');
  const inm = await idDe('INM-MCH-002');
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
  const ocupada = visitas.find((v) => v.inmuebleId === inm && v.estado === 'programada' && v.fecha > hoy);
  const otro = visitas.find((v) => v.clienteId !== ocupada.clienteId && !visitas.some((x) => x.clienteId === v.clienteId && x.fecha === ocupada.fecha))?.clienteId;
  const { data: clientes } = await api('/clientes');
  const cliente = clientes.find((c) => c._id === otro);
  await page.fill('#vf-cliente', cliente.cedula);
  await page.press('#vf-cliente', 'Enter');
  await page.fill('#vf-fecha', ocupada.fecha);
  await page.locator('#vf-fecha').blur();
  await page.waitForSelector('.fr__item--ocupada');
  if (conflicto) {
    await page.locator(`.fr__item:has(input[value="${ocupada.hora}"])`).click();
    await page.locator('dialog.modal--ancho').getByRole('button', { name: 'Programar visita', exact: true }).click();
    await page.waitForSelector('#vf-error');
  } else {
    await page.locator('.fr__item--libre').nth(6).click();
    await page.waitForSelector('.vf-verif .field__ok');
  }
  await page.locator('#vf-titulo').scrollIntoViewIfNeeded();
}

const casoConsulta = (n) => async (p) => {
  await p.locator('.cs-caso').nth(n - 1).click();
  await p.waitForSelector('.cd__frase');
  await p.waitForTimeout(300); // la app desplaza el recuadro a la vista: se vuelve arriba para la foto
  await p.evaluate(() => {
    document.activeElement?.blur();
    scrollTo(0, 0);
  });
  await esperarVista(p);
};

// ── Escenas ──
/**
 * @typedef {{ archivo: string, ruta: string | (() => Promise<string>), dispositivo?: 'escritorio'|'tablet'|'movil',
 *   tema?: 'light'|'dark', completa?: boolean, preparar?: (page) => Promise<void>,
 *   tomar?: (page, foto: (archivo: string, completa?: boolean) => Promise<void>) => Promise<void> }} Escena
 * @type {Escena[]}
 */
const ESCENAS = [
  { archivo: '01-dashboard', ruta: '/dashboard' },
  {
    // 02 y 03 en un mismo recorrido: KPI iniciales → alta real de un inmueble → dashboard con «+1»
    archivo: '02-dashboard-antes',
    ruta: '/dashboard',
    tomar: async (page, foto) => {
      await foto('02-dashboard-antes', false);
      await navegar(page, 'Mantenimiento');
      await page.waitForURL(/mantenimiento\/inmuebles/);
      await page.getByRole('link', { name: 'Nuevo inmueble' }).first().click();
      await page.locator('#i-referencia').fill('INM-PSJ-099');
      await page.locator('#i-direccion').fill('Av. 25 de Junio y Bolívar');
      await page.locator('#i-ciudad').fill('Pasaje');
      await page.locator('#i-canton').fill('Pasaje');
      await page.locator('#i-zona').fill('Centro');
      await page.locator('#i-superficie').fill('110');
      await page.locator('#i-precio-venta').fill('70000');
      await page.locator('#i-casa-habitaciones').fill('3');
      await page.locator('#i-casa-banos').fill('2');
      await page.locator('#i-casa-plantas').fill('1');
      await page.selectOption('#i-propietario', await page.locator('#i-propietario option').evaluateAll((os) => os.find((o) => o.value)?.value));
      await page.selectOption('#i-oficina', await page.locator('#i-oficina option').evaluateAll((os) => os.find((o) => o.textContent.includes('OF-PSJ'))?.value));
      await page.locator('#i-imagen').fill('https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=1200&q=80');
      await page.waitForFunction(() => !document.body.textContent.includes('Verificando'), null, { timeout: 15000 }).catch(() => undefined);
      await page.getByRole('button', { name: 'Registrar' }).click();
      await page.waitForURL(/mantenimiento\/inmuebles$/);
      await navegar(page, 'Dashboard');
      await page.waitForSelector('[data-kpi="total"] .na__delta');
      await page.waitForTimeout(250);
      await foto('03-dashboard-despues', false);
      // Limpieza: se elimina el inmueble creado
      const id = await idDe('INM-PSJ-099');
      await fetch(`${API}/inmuebles/${id}`, { method: 'DELETE' });
    },
  },
  { archivo: '04-catalogo-tarjetas', ruta: '/catalogo' },
  {
    archivo: '05-catalogo-tabla-orden-precio',
    ruta: '/catalogo',
    preparar: async (p) => {
      await p.getByRole('button', { name: 'Tabla', exact: true }).click();
      await p.selectOption('#orden-catalogo', 'venta-asc');
      await p.locator('app-paginacion select').selectOption('24');
    },
  },
  {
    archivo: '06-catalogo-sin-resultados',
    ruta: '/catalogo',
    completa: false,
    preparar: async (p) => {
      await p.fill('#buscar-catalogo', 'penthouse en Quito');
      await p.waitForSelector('text=No encontramos inmuebles');
    },
  },
  { archivo: '07-detalle-inmueble', ruta: async () => `/catalogo/${await idDe('INM-CUE-002')}` },
  {
    archivo: '08-galeria-lightbox',
    ruta: async () => `/catalogo/${await idDe('INM-MCH-002')}`,
    completa: false,
    preparar: async (p) => {
      await p.locator('.det-galeria__item').first().click();
      await p.waitForSelector('.lb__img');
      await esperarVista(p);
    },
  },
  {
    archivo: '09-imagen-placeholder',
    ruta: async () => `/catalogo/${await idDe('INM-MCH-002')}`,
    completa: false,
    preparar: async (p) => {
      await p.locator('.det-galeria__item').nth(2).click();
      await p.waitForSelector('.lb__img.is-fallback');
    },
  },
  {
    archivo: '10-form-villa-errores',
    ruta: '/mantenimiento/inmuebles/nuevo',
    preparar: async (p) => {
      await p.getByRole('radio', { name: /^Villa/ }).check();
      await p.getByRole('button', { name: 'Registrar' }).click();
      await p.waitForSelector('app-resumen-errores .callout, app-resumen-errores [role]');
      await p.evaluate(() => window.scrollTo(0, 0));
    },
  },
  {
    archivo: '11-form-local-comercial',
    ruta: '/mantenimiento/inmuebles/nuevo',
    preparar: async (p) => {
      await p.getByRole('radio', { name: /^Local/ }).check();
      const llenar = async (sel, v) => (await p.locator(sel).count()) && p.locator(sel).fill(v);
      await llenar('#i-referencia', 'INM-MCH-050');
      await llenar('#i-direccion', 'Av. Rocafuerte y 9 de Mayo, local 4');
      await llenar('#i-ciudad', 'Machala');
      await llenar('#i-canton', 'Machala');
      await llenar('#i-zona', 'Centro');
      await llenar('#i-superficie', '80');
      await p.getByRole('radio', { name: /^Alquiler/ }).first().check();
      await llenar('#i-precio-alquiler', '650');
      await llenar('#i-local-numeroAccesos', '2');
      await llenar('#i-local-banos', '1');
      await p.locator('#i-local-acondicionamiento').selectOption({ label: 'Completo' });
      await p.getByRole('checkbox', { name: /Vitrina/ }).check();
      const primera = (sel, texto) => p.locator(`${sel} option`).evaluateAll((os, t) => os.find((o) => o.value && (!t || o.textContent.includes(t)))?.value, texto);
      await p.selectOption('#i-propietario', await primera('#i-propietario'));
      await p.selectOption('#i-oficina', await primera('#i-oficina', 'OF-MCH'));
      await llenar('#i-imagen', 'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=1200&q=80');
      await llenar('#i-descripcion', 'Local esquinero con vitrina a la calle, en el centro comercial de Machala.');
      await p.locator('#i-referencia').blur();
      await p.waitForTimeout(800);
      await p.evaluate(() => window.scrollTo(0, 0));
    },
  },
  {
    archivo: '12-confirmar-borrado',
    ruta: '/mantenimiento/inmuebles',
    completa: false,
    preparar: async (p) => {
      await p.getByRole('button', { name: 'Eliminar INM-MCH-007' }).click();
      await p.waitForSelector('app-confirm-dialog dialog[open]');
    },
  },
  {
    archivo: '13-409-reasignacion',
    ruta: '/mantenimiento/propietarios',
    completa: false,
    preparar: async (p) => {
      await p.getByRole('button', { name: /Eliminar a Carlos/ }).click();
      await p.locator('app-confirm-dialog').getByRole('button', { name: 'Eliminar', exact: true }).click();
      await p.waitForSelector('app-reasignar-dialog dialog[open]');
    },
  },
  { archivo: '14-visitas-lista', ruta: '/visitas' },
  {
    archivo: '15-visita-programar-franjas',
    ruta: async () => `/visitas?nueva=1&inmuebleId=${await idDe('INM-MCH-002')}`,
    completa: false,
    preparar: (p) => prepararFormulario(p, false),
  },
  {
    archivo: '16-visita-conflicto-409',
    ruta: async () => `/visitas?nueva=1&inmuebleId=${await idDe('INM-MCH-002')}`,
    completa: false,
    alto: 1060,
    preparar: (p) => prepararFormulario(p, true),
  },
  { archivo: '17-historial-inmueble', ruta: async () => `/visitas/historial/inmueble?id=${await idDe('INM-MCH-002')}` },
  { archivo: '18-consulta-caso1', ruta: '/consultas', preparar: casoConsulta(1) },
  { archivo: '19-consulta-caso2', ruta: '/consultas', preparar: casoConsulta(2) },
  {
    archivo: '20-consulta-caso3',
    ruta: '/consultas',
    preparar: async (p) => {
      await casoConsulta(3)(p);
      await p.getByRole('button', { name: 'Tabla', exact: true }).click(); // la columna «Alquiler» ordenada se lee mejor
      await p.waitForSelector('.ir-tabla tbody tr');
    },
  },
  { archivo: '21-consulta-caso5-llaves', ruta: '/consultas', preparar: casoConsulta(5) },
  {
    archivo: '22-filtros-guardados',
    ruta: '/consultas',
    preparar: async (p) => {
      for (const [n, nombre] of [[1, 'Casas en Machala'], [2, 'Villas Guayaquil'], [3, 'Alquileres baratos']]) {
        await p.locator('.cs-caso').nth(n - 1).click();
        await p.fill('#fg-nombre', nombre);
        await p.getByRole('button', { name: 'Guardar', exact: true }).click();
      }
      await p.locator('.fg-aplicar', { hasText: 'Casas en Machala' }).click();
      await p.evaluate(() => {
        document.activeElement?.blur();
        scrollTo(0, 0);
      });
    },
  },
  { archivo: '23-reporte-resumen-subtotales', ruta: '/reportes?agrupar=ciudad' },
  { archivo: '24-ficha-imprimible', ruta: async () => `/reportes/ficha/${await idDe('INM-MCH-002')}` },
  { archivo: '25-tablet-768-catalogo', ruta: '/catalogo', dispositivo: 'tablet' },
  // En móvil, pantalla visible: la tab bar inferior (fija) aparece en su sitio
  { archivo: '26-movil-390-dashboard', ruta: '/dashboard', dispositivo: 'movil', completa: false },
  { archivo: '27-movil-390-catalogo', ruta: '/catalogo', dispositivo: 'movil', completa: false },
  {
    archivo: '28-movil-390-filtros-bottomsheet',
    ruta: '/consultas?tipo=villa&equip=piscina',
    dispositivo: 'movil',
    completa: false,
    preparar: async (p) => {
      await p.getByRole('button', { name: /^Filtros/ }).click();
      await p.waitForSelector('dialog.cs-hoja #cf-ciudad');
      await p.waitForTimeout(400);
    },
  },
  {
    archivo: '29-movil-390-formulario',
    ruta: async () => `/visitas?nueva=1&inmuebleId=${await idDe('INM-MCH-002')}`,
    dispositivo: 'movil',
    completa: false,
    preparar: (p) => prepararFormulario(p, false),
  },
  { archivo: '30-dashboard-oscuro', ruta: '/dashboard', tema: 'dark' },
  { archivo: '31-pagina-404', ruta: '/ruta-que-no-existe', completa: false },
  {
    archivo: '32-modo-sin-conexion',
    ruta: '/catalogo',
    completa: false,
    // 1.º visita normal (llena la caché local); 2.º recarga con la API bloqueada → modo solo lectura
    preparar: async (p) => {
      await p.route('**/api/**', (r) => r.abort('connectionrefused'));
      await p.reload({ waitUntil: 'domcontentloaded' });
      await p.waitForSelector('.offline');
      await esperarVista(p);
    },
  },
];

// ── Ejecución ──
const escenas = ESCENAS.filter((e) => !args.solo || e.archivo.startsWith(args.solo));
if (!escenas.length) throw new Error(`Ninguna captura empieza por "${args.solo}".`);
await mkdir(OUT, { recursive: true });
if (!args.solo) for (const f of await readdir(OUT)) if (f.endsWith('.png')) await unlink(path.join(OUT, f));

const browser = await chromium.launch({ channel: args.canal ?? 'msedge', headless: true });
const fallos = [];
let total = 0;
for (const escena of escenas) {
  const dispositivo = escena.dispositivo ?? 'escritorio';
  const { width, height, ...resto } = VIEWPORT[dispositivo];
  const ctx = await browser.newContext({ viewport: { width, height: escena.alto ?? height }, ...resto, locale: 'es-EC', colorScheme: escena.tema ?? 'light', reducedMotion: 'reduce' });
  // Sin toasts en las fotos
  await ctx.addInitScript((css) => {
    addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      s.textContent = css;
      document.head.appendChild(s);
    });
  }, CSS_FOTO);
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  const foto = async (archivo, completa = escena.completa ?? true) => {
    await esperarVista(page);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `${archivo}.png`), fullPage: completa });
    total++;
    console.log('✔', `${archivo}.png`);
  };
  try {
    const ruta = typeof escena.ruta === 'function' ? await escena.ruta() : escena.ruta;
    await page.goto(WEB + ruta, { waitUntil: 'domcontentloaded' });
    await esperarVista(page);
    if (escena.tomar) {
      await escena.tomar(page, foto);
    } else {
      await escena.preparar?.(page);
      await foto(escena.archivo);
    }
  } catch (e) {
    fallos.push(`${escena.archivo}: ${e.message.split('\n')[0]}`);
    console.error('✘', escena.archivo, '→', e.message.split('\n')[0]);
  } finally {
    await ctx.close();
  }
}
await browser.close();
console.log(`\n${total} capturas en ${path.relative(RAIZ, OUT)}${fallos.length ? ` · ${fallos.length} fallidas` : ''}`);
if (fallos.length) process.exitCode = 1;
