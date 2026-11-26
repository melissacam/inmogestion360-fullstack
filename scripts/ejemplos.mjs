// Genera los ejemplos de reportes en docs/ejemplos/ con Playwright (Edge instalado; no descarga navegadores):
//   - ficha-INM-MCH-001.pdf   ficha imprimible (A4, la misma hoja @media print que «Imprimir / Guardar PDF»)
//   - resumen-machala.pdf     resumen filtrado por Machala, con subtotales por tipo
//   - inmuebles_<fecha>.csv   exportación CSV del mismo resumen (botón «CSV» de /reportes)
//
// Requisitos: `npm run dev` en marcha (API :3000 + web :4200) y la semilla cargada.
//   npm run ejemplos                     → genera los tres archivos
//   npm run ejemplos -- --canal=chrome   → usar Google Chrome
// Comprueba además que la ficha ocupe como máximo 2 páginas.
import { mkdir, readdir, readFile, unlink } from 'node:fs/promises';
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
const OUT = path.resolve(RAIZ, 'docs/ejemplos');
const WEB = args.web ?? 'http://localhost:4200';
const API = args.api ?? 'http://localhost:3000/api/v1';

const PDF = { format: 'A4', preferCSSPageSize: true, printBackground: false };

/** Nº de páginas de un PDF (cuenta los objetos /Type /Page). */
export async function paginasPdf(archivo) {
  const crudo = (await readFile(archivo)).toString('latin1');
  return (crudo.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
}

/** Espera a que la vista pinte datos y a que carguen todas las imágenes (o caigan al placeholder). */
async function esperarVista(page, selector) {
  await page.waitForSelector(selector, { timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 60000 });
  await page
    .waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 90000 })
    .catch(() => console.warn('  (aviso) alguna imagen no terminó de cargar a tiempo'));
}

const idDe = async (referencia) => {
  const { data } = await (await fetch(`${API}/inmuebles?limit=100`)).json();
  const i = data.find((x) => x.referencia === referencia);
  if (!i) throw new Error(`No existe ${referencia}: ¿se ejecutó npm run seed?`);
  return i._id;
};

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: args.canal ?? 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-EC', colorScheme: 'light', acceptDownloads: true });
const page = await ctx.newPage();
let fallos = 0;

// 1. Ficha
const ficha = path.join(OUT, 'ficha-INM-MCH-001.pdf');
await page.goto(`${WEB}/reportes/ficha/${await idDe('INM-MCH-001')}`);
await esperarVista(page, '.fi-hoja .fi-tabla, .fi-hoja .fi-visitas');
await page.emulateMedia({ media: 'print' });
await page.pdf({ path: ficha, ...PDF });
const nFicha = await paginasPdf(ficha);
console.log(`${nFicha <= 2 ? '✔' : '✘'} ${path.relative(RAIZ, ficha)} · ${nFicha} página(s)`);
if (nFicha > 2) fallos++;

// 2. Resumen de Machala con subtotales por tipo
const resumen = path.join(OUT, 'resumen-machala.pdf');
await page.emulateMedia({ media: 'screen' });
await page.goto(`${WEB}/reportes?ciudad=Machala&agrupar=tipo`);
await esperarVista(page, '.rp-tabla tbody tr');
await page.emulateMedia({ media: 'print' });
await page.pdf({ path: resumen, ...PDF });
console.log(`✔ ${path.relative(RAIZ, resumen)} · ${await paginasPdf(resumen)} página(s)`);

// 3. CSV del mismo resumen (descarga real desde el botón)
await page.emulateMedia({ media: 'screen' });
for (const f of await readdir(OUT)) if (/^inmuebles_\d{4}-\d{2}-\d{2}\.csv$/.test(f)) await unlink(path.join(OUT, f));
const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV', exact: true }).click()]);
const csv = path.join(OUT, descarga.suggestedFilename());
await descarga.saveAs(csv);
console.log(`✔ ${path.relative(RAIZ, csv)}`);

await browser.close();
process.exitCode = fallos ? 1 : 0;
