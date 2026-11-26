// Prueba E2E de la Fase 7 (sin capturas). Requiere API + web en marcha y la semilla recién cargada.
// Se ejecuta con `npm run pruebas` (que siembra antes de cada suite) o con `node tests/e2e/fase7-dashboard.mjs`.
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
const api = async (r, init) => (await (await fetch(API + conLimite(r), init)).json()).data;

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
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
const manana = (() => {
  const d = new Date(hoy + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
})();

const browser = await chromium.launch({ channel: 'msedge', headless: true });
autenticar(browser);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-EC', reducedMotion: 'no-preference' });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const errores = [];
page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
page.on('pageerror', (e) => errores.push(String(e)));

// ── Lectura del dashboard ──
const KPIS = ['total', 'disponibles', 'venta', 'alquiler', 'visitas', 'proximas'];
const kpi = async (id) => Number(await page.locator(`[data-kpi="${id}"] app-numero-animado`).getAttribute('data-valor'));
async function abrirTabla(g) {
  const btn = page.locator(`[data-grafico="${g}"] .tg__tabla-btn`);
  await btn.waitFor();
  if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
  await page.locator(`[data-grafico="${g}"] table`).waitFor();
}
async function tabla(g) {
  await abrirTabla(g);
  const filas = await page.locator(`[data-grafico="${g}"] tbody tr`).evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())));
  return new Map(filas.map(([k, ...v]) => [k, v.map((x) => (/^\d+$/.test(x) ? Number(x) : x))]));
}
async function snapshot() {
  await page.locator('[data-kpi="total"] app-numero-animado').waitFor();
  const k = {};
  for (const id of KPIS) k[id] = await kpi(id);
  return { k, ciudad: await tabla('ciudad'), tipo: await tabla('tipo'), visitas: await tabla('visitas'), oficinas: await tabla('oficinas') };
}
const chartInfo = async (g) => {
  const el = page.locator(`[data-grafico="${g}"] app-chart`);
  return { id: await el.getAttribute('data-chart-id'), n: Number(await el.getAttribute('data-actualizaciones')) };
};
const navegar = (nombre) => page.locator('nav').getByRole('link', { name: nombre, exact: true }).first().click();
const alDashboard = async () => {
  await navegar('Dashboard');
  await page.waitForURL(/\/dashboard$/);
  await page.locator('[data-kpi="total"] app-numero-animado').waitFor();
};
const v = (m, k, col = 0) => m.get(k)?.[col] ?? 0;

/** Compara lo que muestra el dashboard (KPI y tablas) con GET /api/estadisticas. */
async function compararConApi(etiqueta) {
  const s = await api('/estadisticas');
  const d = await snapshot();
  const dif = [];
  const igual = (n, a, b) => a !== b && dif.push(`${n}: ${a}≠${b}`);
  igual('total', d.k.total, s.inmuebles.total);
  igual('disponibles', d.k.disponibles, s.inmuebles.disponibles);
  igual('venta', d.k.venta, s.inmuebles.enVenta);
  igual('alquiler', d.k.alquiler, s.inmuebles.enAlquiler);
  igual('visitas', d.k.visitas, s.visitas.total);
  igual('proximas', d.k.proximas, s.visitas.proximas);
  for (const c of s.inmuebles.porCiudad) {
    igual(`ciudad ${c.clave}`, v(d.ciudad, c.clave, 0), c.total);
    igual(`disp ${c.clave}`, v(d.ciudad, c.clave, 1), c.disponibles);
  }
  const ETQ = { casa: 'Casa', departamento: 'Departamento', villa: 'Villa', local: 'Local comercial', oficina: 'Oficina' };
  for (const t of s.inmuebles.porTipo) igual(`tipo ${t.clave}`, v(d.tipo, ETQ[t.clave]), t.total);
  const EST = { programada: 'Programada', reprogramada: 'Reprogramada', realizada: 'Realizada', cancelada: 'Cancelada' };
  for (const e of s.visitas.porEstado) igual(`visitas ${e.clave}`, v(d.visitas, EST[e.clave]), e.total);
  for (const o of s.porOficina) {
    const fila = [...d.oficinas.entries()].find(([k]) => k.startsWith(o.codigo))?.[1] ?? [];
    igual(`${o.codigo} inmuebles`, fila[0], o.inmuebles);
    igual(`${o.codigo} llaves`, fila[2], o.llavesCustodiadas);
    igual(`${o.codigo} visitas`, fila[3], o.visitas);
  }
  check(!dif.length, `${etiqueta}: dashboard = GET /api/estadisticas`, dif.length ? dif.join(', ') : `${6 + s.inmuebles.porCiudad.length * 2 + s.inmuebles.porTipo.length + s.visitas.porEstado.length + s.porOficina.length * 3} valores`);
  return d;
}

