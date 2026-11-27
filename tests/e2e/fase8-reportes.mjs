// Prueba E2E de la Fase 8 (sin capturas). Requiere API + web en marcha y la semilla recién cargada.
// Se ejecuta con `npm run pruebas` (que siembra antes de cada suite) o con `node tests/e2e/fase8-reportes.mjs`.
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { autenticar } from './sesion.mjs'; // Fase B: API con JWT → se ejecuta como admin

const WEB = 'http://localhost:4200';
const API = 'http://localhost:3000/api/v1';
import os from 'node:os';
const TMP = path.join(os.tmpdir(), 'ig360-pdf-fichas');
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
const paginas = async (f) => ((await readFile(f)).toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
const dinero = (t) => Number(t.replace(/[^\d]/g, ''));
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());

const inmuebles = await api('/inmuebles');
const visitas = await api('/visitas');
const mch1 = inmuebles.find((i) => i.referencia === 'INM-MCH-001');
const mch2 = inmuebles.find((i) => i.referencia === 'INM-MCH-002');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
autenticar(browser);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-EC', acceptDownloads: true });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const errores = [];
page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
page.on('pageerror', (e) => errores.push(String(e)));
const imagenesListas = (p) => p.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 60000 }).catch(() => undefined);

console.log('== Ficha imprimible ==');
await page.goto(`${WEB}/reportes/ficha/${mch2._id}`);
await page.locator('.fi-hoja .fi-cab').waitFor();
await imagenesListas(page);
const cab = await page.locator('.fi-cab').innerText();
check(cab.includes('InmoGestión 360') && cab.includes('INM-MCH-002') && /Generada el \d+ de \w+ de \d{4}/.test(cab), 'encabezado: agencia, referencia y fecha de generación', cab.replace(/\n/g, ' | '));
const texto = await page.locator('.fi-hoja').innerText();
for (const s of ['DATOS GENERALES', 'PRECIOS', 'CARACTERÍSTICAS · CASA', 'PROPIETARIO', 'OFICINA RESPONSABLE', 'LLAVES DEL INMUEBLE', 'IMÁGENES', 'VISITAS']) {
  check(texto.toUpperCase().includes(s), `sección «${s}»`);
}
check(texto.includes('Precio de venta') && !texto.includes('Canon de alquiler'), 'precios según modalidad (venta → sin canon)');
const mch3 = inmuebles.find((i) => i.referencia === 'INM-MCH-003');
check((await page.locator('.fi-of--llaves').count()) === 1, 'oficina de llaves destacada');
const nImgs = await page.locator('.fi-galeria img').count();
check(nImgs >= 2, 'imagen principal + galería en cuadrícula', `${nImgs} imágenes`);
check(await page.locator('.fi-galeria img').evaluateAll((imgs) => imgs.some((i) => i.src.includes('placeholder'))), 'la URL rota de la galería cae al placeholder');
const filasVis = await page.locator('.fi-tabla tbody tr').count();
check(filasVis === visitas.filter((v) => v.inmuebleId === mch2._id).length, 'tabla de visitas con estado y observaciones', `${filasVis} filas`);
check((await page.getByRole('button', { name: 'Imprimir / Guardar PDF' }).count()) === 1 && (await page.getByRole('button', { name: 'Volver' }).count()) === 1, 'botones «Imprimir / Guardar PDF» y «Volver»');
check((await page.title()).startsWith('Ficha INM-MCH-002'), 'título del documento (nombre por defecto del PDF)', await page.title());

