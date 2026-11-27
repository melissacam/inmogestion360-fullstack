// Prueba E2E de la Fase B (sin capturas): login, sesión, guardas por rol, menú según rol, 401 → login, catálogo público.
// Requiere API + web en marcha y la semilla recién cargada. Se ejecuta con `npm run pruebas`.
import { chromium } from 'playwright-core';
import { API, CLAVE_SESION, USUARIOS, password, scriptSesion } from './sesion.mjs';

const WEB = 'http://localhost:4200';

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
const enlacesNav = async (page) => (await page.locator('app-navbar .navbar__link').allInnerTexts()).map((t) => t.trim());

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const nuevaPagina = async (opciones = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-EC', reducedMotion: 'reduce', ...opciones });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  return { ctx, page };
};
const login = async (page, rol, clave = password(rol)) => {
  await page.locator('#login-email').fill(USUARIOS[rol]);
  await page.locator('#login-password').fill(clave);
  await page.getByRole('button', { name: 'Entrar' }).click();
};

console.log('== Visitante sin sesión: catálogo público ==');
{
  const { ctx, page } = await nuevaPagina();
  await page.goto(WEB + '/');
  check(await esperar(() => page.url().endsWith('/catalogo')), "'' lleva al catálogo sin sesión", page.url());
  check(await esperar(async () => (await page.locator('app-inmueble-card').count()) > 0), 'el catálogo carga inmuebles sin token');
  const nav = await enlacesNav(page);
  check(nav.length === 1 && nav[0] === 'Catálogo', 'menú del visitante: sólo Catálogo', nav.join(' · '));
  check(await page.getByRole('link', { name: 'Iniciar sesión' }).isVisible(), 'botón «Iniciar sesión» visible');
  await page.locator('app-inmueble-card a').first().click();
  check(await esperar(() => page.locator('h1').first().isVisible()), 'detalle del inmueble accesible');
  check(await esperar(async () => (await page.locator('#det-of-t').count()) === 1), 'muestra la oficina responsable');
  check((await page.locator('#det-prop-t').count()) === 0 && (await page.locator('#det-visitas').count()) === 0, 'oculta propietario y visitas al público');
  await page.goto(WEB + '/dashboard');
  check(await esperar(() => page.url().includes('/login?returnUrl=%2Fdashboard')), 'ruta protegida → /login con returnUrl', page.url());
  check(await page.getByText('Inicie sesión para continuar').isVisible(), 'aviso de inicio de sesión requerido');
  await ctx.close();
}

