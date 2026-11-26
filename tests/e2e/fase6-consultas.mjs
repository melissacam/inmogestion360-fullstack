// Prueba E2E de la Fase 6 (sin capturas). Requiere API + web en marcha y la semilla recién cargada.
// Se ejecuta con `npm run pruebas` (que siembra antes de cada suite) o con `node tests/e2e/fase6-consultas.mjs`.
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
const esperar = async (fn, ms = 6000) => {
  const fin = Date.now() + ms;
  for (;;) {
    try {
      if (await fn()) return true;
    } catch {}
    if (Date.now() > fin) return false;
    await new Promise((r) => setTimeout(r, 100));
  }
};

const inmuebles = await api('/inmuebles');
const visitas = await api('/visitas');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
autenticar(browser);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-EC', reducedMotion: 'reduce' });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const errores = [];
page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
page.on('pageerror', (e) => errores.push(String(e)));

const total = async () => Number((await page.locator('.cs-contador strong').innerText()).trim());
const esTotal = (n) => esperar(async () => (await total()) === n);
const sel = (id, valor) => page.selectOption(id, valor);
const escribir = async (id, v) => {
  await page.fill(id, String(v));
};
const chips = () => page.locator('.cs-chip').count();

console.log('== Carga y contador ==');
await page.goto(WEB + '/consultas');
await page.locator('.cs-contador strong').waitFor();
check(await esTotal(inmuebles.length), `contador «N de ${inmuebles.length} inmuebles»`, await page.locator('.cs-contador').innerText());

console.log('== Ubicación dependiente ==');
await sel('#cf-ciudad', 'Machala');
const cantones = await page.locator('#cf-canton option').allInnerTexts();
const zonas = await page.locator('#cf-zona option').allInnerTexts();
const zonasMachala = [...new Set(inmuebles.filter((i) => i.ciudad === 'Machala').map((i) => i.zona))];
check(cantones.length === 2 && cantones[1].startsWith('Machala'), 'cantones sólo de la ciudad elegida', cantones.join(' | '));
check(zonas.length === zonasMachala.length + 1 && !zonas.some((z) => z.includes('Vía a la Costa')), 'zonas sólo de la ciudad elegida', `${zonas.length - 1} zonas`);
check(await esperar(() => page.url().includes('ciudad=Machala')), 'filtro reflejado en la URL', page.url());
await sel('#cf-zona', 'Centro');
await sel('#cf-ciudad', 'Guayaquil');
check(await esperar(async () => (await page.locator('#cf-zona').inputValue()) === ''), 'al cambiar de ciudad se limpia una zona que ya no aplica');

console.log('== Filtros combinados (caso manual) ==');
await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
await sel('#cf-ciudad', 'Machala');
await sel('#cf-tipo', 'casa');
await sel('#cf-modalidad', 'venta');
await sel('#cf-estado', 'disponible');
await escribir('#cf-pmin', 60000);
await escribir('#cf-pmax', 180000);
check(await esTotal(3), 'Machala + casa + venta + disponible + $60k–$180k = 3');
check((await chips()) === 5, 'chips de filtros activos', String(await chips()));
await page.getByRole('button', { name: /Quitar filtro Disponibilidad/ }).click();
check(await esTotal(4), 'quitar el chip «Disponibilidad» → incluye la vendida (4)');
check((await chips()) === 4, 'el chip desaparece (uno por uno)');