console.log('== Estilos de impresión (y modo oscuro) ==');
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
const fondoOscuro = await page.evaluate(() => getComputedStyle(document.querySelector('.fi-hoja')).backgroundColor);
check(fondoOscuro !== 'rgb(255, 255, 255)', 'en pantalla con modo oscuro la hoja es oscura', fondoOscuro);
await page.emulateMedia({ media: 'print' });
const imp = await page.evaluate(() => {
  const cs = (s) => (document.querySelector(s) ? getComputedStyle(document.querySelector(s)) : null);
  return {
    navbar: cs('app-navbar')?.display,
    tabbar: cs('app-tab-bar')?.display,
    barra: cs('.fi-barra')?.display,
    fondoBody: cs('body').backgroundColor,
    texto: cs('.fi-hoja').color,
    fondoHoja: cs('.fi-hoja').backgroundColor,
    fondoBadge: cs('.fi-tabla .badge')?.backgroundColor,
    sombra: cs('.fi-hoja').boxShadow,
    blur: [...document.querySelectorAll('.glass')].map((e) => getComputedStyle(e).backdropFilter).filter((b) => b !== 'none').length,
    avoid: ['.fi-sec', '.fi-of', '.fi-galeria', '.fi-visitas', '.fi-tabla tr', '.fi-galeria img'].map((s) => getComputedStyle(document.querySelector(s)).breakInside),
  };
});
check(imp.navbar === 'none' && imp.tabbar === 'none' && imp.barra === 'none', 'sin navbar, tab bar ni botones al imprimir');
check(imp.fondoBody === 'rgb(255, 255, 255)' && imp.texto === 'rgb(29, 29, 31)', 'impresión en claro aunque el modo oscuro esté activo', `${imp.fondoBody} / ${imp.texto}`);
check(imp.fondoHoja === 'rgba(0, 0, 0, 0)' && imp.fondoBadge === 'rgba(0, 0, 0, 0)' && imp.sombra === 'none' && imp.blur === 0, 'sin fondos de color, sombras ni glass');
check(imp.avoid.every((v) => v === 'avoid'), 'break-inside: avoid en bloques, tablas e imágenes', imp.avoid.join(','));
await page.emulateMedia({ media: 'screen' });
await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));

console.log('== Las 18 fichas caben en ≤ 2 páginas A4 ==');
await mkdir(TMP, { recursive: true });
const largas = [];
let maxPag = 0;
for (const i of inmuebles) {
  await page.goto(`${WEB}/reportes/ficha/${i._id}`);
  await page.locator('.fi-hoja .fi-cab').waitFor();
  await imagenesListas(page);
  await page.emulateMedia({ media: 'print' });
  const f = path.join(TMP, `${i.referencia}.pdf`);
  await page.pdf({ path: f, format: 'A4', preferCSSPageSize: true });
  const n = await paginas(f);
  maxPag = Math.max(maxPag, n);
  if (n > 2) largas.push(`${i.referencia}:${n}`);
  await page.emulateMedia({ media: 'screen' });
}
check(!largas.length, `todas las fichas ≤ 2 páginas (máx. ${maxPag})`, largas.join(', '));

console.log('== Id inexistente ==');
await page.goto(`${WEB}/reportes/ficha/000000000000000000000000`);
check(await esperar(() => page.getByText('Inmueble no encontrado').isVisible()), 'id válido pero inexistente → «Inmueble no encontrado»');
await page.goto(`${WEB}/reportes/ficha/no-existe`);
check(await esperar(() => page.getByText('Inmueble no encontrado').isVisible()), 'id con formato inválido → «Inmueble no encontrado»');

console.log('== /reportes: selector de ficha ==');
await page.goto(`${WEB}/reportes`);
await page.locator('#rp-inmueble').fill('MCH-001');
await page.locator('#rp-inmueble').press('Enter');
await page.getByRole('button', { name: 'Abrir ficha' }).click();
check(await esperar(() => page.url().endsWith(`/reportes/ficha/${mch1._id}`)), 'abre la ficha del inmueble elegido');
await page.locator('.fi-cab').waitFor();
await page.getByRole('button', { name: 'Volver' }).click();
check(await esperar(() => /\/reportes(\?|$)/.test(page.url())), '«Volver» regresa a Reportes');

