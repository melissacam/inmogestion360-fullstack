// Prueba E2E de la Fase 5 (sin capturas). Requiere API + web en marcha y la semilla recién cargada.
// Se ejecuta con `npm run pruebas` (que siembra antes de cada suite) o con `node tests/e2e/fase5-visitas.mjs`.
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
  if (cond) {
    ok++;
    console.log('  ✔', desc, extra ? '→ ' + extra : '');
  } else {
    fallos++;
    console.log('  ✘', desc, extra ? '→ ' + extra : '');
  }
};

/** Reintenta hasta que la condición se cumpla (el render zoneless es asíncrono). */
const esperar = async (fn, ms = 5000) => {
  const fin = Date.now() + ms;
  for (;;) {
    try {
      if (await fn()) return true;
    } catch {}
    if (Date.now() > fin) return false;
    await new Promise((r) => setTimeout(r, 100));
  }
};

const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
const sumar = (f, d) => {
  const x = new Date(f + 'T12:00:00Z');
  x.setUTCDate(x.getUTCDate() + d);
  return x.toISOString().slice(0, 10);
};

const inmuebles = await api('/inmuebles');
const clientes = await api('/clientes');
const visitasIni = await api('/visitas');
const mch2 = inmuebles.find((i) => i.referencia === 'INM-MCH-002');
const cue1 = inmuebles.find((i) => i.referencia === 'INM-CUE-001');
const ocupada = visitasIni.find((v) => v.inmuebleId === mch2._id && v.estado === 'programada' && v.fecha > hoy);
const cliente = clientes.find((c) => !visitasIni.some((v) => v.clienteId === c._id && v.fecha === ocupada.fecha)) ?? clientes[7];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
autenticar(browser);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-EC', reducedMotion: 'reduce' });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const erroresConsola = [];
page.on('console', (m) => m.type() === 'error' && erroresConsola.push(m.text()));
page.on('pageerror', (e) => erroresConsola.push(String(e)));

const kpi = async (etiqueta) => {
  const card = page.locator('.kpi', { has: page.locator('.kpi__label', { hasText: new RegExp(`^${etiqueta}$`) }) });
  await card.locator('.kpi__value').waitFor();
  return { valor: Number(await card.locator('.kpi__value').getAttribute('data-valor')), detalle: await card.locator('.kpi__detail').innerText() };
};
const navegar = async (nombre) => {
  await page.locator('nav').getByRole('link', { name: nombre, exact: true }).first().click();
};

console.log('== Dashboard inicial ==');
await page.goto(WEB + '/dashboard');
const proxIni = await kpi('Visitas próximas');
const regIni = await kpi('Visitas registradas');
check(regIni.valor === visitasIni.length, 'KPI "Visitas registradas" = total de la API', `${regIni.valor} (${regIni.detalle})`);
check(proxIni.valor > 0, 'KPI "Visitas próximas"', `${proxIni.valor} (${proxIni.detalle})`);

console.log('== Acceso desde el detalle → formulario con el inmueble preseleccionado ==');
await page.goto(`${WEB}/catalogo/${mch2._id}`);
await page.getByRole('link', { name: 'Programar visita' }).click();
await page.waitForURL(/\/visitas\?/);
const dlg = page.locator('dialog.modal--ancho');
await dlg.locator('#vf-inmueble').waitFor({ state: 'visible' });
check((await dlg.locator('#vf-inmueble').inputValue()).startsWith('INM-MCH-002'), 'inmueble preseleccionado (?inmuebleId=…&nueva=1)', await dlg.locator('#vf-inmueble').inputValue());
check(page.url().includes('nueva=1'), 'la URL conserva ?nueva=1 mientras el formulario está abierto');

console.log('== Búsqueda de cliente por cédula ==');
await dlg.locator('#vf-cliente').fill(cliente.cedula.slice(0, 7));
await dlg.locator('#vf-cliente-lista [role=option]').first().waitFor();
const opcion = await dlg.locator('#vf-cliente-lista [role=option]').first().innerText();
check(opcion.includes(cliente.cedula), 'combo encuentra al cliente por cédula', opcion.replace(/\n/g, ' '));
await dlg.locator('#vf-cliente').press('Enter');
check(await esperar(async () => (await dlg.locator('#vf-cliente').inputValue()) === `${cliente.nombres} ${cliente.apellidos}`), 'Enter selecciona la opción');

console.log('== Fecha pasada rechazada ==');
await dlg.locator('#vf-fecha').fill(sumar(hoy, -2));
await dlg.locator('#vf-fecha').blur();
check(await esperar(() => dlg.getByText('No se pueden programar visitas en una fecha pasada').isVisible()), 'fecha pasada → error bajo el campo');