console.log('== Dashboard inicial ==');
await page.goto(WEB + '/dashboard');
await page.locator('[data-kpi="total"] app-numero-animado').waitFor();
const detalles = await page.locator('.kpi__detail').allInnerTexts();
check((await page.locator('.kpi').count()) === 6 && (await page.locator('.kpi .kpi__icon app-icon').count()) === 6, '6 KPI con icono');
check(detalles.every((t) => t.trim().length > 0) && detalles[1].startsWith('de '), 'subtexto breve en cada KPI', detalles.join(' | '));
check((await page.locator('app-chart canvas[role="img"][aria-label]').count()) === 4, '4 gráficos con aria-label');
const aria = await page.locator('[data-grafico="tipo"] canvas').getAttribute('aria-label');
check(/dona/i.test(aria) && /Casa \d+/.test(aria), 'aria-label descriptivo', aria.slice(0, 90) + '…');
check((await page.locator('.tg__tabla-btn').count()) === 4, '«Ver como tabla» en cada gráfico');
await page.locator('[data-grafico="ciudad"] .tg__tabla-btn').click();
check(await esperar(async () => (await page.locator('[data-grafico="ciudad"] .tg__tabla-btn').getAttribute('aria-expanded')) === 'true'), 'el botón expande la tabla (aria-expanded)');
const cols = await page.locator('.graficos').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
check(cols === 2, '2 columnas en escritorio', String(cols));
const proximasTxt = await page.locator('.proximas').innerText();
check((await page.locator('.proximas__lista li').count()) <= 5 && (await page.locator('.proximas a[href="/visitas"]').count()) === 1, 'tarjeta «Próximas visitas» (máx. 5) con enlace a /visitas', `${await page.locator('.proximas__lista li').count()} visitas`);

console.log('== Comparación con GET /api/estadisticas ==');
let base = await compararConApi('inicial');
await page.getByRole('button', { name: 'Comparar ahora' }).click();
check(await esperar(() => page.locator('.validacion__ok').isVisible()), 'botón «Comparar ahora» del dashboard: todo coincide', await page.locator('.validacion [aria-live]').innerText().catch(() => ''));

console.log('== 1. Crear inmueble (INM-PSJ-099, casa en Pasaje) ==');
await navegar('Mantenimiento');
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
const valorOpcion = (sel, txt) => page.locator(`${sel} option`).evaluateAll((os, t) => os.find((o) => o.textContent.includes(t) && o.value)?.value, txt);
await page.selectOption('#i-propietario', (await page.locator('#i-propietario option').evaluateAll((os) => os.find((o) => o.value)?.value)));
await page.selectOption('#i-oficina', await valorOpcion('#i-oficina', 'OF-PSJ'));
await page.locator('#i-imagen').fill('https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=1200&q=80');
await esperar(async () => !(await page.locator('#i-referencia').evaluate((e) => e.closest('app-campo')?.textContent?.includes('Verificando'))));
await page.getByRole('button', { name: 'Registrar' }).click();
await page.waitForURL(/mantenimiento\/inmuebles$/);
await alDashboard();
check(await esperar(async () => (await kpi('total')) === base.k.total + 1), 'KPI Total inmuebles +1 sin recargar');
check(await esperar(() => page.locator('[data-kpi="total"] .na__delta').isVisible()), 'animación del número con «+1»', await page.locator('[data-kpi="total"] .na__delta').innerText().catch(() => ''));
let d = await snapshot();
check(d.k.disponibles === base.k.disponibles + 1 && d.k.venta === base.k.venta + 1, 'Disponibles y Disponibles en venta +1');
check(v(d.ciudad, 'Pasaje') === v(base.ciudad, 'Pasaje') + 1, 'gráfico por ciudad: Pasaje +1', `${v(base.ciudad, 'Pasaje')}→${v(d.ciudad, 'Pasaje')}`);
check(v(d.tipo, 'Casa') === v(base.tipo, 'Casa') + 1, 'dona por tipo: Casa +1');
const ofPsj = (m) => [...m.entries()].find(([k]) => k.startsWith('OF-PSJ'))[1];
check(ofPsj(d.oficinas)[0] === ofPsj(base.oficinas)[0] + 1 && ofPsj(d.oficinas)[2] === ofPsj(base.oficinas)[2] + 1, 'por oficina: OF-PSJ +1 inmueble y +1 llave');
await compararConApi('tras crear');