console.log('== Resumen filtrable ==');
await page.goto(`${WEB}/reportes`);
await page.locator('.rp-tabla tbody tr').first().waitFor();
check((await page.locator('app-panel-filtros #cf-ciudad').count()) === 1, 'reutiliza el panel de filtros de Consultas');
await page.selectOption('#cf-ciudad', 'Machala');
const machala = inmuebles.filter((i) => i.ciudad === 'Machala');
check(await esperar(async () => (await page.locator('.rp-tabla tbody tr').count()) === machala.length), 'filtra por ciudad', `${machala.length} filas`);
const cols = await page.locator('.rp-tabla thead th').allInnerTexts();
check(['REFERENCIA', 'TIPO', 'CIUDAD', 'MODALIDAD', 'VENTA', 'CANON', 'SUPERFICIE', 'ESTADO', 'OFICINA'].every((c, n) => cols[n]?.toUpperCase() === c), 'columnas pedidas', cols.join(' | '));
const ventas = machala.filter((i) => i.modalidad !== 'alquiler').map((i) => i.precio.venta);
const canones = machala.filter((i) => i.modalidad !== 'venta').map((i) => i.precio.alquilerMensual);
const esperado = {
  suma: ventas.reduce((a, b) => a + b, 0),
  prom: Math.round(ventas.reduce((a, b) => a + b, 0) / ventas.length),
  canon: Math.round(canones.reduce((a, b) => a + b, 0) / canones.length),
  sup: machala.reduce((a, i) => a + i.superficie, 0),
};
const tot = await page.locator('.rp-total').innerText();
const tarjetas = await page.locator('.rp-totales dd').allInnerTexts();
check(tot.includes(`${machala.length} inmuebles`) && dinero(tarjetas[1]) === esperado.suma && dinero(tarjetas[2].split('(')[0]) === esperado.prom && dinero(tarjetas[3].split('(')[0]) === esperado.canon && dinero(tarjetas[4]) === esperado.sup, 'fila de totales: cantidad, suma y promedio de venta, promedio de canon, superficie', `${tarjetas.map((t) => t.replace(/\s+/g, ' ')).join(' | ')}`);
check(await esperar(() => page.url().includes('ciudad=Machala')), 'filtros en la URL');

await page.selectOption('#rp-agrupar', 'tipo');
const tiposMachala = new Set(machala.map((i) => i.tipo)).size;
check(await esperar(async () => (await page.locator('.rp-subtotal').count()) === tiposMachala), 'subtotales por tipo', `${tiposMachala} grupos`);
await page.locator('.rp-filtros').evaluate((d) => (d.open = true));
await page.selectOption('#cf-ciudad', '');
await page.selectOption('#rp-agrupar', 'ciudad');
const ciudades = new Set(inmuebles.map((i) => i.ciudad)).size;
check(await esperar(async () => (await page.locator('.rp-subtotal').count()) === ciudades), 'subtotales por ciudad', `${ciudades} grupos`);
const subGye = await page.locator('.rp-subtotal', { hasText: 'Guayaquil' }).innerText();
const gye = inmuebles.filter((i) => i.ciudad === 'Guayaquil');
check(subGye.includes(`${new Intl.NumberFormat('es-EC').format(gye.reduce((a, i) => a + i.superficie, 0))} m²`), 'subtotal de Guayaquil correcto (superficie)', subGye.replace(/\s+/g, ' '));
check(await esperar(() => page.url().includes('agrupar=ciudad')), 'agrupación en la URL');

console.log('== Filtros independientes de Consultas ==');
await page.locator('nav').getByRole('link', { name: 'Consultas', exact: true }).first().click();
await page.locator('.cs-contador strong').waitFor();
check(Number(await page.locator('.cs-contador strong').innerText()) === inmuebles.length, 'los filtros de Reportes no se aplican en Consultas');
await page.selectOption('#cf-tipo', 'villa');
await page.locator('nav').getByRole('link', { name: 'Reportes', exact: true }).first().click();
await page.getByRole('button', { name: 'Usar los filtros de Consultas' }).click();
check(await esperar(async () => (await page.locator('.rp-tabla tbody tr:not(.rp-grupo__titulo):not(.rp-subtotal)').count()) === inmuebles.filter((i) => i.tipo === 'villa').length), '«Usar los filtros de Consultas» los copia al resumen');
await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();