console.log('== Login: validaciones, error del servidor y returnUrl ==');
{
  const { ctx, page } = await nuevaPagina();
  await page.goto(WEB + '/login?returnUrl=%2Fvisitas');
  await page.getByRole('button', { name: 'Entrar' }).click();
  check(await esperar(() => page.getByText('El correo electrónico es obligatorio').isVisible()), 'correo vacío → error en el campo');
  check(await page.getByText('La contraseña es obligatoria').isVisible(), 'contraseña vacía → error en el campo');
  await page.locator('#login-email').fill('no-es-correo');
  await page.locator('#login-email').blur();
  check(await esperar(() => page.getByText(/Correo electrónico inválido/).isVisible()), 'formato de correo validado en el cliente');
  await login(page, 'admin', 'Incorrecta#2026x');
  check(await esperar(() => page.getByRole('alert').getByText('Credenciales inválidas').isVisible()), 'contraseña incorrecta → mensaje genérico del servidor');
  check((await page.locator('#login-password').inputValue()) === '', 'la contraseña se vacía tras el error');
  await login(page, 'admin');
  check(await esperar(() => page.url().endsWith('/visitas')), 'tras entrar vuelve a returnUrl (/visitas)', page.url());
  check(await esperar(() => page.locator('.navbar__user').getByText('Administrador').isVisible()), 'navbar: nombre y rol del usuario');
  const nav = await enlacesNav(page);
  check(nav.length === 7, 'menú del administrador: 7 secciones (con Back Office)', nav.join(' · '));
  const almacen = await page.evaluate((k) => ({ ses: sessionStorage.getItem(k), local: Object.keys(localStorage).filter((x) => /sesion|token/i.test(x)) }), CLAVE_SESION);
  check(!!almacen.ses && JSON.parse(almacen.ses).accessToken.split('.').length === 3, 'token en sessionStorage (JWT)');
  check(almacen.local.length === 0, 'nada de la sesión en localStorage');
  await page.reload();
  check(await esperar(() => page.locator('.navbar__user').isVisible()), 'la sesión sobrevive a F5 (misma pestaña)');

  // Gestión de usuarios (sólo admin)
  await page.goto(WEB + '/mantenimiento/usuarios');
  check(await esperar(async () => (await page.locator('app-usuarios-lista tbody tr').count()) === 6), 'Mantenimiento › Usuarios: 6 usuarios de la semilla');
  check(await page.locator('.segmented').getByText('Usuarios').isVisible(), 'pestaña Usuarios visible para el admin');
  const propia = page.locator('tbody tr', { hasText: USUARIOS.admin });
  check(await propia.getByRole('button', { name: /Eliminar a/ }).isDisabled(), 'no puede eliminarse a sí mismo (botón deshabilitado)');
  check(await esperar(async () => !(await page.locator('tbody').innerText()).includes('passwordHash')), 'la tabla no expone hashes');

  // Alta con contraseña débil (rechazada en el cliente) y válida; después, baja
  const email = `e2e.${Date.now()}@inmogestion360.ec`;
  await page.getByRole('button', { name: 'Nuevo usuario' }).click();
  await page.locator('#u-nombres').fill('Usuario E2E');
  await page.locator('#u-email').fill(email);
  await page.locator('#u-oficina').selectOption({ index: 1 });
  await page.locator('#u-password').fill('debil');
  await page.getByRole('button', { name: 'Guardar' }).click();
  check(await esperar(() => page.getByText(/mínimo 12 caracteres/).isVisible()), 'contraseña débil → política mostrada en el campo');
  await page.locator('#u-password').fill(`E2e#Prueba${Date.now()}`);
  await page.getByRole('button', { name: 'Guardar' }).click();
  check(await esperar(async () => (await page.locator('tbody tr', { hasText: email }).count()) === 1), 'usuario creado y listado');
  await page.locator('tbody tr', { hasText: email }).getByRole('button', { name: /Eliminar a/ }).click();
  await page.locator('app-confirm-dialog').getByRole('button', { name: 'Eliminar' }).click();
  check(await esperar(async () => (await page.locator('tbody tr', { hasText: email }).count()) === 0), 'usuario eliminado');

  // Cerrar sesión
  await page.getByRole('button', { name: 'Cerrar sesión' }).first().click();
  check(await esperar(() => page.url().endsWith('/login')), 'cerrar sesión → /login');
  check((await page.evaluate((k) => sessionStorage.getItem(k), CLAVE_SESION)) === null, 'sessionStorage limpio');
  await page.goto(WEB + '/mantenimiento');
  check(await esperar(() => page.url().includes('/login?returnUrl=%2Fmantenimiento')), 'tras salir, las rutas vuelven a exigir login');
  await ctx.close();
}

console.log('== Agente: permisos del personal sin gestión de usuarios ==');
{
  const { ctx, page } = await nuevaPagina();
  await page.goto(WEB + '/login');
  await login(page, 'agente');
  check(await esperar(() => page.url().endsWith('/dashboard')), 'agente → /dashboard');
  check(await esperar(() => page.locator('.navbar__user').getByText('Agente').isVisible()), 'rol «Agente» visible');
  await page.goto(WEB + '/mantenimiento/oficinas');
  check(await esperar(async () => (await page.locator('app-oficinas-lista tbody tr').count()) > 0), 'el agente consulta las oficinas');
  check((await page.getByRole('link', { name: 'Nueva oficina' }).count()) === 0, 'sin «Nueva oficina» (sólo admin)');
  check((await page.locator('.segmented').getByText('Usuarios').count()) === 0, 'sin pestaña Usuarios');
  await page.goto(WEB + '/mantenimiento/usuarios');
  check(await esperar(() => page.getByText('no tiene acceso a esa sección').isVisible()), '/mantenimiento/usuarios → aviso de acceso restringido');
  check(await esperar(() => page.url().endsWith('/dashboard')), '… y vuelve a su inicio', page.url());
  await ctx.close();
}