console.log('== Precio aplicado según la modalidad ==');
await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
await sel('#cf-modalidad', 'alquiler');
await escribir('#cf-pmin', 500);
await escribir('#cf-pmax', 1000);
const esperadoCanon = inmuebles.filter((i) => i.modalidad !== 'venta' && i.precio.alquilerMensual >= 500 && i.precio.alquilerMensual <= 1000).length;
check(await esTotal(esperadoCanon), 'modalidad alquiler → el rango se aplica al canon', `${esperadoCanon}`);
check((await page.locator('label[for="cf-pmin"]').innerText()).includes('Canon'), 'la etiqueta cambia a «Canon»');
await sel('#cf-modalidad', '');
await page.locator('.pf-seg__op', { hasText: 'Precio de venta' }).click();
check(await esTotal(0), 'sin modalidad y «Precio de venta» → ninguna venta entre $500 y $1.000');
await escribir('#cf-pmin', 900);
await escribir('#cf-pmax', 100);
check(await esperar(() => page.getByText('El mínimo supera al máximo.').isVisible()), 'rango invertido avisado');
check(await esperar(() => page.getByText('Ningún inmueble cumple todos los filtros').isVisible()), 'estado vacío');

console.log('== Villas: habitaciones y equipamiento (todos) ==');
await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
await sel('#cf-tipo', 'villa');
await sel('#cf-hab', '4');
const v4 = inmuebles.filter((i) => i.tipo === 'villa' && i.habitaciones >= 4).length;
check(await esTotal(v4), 'villas con ≥ 4 habitaciones', String(v4));
await page.locator('.choice', { hasText: 'Piscina' }).click();
await page.locator('.choice', { hasText: 'Seguridad 24 h' }).click();
const vEq = inmuebles.filter((i) => i.tipo === 'villa' && i.habitaciones >= 4 && ['piscina', 'seguridad_24h'].every((e) => i.equipamiento.includes(e))).length;
check(await esTotal(vEq), 'equipamiento: deben cumplirse todos los marcados', String(vEq));
await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
check(await esTotal(inmuebles.length), 'Limpiar filtros → todos', String(inmuebles.length));
check((await chips()) === 0, 'sin chips tras limpiar');

console.log('== Casos de demostración 1–3 (≥ 2 resultados) ==');
await page.locator('.cs-caso', { hasText: 'Casas en venta en Machala' }).click();
await page.locator('.cd__frase').waitFor();
const frase1 = await page.locator('.cd__frase').innerText();
check(frase1.includes('Casas') && frase1.includes('Machala') && frase1.includes('$60.000'), 'recuadro con la frase de criterios', frase1);
const n1 = await total();
check(n1 >= 2, 'caso 1 devuelve al menos 2', String(n1));
await page.fill('#cd-pmin', '100000');
check(await esTotal(inmuebles.filter((i) => i.tipo === 'casa' && i.ciudad === 'Machala' && i.estado === 'disponible' && i.modalidad !== 'alquiler' && i.precio.venta >= 100000 && i.precio.venta <= 180000).length), 'precio editable desde el recuadro');
check(await esperar(() => page.url().includes('caso=1') && page.url().includes('pmin=100000')), 'URL compartible', page.url().replace(WEB, ''));
const urlCaso1 = page.url();
await page.reload();
await page.locator('.cd__frase').waitFor();
check(await esTotal(2), 'al recargar se restaura la consulta (caso 1, $100k–$180k)', String(await total()));

await page.locator('.cs-caso', { hasText: 'Villas con equipamiento' }).click();
await esperar(async () => (await page.locator('.cd__frase').innerText()).includes('Villas'));
const n2 = await total();
check(n2 >= 2, 'caso 2 devuelve al menos 2', `${n2} · ${await page.locator('.cd__frase').innerText()}`);
check((await page.locator('#cd-ciudad option').count()) >= 1, 'caso 2: ciudad seleccionable');

await page.locator('.cs-caso', { hasText: 'Alquileres por canon' }).click();
await esperar(async () => (await page.locator('.cd__frase').innerText()).includes('alquiler'));
const n3 = await total();
check(n3 >= 2, 'caso 3 devuelve al menos 2', String(n3));
await page.getByRole('button', { name: 'Tabla', exact: true }).click();
await page.locator('.ir-tabla tbody tr').first().waitFor();
const canones = (await page.locator('.ir-tabla td[data-label="Alquiler"]').allInnerTexts()).map((t) => Number(t.replace(/[^\d]/g, '')));
check(canones.every((c, i, a) => i === 0 || a[i - 1] <= c), 'caso 3 ordenado por canon ascendente (tabla del catálogo reutilizada)', canones.join(' ≤ '));
await page.getByRole('button', { name: 'Tarjetas', exact: true }).click();
check(await esperar(async () => (await page.locator('app-inmueble-card').count()) > 0), 'vista de tarjetas del catálogo reutilizada');