console.log('== Franjas libres / ocupadas ==');
await dlg.locator('#vf-fecha').fill(ocupada.fecha);
await dlg.locator('#vf-fecha').blur();
const franja = (h) => dlg.locator('.fr__item', { has: page.locator(`input[value="${h}"]`) });
await page.waitForFunction((h) => document.querySelector(`.fr__item input[value="${h}"]`)?.closest('label')?.className.includes('fr__item--ocupada'), ocupada.hora);
check((await franja(ocupada.hora).innerText()).includes('Ocupada'), `franja ${ocupada.hora} marcada "Ocupada"`);
const nLibres = await dlg.locator('.fr__item--libre').count();
check(nLibres > 0, 'hay franjas libres', `${nLibres} libres`);
check((await dlg.locator('.vf-franjas__estado').innerText()).includes(String(nLibres)), 'contador de franjas libres', await dlg.locator('.vf-franjas__estado').innerText());

await franja('14:00').click();
await dlg.getByText('Franja de las 14:00 verificada: disponible').waitFor();
check(true, 'verificación de la franja elegida (14:00 disponible)');

console.log('== Conflicto 409 dentro del formulario ==');
await franja(ocupada.hora).click();
await dlg.locator('.vf-verif .field__error').waitFor();
check((await dlg.locator('.vf-verif').innerText()).includes('409'), 'aviso previo al elegir franja ocupada', await dlg.locator('.vf-verif').innerText());
await dlg.getByRole('button', { name: 'Programar visita', exact: true }).click();
await dlg.locator('#vf-error').waitFor();
const panel = await dlg.locator('#vf-error').innerText();
check(panel.includes('Conflicto de horario') && panel.includes('409') && panel.includes('SCHEDULE_CONFLICT'), 'panel de conflicto 409 en el formulario', panel.split('\n').slice(0, 3).join(' | '));
check((await dlg.locator('.vf-error__alt .chip').count()) > 0, 'ofrece franjas libres cercanas');
check(await dlg.isVisible(), 'el formulario sigue abierto tras el 409');
const alt = (await dlg.locator('.vf-error__alt .chip').first().innerText()).trim();
await dlg.locator('.vf-error__alt .chip').first().click();
await dlg.getByRole('button', { name: 'Programar visita', exact: true }).click();
await dlg.waitFor({ state: 'hidden' });
check(true, `alternativa ${alt} elegida y visita programada (diálogo cerrado)`);
check(await esperar(() => !page.url().includes('nueva=1')), 'al cerrar, la URL se limpia', page.url());
check(await page.locator('.toast, [role=status]', { hasText: 'Visita programada' }).first().isVisible().catch(() => false), 'toast de éxito');

console.log('== KPI del dashboard tras programar (sin recargar) ==');
await navegar('Dashboard');
const prox2 = await kpi('Visitas próximas');
const reg2 = await kpi('Visitas registradas');
check(reg2.valor === regIni.valor + 1 && prox2.valor === proxIni.valor + 1, 'KPI suben al instante (+1 registradas, +1 próximas)', `${regIni.valor}→${reg2.valor}, ${proxIni.valor}→${prox2.valor}`);

console.log('== Lista: filtros y chips ==');
await navegar('Visitas');
await page.locator('.vl-tabla tbody tr').first().waitFor();
const filasTot = await page.locator('.vl-tabla tbody tr').count();
check(filasTot === regIni.valor + 1, 'lista general con todas las visitas', String(filasTot));
const chipCanc = page.locator('.vl-chip', { hasText: 'Cancelada' });
const nCanc = Number(await chipCanc.locator('.vl-chip__n').innerText());
await chipCanc.click();
check(await esperar(async () => (await page.locator('.vl-tabla tbody tr').count()) === nCanc), 'chip "Cancelada" filtra', `${nCanc} filas`);
const colores = await page.evaluate(() =>
  [...document.querySelectorAll('.vl-chip__punto')].map((e) => getComputedStyle(e).backgroundColor),
);
check(new Set(colores).size === 4, 'cada chip de estado tiene su color', colores.join(' '));
await chipCanc.click();
await page.getByRole('button', { name: 'Desde hoy' }).click();
await esperar(async () => (await page.locator('.vl-tabla tbody tr').count()) < filasTot);
const fechasDesde = await page.locator('.vl-tabla tbody tr').count();
const esperadoDesde = (await api(`/visitas?desde=${hoy}`)).length;
check(fechasDesde === esperadoDesde, 'atajo "Desde hoy" (rango de fechas)', `${fechasDesde} filas = API ?desde=${hoy}`);
await page.locator('#vl-desde').fill(sumar(hoy, 30));
await page.locator('#vl-desde').dispatchEvent('change');
await page.locator('#vl-hasta').fill(sumar(hoy, 1));
await page.locator('#vl-hasta').dispatchEvent('change');
check(await esperar(() => page.getByText('«Desde» es posterior a «Hasta»').isVisible()), 'rango invertido avisado');
await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
check(await esperar(async () => (await page.locator('.vl-tabla tbody tr').count()) === filasTot), 'Limpiar filtros restaura la lista');

