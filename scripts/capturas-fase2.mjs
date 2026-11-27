// Capturas esenciales de la Fase 2 → docs/capturas/fase2/fs-NN-nombre.png
// Requisitos: `npm run dev` en marcha y la semilla recién cargada (`npm run seed`).
//   node scripts/capturas-fase2.mjs [--canal=chrome] [--solo=05]
// Las contraseñas se leen de backend/.env (tests/e2e/sesion.mjs); nunca se imprimen.
// Opcional: --newman=<archivo de texto> renderiza la salida de newman como captura de Postman.
import { mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { CLAVE_SESION, iniciarSesion, USUARIOS } from '../tests/e2e/sesion.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(RAIZ, 'docs/capturas/fase2');
const WEB = 'http://localhost:4200';
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ channel: args.canal ?? 'msedge' });
const sesiones = { admin: await iniciarSesion('admin'), arrendatario: await iniciarSesion('arrendatario') };

async function contexto(rol, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'es-EC' });
  if (rol) await ctx.addInitScript(([k, v]) => sessionStorage.setItem(k, v), [CLAVE_SESION, JSON.stringify(sesiones[rol])]);
  const page = await ctx.newPage();
  return { ctx, page };
}

const foto = async (page, nombre, completa = false) => {
  if (args.solo && !nombre.startsWith(args.solo)) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, `fs-${nombre}.png`), fullPage: completa });
  console.log('✔', nombre);
};
const ir = async (page, ruta) => {
  await page.goto(WEB + ruta);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
};
/** Abre un mat-select y elige la opción (reintenta: las opciones llegan de la API de forma asíncrona). */
const elegir = async (page, control, texto) => {
  for (let intento = 0; intento < 6; intento++) {
    await page.locator(`mat-select[formcontrolname="${control}"]`).click();
    const opcion = page.locator('mat-option', { hasText: texto }).first();
    if (await opcion.waitFor({ timeout: 2000 }).then(() => true, () => false)) return opcion.click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }
  throw new Error(`Sin opción «${texto}» en ${control}`);
};

// 01 · Login
{
  const { ctx, page } = await contexto(null);
  await ir(page, '/login');
  await page.fill('#login-email', USUARIOS.admin);
  await foto(page, '01-login');
  await ctx.close();
}

const { ctx, page } = await contexto('admin');

// 02 · Dashboard administrativo
await ir(page, '/admin/dashboard');
await page.waitForTimeout(1500);
await foto(page, '02-dashboard-admin', true);

// 03 · Back Office con menú lateral y tabla de contratos (paginada en el servidor)
await ir(page, '/admin/contratos');
await foto(page, '03-backoffice-contratos', true);

// 04 · Formulario de contrato con datepicker
await page.getByRole('button', { name: 'Nuevo contrato' }).click();
await page.waitForTimeout(800);
await elegir(page, 'inmuebleId', 'INM-CUE-004');
await elegir(page, 'arrendatarioId', 'Peña Merchán');
await page.fill('input[formcontrolname="canonMensual"]', '780');
await page.fill('input[formcontrolname="garantia"]', '780');
await page.locator('mat-datepicker-toggle button').first().click();
await page.waitForTimeout(600);
await foto(page, '04-contrato-datepicker');
await page.keyboard.press('Escape');
await page.keyboard.press('Escape');
await page.waitForTimeout(500);

// 05 · Error de contrato superpuesto (409): INM-MCH-005 tiene un contrato activo
await ir(page, '/admin/contratos');
await page.getByRole('button', { name: 'Nuevo contrato' }).click();
await page.waitForTimeout(800);
await elegir(page, 'inmuebleId', 'INM-MCH-005');
await elegir(page, 'arrendatarioId', 'Apolo Maza');
const hoy = new Date();
const f = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
await page.fill('input[formcontrolname="fechaInicio"]', f(hoy));
await page.fill('input[formcontrolname="fechaFin"]', f(new Date(hoy.getFullYear() + 1, hoy.getMonth(), hoy.getDate() - 1)));
await page.fill('input[formcontrolname="canonMensual"]', '360');
await page.fill('input[formcontrolname="garantia"]', '360');
await page.getByRole('button', { name: 'Guardar' }).click();
await page.locator('.bo-alerta').waitFor();
await foto(page, '05-contrato-superpuesto-409');
await page.keyboard.press('Escape');

// 06 · Pagos vencidos
await ir(page, '/admin/pagos');
await page.locator('.bo-filtros mat-select').first().click();
await page.locator('mat-option', { hasText: 'vencido' }).click();
await page.waitForTimeout(1500);
await foto(page, '06-pagos-vencidos', true);

// 07 · Registrar abono
await page.getByRole('button', { name: 'Abonar' }).first().click();
await page.waitForTimeout(800);
await page.fill('input[formcontrolname="monto"]', '100');
await page.fill('input[formcontrolname="comprobante"]', 'TRF-208811');
await foto(page, '07-registrar-abono');
await page.keyboard.press('Escape');

// 08 · Garantía con movimientos (descuento y devolución)
await ir(page, '/admin/garantias');
await page.locator('tr.mat-mdc-row', { hasText: 'Macías' }).getByRole('button', { name: 'Movimientos' }).click();
await page.waitForTimeout(800);
await foto(page, '08-garantia-movimientos');
await page.keyboard.press('Escape');