console.log('== Caso 4: visitas de un inmueble ==');
await page.locator('.cs-caso', { hasText: 'Visitas de un inmueble' }).click();
await page.locator('.hv-item').first().waitFor();
const idInm4 = new URL(page.url()).searchParams.get('inm');
const esperadas4 = visitas.filter((v) => v.inmuebleId === idInm4).length;
check((await page.locator('.hv-item').count()) === esperadas4, 'línea de tiempo con todas sus visitas', `${esperadas4}`);
check((await page.locator('.cs-barra').count()) === 0, 'los resultados de inmuebles se ocultan en el caso 4');
check((await page.locator('.hv-item__comentario').count()) > 0, 'muestra las observaciones');
const otro = inmuebles.find((i) => i.referencia === 'INM-GYE-001');
await page.fill('#cd-inm', 'GYE-001');
await page.press('#cd-inm', 'Enter');
check(await esperar(async () => (await page.locator('.hv-item').count()) === visitas.filter((v) => v.inmuebleId === otro._id).length && page.url().includes(otro._id)), 'cambiar de inmueble en el selector (y en la URL)');

console.log('== Caso 5: oficina y llaves ==');
await page.locator('.cs-caso', { hasText: 'Oficina y llaves' }).click();
await page.locator('.cd-of').first().waitFor();
const id5 = new URL(page.url()).searchParams.get('inm');
const i5 = inmuebles.find((i) => i._id === id5);
const txt5 = await page.locator('.cd__oficinas').innerText();
check((await page.locator('.cd-of').count()) === 2 && /Oficina responsable/i.test(txt5) && /Ubicación de las llaves/i.test(txt5), 'tarjetas de oficina responsable y de llaves', i5.referencia);
check(i5.oficinaLlavesId !== i5.oficinaResponsableId && (await page.locator('.cd .callout--warning').isVisible()), 'ejemplo con llaves en otra oficina (aviso)');
check(/@/.test(txt5) && /Responsable:/.test(txt5), 'contacto de cada oficina (teléfono, correo, responsable)');

console.log('== Caso 6: dashboard ==');
await page.locator('.cs-caso', { hasText: 'Dashboard en vivo' }).click();
await page.locator('.cd__pasos').waitFor();
check((await page.locator('.cd__kpis div').count()) === 4, 'instrucciones + valores actuales');
await page.locator('.cd').getByRole('link', { name: 'Ir al dashboard' }).click();
check(await esperar(() => page.url().endsWith('/dashboard')), 'enlace al dashboard');

console.log('== Filtros guardados (localStorage) ==');
await page.goto(urlCaso1);
await page.locator('.cd__frase').waitFor();
await page.fill('#fg-nombre', 'Casas Machala');
await page.getByRole('button', { name: 'Guardar', exact: true }).click();
check(await esperar(() => page.locator('.fg-aplicar', { hasText: 'Casas Machala' }).isVisible()), 'guardar con nombre');
const ls = await page.evaluate(() => localStorage.getItem('ig360:filtros-guardados'));
check(ls?.includes('Casas Machala') && ls.includes('"pmin":"100000"'), 'persistido en localStorage', ls?.slice(0, 120));
await page.fill('#fg-nombre', 'casas machala');
await page.getByRole('button', { name: 'Guardar', exact: true }).click();
check(await esperar(() => page.getByText('Ya existe una consulta con ese nombre').isVisible()), 'nombre duplicado rechazado');
await page.getByRole('button', { name: 'Renombrar Casas Machala' }).click();
const ren = page.locator('.fg-ren input');
await ren.fill('Casas en Machala');
await ren.press('Enter');
check(await esperar(() => page.locator('.fg-aplicar', { hasText: 'Casas en Machala' }).isVisible()), 'renombrar');
await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
check(await esTotal(inmuebles.length), 'filtros limpios');
await page.reload();
await page.locator('.fg-aplicar', { hasText: 'Casas en Machala' }).click();
check(await esTotal(2), 'aplicar tras recargar (persistencia)', String(await total()));
await page.getByRole('button', { name: 'Eliminar Casas en Machala' }).click();
await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
check(await esperar(async () => (await page.locator('.fg-aplicar').count()) === 0), 'eliminar con confirmación');