console.log('== Reprogramar ==');
const nueva = (await api('/visitas')).find((v) => v.clienteId === cliente._id && v.fecha === ocupada.fecha);
const fila = page.locator('.vl-tabla tbody tr', { has: page.locator(`button[aria-label*="${nueva.fecha} ${nueva.hora}"]`) }).first();
await fila.getByRole('button', { name: /^Reprogramar/ }).click();
await dlg.locator('.vf-actual').waitFor();
check((await dlg.locator('.vf-actual').innerText()).includes(nueva.hora), 'muestra la franja actual');
const nuevaFecha = sumar(hoy, 10);
await dlg.locator('#vf-fecha').fill(nuevaFecha);
await dlg.locator('#vf-fecha').blur();
await page.waitForFunction(() => document.querySelectorAll('.fr__item--libre').length > 0 && !document.querySelector('app-franjas-selector.is-loading'));
await franja('09:30').click();
await dlg.locator('#vf-motivo').fill('El cliente pidió otra semana');
await dlg.getByRole('button', { name: 'Reprogramar', exact: true }).click();
await dlg.waitFor({ state: 'hidden' });
const repro = (await api('/visitas')).find((v) => v._id === nueva._id);
check(repro.estado === 'reprogramada' && repro.fecha === nuevaFecha && repro.hora === '09:30', 'estado "reprogramada" con nueva fecha/hora', `${repro.fecha} ${repro.hora}`);
check(repro.historialCambios.some((h) => h.accion === 'reprogramada' && h.anterior?.hora === alt && h.detalle.includes('otra semana')), 'cambio registrado en historialCambios', repro.historialCambios.map((h) => h.accion).join('>'));
const filaR = page.locator('.vl-tabla tbody tr', { has: page.locator(`button[aria-label*="${nuevaFecha} 09:30"]`) }).first();
check(await esperar(async () => (await filaR.innerText()).includes('Reprogramada') && (await filaR.innerText()).includes('1 cambio de horario')), 'la fila muestra "Reprogramada" y el cambio');

console.log('== Cancelar con motivo ==');
await filaR.getByRole('button', { name: /^Cancelar la visita/ }).click();
const dlgA = page.locator('dialog.modal:not(.modal--ancho)');
await dlgA.getByText('¿Cancelar esta visita?').waitFor();
check(true, 'diálogo de confirmación de cancelación');
await dlgA.locator('#va-motivo').fill('Encontró otra opción');
await dlgA.getByRole('button', { name: 'Cancelar visita' }).click();
await dlgA.waitFor({ state: 'hidden' });
const canc = (await api('/visitas')).find((v) => v._id === nueva._id);
check(canc.estado === 'cancelada' && canc.motivoCancelacion === 'Encontró otra opción', 'visita cancelada con motivo');

console.log('== Marcar como realizada ==');
const pendiente = visitasIni.find((v) => v.inmuebleId === cue1._id && v.estado === 'programada' && v.fecha <= hoy);
const filaP = page.locator('.vl-tabla tbody tr', { has: page.locator(`button[aria-label*="${pendiente.fecha}"][aria-label*="Marcar"]`) }).first();
check((await filaP.innerText()).includes('Por cerrar'), 'visita cuyo día llegó → "Por cerrar"');
const futuraDeshab = await page.locator('.vl-acc--ok:disabled').count();
check(futuraDeshab > 0, '"Realizada" deshabilitado en visitas futuras', `${futuraDeshab} deshabilitados`);
await filaP.getByRole('button', { name: /^Marcar como realizada/ }).click();
await dlgA.getByRole('heading', { name: 'Marcar como realizada' }).waitFor();
await dlgA.getByRole('button', { name: 'Marcar como realizada' }).click();
check(await esperar(() => dlgA.getByText('Escribe la impresión del cliente: es obligatoria').isVisible()), 'impresión obligatoria');
await dlgA.locator('#va-comentario').fill('Le gustó la luz natural; pide segunda visita');
await dlgA.locator('input[data-estrellas="4"]').check({ force: true });
check(await esperar(async () => (await dlgA.locator('.va-estrella.is-on').count()) === 4), 'calificación 4★ marcada', await dlgA.locator('.va-estrellas__txt').innerText());
await dlgA.getByRole('button', { name: 'Marcar como realizada' }).click();
await dlgA.waitFor({ state: 'hidden' });
const real = (await api('/visitas')).find((v) => v._id === pendiente._id);
check(real.estado === 'realizada' && real.calificacion === 4 && real.comentario.includes('luz natural'), 'realizada con comentario y 4★');

