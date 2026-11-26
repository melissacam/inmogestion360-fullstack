# InmoGestión 360 · Backend (NestJS)

API REST de la Fase 2 Full Stack: NestJS 12 (ESM) + MongoDB Atlas (Mongoose 9). Instalación y uso general en el [README de la raíz](../README.md); decisiones técnicas en [`docs/INFORME_TECNICO.md`](../docs/INFORME_TECNICO.md).

## Configuración

```bash
cp .env.example .env    # completar MONGODB_URI (base inmogestion360_fs), JWT_SECRET y contraseñas de la semilla
npm install
npm run check:db        # prueba la conexión (la URI se imprime enmascarada)
npm run seed            # carga los datos de demostración
npm run dev             # http://localhost:3000/api/v1 · Swagger: http://localhost:3000/api/docs
```

`backend/.env` no se versiona. Las variables se validan al arrancar (`src/config/entorno.ts`): si falta una obligatoria la API no inicia y lo indica. Las contraseñas de la semilla (`SEED_PASSWORD_*`, ≥ 12 caracteres con mayúscula, minúscula, número y símbolo) van **entre comillas**: dotenv corta un valor sin comillas en el primer `#`.

## Autenticación (Fase B)

- `POST /api/v1/auth/login` → JWT (HS256, `JWT_EXPIRES_IN`); `GET /api/v1/auth/me`; `PATCH /api/v1/auth/password`. Máximo 5 intentos de login por minuto por IP y correo (429).
- Guards globales: `JwtAuthGuard` (401; rutas `@Public()`: login, salud, catálogo y oficinas en lectura) y `RolesGuard` (403 según `@Roles()`; sin `@Roles()` sólo personal).
- En Swagger: *Authorize* → pegar el `accessToken` del login. Tabla de permisos completa en [`docs/INFORME_TECNICO.md`](../docs/INFORME_TECNICO.md).

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | API en modo *watch* (`nest start --watch`) |
| `npm run build` / `npm run start:prod` | Compila a `dist/` / ejecuta lo compilado |
| `npm run seed` | Limpia y carga la semilla validando cada registro con los DTO de la API |
| `npm run check:db` | Ping, base y colecciones con su número de documentos |
| `npm run test:e2e` | Pruebas e2e (Vitest + supertest) contra la app completa: API de la Fase A y autenticación/roles/throttler; requieren la semilla |
| `npm run test:smoke` | Pruebas de humo con curl (requiere la API en marcha; después, `npm run seed`) |
| `npm run lint` / `npm run typecheck` | oxlint / comprobación de tipos |

## Estructura (`src/`)

```
main.ts · configurar-app.ts (prefijo /api/v1, helmet, CORS, Swagger) · app.module.ts
config/        variables de entorno validadas
common/        filtro de errores, interceptor { data, meta }, paginación, validadores en español, Swagger, utilidades
database/      ModelosModule (registro global de esquemas), semilla, check-db
salud/         GET /health
auth/          login, JWT (passport-jwt), guards JwtAuthGuard / RolesGuard / throttler, @Public() @Roles() @UsuarioActual(), alcance del arrendatario
usuarios/      CRUD de usuarios (sólo admin), bcrypt
oficinas/ propietarios/ clientes/ inmuebles/ visitas/ estadisticas/   (módulo · controlador · servicio · DTO · esquema)
```