console.log('== Exportación ==');
await page.goto(`${WEB}/reportes?ciudad=Machala`);
await page.locator('.rp-tabla tbody tr').first().waitFor();
const [dCsv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV', exact: true }).click()]);
check(dCsv.suggestedFilename() === `inmuebles_${hoy}.csv`, 'nombre con fecha', dCsv.suggestedFilename());
const bytes = await readFile(await dCsv.path());
const csv = bytes.toString('utf8');
const lineas = csv.replace(/^﻿/, '').trim().split('\r\n');
check(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, 'UTF-8 con BOM');
check(lineas[0].split(';').length === 12 && lineas[0].includes('Cantón') && lineas[0].includes('Superficie (m²)'), 'separador «;» y tildes correctas', lineas[0]);
check(lineas.length === machala.length + 1 && csv.includes('Puerto Bolívar'), 'una línea por inmueble filtrado', `${lineas.length - 1} filas`);
const [dJson] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSON', exact: true }).click()]);
const json = JSON.parse(await readFile(await dJson.path(), 'utf8'));
check(dJson.suggestedFilename() === `inmuebles_${hoy}.json` && json.inmuebles.length === machala.length && json.totales.cantidad === machala.length && json.filtros.ciudad === 'Machala', 'JSON con inmuebles, totales y filtros', dJson.suggestedFilename());

console.log('== Impresión del resumen ==');
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
await page.emulateMedia({ media: 'print' });
const ri = await page.evaluate(() => ({
  filtros: getComputedStyle(document.querySelector('.rp-filtros')).display,
  barra: getComputedStyle(document.querySelector('.rp-barra')).display,
  ficha: getComputedStyle(document.querySelector('.rp-ficha')).display,
  cabecera: getComputedStyle(document.querySelector('.rp-impreso')).display,
  fondo: getComputedStyle(document.body).backgroundColor,
}));
check(ri.filtros === 'none' && ri.barra === 'none' && ri.ficha === 'none' && ri.cabecera === 'flex', 'al imprimir: sin filtros ni botones, con encabezado de la agencia');
check(ri.fondo === 'rgb(255, 255, 255)', 'resumen impreso en claro con modo oscuro activo');
const fRes = path.join(TMP, 'resumen.pdf');
await page.pdf({ path: fRes, format: 'A4', preferCSSPageSize: true });
check((await paginas(fRes)) >= 1, 'el resumen se imprime a PDF', `${await paginas(fRes)} página(s)`);
await page.emulateMedia({ media: 'screen' });
await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));

console.log('== Favoritos ==');
await page.goto(`${WEB}/catalogo`);
await page.evaluate(() => localStorage.removeItem('ig360:favoritos'));
await page.reload();
await page.locator('app-inmueble-card').first().waitFor();
await page.getByRole('button', { name: 'Solo favoritos' }).click();
check(await esperar(() => page.getByText('Aún no tienes favoritos').isVisible()), 'estado vacío sin favoritos');
await page.getByRole('button', { name: 'Solo favoritos' }).click();
// Fase 2: con 25 inmuebles, INM-MCH-00x ya no está en la primera página → se filtra por «MCH».
await page.locator('app-search-box input').fill('MCH');
await page.getByRole('button', { name: 'Añadir a favoritos: INM-MCH-001' }).click();
await page.getByRole('button', { name: 'Añadir a favoritos: INM-MCH-002' }).click();
check(await esperar(async () => (await page.locator('.navbar__fav-n').innerText()) === '2'), 'contador en la navbar', await page.locator('.navbar__fav').getAttribute('aria-label'));
await page.getByRole('button', { name: /Solo favoritos/ }).click();
check(await esperar(async () => (await page.locator('app-inmueble-card').count()) === 2), 'filtro «Solo favoritos» en el catálogo');
await page.getByRole('button', { name: /Solo favoritos/ }).click();
await page.reload();
await page.locator('.navbar__fav').click();
check(await esperar(() => page.url().includes('favoritos=1')), 'el corazón de la navbar abre el catálogo filtrado');
check(await esperar(async () => (await page.locator('app-inmueble-card').count()) === 2 && (await page.getByRole('button', { name: /Solo favoritos/ }).getAttribute('aria-pressed')) === 'true'), 'persisten tras recargar (localStorage)');

console.log('== Móvil (390 px) ==');
const movil = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const pm = await movil.newPage();
for (const ruta of ['/reportes', `/reportes/ficha/${mch2._id}`, '/catalogo']) {
  await pm.goto(WEB + ruta);
  await pm.waitForLoadState('networkidle');
  await pm.waitForTimeout(800);
  check((await pm.evaluate(() => document.documentElement.scrollWidth)) <= 390, `sin scroll horizontal en ${ruta.split('/').slice(0, 3).join('/')}`);
}
await movil.close();

const reales = errores.filter((e) => !/status of (404|400)/.test(e));
check(!reales.length, 'sin errores en consola', reales.slice(0, 3).join(' | '));
await browser.close();
console.log(`\nResultado: ${ok} OK · ${fallos} fallidas`);
process.exitCode = fallos ? 1 : 0;
