// Prueba E2E de las Fases 2–4 (sin capturas): base de la app, mantenimiento y catálogo.
// Requiere API + web en marcha y la semilla recién cargada. Se ejecuta con `npm run pruebas`.
import { chromium } from 'playwright-core';
import { autenticar } from './sesion.mjs'; // Fase B: API con JWT → se ejecuta como admin

const WEB = 'http://localhost:4200';
const API = 'http://localhost:3000/api/v1';
/** Listados: la API pagina (10 por defecto); como el frontend, se pide la colección completa. */
const COLECCIONES = ['/oficinas', '/propietarios', '/clientes', '/inmuebles', '/visitas'];
const conLimite = (r) => {
  const [ruta, qs = ''] = r.split('?');
  if (!COLECCIONES.includes(ruta) || new URLSearchParams(qs).has('limit')) return r;
  return r + (qs ? '&' : '?') + 'limit=100';
};
const api = async (r) => (await (await fetch(API + conLimite(r))).json()).data;

let ok = 0;
let fallos = 0;
const check = (cond, desc, extra = '') => {
  cond ? ok++ : fallos++;
  console.log(cond ? '  ✔' : '  ✘', desc, extra !== '' ? '→ ' + extra : '');
};
const esperar = async (fn, ms = 8000) => {
  const fin = Date.now() + ms;
  for (;;) {
    try {
      if (await fn()) return true;
    } catch {}
    if (Date.now() > fin) return false;
    await new Promise((r) => setTimeout(r, 120));
  }
};

const inmuebles = await api('/inmuebles');
const propietarios = await api('/propietarios');
const clientes = await api('/clientes');
const visitas = await api('/visitas');
const mch2 = inmuebles.find((i) => i.referencia === 'INM-MCH-002');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
autenticar(browser);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-EC', reducedMotion: 'reduce' });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const errores = [];
page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
page.on('pageerror', (e) => errores.push(String(e)));

console.log('== Fase 2 · Base: rutas, navegación, 404, tema ==');
await page.goto(WEB + '/');
check(await esperar(() => page.url().endsWith('/dashboard')), "'' redirige a /dashboard");
const enlaces = await page.locator('app-navbar .navbar__link').allInnerTexts();
check(enlaces.length === 7, 'navbar con las 7 secciones (Back Office + 6 de la Fase 1)', enlaces.map((t) => t.trim()).join(' · '));
for (const [nombre, ruta] of [['Catálogo', '/catalogo'], ['Mantenimiento', '/mantenimiento/inmuebles'], ['Visitas', '/visitas'], ['Consultas', '/consultas'], ['Reportes', '/reportes']]) {
  await page.locator('app-navbar').getByRole('link', { name: nombre, exact: true }).click();
  check(await esperar(() => page.url().includes(ruta)), `navega a ${ruta} (lazy loading)`);
}
check(await esperar(async () => (await page.title()).startsWith('Reportes')), 'título de pestaña por ruta', await page.title());
await page.goto(WEB + '/ruta-que-no-existe');
check(await esperar(() => page.getByRole('link', { name: /Volver|inicio|dashboard/i }).first().isVisible()), 'página 404 con botón de regreso');
await page.goto(WEB + '/catalogo/000000000000000000000000');
check(await esperar(() => page.getByText('Inmueble no encontrado').first().isVisible()), ':id inexistente → «Inmueble no encontrado»');
await page.goto(WEB + '/dashboard');
const tema0 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
await page.locator('app-theme-toggle button').click();
await esperar(async () => (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) !== tema0);
const tema1 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
await page.reload();
const tema2 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
check(tema0 !== tema1 && tema1 === tema2, 'tema conmutado y persistido en localStorage', `${tema0} → ${tema1} → (recarga) ${tema2}`);
await page.evaluate(() => localStorage.removeItem('ig360:preferencias'));

console.log('== Fase 2 · Sin conexión (la BD es la única fuente de verdad: sin caché de datos) ==');
const off = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const po = await off.newPage();
await po.goto(WEB + '/catalogo');
await po.locator('app-inmueble-card').first().waitFor();
await po.route('**/api/**', (r) => r.abort('connectionrefused'));
await po.reload();
check(await esperar(() => po.locator('.offline').isVisible()), 'aviso «Sin conexión»');
check((await po.locator('app-inmueble-card').count()) === 0, 'no se muestran datos de negocio cacheados');
check(await po.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('ig360:cache:'))), 'localStorage sin copias de datos de negocio');
await po.goto(WEB + '/mantenimiento/inmuebles');
check(await esperar(async () => po.locator('a.btn--primary.is-disabled', { hasText: 'Nuevo' }).count().then((n) => n > 0)), 'sin conexión: altas deshabilitadas');
await off.close();

