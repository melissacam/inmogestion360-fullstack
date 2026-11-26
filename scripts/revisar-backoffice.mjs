// Recorre las pantallas del Back Office como admin y muestra los errores de consola (verificación rápida).
// Requisitos: `npm run dev` en marcha. Uso: node scripts/revisar-backoffice.mjs [--out=carpeta]
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { iniciarSesion, CLAVE_SESION } from '../tests/e2e/sesion.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const WEB = 'http://localhost:4200';
const sesion = await iniciarSesion(args.rol ?? 'admin');
const browser = await chromium.launch({ channel: args.canal ?? 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(([k, v]) => sessionStorage.setItem(k, v), [CLAVE_SESION, JSON.stringify(sesion)]);
const page = await ctx.newPage();
const errores = [];
page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
page.on('pageerror', (e) => errores.push(e.message));
if (args.out) await mkdir(args.out, { recursive: true });
const rutas = (args.rutas ?? 'dashboard,contratos,arrendatarios,pagos,garantias,imagenes,consultas,reportes,usuarios').split(',');
for (const r of rutas) {
  const url = r.startsWith('/') ? WEB + r : `${WEB}/admin/${r}`;
  errores.length = 0;
  await page.goto(url);
  await page.waitForTimeout(2500);
  const filas = await page.locator('tr.mat-mdc-row').count();
  console.log(`${r}: filas=${filas} errores=${errores.length}${errores.length ? ' → ' + errores.slice(0, 3).join(' | ').slice(0, 400) : ''}`);
  if (args.out) await page.screenshot({ path: `${args.out}/${r.replace(/\W/g, '_')}.png`, fullPage: true });
}
await browser.close();
