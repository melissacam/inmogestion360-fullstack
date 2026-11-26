# InmoGestión 360

Plataforma web responsive de gestión inmobiliaria para una agencia con oficinas en varios cantones del Ecuador: catálogo, mantenimiento (CRUD), agenda de visitas, consultas avanzadas, dashboard en tiempo real y reportes imprimibles. Angular 22 + **NestJS 12** + MongoDB Atlas.

> **Fase 2 Full Stack: en curso.** Completadas: **Fase A** (backend reescrito en NestJS, API en `/api/v1`, Swagger en `/api/docs`, base `inmogestion360_fs`) y **Fase B** (login con JWT, roles admin / agente / arrendatario, guardas y menú según rol; el catálogo sigue siendo público). El resto del README describe todavía la Fase 1 y se reescribe en la Fase H.
>
> **Usuarios de demostración** (los crea `npm run seed`; las contraseñas son las definidas en `backend/.env`, **entre comillas**, y no se publican en el repositorio):
>
> | Rol | Correo | Contraseña (`backend/.env`) |
> |---|---|---|
> | Administrador | `admin@inmogestion360.ec` · `gerencia@inmogestion360.ec` | `SEED_PASSWORD_ADMIN` |
> | Agente (OF-MCH / OF-GYE) | `agente.machala@inmogestion360.ec` · `agente.guayaquil@inmogestion360.ec` | `SEED_PASSWORD_AGENTE` |
> | Arrendatario | `arrendatario1@inmogestion360.ec` · `arrendatario2@inmogestion360.ec` | `SEED_PASSWORD_ARRENDATARIO` | Avance y decisiones: [`docs/PROGRESO_FASE2.md`](docs/PROGRESO_FASE2.md) · backend: [`backend/README.md`](backend/README.md).

- **Informe técnico:** [`docs/INFORME_TECNICO.md`](docs/INFORME_TECNICO.md) (arquitectura, matriz de cumplimiento, decisiones)
- **Guía de demostración:** [`docs/GUIA_DEMO.md`](docs/GUIA_DEMO.md)
- **Diagrama de clases:** [`docs/diagrama-clases.png`](docs/diagrama-clases.png) · [`.mmd`](docs/diagrama-clases.mmd) · [`.svg`](docs/diagrama-clases.svg)
- **Capturas:** [`docs/capturas/INDICE.md`](docs/capturas/INDICE.md) · **Ejemplos de reportes:** [`docs/ejemplos/`](docs/ejemplos/)

## Requisitos

| Herramienta | Versión usada |
|---|---|
| Node.js | 24.21.0 (LTS 22+ funciona) |
| npm | 11.19.0 |
| MongoDB | Atlas (o MongoDB 7+ local con *replica set*: la regla 7 usa transacciones) |
| Navegador para pruebas, capturas y PDF | Microsoft Edge o Google Chrome instalados (playwright-core no descarga navegadores) |
| Bash | Git Bash en Windows, para `backend/scripts/smoke-test.sh` |

## Instalación

```bash
cd inmogestion360-fullstack
npm run install:all          # raíz + backend + frontend
cp backend/.env.example backend/.env   # y completar MONGODB_URI (base inmogestion360_fs), JWT_SECRET y contraseñas de la semilla
npm run check:db             # prueba la conexión con Atlas
npm run seed                 # carga los datos de demostración
npm run dev                  # API :3000 + web :4200
```

Abrir **http://localhost:4200**. La API queda en **http://localhost:3000/api/v1** (`/api/v1/health` para comprobarla) y Swagger en **http://localhost:3000/api/docs**.

## Variables de entorno (`backend/.env`)

| Variable | Ejemplo | Descripción |
|---|---|---|
| `MONGODB_URI` | `mongodb+srv://<usuario>:<password>@<cluster>.mongodb.net/inmogestion360?appName=Cluster0` | Conexión a Atlas (base `inmogestion360`). **No se versiona**: `backend/.env` está en `.gitignore` |
| `PORT` | `3000` | Puerto de la API |
| `CORS_ORIGIN` | `http://localhost:4200` | Único origen permitido |

Si Atlas rechaza la conexión, revisar *Network Access* (IP permitida). `npm --prefix backend run check:db` muestra el diagnóstico por servidor (la URI se imprime enmascarada).

