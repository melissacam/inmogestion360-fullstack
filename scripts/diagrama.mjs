// Exporta docs/diagrama-clases.mmd a docs/diagrama-clases.svg y docs/diagrama-clases.png
// (fondo blanco, escala 3: nítido al insertarlo en Word).
// Renderiza con Mermaid 11 dentro del Edge instalado (playwright-core), sin descargar navegadores.
// Necesita conexión para cargar mermaid desde cdn.jsdelivr.net.
//   npm run diagrama
//   npm run diagrama -- --escala=2
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright-core';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOMBRE = process.argv.find((a) => a.startsWith('--nombre='))?.split('=')[1] ?? 'diagrama-clases';
const ORIGEN = path.join(RAIZ, `docs/${NOMBRE}.mmd`);
const escala = Number(process.argv.find((a) => a.startsWith('--escala='))?.split('=')[1] ?? 3);
const MERMAID = 'https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js';

const codigo = await readFile(ORIGEN, 'utf8');
const browser = await chromium.launch({ channel: process.argv.find((a) => a.startsWith('--canal='))?.split('=')[1] ?? 'msedge', headless: true });
const page = await browser.newPage({ deviceScaleFactor: escala, viewport: { width: 1600, height: 1000 } });
await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin: 0; background: #fff; }
  #lienzo { display: inline-block; padding: 32px; background: #fff; }
</style></head><body><div id="lienzo"></div></body></html>`);
await page.addScriptTag({ url: MERMAID });
const svg = await page.evaluate(async (texto) => {
  // eslint-disable-next-line no-undef
  const m = window.mermaid;
  m.initialize({
    startOnLoad: false,
    theme: 'base',
    securityLevel: 'strict',
    fontFamily: 'Segoe UI, Inter, Arial, sans-serif',
    themeVariables: {
      background: '#ffffff',
      primaryColor: '#eef3f8',
      primaryBorderColor: '#6b8cae',
      primaryTextColor: '#1d1d1f',
      lineColor: '#56789a',
      noteBkgColor: '#fbf6ec',
      noteBorderColor: '#d9c9b0',
      fontSize: '15px',
    },
    class: { useMaxWidth: false },
  });
  const { svg } = await m.render('diagrama', texto);
  const lienzo = document.getElementById('lienzo');
  lienzo.innerHTML = svg;
  // Mermaid pone width="100%" y max-width: el SVG se encogería al ancho de la ventana. Se fija su tamaño real.
  const el = lienzo.querySelector('svg');
  const [, , ancho, alto] = el.getAttribute('viewBox').split(/[\s,]+/).map(Number);
  el.setAttribute('width', String(Math.ceil(ancho)));
  el.setAttribute('height', String(Math.ceil(alto)));
  el.style.maxWidth = 'none';
  return { svg: lienzo.innerHTML, ancho: Math.ceil(ancho), alto: Math.ceil(alto) };
}, codigo).then(async (r) => {
  await page.setViewportSize({ width: r.ancho + 80, height: r.alto + 80 });
  return r.svg;
});
await writeFile(path.join(RAIZ, `docs/${NOMBRE}.svg`), svg);
await page.locator('#lienzo').screenshot({ path: path.join(RAIZ, `docs/${NOMBRE}.png`), omitBackground: false });
const caja = await page.locator('#lienzo').boundingBox();
console.log(`✔ docs/${NOMBRE}.svg y .png (${Math.round(caja.width * escala)}×${Math.round(caja.height * escala)} px, escala ${escala})`);
await browser.close();
