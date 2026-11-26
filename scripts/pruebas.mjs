// Ejecuta TODAS las pruebas y da el total: humo de la API (curl) + E2E de cada fase (Playwright, sin capturas).
// Requisitos: `npm run dev` en marcha (API :3000 + web :4200). Antes de cada suite se ejecuta `npm run seed`
// (las pruebas crean y borran datos) y al final se deja la semilla restaurada.
//
//   npm run pruebas                    → todas
//   npm run pruebas -- --solo=fase7    → sólo las suites cuyo nombre empieza por «fase7»
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const solo = process.argv.find((a) => a.startsWith('--solo='))?.split('=')[1];

const SUITES = [
  { nombre: 'humo-api (NestJS)', cmd: 'bash backend/scripts/smoke-test.sh' },
  { nombre: 'fase2-4-base', cmd: 'node tests/e2e/fase2-4-base.mjs' },
  { nombre: 'fase5-visitas', cmd: 'node tests/e2e/fase5-visitas.mjs' },
  { nombre: 'fase6-consultas', cmd: 'node tests/e2e/fase6-consultas.mjs' },
  { nombre: 'fase7-dashboard', cmd: 'node tests/e2e/fase7-dashboard.mjs' },
  { nombre: 'fase8-reportes', cmd: 'node tests/e2e/fase8-reportes.mjs' },
  { nombre: 'faseB-auth', cmd: 'node tests/e2e/faseB-auth.mjs' },
].filter((s) => !solo || s.nombre.startsWith(solo));

const ejecutar = (cmd) => spawnSync(cmd, { cwd: RAIZ, shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const sembrar = () => {
  const r = ejecutar('npm run seed');
  if (r.status !== 0) throw new Error('Falló npm run seed:\n' + r.stdout + r.stderr);
};

// ¿Está la app en marcha?
for (const [nombre, url] of [['API', 'http://localhost:3000/api/v1/health'], ['web', 'http://localhost:4200/']]) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(String(r.status));
  } catch {
    console.error(`✘ La ${nombre} no responde en ${url}. Arranca la app con «npm run dev».`);
    process.exit(1);
  }
}

const resultados = [];
for (const s of SUITES) {
  sembrar();
  const inicio = Date.now();
  const r = ejecutar(s.cmd);
  const salida = (r.stdout ?? '') + (r.stderr ?? '');
  const m = salida.match(/Resultado: (\d+) OK · (\d+) fallidas/);
  const okN = m ? Number(m[1]) : 0;
  const fallN = m ? Number(m[2]) : 1;
  resultados.push({ suite: s.nombre, ok: okN, fallidas: fallN, segundos: Math.round((Date.now() - inicio) / 1000) });
  console.log(`${fallN ? '✘' : '✔'} ${s.nombre}: ${okN} OK · ${fallN} fallidas (${resultados.at(-1).segundos} s)`);
  for (const linea of salida.split('\n').filter((l) => l.includes('✘'))) console.log('   ' + linea.trim());
  if (!m) console.log(salida.slice(-1500));
}
sembrar();

const total = resultados.reduce((a, r) => ({ ok: a.ok + r.ok, fallidas: a.fallidas + r.fallidas }), { ok: 0, fallidas: 0 });
console.log('\n| Suite | OK | Fallidas |\n|---|---:|---:|');
for (const r of resultados) console.log(`| ${r.suite} | ${r.ok} | ${r.fallidas} |`);
console.log(`| **Total** | **${total.ok}** | **${total.fallidas}** |`);
console.log('\nSemilla restaurada.');
process.exitCode = total.fallidas ? 1 : 0;