## Scripts (raíz)

| Script | Qué hace |
|---|---|
| `npm run dev` | API (tsx watch) y web (`ng serve` con proxy `/api` → `:3000`) a la vez con concurrently |
| `npm run seed` | Limpia y carga la semilla: 4 oficinas, 6 propietarios, 8 clientes, 18 inmuebles, 15 visitas (fechas relativas a hoy) |
| `npm run pruebas` | **Todas las pruebas** (humo de la API + E2E de cada fase), sembrando antes de cada suite; da el total. Requiere `npm run dev` |
| `npm run test:humo` | Sólo las pruebas de humo de la API (curl) |
| `npm run build` | Compila backend (`tsc`) y frontend (`ng build`) |
| `npm run capturas` | Genera las 32 capturas de `docs/capturas/` (requiere `npm run dev` y la semilla) |
| `npm run ejemplos` | Genera `docs/ejemplos/` (ficha y resumen en PDF A4, CSV) |
| `npm run diagrama` | Exporta el diagrama Mermaid a PNG (escala 3, fondo blanco) y SVG |
| `npm run estructura` | Regenera `docs/ESTRUCTURA.txt` |
| `npm run install:all` | Instala las dependencias de los tres `package.json` |

## Dependencias (versiones exactas instaladas)

### Frontend (`frontend/`)
| Paquete | Versión |
|---|---|
| @angular/core · common · compiler · forms · platform-browser · router | 22.2.6 |
| @angular/build · @angular/cli | 22.2.7 |
| @angular/compiler-cli | 22.2.6 |
| chart.js | 4.6.1 |
| rxjs | 7.8.2 |
| tslib | 2.9.1 |
| @fontsource-variable/inter | 5.3.0 |
| typescript *(dev, la del CLI de Angular)* | 6.0.3 |
| vitest *(dev)* | 4.1.12 |
| jsdom *(dev)* | 28.1.0 |
| prettier *(dev)* | 3.10.1 |

### Backend (`backend/`)
| Paquete | Versión |
|---|---|
| express | 5.3.0 |
| mongoose | 8.24.10 |
| zod | 4.6.7 |
| helmet | 8.3.0 |
| cors | 2.8.6 |
| morgan | 1.12.1 |
| dotenv | 18.0.10 |
| typescript *(dev)* | 7.0.2 |
| tsx *(dev)* | 4.23.15 |
| @types/node *(dev)* | 26.6.6 |
| @types/express *(dev)* | 5.0.6 |
| @types/cors *(dev)* | 2.8.19 |
| @types/morgan *(dev)* | 1.9.10 |

### Raíz
| Paquete | Versión |
|---|---|
| concurrently *(dev)* | 10.0.7 |
| playwright-core *(dev)* | 1.65.1 |

## Estructura

```
inmogestion360/
├── backend/     Node.js + Express 5 + TypeScript + Mongoose 8 (config · models · schemas · services · controllers · routes · middlewares)
│   └── scripts/smoke-test.sh     pruebas de humo de la API
├── frontend/    Angular 22 (core · shared · features), estilos en src/styles
├── docs/        informe técnico, guía de demo, diagrama de clases, estructura, capturas, ejemplos
├── scripts/     pruebas, capturas, ejemplos, diagrama, estructura (Node + playwright-core)
├── tests/e2e/   pruebas E2E por fase (Playwright, sin capturas)
└── package.json scripts de la raíz
```

Árbol completo en [`docs/ESTRUCTURA.txt`](docs/ESTRUCTURA.txt).

## URLs

| URL | Qué es |
|---|---|
| http://localhost:4200/dashboard | Inicio (dashboard) |
| http://localhost:4200/catalogo | Catálogo (`/catalogo/:id` detalle; `?favoritos=1`) |
| http://localhost:4200/mantenimiento/inmuebles | Mantenimiento (inmuebles, propietarios, oficinas, clientes) |
| http://localhost:4200/visitas | Agenda (`/visitas/historial/inmueble?id=…`, `/visitas/historial/cliente?id=…`) |
| http://localhost:4200/consultas | Consultas avanzadas y casos de demostración |
| http://localhost:4200/reportes | Resumen filtrable (`/reportes/ficha/:id` ficha imprimible) |
| http://localhost:3000/api | API REST (endpoints en el informe técnico, §4) |