console.log('== 2. Editar ciudad (Pasaje → Cuenca) y estado (reservado) ==');
let previo = d;
await navegar('Mantenimiento');
await page.getByRole('link', { name: 'Editar INM-PSJ-099' }).click();
await page.locator('#i-ciudad').waitFor();
await esperar(async () => (await page.locator('#i-ciudad').inputValue()) === 'Pasaje');
await page.locator('#i-ciudad').fill('Cuenca');
await page.locator('#i-canton').fill('Cuenca');
await page.locator('#i-zona').fill('El Ejido');
await page.selectOption('#i-estado', 'reservado');
check(await page.locator('.tipos input').first().isDisabled(), 'el tipo no es editable (decisión de la Fase 1)');
await page.getByRole('button', { name: 'Guardar cambios' }).click();
await page.waitForURL(/mantenimiento\/inmuebles$/);
await alDashboard();
check(await esperar(async () => (await kpi('disponibles')) === previo.k.disponibles - 1), 'KPI Disponibles −1');
d = await snapshot();
check(v(d.ciudad, 'Pasaje') === v(previo.ciudad, 'Pasaje') - 1 && v(d.ciudad, 'Cuenca') === v(previo.ciudad, 'Cuenca') + 1, 'barras: Pasaje −1, Cuenca +1');
check(v(d.ciudad, 'Cuenca', 1) === v(previo.ciudad, 'Cuenca', 1), 'Cuenca: disponibles sin cambio (está reservado)');
await compararConApi('tras editar');

console.log('== 3. Programar visita ==');
previo = d;
await navegar('Visitas');
await page.getByRole('button', { name: 'Programar visita' }).first().click();
const dlg = page.locator('dialog.modal--ancho');
const clientes = await api('/clientes');
const libres = clientes.find(async () => true);
const visitas0 = await api('/visitas');
const cliente = clientes.find((c) => !visitas0.some((x) => x.clienteId === c._id && x.fecha === manana && x.hora === '08:00'));
await dlg.locator('#vf-cliente').fill(cliente.cedula);
await dlg.locator('#vf-cliente').press('Enter');
await dlg.locator('#vf-inmueble').fill('PSJ-099');
await dlg.locator('#vf-inmueble').press('Enter');
await dlg.locator('#vf-fecha').fill(manana);
await dlg.locator('#vf-fecha').blur();
await dlg.locator('.fr__item--libre input[value="08:00"]').waitFor({ state: 'attached' });
await dlg.locator('.fr__item', { has: page.locator('input[value="08:00"]') }).click();
await dlg.getByRole('button', { name: 'Programar visita', exact: true }).click();
await dlg.waitFor({ state: 'hidden' });
await alDashboard();
check(await esperar(async () => (await kpi('visitas')) === previo.k.visitas + 1 && (await kpi('proximas')) === previo.k.proximas + 1), 'KPI Visitas registradas y próximas +1');
d = await snapshot();
check(v(d.visitas, 'Programada') === v(previo.visitas, 'Programada') + 1, 'barras de visitas: Programada +1');
check(ofPsj(d.oficinas)[3] === ofPsj(previo.oficinas)[3] + 1, 'por oficina: OF-PSJ +1 visita');
check((await page.locator('.proximas__lista li').first().innerText()).includes('INM-PSJ-099'), 'aparece primera en «Próximas visitas»');
await compararConApi('tras programar');

console.log('== 4. Cancelar la visita ==');
previo = d;
await navegar('Visitas');
await page.locator(`button[aria-label="Cancelar la visita del ${manana} 08:00"]`).first().click();
const dlgA = page.locator('dialog.modal:not(.modal--ancho)');
await dlgA.locator('#va-motivo').fill('Prueba del dashboard');
await dlgA.getByRole('button', { name: 'Cancelar visita' }).click();
await dlgA.waitFor({ state: 'hidden' });
await alDashboard();
check(await esperar(async () => (await kpi('proximas')) === previo.k.proximas - 1), 'KPI Visitas próximas −1');
d = await snapshot();
check(d.k.visitas === previo.k.visitas && v(d.visitas, 'Cancelada') === v(previo.visitas, 'Cancelada') + 1 && v(d.visitas, 'Programada') === v(previo.visitas, 'Programada') - 1, 'barras: Programada −1, Cancelada +1');
await compararConApi('tras cancelar');

