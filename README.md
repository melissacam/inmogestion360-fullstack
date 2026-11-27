# InmoGestión 360 · Full Stack

Sistema de gestión inmobiliaria con arrendamientos para una agencia con oficinas en varios cantones del Ecuador.
**Angular 22 + Angular Material** (frontend), **NestJS 12** (API REST) y **MongoDB Atlas** (base `inmogestion360_fs`).

- **Fase 1** (se conserva): catálogo público, mantenimiento (CRUD), agenda de visitas, consultas, dashboard y reportes imprimibles.
- **Fase 2**: login con JWT y roles, arrendatarios, contratos (activar, renovar, finalizar, cancelar), pagos con abonos, garantías, subida de imágenes, un Back Office con Angular Material, un dashboard administrativo, 10 consultas del servidor, reportes en Excel y un portal para el arrendatario.

Documentación: [informe técnico](docs/INFORME_TECNICO.md) · [diagrama de clases de la Fase 2](docs/diagrama-clases-fase2.png) ([Fase 1](docs/diagrama-clases.png)) · [colección Postman](docs/postman/) · [capturas de la Fase 2](docs/capturas/fase2/INDICE.md) · [avance](docs/PROGRESO_FASE2.md)

## Requisitos

| Herramienta | Versión usada |
|---|---|
| Node.js | 24.21.0 (22 LTS o superior) |
| npm | 11.19.0 |
| MongoDB | Atlas, o MongoDB 7+ local con *replica set* (las acciones de contrato usan transacciones) |
| Navegador (pruebas y capturas) | Microsoft Edge o Google Chrome instalado (`playwright-core` no descarga navegadores) |

## Instalación y configuración

```bash
cd inmogestion360-fullstack
npm run install:all                      # raíz + backend + frontend
cp backend/.env.example backend/.env     # completar los valores (ver tabla)
npm run check:db                         # prueba la conexión con Atlas
npm run seed                             # carga los datos de demostración
npm run dev                              # API :3000 + web :4200
```

### `backend/.env`

`backend/.env` no se versiona (está en `.gitignore`). Escriba las contraseñas **entre comillas**: dotenv toma un `#` sin comillas como el inicio de un comentario.

| Variable | Descripción |
|---|---|
| `MONGODB_URI` | URI de Atlas con la base `inmogestion360_fs` |
| `PORT` | Puerto de la API (`3000`) |
| `CORS_ORIGIN` | Origen permitido (`http://localhost:4200`) |
| `JWT_SECRET` | Secreto HS256 de 64 bytes en hex: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `JWT_EXPIRES_IN` | Vigencia del token (`8h`) |
| `SEED_PASSWORD_ADMIN` / `_AGENTE` / `_ARRENDATARIO` | Contraseñas de los usuarios demo: ≥ 12 caracteres, con mayúscula, minúscula, número y símbolo |
| `UPLOADS_DIR` / `MAX_UPLOAD_MB` | Carpeta de las imágenes subidas (`uploads`) y tamaño máximo (`5`) |

### Semilla (`npm run seed`)

La semilla vacía las colecciones y vuelve a cargar los datos. Las fechas se calculan a partir del día en que se ejecuta. Crea 5 oficinas, 10 propietarios, 8 clientes, 25 inmuebles, 20 visitas y 15 arrendatarios. También crea 20 contratos:

- 11 activos, 3 de ellos vencen en los próximos 30 días
- 4 finalizados, uno de ellos renovado
- 2 cancelados
- 3 pendientes

Los contratos generan 195 cuotas (pagadas, parciales, pendientes y vencidas) y 16 garantías con descuentos y devoluciones. Además se crean 6 usuarios.

### Usuarios demo

Las contraseñas son las de `backend/.env`.

| Rol | Correos | Contraseña |
|---|---|---|
| Administrador | `admin@inmogestion360.ec` · `gerencia@inmogestion360.ec` | `SEED_PASSWORD_ADMIN` |
| Agente | `agente.machala@inmogestion360.ec` (OF-MCH) · `agente.guayaquil@inmogestion360.ec` (OF-GYE) | `SEED_PASSWORD_AGENTE` |
| Arrendatario | `arrendatario1@inmogestion360.ec` (Lucía Torres) · `arrendatario2@inmogestion360.ec` (Mateo Rivas) | `SEED_PASSWORD_ARRENDATARIO` |

## URLs

| URL | Qué es |
|---|---|
| http://localhost:4200/login | Inicio de sesión |
| http://localhost:4200/admin | **Back Office** (admin y agente): dashboard, contratos, arrendatarios, pagos, garantías, imágenes, consultas, reportes y usuarios (sólo admin) |
| http://localhost:4200/mi-cuenta | Portal del arrendatario: sus contratos, pagos y garantía |
| http://localhost:4200/catalogo | Catálogo público (Fase 1) |
| http://localhost:4200/mantenimiento · /visitas · /dashboard · /reportes | Pantallas de la Fase 1 (también enlazadas desde el Back Office) |
| http://localhost:3000/api/v1 | API REST (`/api/v1/health` para comprobarla) |
| http://localhost:3000/api/docs | Swagger |
| http://localhost:3000/uploads/… | Imágenes subidas |

## Scripts (raíz)

| Script | Qué hace |
|---|---|
| `npm run dev` | API (`nest start --watch`) y web (`ng serve`, con proxy `/api` y `/uploads` → `:3000`) |
| `npm run build` | Compila el backend y el frontend |
| `npm run seed` | Recarga la semilla |
| `npm run test:e2e` | Pruebas e2e de NestJS (Vitest + supertest) |
| `npm run pruebas` | Humo de la API y pruebas E2E de cada fase (requiere `npm run dev`) |
| `npm run diagrama` | Exporta un diagrama de Mermaid a PNG/SVG (`-- --nombre=diagrama-clases-fase2`) |
| `node scripts/capturas-fase2.mjs` | Regenera las capturas de `docs/capturas/fase2/` |

## Postman

Importe `docs/postman/InmoGestion360.postman_collection.json` y el entorno `InmoGestion360.postman_environment.json`. Complete en el entorno las tres contraseñas (no se guardan en el repositorio) y ejecute las carpetas en orden: login → CRUD → flujo completo → casos inválidos (401, 403, 409 por solapamiento, 400 por fechas, 400 por abono mayor al saldo y 409 al borrar un contrato con pagos).

## Estructura

```
inmogestion360-fullstack/
├── backend/    NestJS 12 · módulos: auth, usuarios, oficinas, propietarios, clientes, inmuebles, visitas,
│               arrendatarios, contratos, pagos, garantias, imagenes, dashboard, consultas, reportes
├── frontend/   Angular 22 · core, shared, features (Fase 1) y features/backoffice (Angular Material)
├── docs/       informe técnico, diagramas, Postman, capturas
├── scripts/    pruebas, capturas, diagrama
└── tests/e2e/  pruebas E2E de la Fase 1 (Playwright)
```

## Dependencias principales

**Backend:** @nestjs/core 12.6.2 · mongoose 9.13.1 · @nestjs/mongoose 12.0.1 · @nestjs/jwt 12.0.5 · @nestjs/passport 12.0.2 · @nestjs/swagger 12.1.2 · bcrypt 6.0.0 · class-validator 0.15.1 · exceljs 4.4.0 · multer 2.5.0 · helmet 8.3.0

**Frontend:** @angular/core 22.2.6 · @angular/material 22.3.0 · @angular/cdk 22.3.0 · chart.js 4.6.1 · rxjs 7.8.2