console.log('== Arrendatario: sólo catálogo y su cuenta ==');
{
  const { ctx, page } = await nuevaPagina();
  await page.goto(WEB + '/login');
  await login(page, 'arrendatario');
  check(await esperar(() => page.url().endsWith('/mi-cuenta')), 'arrendatario → /mi-cuenta');
  check(await esperar(() => page.getByRole('heading', { name: 'Mi cuenta' }).isVisible()), 'página Mi cuenta');
  const nav = await enlacesNav(page);
  check(nav.join(',') === 'Catálogo,Mi cuenta', 'menú del arrendatario: Catálogo y Mi cuenta', nav.join(' · '));
  await page.goto(WEB + '/visitas');
  check(await esperar(() => page.url().endsWith('/mi-cuenta')), '/visitas → redirigido a su cuenta', page.url());
  // Cambio de contraseña: la actual incorrecta → error del servidor en el campo
  await page.locator('#c-actual').fill('NoEsLaActual#2026');
  await page.locator('#c-nueva').fill('Nueva#Clave2026x');
  await page.locator('#c-confirmar').fill('Nueva#Clave2026y');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  check(await esperar(() => page.getByText('Las contraseñas no coinciden').isVisible()), 'confirmación distinta → error en el cliente');
  await page.locator('#c-confirmar').fill('Nueva#Clave2026x');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  check(await esperar(() => page.getByText('La contraseña actual no es correcta').isVisible()), 'contraseña actual incorrecta → error del servidor en el campo');
  const r = await fetch(`${API}/clientes`, { headers: { Authorization: `Bearer ${await page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)).accessToken, CLAVE_SESION)}` } });
  check(r.status === 403, 'la API rechaza al arrendatario en /clientes (403)', r.status);
  await ctx.close();

  // Móvil: la tab bar también se filtra por rol
  const movil = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pm = await movil.newPage();
  await pm.goto(WEB + '/login');
  await login(pm, 'arrendatario');
  check(await esperar(async () => (await pm.locator('app-tab-bar .tabbar__item').count()) === 2), 'tab bar móvil del arrendatario: 2 pestañas');
  await movil.close();
}

console.log('== Token inválido o caducado → 401 → login con returnUrl ==');
{
  const { ctx, page } = await nuevaPagina();
  const falsa = { accessToken: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.firma-falsa', tokenType: 'Bearer', expiraEn: new Date(Date.now() + 3600e3).toISOString(), usuario: { _id: 'x', email: USUARIOS.admin, nombres: 'Sesión Falsa', rol: 'admin', oficinaId: null, oficina: null, arrendatarioId: null, ultimoAcceso: null } };
  await ctx.addInitScript(scriptSesion(falsa));
  await page.goto(WEB + '/mantenimiento/clientes');
  check(await esperar(() => page.getByText(/Su sesión expiró o ya no es válida/).isVisible()), 'aviso de sesión finalizada');
  check(await esperar(() => page.url().includes('/login?returnUrl=%2Fmantenimiento%2Fclientes')), 'la API responde 401 → /login conservando la URL', page.url());
  check((await page.locator('app-toast-container').getByText('No se pudieron cargar').count()) === 0, 'un único aviso (sin errores por colección)');
  await ctx.close();
}

await browser.close();
console.log(`\nResultado: ${ok} OK · ${fallos} fallidas`);
process.exitCode = fallos ? 1 : 0;