console.log('== 5. Eliminar el inmueble ==');
previo = d;
await navegar('Mantenimiento');
await page.getByRole('button', { name: 'Eliminar INM-PSJ-099' }).click();
await page.locator('app-confirm-dialog').getByRole('button', { name: 'Eliminar', exact: true }).click();
await esperar(async () => (await page.getByRole('button', { name: 'Eliminar INM-PSJ-099' }).count()) === 0);
await alDashboard();
check(await esperar(async () => (await kpi('total')) === base.k.total), 'KPI Total inmuebles vuelve al valor inicial');
d = await snapshot();
check(v(d.ciudad, 'Cuenca') === v(base.ciudad, 'Cuenca') && v(d.tipo, 'Casa') === v(base.tipo, 'Casa'), 'ciudad y tipo vuelven a los valores iniciales');
check(d.k.visitas === base.k.visitas + 1, 'la visita cancelada se conserva (regla 7) → visitas registradas +1 respecto al inicio');
check(ofPsj(d.oficinas)[3] === ofPsj(base.oficinas)[3], 'por oficina: la visita del inmueble eliminado deja de contar');
await compararConApi('tras eliminar');

console.log('== chart.update(): el gráfico se actualiza en sitio ==');
const antes = { visitas: await chartInfo('visitas'), tipo: await chartInfo('tipo') };
const kAntes = await kpi('proximas');
const pendiente = (await api('/visitas?estado=programada')).find((x) => x.fecha > hoy);
await fetch(`${API}/visitas/${pendiente._id}/cancelar`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motivo: 'cambio externo' }) });
await page.getByRole('button', { name: 'Actualizar' }).click();
check(await esperar(async () => (await kpi('proximas')) === kAntes - 1), 'cambio hecho fuera (API) + «Actualizar» → KPI −1');
const despues = await chartInfo('visitas');
check(despues.id === antes.visitas.id && despues.n > antes.visitas.n, 'mismo chart (id) con más actualizaciones: update(), no recreado', `id ${antes.visitas.id}=${despues.id}, updates ${antes.visitas.n}→${despues.n}`);
check(await esperar(() => page.locator('[data-kpi="proximas"] .na__delta').isVisible()), 'animación del KPI con «−1»', await page.locator('[data-kpi="proximas"] .na__delta').innerText().catch(() => ''));

console.log('== Modo oscuro ==');
await page.emulateMedia({ colorScheme: 'dark' });
check(await esperar(async () => (await chartInfo('tipo')).n > antes.tipo.n), 'al pasar a oscuro el gráfico se re-colorea (update)');
check((await chartInfo('tipo')).id === antes.tipo.id, 'sin recrear el chart');
const fondo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
check(fondo !== 'rgb(245, 245, 247)', 'tokens oscuros activos', fondo);
await page.emulateMedia({ colorScheme: 'light' });

console.log('== Estado de carga y vacío ==');
const lento = await ctx.newPage();
await lento.route('**/api/**', async (r) => {
  await new Promise((x) => setTimeout(x, 1500));
  await r.continue();
});
await lento.goto(WEB + '/dashboard');
check(await esperar(() => lento.locator('[data-grafico="ciudad"] .tg__skel').isVisible(), 3000), 'skeleton mientras cargan los datos');
await lento.close();

console.log('== Móvil (390 px) ==');
const movil = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const pm = await movil.newPage();
await pm.goto(WEB + '/dashboard');
await pm.locator('[data-grafico="ciudad"] app-chart').waitFor();
check((await pm.locator('.graficos').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length)) === 1, '1 columna en móvil');
check((await pm.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'sin scroll horizontal');
await movil.close();

const reales = errores.filter((e) => !/status of 409/.test(e));
check(!reales.length, 'sin errores en consola', reales.slice(0, 3).join(' | '));
await browser.close();
console.log(`\nResultado: ${ok} OK · ${fallos} fallidas`);
process.exitCode = fallos ? 1 : 0;