console.log('== Fase 3 · Mantenimiento: validaciones ==');
await page.goto(WEB + '/mantenimiento/propietarios/nuevo');
await page.locator('#p-cedula').fill('123');
await page.locator('#p-email').fill('correo-malo');
await page.locator('#p-telefono').fill('12');
await page.getByRole('button', { name: 'Registrar' }).click();
const msgs = await page.locator('.field__error').allInnerTexts();
check(msgs.some((m) => m.includes('10 dígitos')) && msgs.some((m) => /Correo/i.test(m)) && msgs.some((m) => /Teléfono/i.test(m)), 'errores bajo cada campo (cédula, correo, teléfono)', `${msgs.length} mensajes`);
check(await page.locator('app-resumen-errores').isVisible().catch(() => false), 'resumen de errores tras intentar guardar');
await page.locator('#p-cedula').fill(propietarios[0].cedula);
await page.locator('#p-cedula').blur();
check(await esperar(() => page.getByText('Ya existe un propietario con esta cédula').first().isVisible()), 'cédula duplicada detectada');

await page.goto(WEB + '/mantenimiento/inmuebles/nuevo');
await page.getByRole('radio', { name: /^Villa/ }).check();
await page.getByRole('button', { name: 'Registrar' }).click();
await esperar(async () => (await page.locator('.field__error').count()) >= 8);
const errVilla = await page.locator('.field__error').count();
check(errVilla >= 8, 'villa: campos obligatorios propios (parcela, urbanización, habitaciones…)', `${errVilla} errores`);
await page.locator('#i-referencia').fill('INM-MCH-001');
check(await esperar(() => page.getByText('Ya existe un inmueble con la referencia INM-MCH-001').first().isVisible()), 'validador asíncrono de referencia única (debounce)');
await page.getByRole('radio', { name: /^Alquiler/ }).first().check();
check((await page.locator('#i-precio-venta').isDisabled()) && (await page.locator('#i-precio-alquiler').isEnabled()), 'modalidad alquiler: precio de venta deshabilitado, canon habilitado');
await page.getByRole('radio', { name: /Venta y alquiler/ }).first().check();
check((await page.locator('#i-precio-venta').isEnabled()) && (await page.locator('#i-precio-alquiler').isEnabled()), 'modalidad ambas: los dos precios');
await page.locator('#i-superficie').fill('-5');
await page.locator('#i-superficie').blur();
check(await esperar(() => page.getByText('La superficie debe ser mayor que 0').first().isVisible()), 'superficie negativa rechazada');
await page.locator('#i-imagen').fill('no-es-url');
await page.locator('#i-imagen').blur();
check(await esperar(() => page.getByText(/URL inválida/).first().isVisible()), 'URL de imagen inválida');

console.log('== Fase 3 · Borrados con integridad (regla 6) ==');
await page.goto(WEB + '/mantenimiento/propietarios');
const conInmuebles = propietarios.find((p) => inmuebles.some((i) => i.propietarioId === p._id));
await page.getByRole('button', { name: new RegExp(`Eliminar a ${conInmuebles.nombres}`) }).click();
await page.locator('app-confirm-dialog').getByRole('button', { name: 'Eliminar', exact: true }).click();
check(await esperar(() => page.locator('app-reasignar-dialog dialog[open]').isVisible()), '409 al borrar propietario con inmuebles → diálogo de reasignación');
check((await page.locator('app-reasignar-dialog .rd__lista li').count()) === inmuebles.filter((i) => i.propietarioId === conInmuebles._id).length, 'lista los inmuebles asociados');
await page.locator('app-reasignar-dialog').getByRole('button', { name: 'Cancelar' }).click();
await page.goto(WEB + '/mantenimiento/clientes');
const conVisitas = clientes.find((c) => visitas.some((v) => v.clienteId === c._id));
await page.getByRole('button', { name: new RegExp(`Eliminar a ${conVisitas.nombres}`) }).click();
await page.locator('app-confirm-dialog').getByRole('button', { name: 'Eliminar', exact: true }).click();
check(await esperar(() => page.locator('app-toast-container').getByText(/visita/).first().isVisible()), '409 al borrar cliente con visitas → toast con el motivo');

console.log('== Fase 3 · Alta, edición y baja (CRUD) de una oficina ==');
await page.goto(WEB + '/mantenimiento/oficinas/nuevo');
await page.locator('#o-codigo').waitFor();
const ids = await page.locator('form input, form textarea').evaluateAll((els) => els.map((e) => e.id).filter(Boolean));
const valores = { codigo: 'OF-PRB', nombre: 'Oficina de prueba', ciudad: 'Loja', canton: 'Loja', direccion: 'Av. Universitaria 1-23', telefono: '072570000', email: 'prueba@inmogestion360.ec', responsable: 'Ana Prueba' };
for (const id of ids) {
  const k = Object.keys(valores).find((x) => id.toLowerCase().includes(x));
  if (k) await page.locator('#' + id).fill(valores[k]);
}
await page.getByRole('button', { name: 'Registrar' }).click();
check(await esperar(() => page.url().endsWith('/mantenimiento/oficinas') && page.getByText('OF-PRB').first().isVisible()), 'alta de oficina');
await page.getByRole('link', { name: /Editar.*(OF-PRB|prueba)/i }).click();
await page.locator('#' + ids.find((i) => i.includes('nombre'))).fill('Oficina de prueba (editada)');
await page.getByRole('button', { name: 'Guardar cambios' }).click();
check(await esperar(() => page.getByText('Oficina de prueba (editada)').first().isVisible()), 'edición de oficina');
await page.getByRole('button', { name: /Eliminar.*(OF-PRB|prueba)/i }).click();
await page.locator('app-confirm-dialog').getByRole('button', { name: 'Eliminar', exact: true }).click();
check(await esperar(async () => (await page.getByText('OF-PRB').count()) === 0), 'baja de oficina (sin inmuebles)');

