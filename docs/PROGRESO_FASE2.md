# InmoGestión 360 · Progreso de la Fase 2 Full Stack

Documento de traspaso: sirve para retomar el trabajo en otra sesión. Se actualiza al cerrar cada fase.

- **Instrucciones completas:** `PROMPT_FASE2_FullStack.md`, en la carpeta padre `P1H1-Angular-Moviliarios/` (fuera del repositorio porque contiene la URI de Atlas con credenciales).
- **Método (alcance reducido, 26-nov-2026):** se implementa sólo lo mínimo de la guía; las fases C–H se hacen seguidas: al cerrar cada una se compila, se hace commit y se actualiza este archivo. Sin throttler nuevo, tareas programadas, PDF ni migración de pantallas de la Fase 1 a Material. Las capturas se toman sólo en la Fase H.
- **Fase 1 (entregable anterior):** `../inmogestion360/`. No se modifica.

## Estado

| Fase | Contenido | Estado | Commit |
|---|---|---|---|
| A | Backend NestJS (config, Mongoose, ValidationPipe, filtro de errores, Swagger, paginación) + migración de los módulos de la Fase 1; front de la Fase 1 funcionando contra `/api/v1` | ✅ Completa (26-nov-2026) | `feat(fase-a)` |
| B | Auth JWT, usuarios, roles, guards, bcrypt, throttler; login, guardas y menú por rol en el front | ✅ Completa (26-nov-2026) | `feat(fase-b)` |
| C | Arrendatarios (CRUD + historial), contratos (activar/renovar/finalizar/cancelar en transacción), solapamiento 409, estado del inmueble; esquemas de pagos y garantías (cuotas y garantía se generan al activar) | ✅ Completa (26-nov-2026) | `feat(fase-c)` |
| D | Pagos (`/pagos`, abonos ≤ saldo, vencido calculado al consultar) y garantías (`/garantias`, descuentos con justificación, devoluciones ≤ saldo, historial) | ✅ Completa (26-nov-2026) | `feat(fase-d)` |
| E | Imágenes por API (`/inmuebles/:id/imagenes`: jpg/png/webp con firma real, 5 MB, principal, borrar) servidas en `/uploads` | ✅ Completa (26-nov-2026) | `feat(fase-e)` |
| F | Back Office `/admin` con Angular Material (sidenav, mat-table con paginación del servidor, diálogos, datepicker, snackbar, chips, confirmaciones) + portal del arrendatario en `/mi-cuenta` | ✅ Completa (26-nov-2026) | `feat(fase-f)` |
| G | `GET /dashboard` (KPIs + 5 series), `/consultas/*` (10 casos 13.1), `/reportes/:tipo/excel` (exceljs, 6 reportes); pantallas en el Back Office | ✅ Completa (26-nov-2026) | `feat(fase-g)` |
| H | Semilla ampliada, Postman (newman 27/27), README, informe (resumen Fase 2), `diagrama-clases-fase2.png`, 16 capturas en `docs/capturas/fase2/` | ✅ Completa (26-nov-2026) | `docs(fase-h)` |

## Decisiones tomadas

| Decisión | Motivo |
|---|---|
| **NestJS 12 en ESM** (`"type": "module"`, imports con `.js`) | Plantilla oficial de Nest 12; mismo sistema de módulos que el resto del proyecto |
| **Mongoose 9** (`@nestjs/mongoose` 12) | Versión actual; la Fase 1 usaba la 8. Sin cambios de esquema necesarios |
| Estado de inmueble **`inactivo` → `mantenimiento`** | RF-17 (estados: disponible, reservado, alquilado, vendido, mantenimiento) |
| **Vitest + supertest** para las e2e de NestJS (no Jest) | El enunciado admite "o equivalente"; Vitest viene en la plantilla de Nest 12 y funciona nativo con ESM. Documentado en `INFORME_TECNICO.md` |
| Se elimina `@nestjs/observe` de la plantilla | Telemetría de un servicio externo; no se necesita |
| `ModelosModule` global registra todos los esquemas | Las reglas cruzan dominios (oficinas↔inmuebles↔visitas) |
| Formato de error `{ statusCode, error, code, message, details?, path, timestamp }` | Pedido por el enunciado; `code` conserva los códigos estables de la Fase 1 que usa el front |
| Prefijo `/api/v1`; Swagger en `/api/docs` (fuera del prefijo) | Enunciado |
| `configurarApp()` compartido por `main.ts` y las e2e | Las pruebas levantan la app exactamente como en producción |
| Front: `CrudApi.listar()` recorre las páginas (`limit=100`); `listarPagina()` para el Back Office | Los stores con signals de la Fase 1 trabajan con la colección completa |
| Se retira la caché offline de datos de negocio | Enunciado §0: la BD es la única fuente de verdad. Aviso «Sin conexión» sin datos; se borran las claves `ig360:cache:*` |
| Corrección en `combo-busqueda`: Enter elige la primera coincidencia si no hay opción activa | Fallo latente de la Fase 1 que aparecía al escribir antes de que llegaran los datos de la API |
| **Fase B:** JWT HS256 (`sub`, `rol`, `oficinaId?`, `arrendatarioId?`), 8 h; bcrypt coste 12 | Enunciado (coste ≥ 10) |
| Política de contraseñas ≥ 12 con mayúscula, minúscula, número y símbolo (también para la semilla) | Pedido por la usuaria; validado en DTO y en el front |
| Throttler de login: 5/min por **IP + correo** | Frena fuerza bruta por cuenta sin bloquear a toda la red del aula |
| Ruta protegida sin `@Roles()` → sólo personal (admin/agente) | Seguro por defecto: el arrendatario nunca entra en un recurso nuevo por omisión |
| `JwtStrategy` recarga el usuario de la BD en cada petición | Desactivar un usuario corta su acceso al instante |
| Catálogo (`GET /inmuebles`, `/inmuebles/:id`) y oficinas en lectura: públicos; sin `propietarioId`/`propietario` para anónimos y arrendatarios | Enunciado: catálogo público; el propietario es dato personal |
| Token en memoria (signal) + `sessionStorage` | Sobrevive a F5, muere al cerrar la pestaña; justificado en el informe (frente a localStorage y cookie httpOnly) |
| Usuarios en Mantenimiento › Usuarios (sólo admin) | Demuestra el menú por rol ya en la Fase B; el Back Office Material llega en la Fase F |
| `.env`: contraseñas **entre comillas** | dotenv trata `#` sin comillas como comentario (documentado en `.env.example`) |
| `tsconfig.build.json` con `incremental: false` | Un `.tsbuildinfo` desfasado con `deleteOutDir` dejaba `dist/` vacío |
| E2E de Playwright de la Fase 1 se ejecutan como admin (`tests/e2e/sesion.mjs`) | La API exige JWT; la contraseña se lee de `backend/.env` sin imprimirse |
| Carreras de carga corregidas en el front: Enter en `combo-busqueda` antes de que lleguen las opciones; revalidación de unicidad al cargar el store (`FormularioBase`); botón «Abrir ficha» con signal | Los datos llegan algo más tarde con la sesión (recarga de stores + verificación del usuario por petición) |
| Al ejecutar `npm run pruebas` varias veces seguidas, el throttler puede devolver 429 al login del admin | Es el comportamiento pedido (5/min por IP+correo): esperar 1 minuto entre baterías |

