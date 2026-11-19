// Genera docs/ESTRUCTURA.txt: árbol del proyecto sin node_modules, dist, .angular ni .git.
//   npm run estructura
import { readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXCLUIR = new Set(['node_modules', 'dist', '.angular', '.git', '.vscode']);
// Contenido generado que sólo se resume (se indica cuántos archivos hay)
const RESUMIR = new Set(['capturas']);

async function arbol(dir, prefijo = '') {
  const entradas = (await readdir(dir, { withFileTypes: true }))
    .filter((e) => !EXCLUIR.has(e.name) && !(e.isFile() && e.name === '.env'))
    .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name, 'es') : a.isDirectory() ? -1 : 1));
  const lineas = [];
  for (const [n, e] of entradas.entries()) {
    const ultima = n === entradas.length - 1;
    const rama = ultima ? '└── ' : '├── ';
    const sub = path.join(dir, e.name);
    if (e.isDirectory() && RESUMIR.has(e.name)) {
      const n = (await readdir(sub)).length;
      lineas.push(`${prefijo}${rama}${e.name}/  (${n} archivos)`);
    } else if (e.isDirectory()) {
      lineas.push(`${prefijo}${rama}${e.name}/`);
      lineas.push(...(await arbol(sub, prefijo + (ultima ? '    ' : '│   '))));
    } else {
      lineas.push(`${prefijo}${rama}${e.name}`);
    }
  }
  return lineas;
}

const lineas = await arbol(RAIZ);
const texto = [
  'InmoGestión 360 — estructura del proyecto',
  `(sin node_modules, dist, .angular, .git ni backend/.env · generado con «npm run estructura» el ${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date())})`,
  '',
  'inmogestion360/',
  ...lineas,
  '',
].join('\n');
await writeFile(path.join(RAIZ, 'docs/ESTRUCTURA.txt'), texto, 'utf8');
console.log(`✔ docs/ESTRUCTURA.txt (${lineas.length} entradas)`);