// 09 · Arrendatario con historial
await ir(page, '/admin/arrendatarios');
await page.locator('.bo-filtros input').first().fill('Rivas');
await page.waitForTimeout(1500);
await page.locator('tr.mat-mdc-row', { hasText: 'Rivas Calle' }).getByRole('button', { name: 'Historial' }).click();
await page.waitForTimeout(1500);
await page.getByRole('tab', { name: /Pagos/ }).click();
await page.waitForTimeout(600);
await foto(page, '09-arrendatario-historial');
await page.keyboard.press('Escape');

// 10 · Consultas 13.1 (caso 3: contratos que vencen en 30 días)
await ir(page, '/admin/consultas');
await page.locator('.bo-filtros mat-select').first().click();
await page.locator('mat-option', { hasText: '3. Contratos' }).click();
await page.waitForTimeout(1500);
await foto(page, '10-consultas-caso3');

// 11 · Reportes con exportación a Excel
await ir(page, '/admin/reportes');
const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar Excel' }).first().click()]);
const archivo = path.join(tmpdir(), 'ig360-reporte.xlsx');
await descarga.saveAs(archivo);
await page.waitForTimeout(500);
await foto(page, '11-reportes');

// 12 · Contenido del Excel exportado (hoja renderizada en una tabla HTML)
{
  const { createRequire } = await import('node:module');
  const ExcelJS = createRequire(path.join(RAIZ, 'backend/package.json'))('exceljs');
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.readFile(archivo);
  const ws = libro.worksheets[0];
  const filas = [];
  ws.eachRow((r) => filas.push(r.values.slice(1).map((v) => (typeof v === 'number' ? v.toLocaleString('es-EC', { minimumFractionDigits: 2 }) : String(v ?? '')))));
  const html = `<html><body style="font:14px Segoe UI;padding:24px;background:#f3f3f3">
    <div style="background:#217346;color:#fff;padding:8px 16px;font-weight:600">Excel · ${descarga.suggestedFilename()}</div>
    <table style="border-collapse:collapse;background:#fff">${filas
      .map((r, i) => `<tr>${r.map((c) => `<td style="border:1px solid #d4d4d4;padding:4px 10px;${i === 3 ? 'background:#567899;color:#fff;font-weight:600' : i === 0 ? 'font-weight:700;font-size:17px' : ''}">${c}</td>`).join('')}</tr>`)
      .join('')}</table></body></html>`;
  const p2 = await ctx.newPage();
  await p2.setContent(html);
  await foto(p2, '12-reporte-excel', true);
  await p2.close();
}

// 13 · Subida de imágenes (validada en front y back)
await ir(page, '/admin/imagenes');
await page.locator('.bo-filtros mat-select').click();
await page.locator('mat-option', { hasText: 'INM-LOJ-001' }).click();
await page.waitForTimeout(800);
const png = async (color, texto) => {
  const datos = await page.evaluate(
    ([c, t]) => {
      const cv = document.createElement('canvas');
      cv.width = 800;
      cv.height = 600;
      const g = cv.getContext('2d');
      g.fillStyle = c;
      g.fillRect(0, 0, 800, 600);
      g.fillStyle = '#fff';
      g.font = 'bold 54px Segoe UI';
      g.fillText(t, 60, 320);
      return cv.toDataURL('image/png').split(',')[1];
    },
    [color, texto],
  );
  return Buffer.from(datos, 'base64');
};
await page.locator('input[type=file]').setInputFiles({ name: 'fachada.png', mimeType: 'image/png', buffer: await png('#567899', 'Fachada INM-LOJ-001') });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').setInputFiles({ name: 'jardin.png', mimeType: 'image/png', buffer: await png('#6baa8a', 'Jardín') });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').setInputFiles({ name: 'plano.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
await page.waitForTimeout(800);
await foto(page, '13-subida-imagenes');
await ctx.close();

// 14 · Portal del arrendatario
{
  const { ctx: c2, page: p } = await contexto('arrendatario');
  await ir(p, '/mi-cuenta');
  await p.waitForTimeout(1500);
  await p.getByRole('tab', { name: /Pagos/ }).click().catch(() => undefined);
  await foto(p, '14-portal-arrendatario', true);
  await c2.close();
}

// 15 · Swagger
{
  const { ctx: c3, page: p } = await contexto(null);
  await p.goto('http://localhost:3000/api/docs');
  await p.waitForTimeout(2500);
  await p.locator('h3', { hasText: 'Contratos' }).first().click();
  await p.waitForTimeout(800);
  await foto(p, '15-swagger');
  await c3.close();
}

// 16 · Postman (salida de newman)
if (args.newman) {
  const texto = (await readFile(args.newman, 'utf8')).replace(/\x1b\[[0-9;]*m/g, '');
  const { ctx: c4, page: p } = await contexto(null, { width: 1100, height: 900 });
  await p.setContent(`<html><body style="margin:0;background:#1e1e1e"><div style="background:#ff6c37;color:#fff;font:600 15px Segoe UI;padding:10px 16px">Postman · newman run InmoGestion360.postman_collection.json</div><pre style="color:#ddd;font:13px Consolas;padding:16px;margin:0">${texto.replace(/</g, '&lt;')}</pre></body></html>`);
  await foto(p, '16-postman-newman', true);
  await c4.close();
}

await browser.close();
