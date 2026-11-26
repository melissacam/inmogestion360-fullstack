# InmoGestión 360 · Progreso de la Fase 2 Full Stack

Documento de traspaso: sirve para retomar el trabajo en otra sesión. Se actualiza al cerrar cada fase.

- **Instrucciones completas:** `PROMPT_FASE2_FullStack.md`, en la carpeta padre `P1H1-Angular-Moviliarios/` (fuera del repositorio porque contiene la URI de Atlas con credenciales).
- **Método:** al cerrar cada fase se compila, se ejecutan las pruebas, se hace commit y se espera el «continuar» de la usuaria. Las capturas se toman sólo en la Fase H.
- **Fase 1 (entregable anterior):** `../inmogestion360/`. No se modifica.

## Estado

| Fase | Contenido | Estado | Commit |
|---|---|---|---|
| A | Backend NestJS (config, Mongoose, ValidationPipe, filtro de errores, Swagger, paginación) + migración de los módulos de la Fase 1; front de la Fase 1 funcionando contra `/api/v1` | ✅ Completa (26-nov-2026) | `feat(fase-a)` |
| B | Auth JWT, usuarios, roles, guards, bcrypt, throttler; login y guardas en el front | ⏳ Siguiente | |
| C | Arrendatarios, contratos (activar/renovar/finalizar/cancelar), disponibilidad, transacciones | Pendiente | |
| D | Pagos (abonos parciales, vencidos) y garantías con movimientos | Pendiente | |
| E | Imágenes por API (multipart, formato y tamaño) | Pendiente | |
| F | Back Office con Angular Material + portal del arrendatario | Pendiente | |
| G | Dashboard administrativo, consultas 13.1, reportes PDF/Excel | Pendiente | |
| H | Semilla con mínimos, Postman + newman, e2e, README, GitHub, informe, guía de sustentación, capturas | Pendiente | |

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

## Cómo verificar (estado actual)

```bash
npm run build                      # backend (nest build) + frontend (ng build)
npm run check:db                   # conexión a inmogestion360_fs
npm run seed                       # 4 oficinas · 6 propietarios · 8 clientes · 18 inmuebles · 15 visitas (semilla de la Fase 1)
npm run test:e2e                   # e2e NestJS (Vitest + supertest): 11/11
npm run dev                        # en otra terminal: npm run pruebas → 319 OK · 0 fallidas
```

Resultado al cerrar la Fase A: humo de la API 69 · fase2-4 45 · fase5 51 · fase6 55 · fase7 45 · fase8 54 → **319 OK · 0 fallidas**.

## Pendientes conocidos (para fases posteriores)

- **Fase B:** `JwtAuthGuard` global con `@Public()` (login, salud, catálogo público), `RolesGuard`, usuarios, throttler en `/auth/login`. El botón *Authorize* de Swagger ya está configurado. El front necesitará interceptor Bearer, login y guardas.
- **Fase H:** reescribir el README completo (todavía describe dependencias de la Fase 1), completar la justificación de tecnologías del informe y adaptar `scripts/capturas.mjs` (la escena «modo sin conexión» aún asume la caché de la Fase 1).
- Avisos de oxlint `no-misused-spread` en servicios (DTO → objeto plano para Mongoose): son intencionados.

## Próximo paso

**Fase B — Autenticación y autorización**: módulos `auth` y `usuarios` (bcrypt, JWT con `sub`, `rol`, `oficinaId?`, `arrendatarioId?`), `GET /auth/me`, cambio de contraseña, guards y decoradores, throttler; en el front: página de login, interceptor Bearer con redirección en 401, guardas por rol, menú según rol y cierre de sesión (token en memoria + sessionStorage).