console.log('== Fase 4 · Catálogo ==');
await page.goto(WEB + '/catalogo');
await page.locator('app-inmueble-card').first().waitFor();
check((await page.locator('app-inmueble-card').count()) === Math.min(12, inmuebles.length), 'tarjetas con paginación (12 por página)');
await page.getByRole('button', { name: 'Página 2' }).click();
check(await esperar(async () => (await page.locator('app-inmueble-card').count()) === Math.min(12, inmuebles.length - 12)), 'página 2');
await page.locator('app-paginacion select').selectOption('24');
check(await esperar(async () => (await page.locator('app-inmueble-card').count()) === Math.min(24, inmuebles.length)), 'tamaño de página 24');
await page.getByRole('button', { name: 'Tabla', exact: true }).click();
await page.selectOption('#orden-catalogo', 'venta-asc');
await page.locator('.ir-tabla tbody tr').first().waitFor();
const ventas = (await page.locator('.ir-tabla td[data-label="Venta"]').allInnerTexts()).map((t) => Number(t.replace(/[^\d]/g, '')) || null);
const conPrecio = ventas.filter((v) => v !== null);
const primeraSin = ventas.indexOf(null);
check(conPrecio.every((v, i, a) => i === 0 || a[i - 1] <= v) && (primeraSin === -1 || ventas.slice(primeraSin).every((v) => v === null)), 'orden por precio de venta ascendente; los de solo alquiler al final', `${conPrecio.length} con precio`);
await page.reload();
check(await esperar(async () => (await page.locator('.ir-tabla').count()) === 1), 'la vista tabla se recuerda (localStorage)');
await page.getByRole('button', { name: 'Tarjetas', exact: true }).click();
await page.locator('#buscar-catalogo').fill('machala');
const machala = inmuebles.filter((i) => [i.ciudad, i.direccion, i.zona, i.descripcion, i.referencia].join(' ').toLowerCase().includes('machala')).length;
check(await esperar(async () => Number(await page.locator('.cat-resumen strong').innerText()) === machala), 'búsqueda textual con debounce', `${machala} resultados`);
await page.locator('#buscar-catalogo').fill('xyz-sin-coincidencias');
check(await esperar(() => page.getByText('No encontramos inmuebles').first().isVisible()), 'estado vacío');

console.log('== Fase 4 · Detalle, galería y fallback ==');
await page.goto(`${WEB}/catalogo/${mch2._id}`);
await page.locator('.det-galeria__item').first().waitFor();
check(await page.locator('.det-llaves').isVisible(), 'recuadro «¿Dónde están las llaves?»');
check((await page.locator('.det-visita').count()) === visitas.filter((v) => v.inmuebleId === mch2._id).length, 'visitas del inmueble en el detalle');
await page.locator('.det-galeria__item').first().click();
await page.locator('.lb__counter').waitFor();
const c1 = await page.locator('.lb__counter').innerText();
await page.keyboard.press('ArrowRight');
await esperar(async () => (await page.locator('.lb__counter').innerText()).startsWith('2 /'));
const c2 = await page.locator('.lb__counter').innerText();
check(c1.startsWith('1 /') && c2.startsWith('2 /'), 'visor con navegación por teclado', `${c1} → ${c2}`);
await page.keyboard.press('Escape');
await page.locator('.det-galeria__item').nth(2).click();
check(await esperar(() => page.locator('.lb__img.is-fallback').isVisible()), 'URL rota → imagen alternativa (appImgFallback)');
await page.keyboard.press('Escape');

console.log('== Móvil (390 px): tab bar ==');
const movil = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const pm = await movil.newPage();
await pm.goto(WEB + '/dashboard');
check(await pm.locator('app-tab-bar .tabbar').isVisible(), 'tab bar inferior en móvil');
check(!(await pm.locator('app-navbar .navbar__links').isVisible()), 'enlaces de la navbar ocultos en móvil');
await pm.locator('app-tab-bar').getByRole('link', { name: 'Catálogo' }).click();
check(await esperar(() => pm.url().includes('/catalogo')), 'navegación desde la tab bar');
await movil.close();

const reales = errores.filter((e) => !/status of (404|409|400)/.test(e));
check(!reales.length, 'sin errores en consola', reales.slice(0, 3).join(' | '));
await browser.close();
console.log(`\nResultado: ${ok} OK · ${fallos} fallidas`);
process.exitCode = fallos ? 1 : 0;