console.log('== Enlace compartido ==');
await page.goto(WEB + '/consultas?tipo=villa&equip=piscina');
await page.locator('.cs-contador strong').waitFor();
const conPiscina = inmuebles.filter((i) => i.tipo === 'villa' && i.equipamiento.includes('piscina')).length;
check(await esTotal(conPiscina), 'query params → filtros', String(conPiscina));
check((await chips()) === 2, 'chips desde la URL');
await page.goto(WEB + '/consultas?tipo=xyz&pmin=-5&orden=nada');
check(await esTotal(inmuebles.length), 'parámetros inválidos se descartan');

console.log('== La lista original no se modifica ==');
await page.goto(WEB + '/consultas?modalidad=alquiler&orden=alquiler-desc');
await page.locator('.cs-contador strong').waitFor();
await page.locator('nav').getByRole('link', { name: 'Catálogo', exact: true }).first().click();
await page.locator('.cat-resumen strong').waitFor();
check(Number(await page.locator('.cat-resumen strong').innerText()) === inmuebles.length, 'el catálogo sigue mostrando todos los inmuebles');

console.log('== Móvil (390 px): hoja inferior ==');
const movil = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' });
const pm = await movil.newPage();
pm.on('pageerror', (e) => errores.push(String(e)));
await pm.goto(WEB + '/consultas');
await pm.locator('.cs-contador strong').waitFor();
check((await pm.locator('.cs-lateral').count()) === 0, 'sin panel lateral en móvil');
await pm.getByRole('button', { name: /^Filtros/ }).click();
const hoja = pm.locator('dialog.cs-hoja');
await hoja.locator('#cf-ciudad').waitFor();
// Se mide cuando la hoja termina de colocarse (la primera medida puede caer mientras entra).
let caja = null;
const abajo = await esperar(async () => {
  caja = await hoja.locator('.modal__panel').boundingBox();
  return !!caja && Math.abs(caja.y + caja.height - 844) < 4;
}, 3000);
check(abajo, 'el panel se abre como hoja inferior', `y=${Math.round(caja?.y ?? -1)} h=${Math.round(caja?.height ?? -1)}`);
await hoja.locator('#cf-ciudad').selectOption('Cuenca');
const nCuenca = inmuebles.filter((i) => i.ciudad === 'Cuenca').length;
check(await esperar(async () => (await hoja.getByRole('button', { name: /^Ver \d+/ }).innerText()).includes(String(nCuenca))), 'botón «Ver N resultados»', String(nCuenca));
await hoja.getByRole('button', { name: /^Ver \d+/ }).click();
check(await esperar(async () => !(await hoja.evaluate((d) => d.open))), 'la hoja se cierra');
check(await esperar(async () => Number(await pm.locator('.cs-contador strong').innerText()) === nCuenca), 'resultados filtrados');
check((await pm.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'sin scroll horizontal');
await movil.close();

const reales = errores.filter((e) => !/status of 409/.test(e));
check(!reales.length, 'sin errores en consola', reales.slice(0, 3).join(' | '));
await browser.close();
console.log(`\nResultado: ${ok} OK · ${fallos} fallidas`);
process.exitCode = fallos ? 1 : 0;