## Cómo verificar (estado actual)

```bash
npm run build                      # backend (nest build) + frontend (ng build)
npm run check:db                   # conexión a inmogestion360_fs
npm run seed                       # 4 oficinas · 6 propietarios · 8 clientes · 18 inmuebles · 15 visitas · 6 usuarios
npm run test:e2e                   # e2e NestJS (Vitest + supertest): 27/27 (Fase A + auth)
npm run dev                        # en otra terminal: npm run pruebas → 372 OK · 0 fallidas
```

Resultado al cerrar la Fase A: humo de la API 69 · fase2-4 45 · fase5 51 · fase6 55 · fase7 45 · fase8 54 → **319 OK · 0 fallidas**.

Resultado al cerrar la Fase B: humo de la API 74 · fase2-4 45 · fase5 51 · fase6 55 · fase7 45 · fase8 54 · **faseB-auth 48** → **372 OK · 0 fallidas**; e2e NestJS (Vitest) **27/27**.

Usuarios de la semilla (contraseñas = `SEED_PASSWORD_*` de `backend/.env`, no se escriben aquí): `admin@` y `gerencia@` (admin) · `agente.machala@` (OF-MCH) y `agente.guayaquil@` (OF-GYE) · `arrendatario1@` y `arrendatario2@` — todos `@inmogestion360.ec`.

## Pendientes conocidos (para fases posteriores)

- **Fase C:** enlazar `arrendatario1@`/`arrendatario2@` con su ficha (`arrendatarioId`); aplicar `filtroPorArrendatario` / `asegurarAccesoArrendatario` (`backend/src/auth/alcance.ts`) en contratos; `@Roles` de arrendatarios y contratos según la tabla del informe.
- **Fase F:** el portal `/mi-cuenta` ya existe (perfil + contraseña): añadir contratos, estado de cuenta, pagos y garantía. La gestión de usuarios pasa al Back Office con Angular Material.
- **Fase H:** reescribir el README completo (todavía describe dependencias de la Fase 1), completar la justificación de tecnologías del informe y adaptar `scripts/capturas.mjs` (la escena «modo sin conexión» aún asume la caché de la Fase 1).
- Avisos de oxlint `no-misused-spread` en servicios (DTO → objeto plano para Mongoose): son intencionados.

## Estado final

Todas las fases (A–H) están completas. Verificación al cierre:

- `npm run build`: compilan el backend y el frontend.
- `npm run test:e2e`: 27/27.
- `npm run pruebas`: humo 73 + E2E 298 = **371 OK · 0 fallidas**. Las aserciones de la Fase 1 que contaban 6 enlaces en el menú y ≤ 24 inmuebles se adaptaron al menú con «Back Office» y a los 25 inmuebles.
- Newman: 27 peticiones y 27 aserciones correctas.
- Los 10 casos 13.1 devuelven resultados con la semilla.
- No hay credenciales en el árbol ni en el historial de git.

Semilla: 5 oficinas · 10 propietarios · 8 clientes · 25 inmuebles · 20 visitas · 15 arrendatarios · 20 contratos (11 activos, 3 vencen en ≤ 30 días; 4 finalizados, 1 renovado; 2 cancelados; 3 pendientes) · 195 pagos · 16 garantías · 6 usuarios (`arrendatario1@` → Lucía Torres y `arrendatario2@` → Mateo Rivas, enlazados).

Corrección hecha durante las capturas: `MatDialog` y el `Dialog` del CDK se registran en la ruta del Back Office. Sin eso, los diálogos se creaban con el inyector raíz y el datepicker no encontraba el `DateAdapter`.

**Pendiente de la usuaria:** crear el repositorio vacío `inmogestion360-fullstack` en GitHub (cuenta melissacam) y subir el código con `git remote add origin https://github.com/melissacam/inmogestion360-fullstack.git` + `git push -u origin main`.