console.log('== KPI tras reprogramar/cancelar/realizar ==');
await navegar('Dashboard');
const prox3 = await kpi('Visitas próximas');
const reg3 = await kpi('Visitas registradas');
check(prox3.valor === proxIni.valor && reg3.valor === regIni.valor + 1, 'KPI coherentes (próximas vuelve al valor inicial)', `${prox3.valor} (${prox3.detalle}) · ${reg3.valor} (${reg3.detalle})`);
check(!prox3.detalle.includes('por cerrar'), 'ya no quedan visitas "por cerrar"', prox3.detalle);

console.log('== Historial por inmueble (desde el detalle) ==');
await page.goto(`${WEB}/catalogo/${mch2._id}`);
await page.getByRole('link', { name: 'Ver historial completo' }).click();
await page.waitForURL(/historial\/inmueble\?id=/);
await page.locator('.hv-item').first().waitFor();
const nItems = await page.locator('.hv-item').count();
const esperadas = (await api(`/visitas?inmuebleId=${mch2._id}`)).length;
check(nItems === esperadas, 'línea de tiempo con todas las visitas del inmueble', `${nItems}`);
check(await page.locator('.hv-hoy').isVisible(), 'marcador "Hoy" en la línea de tiempo');
const textoLinea = await page.locator('.hv-linea').innerText();
check(/cambios de horario/i.test(textoLinea) && /motivo de cancelación/i.test(textoLinea), 'muestra cambios de horario y motivo de cancelación');
const fechasOrden = await page.locator('.hv-item').evaluateAll((els) => els.map((e) => e.querySelector('[aria-label]')?.getAttribute('aria-label')?.match(/\d{4}-\d{2}-\d{2} a las \d{2}:\d{2}/)?.[0]));
check(fechasOrden.every((f, i, a) => i === 0 || a[i - 1] <= f), 'orden cronológico ascendente');

console.log('== Historial por cliente (desde mantenimiento) ==');
await page.goto(`${WEB}/mantenimiento/clientes`);
await page.getByRole('link', { name: `Historial de visitas de ${cliente.nombres} ${cliente.apellidos}` }).click();
await page.waitForURL(/historial\/cliente\?id=/);
await page.locator('.hv-item').first().waitFor();
check((await page.locator('#hv-sujeto').inputValue()) === `${cliente.nombres} ${cliente.apellidos}`, 'selector con el cliente');
check((await page.locator('.hv-linea').innerText()).includes('INM-MCH-002'), 'cada visita muestra el inmueble');
await page.goto(`${WEB}/mantenimiento/clientes/${cliente._id}/editar`);
await page.getByRole('link', { name: /Historial de visitas/ }).click();
await page.waitForURL(/historial\/cliente\?id=/);
check(true, 'acceso directo desde la ficha del cliente');
await page.locator('#hv-sujeto').fill(clientes[0].cedula);
await page.locator('#hv-sujeto').press('Enter');
await page.waitForURL(new RegExp(clientes[0]._id));
check(true, 'cambiar de cliente en el selector actualiza la URL');

console.log('== Móvil (390 px) ==');
const movil = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' });
const pm = await movil.newPage();
await pm.goto(WEB + '/visitas');
await pm.locator('.vl-tabla tbody tr').first().waitFor();
const disp = await pm.locator('.vl-tabla tbody tr').first().evaluate((e) => getComputedStyle(e).display);
check(disp === 'grid', 'lista en tarjetas (tr → grid)', disp);
const txtAcc = await pm.locator('.vl-acc span').first().evaluate((e) => getComputedStyle(e).display);
check(txtAcc !== 'none', 'acciones con texto en móvil');
await pm.getByRole('button', { name: 'Programar visita' }).first().click();
await pm.locator('.vf-grid').waitFor();
const cols = await pm.locator('.vf-grid').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
check(cols === 1, 'formulario en una columna', `${cols} columna(s)`);
const anchoDoc = await pm.evaluate(() => document.documentElement.scrollWidth);
check(anchoDoc <= 390, 'sin scroll horizontal', `${anchoDoc}px`);
await movil.close();

// El 409 de red es el esperado (prueba de conflicto); cualquier otro error de consola es un fallo.
const errores = erroresConsola.filter((e) => !/status of 409/.test(e));
check(!errores.length, 'sin errores en consola (salvo el 409 provocado)', errores.slice(0, 3).join(' | '));
await browser.close();
console.log(`\nResultado: ${ok} OK · ${fallos} fallidas`);
process.exitCode = fallos ? 1 : 0;
