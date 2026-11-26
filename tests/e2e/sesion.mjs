// Sesión para las pruebas E2E (Fase B): desde que la API exige JWT, las suites de la Fase 1 se ejecutan
// como administrador de la semilla. La contraseña se lee de backend/.env (nunca se escribe ni se imprime).
//
//   import { autenticar } from './sesion.mjs';   // inicia sesión y añade el Bearer a fetch() hacia la API
//   const browser = await chromium.launch(...);
//   autenticar(browser);                          // cada contexto del navegador arranca con la sesión en sessionStorage
import { fileURLToPath } from 'node:url';

export const API = 'http://localhost:3000/api/v1';
export const CLAVE_SESION = 'ig360:sesion';
export const USUARIOS = {
  admin: 'admin@inmogestion360.ec',
  agente: 'agente.machala@inmogestion360.ec',
  arrendatario: 'arrendatario1@inmogestion360.ec',
};

process.loadEnvFile(fileURLToPath(new URL('../../backend/.env', import.meta.url)));
export const password = (rol) =>
  ({ admin: process.env.SEED_PASSWORD_ADMIN, agente: process.env.SEED_PASSWORD_AGENTE, arrendatario: process.env.SEED_PASSWORD_ARRENDATARIO })[rol];

const fetchOriginal = globalThis.fetch;

/** POST /auth/login → { accessToken, expiraEn, usuario }. */
export async function iniciarSesion(rol = 'admin') {
  const r = await fetchOriginal(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: USUARIOS[rol], password: password(rol) }),
  });
  const cuerpo = await r.json();
  if (!r.ok) throw new Error(`No se pudo iniciar sesión como ${rol}: ${r.status} ${cuerpo.message}`);
  return cuerpo.data;
}

export const sesion = await iniciarSesion('admin');

// fetch() de Node hacia la API con el token del admin (salvo que la llamada traiga su propio Authorization).
globalThis.fetch = (url, init = {}) => {
  if (String(url).startsWith(API)) {
    const headers = new Headers(init.headers);
    if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${sesion.accessToken}`);
    init = { ...init, headers };
  }
  return fetchOriginal(url, init);
};

/** Script que deja la sesión en sessionStorage antes de que arranque la app (como tras un login + F5). */
export const scriptSesion = (s) => ({
  content: `try { if (!sessionStorage.getItem(${JSON.stringify(CLAVE_SESION)})) sessionStorage.setItem(${JSON.stringify(CLAVE_SESION)}, ${JSON.stringify(JSON.stringify(s))}); } catch {}`,
});

/** Todos los contextos que cree `browser` arrancan con la sesión del administrador. */
export function autenticar(browser, s = sesion) {
  const nuevoContexto = browser.newContext.bind(browser);
  browser.newContext = async (opciones) => {
    const ctx = await nuevoContexto(opciones);
    await ctx.addInitScript(scriptSesion(s));
    return ctx;
  };
  return browser;
}
