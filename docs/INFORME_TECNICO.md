# InmoGestión 360 — Informe técnico

Plataforma web responsive de gestión inmobiliaria para una agencia con oficinas en varios cantones del Ecuador (evaluación de Programación Móvil). Versión final (Fase 9): todos los requisitos están implementados, documentados y verificados con pruebas automáticas.

**Contenido.** 1 Arquitectura · 2 Matriz de cumplimiento · 3 Modelo de dominio, colecciones e índices · 4 API REST · 5 Frontend: componentes, listas tipadas y stores, servicios · 6 Persistencia · 7 Reglas de negocio · 8 Decisiones de diseño aprobadas · 9 Diseño visual y accesibilidad · 10 Verificación · Anexo: detalle por fase.

Documentos relacionados: [`GUIA_DEMO.md`](GUIA_DEMO.md) (pasos de la demostración), [`diagrama-clases.mmd`](diagrama-clases.mmd) / [`.png`](diagrama-clases.png) / [`.svg`](diagrama-clases.svg), [`ESTRUCTURA.txt`](ESTRUCTURA.txt), [`capturas/INDICE.md`](capturas/INDICE.md), [`ejemplos/`](ejemplos/) (ficha y resumen en PDF, CSV).

> **Fase 2 Full Stack.** Este repositorio (`inmogestion360-fullstack`) amplía la Fase 1. La sección siguiente resume la Fase 2 completa. Las secciones «Fase 2 · Fase A/B» documentan el backend NestJS y la autenticación. Las secciones 1–10 describen la Fase 1, que se conserva. El avance fase a fase está en [`PROGRESO_FASE2.md`](PROGRESO_FASE2.md).

## Fase 2 · Resumen (fases A–H)

### Arquitectura

```
Angular 22 (SPA) ──HTTP /api/v1 + Bearer JWT──▶ NestJS 12 (módulos por dominio) ──Mongoose 9──▶ MongoDB Atlas (inmogestion360_fs)
 ├─ Fase 1: pantallas con signals (catálogo, mantenimiento, visitas…)        ├─ Guards globales: JwtAuthGuard + RolesGuard (@Public, @Roles)
 ├─ Back Office /admin con Angular Material                                  ├─ ValidationPipe (class-validator) · filtro de errores común
 └─ Portal del arrendatario /mi-cuenta                                       ├─ Transacciones en las acciones de contrato
                                                                             └─ /uploads (estáticos) · Swagger /api/docs
```

Cada módulo de NestJS sigue la capa *controller → service → modelo Mongoose*. Los DTO validan la entrada y Swagger los documenta. Las respuestas tienen la forma `{ data }` o `{ data, meta }`. Los errores tienen la forma `{ statusCode, error, code, message, details?, path, timestamp }`.

### Justificación de las tecnologías

| Tecnología | Motivo |
|---|---|
| **NestJS** | Estructura modular con inyección de dependencias, guards, pipes y decoradores. Encaja con Angular (TypeScript, decoradores) y genera Swagger desde el código. |
| **MongoDB + Mongoose** | Documentos que encajan con el dominio: cuotas con sus abonos embebidos, garantía con su historial de movimientos y herencia de inmuebles con *discriminators*. Atlas aporta el *replica set* que necesitan las transacciones. |
| **JWT + bcrypt** | Sesión sin estado en el servidor (token HS256 de 8 h). Las contraseñas se guardan con hash bcrypt (coste 12) y nunca se devuelven. |
| **Angular Material** | Tabla con paginador, diálogos, datepicker, snackbar y chips accesibles. Sólo se usa en el Back Office; las pantallas de la Fase 1 conservan su diseño. |
| **exceljs** | Genera en el servidor un `.xlsx` con formato (encabezados, moneda, filas congeladas) a partir de las mismas consultas de la API. |
| **Multer** | Recibe `multipart/form-data`. La imagen se valida por tipo declarado y por la firma real del archivo (*magic bytes*). |

### Módulos nuevos

| Módulo | Endpoints principales |
|---|---|
| Auth / Usuarios | `POST /auth/login` · `GET /auth/me` · `PATCH /auth/password` · CRUD `/usuarios` (sólo admin) |
| Arrendatarios | CRUD `/arrendatarios` · `GET /arrendatarios/:id/historial` · `GET /arrendatarios/mi-historial` (portal) |
| Contratos | CRUD `/contratos` · `POST /contratos/:id/activar` · `/renovar` · `/finalizar` · `/cancelar` |
| Pagos | `GET /pagos` (filtros por estado, contrato, arrendatario, oficina y fechas) · `GET /pagos/:id` · `POST /pagos/:id/abonos` |
| Garantías | `GET /garantias` (`conSaldo=true`) · `GET /garantias/:id` · `POST /garantias/:id/movimientos` |
| Imágenes | `GET/POST /inmuebles/:id/imagenes` · `PATCH …/:imagenId/principal` · `DELETE …/:imagenId` |
| Dashboard | `GET /dashboard`: 10 KPIs y 5 series calculadas con agregaciones |
| Consultas 13.1 | `GET /consultas/{casas-disponibles, inmuebles-alquilados, contratos-por-vencer, arrendatarios-morosos, ingresos, historial-inmueble, oficinas-contratos, pagos-pendientes, ocupacion, garantias-pendientes}` |
| Reportes | `GET /reportes/{contratos, ingresos, pagos, estado-cuenta, garantias, oficinas}/excel?desde&hasta&oficinaId&arrendatarioId` |

### Roles

| Recurso | Admin | Agente | Arrendatario | Anónimo |
|---|---|---|---|---|
| Catálogo (`GET /inmuebles`, oficinas), login, health | ✔ | ✔ | ✔ | ✔ |
| Usuarios | ✔ | ✖ 403 | ✖ 403 | ✖ 401 |
| Arrendatarios, imágenes, dashboard, consultas, reportes, CRUD de la Fase 1 | ✔ | ✔ | ✖ 403 | ✖ 401 |
| Contratos, pagos, garantías: lectura | ✔ | ✔ | sólo los suyos (403 si son ajenos) | ✖ 401 |
| Contratos, pagos, garantías: escritura y acciones | ✔ | ✔ | ✖ 403 | ✖ 401 |

Un guard global exige el JWT, salvo en las rutas marcadas con `@Public()`. Una ruta protegida que no declara `@Roles()` queda reservada al personal. El frontend replica estas reglas con sus propias guardas de ruta y un interceptor que añade el token y, ante un 401, lleva a `/login`. Aun así, la autorización real es la del servidor.

### Reglas de negocio de la Fase 2

Todas se validan en el servidor. Las marcadas con † también se validan en los formularios del frontend.

| Regla | Respuesta |
|---|---|
| `fechaFin` > `fechaInicio` † y `canonMensual` > 0 † | 400 |
| No puede haber dos contratos **activos** superpuestos en el mismo inmueble (se comprueba al crear, editar, activar y renovar) | 409 `SCHEDULE_CONFLICT` |
| Al activar, el inmueble pasa a «alquilado» y se generan las cuotas mensuales (índice único contrato + periodo) y la garantía | transacción |
| Al finalizar o cancelar, el inmueble vuelve a «disponible» y se borran las cuotas futuras sin abonos | transacción |
| Renovar crea un contrato nuevo activo enlazado (`contratoAnteriorId`), finaliza el anterior y traslada el saldo de la garantía | transacción |
| No se borra un contrato con pagos (sólo se cancela); tampoco un inmueble o arrendatario con contratos | 409 `INTEGRITY` |
| Un abono no puede superar el saldo de la cuota † | 400 |
| La cuota queda pendiente, parcial o pagada según lo abonado. «Vencido» se calcula al consultar (vencimiento < hoy y saldo > 0) | — |
| Un descuento de garantía requiere justificación †, y ni descuentos ni devoluciones pueden superar el saldo † | 400 |
| Imágenes: JPG, PNG o WEBP (tipo declarado y firma real) de hasta 5 MB † | 400 / 413 |
| Contraseñas: ≥ 12 caracteres con mayúscula, minúscula, número y símbolo † | 400 |

### Verificación

- `npm run build`: compilan el backend y el frontend.
- `npm run test:e2e`: 27/27 (Vitest + supertest).
- `npm run pruebas`: suites de la Fase 1 y de la Fase B.
- Colección Postman, ejecutada con newman (ver `capturas/fase2`).
- Los 10 casos 13.1 devuelven resultados con la semilla.

## Fase 2 · Backend NestJS (Fase A)

**Qué cambió.** El backend Express se reescribió en **NestJS** (`backend/`); no queda código Express activo. Se conservan los modelos, las 7 reglas de negocio, los códigos de error estables (`DUPLICATE`, `INTEGRITY`, `SCHEDULE_CONFLICT`…) y la semilla de la Fase 1, ahora sobre la base **`inmogestion360_fs`** del mismo clúster de Atlas.

| Pieza | Implementación |
|---|---|
| Módulos | Uno por dominio: `oficinas`, `propietarios`, `clientes`, `inmuebles` (5 subclases por *discriminator*), `visitas`, `estadisticas`, `salud`; transversales en `common` (filtro, interceptor, paginación, validadores, Swagger) y `database` (`ModelosModule` global, semilla, `check-db`) |
| Capas | controlador → servicio → DTO (`class-validator`/`class-transformer`) → esquema Mongoose (`@nestjs/mongoose`) |
| Validación | `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`, `transform`, `stopAtFirstError`) con mensajes en español por campo; el cuerpo de inmueble se valida con el DTO de su subclase según `tipo` |
| Errores | Filtro global: `{ statusCode, error, code, message, details?, path, timestamp }`. Traduce también validación/cast de Mongoose y E11000 (→ 409) |
| Listados | Paginación, filtros y orden en el servidor: `?page=1&limit=10&sort=campo:asc&q=…` → `{ data, meta: { page, limit, total, totalPages } }` (`PaginationQueryDto` reutilizable; `limit` ≤ 100; sólo campos de orden permitidos) |
| API | Prefijo **`/api/v1`**; Swagger en **`/api/docs`** (JSON en `/api/docs/json`) con `@ApiTags`, `@ApiOperation`, respuestas 400/404/409 documentadas y botón *Authorize* (Bearer JWT, se usa desde la Fase B) |
| Seguridad | `helmet`, CORS restringido a `CORS_ORIGIN`, variables de entorno validadas al arrancar (`config/entorno.ts`); la URI de Atlas siempre se imprime enmascarada |
| Transacciones | Sesiones de Mongoose (`connection.transaction`) en las reasignaciones de oficina; se extenderán a contratos, pagos y garantías |

**Frontend de la Fase 1 contra la nueva API.** `API_BASE = '/api/v1'`; el interceptor de errores lee el formato plano de NestJS; `CrudApi.listar()` recorre las páginas del servidor (`limit=100`) para los stores con signals, y `listarPagina()` queda lista para las tablas paginadas del Back Office (Fase F). Se **retiró la caché offline de datos de negocio**: la base de datos es la única fuente de verdad; sin conexión se muestra un aviso, sin datos cacheados, y se borran las copias `ig360:cache:*` que dejó la Fase 1. localStorage queda sólo para preferencias de UI, favoritos y filtros guardados.

**Justificación de tecnologías (parcial; se completa en la Fase H).**

| Tecnología | Versión | Por qué |
|---|---|---|
| NestJS | 12.6.2 (ESM) | Arquitectura modular por dominio, inyección de dependencias, pipes/filtros/guards declarativos y Swagger integrado: encaja con módulos → controladores → servicios → DTO que pide el enunciado. Se usa la plantilla ESM de Nest 12 (`"type": "module"`), igual que el resto del proyecto |
| MongoDB Atlas + Mongoose | 9.13.1 (`@nestjs/mongoose` 12.0.1) | El dominio ya es documental (precio, galería, historial de visitas embebidos; subclases por *discriminator*) y Atlas admite transacciones multi-documento |
| class-validator / class-transformer | 0.15.1 / 0.5.1 | Validación declarativa en los DTO, reutilizada también por la semilla |
| @nestjs/swagger | 12.1.2 | Documentación OpenAPI generada a partir de los mismos DTO y decoradores |
| **Vitest + supertest** | 4.1.12 / 7.3.2 | Pruebas e2e de NestJS (`npm --prefix backend run test:e2e`). El enunciado pide "Jest + supertest **o equivalente**": Vitest es el *runner* que trae la plantilla de Nest 12, funciona de forma nativa con ESM (Jest requiere configuración experimental para ESM) y su API (`describe`/`it`/`expect`) es compatible con la de Jest |

**Decisiones de la Fase A.** Nest 12 en ESM · Mongoose 9 (la Fase 1 usaba 8) · el estado de inmueble `inactivo` pasa a **`mantenimiento`** (RF-17) · Vitest en lugar de Jest · se retira la telemetría externa `@nestjs/observe` que añade la plantilla.

**Verificación de la Fase A.** `nest build` y `ng build` sin errores; `npm run seed` y `npm run check:db` contra `inmogestion360_fs`; e2e de NestJS 11/11; `npm run pruebas` (humo de la API adaptada + E2E de Playwright de la Fase 1 contra la API NestJS) **319 OK · 0 fallidas**.

## Fase 2 · Autenticación y autorización (Fase B)

**Qué se añadió.** Dos módulos nuevos, `auth` y `usuarios`. Toda la API exige un JWT salvo las rutas marcadas como públicas, y cada endpoint declara qué roles lo pueden usar. La autorización se aplica **en el servidor** (regla 7). El frontend sólo adapta el menú y las rutas al rol para no ofrecer pantallas que el servidor rechazaría.

| Pieza | Implementación |
|---|---|
| Login | `POST /api/v1/auth/login` → `{ accessToken, tokenType: 'Bearer', expiraEn, usuario }`. JWT HS256 firmado con `JWT_SECRET` (≥ 64 caracteres) y caducidad `JWT_EXPIRES_IN` (8 h) |
| Contenido del JWT | `sub`, `rol`, `oficinaId?` (agente), `arrendatarioId?` (arrendatario), `iat`, `exp`. Sin correo ni datos personales |
| Contraseñas | **bcrypt con coste 12** (el enunciado pide ≥ 10). Política: ≥ 12 caracteres con mayúscula, minúscula, número y símbolo, validada en el DTO; la misma regla valida las contraseñas de la semilla |
| Errores genéricos | El correo inexistente, la contraseña incorrecta y el usuario desactivado devuelven el **mismo** 401 «Credenciales inválidas». Si el correo no existe se compara igualmente contra un hash de relleno, para que el tiempo de respuesta no lo delate |
| Límite de intentos | `@nestjs/throttler` sólo en el login: **5 intentos por minuto por IP y correo**. El 6.º intento recibe 429 `TOO_MANY_REQUESTS` con los segundos que faltan. Contar por IP y correo frena la fuerza bruta contra una cuenta sin bloquear a todos los usuarios de una misma red (p. ej. el aula de la sustentación) |
| Perfil y contraseña | `GET /auth/me` devuelve el perfil del token. `PATCH /auth/password` exige la contraseña actual y aplica la política a la nueva |
| Guard global JWT | `JwtAuthGuard` (`@nestjs/passport` + `passport-jwt`), registrado como `APP_GUARD`. En cada petición **recarga al usuario de la BD**, así que un usuario desactivado o eliminado pierde el acceso al instante aunque su token no haya caducado. Mensajes 401 distintos para «sin token», «token inválido», «sesión expirada» y «usuario desactivado» |
| `@Public()` | Login, salud y catálogo público (`GET /inmuebles`, `GET /inmuebles/:id`, `GET /oficinas`, `GET /oficinas/:id`). En una ruta pública el token es opcional: si llega uno válido, se identifica al usuario |
| `RolesGuard` + `@Roles()` | Segundo `APP_GUARD` (403 `FORBIDDEN` con el rol y los roles permitidos). Una ruta protegida **sin** `@Roles()` queda reservada al personal (admin y agente): por omisión, un arrendatario nunca accede a un recurso nuevo. `@Roles()` también marca la ruta con el candado en Swagger y documenta los 401/403 |
| Alcance del arrendatario | `auth/alcance.ts`: `filtroPorArrendatario(usuario)` añade `{ arrendatarioId }` del token a las consultas, y `asegurarAccesoArrendatario(usuario, id)` responde 403 si el recurso es de otro arrendatario. Se aplicarán a contratos, pagos y garantías en las fases C y D |
| Usuarios | CRUD `/usuarios` sólo para admin. `passwordHash` tiene `select: false` y además se borra al serializar, así que nunca sale de la API. Reglas (409 `INVALID_STATE`): nadie puede eliminarse, desactivarse ni quitarse el rol de administrador a sí mismo, y no se puede dejar el sistema sin administradores activos. Un agente necesita una oficina existente; `arrendatarioId` sólo se admite con el rol arrendatario |
| Catálogo público | Para un visitante anónimo o un arrendatario, los inmuebles se devuelven **sin `propietarioId` ni `propietario`**, porque son datos personales del dueño. El personal recibe el detalle completo |
| Swagger | *Authorize* (Bearer JWT, `persistAuthorization`). Las rutas protegidas llevan el candado y las públicas no; una prueba e2e verifica que ninguna lo lleve duplicado |
| Semilla | 6 usuarios ficticios `@inmogestion360.ec`: 2 administradores, 2 agentes con oficina y 2 arrendatarios (se enlazarán a su ficha de arrendatario en la Fase C). Las contraseñas se leen de `backend/.env` (`SEED_PASSWORD_ADMIN`, `SEED_PASSWORD_AGENTE`, `SEED_PASSWORD_ARRENDATARIO`) y se validan con la política **antes** de vaciar la base |

### Permisos: rol × recurso × acción

✅ permitido · ❌ 403 · «propios» = sólo los registros de su `arrendatarioId` (otro → 403). «Público» = también sin sesión.

| Recurso | Acción | admin | agente | arrendatario | Sin sesión |
|---|---|:-:|:-:|:-:|:-:|
| Autenticación | login | ✅ | ✅ | ✅ | ✅ (público) |
| | ver perfil (`/auth/me`), cambiar contraseña | ✅ | ✅ | ✅ | ❌ 401 |
| Usuarios | listar, ver, crear, editar, activar/desactivar, eliminar | ✅ | ❌ | ❌ | ❌ 401 |
| Inmuebles | listar y ver (catálogo) | ✅ completo | ✅ completo | ✅ sin propietario | ✅ sin propietario |
| | ficha imprimible, referencia disponible, crear, editar | ✅ | ✅ | ❌ | ❌ 401 |
| | eliminar | ✅ | ❌ | ❌ | ❌ 401 |
| Oficinas | listar y ver | ✅ | ✅ | ✅ | ✅ (público) |
| | crear, editar, eliminar, reasignar inmuebles | ✅ | ❌ | ❌ | ❌ 401 |
| Propietarios | listar, ver, crear, editar | ✅ | ✅ | ❌ | ❌ 401 |
| | eliminar, reasignar inmuebles | ✅ | ❌ | ❌ | ❌ 401 |
| Clientes | listar, ver, crear, editar, eliminar | ✅ | ✅ | ❌ | ❌ 401 |
| Visitas | listar, disponibilidad, programar, reprogramar, cancelar, cambiar estado, eliminar | ✅ | ✅ | ❌ | ❌ 401 |
| Estadísticas | consultar | ✅ | ✅ | ❌ | ❌ 401 |
| Salud | consultar | ✅ | ✅ | ✅ | ✅ (público) |
| *Arrendatarios (Fase C)* | CRUD | ✅ | ✅ | ver la propia | ❌ 401 |
| *Contratos (Fase C)* | crear, editar, activar, renovar, finalizar, cancelar | ✅ | ✅ | ❌ | ❌ 401 |
| | listar y ver | ✅ | ✅ | propios | ❌ 401 |
| *Pagos y garantías (Fase D)* | registrar abonos y movimientos | ✅ | ✅ | ❌ | ❌ 401 |
| | listar y ver | ✅ | ✅ | propios | ❌ 401 |
| *Imágenes (Fase E)* | subir, eliminar | ✅ | ✅ | ❌ | ❌ 401 |
| | ver | ✅ | ✅ | ✅ | ✅ (público) |
| *Dashboard, consultas 13.1, reportes (Fase G)* | consultar y exportar | ✅ | ✅ | ❌ | ❌ 401 |

Las filas en cursiva son el diseño para las fases siguientes; se aplicarán con los mismos decoradores al crear esos módulos. El resto está aplicado en los controladores (`@Roles(...)` y `@Public()`) y verificado con pruebas e2e.

### Frontend

| Pieza | Implementación |
|---|---|
| Página `/login` | Diseño de la Fase 1: tarjeta de vidrio, paleta suave. Valida en el cliente (correo y contraseña obligatorios, formato de correo) y muestra el mensaje del servidor: 401 genérico, 429 con los segundos de espera, sin conexión. Botón para ver u ocultar la contraseña. Al entrar vuelve a `returnUrl` (sólo rutas internas, para evitar redirecciones abiertas) o al inicio de su rol |
| `authInterceptor` | Añade `Authorization: Bearer …` a las peticiones a `/api/v1`. Ante un 401 (salvo el del propio login) cierra la sesión, muestra un único aviso y lleva a `/login?returnUrl=<página actual>`. Si llegan varios 401 a la vez, sólo el primero redirige |
| Guardas de ruta | `rolGuard('admin','agente')` en dashboard, mantenimiento, visitas, consultas y reportes. `rolGuard('admin')` en Usuarios y en el alta y edición de oficinas. `autenticadoGuard` en `/mi-cuenta`. `invitadoGuard` en `/login`. Sin sesión → login con `returnUrl`; con sesión pero sin el rol → aviso y vuelta al inicio de su rol |
| Menú según rol | Visitante: Catálogo y «Iniciar sesión». Arrendatario: Catálogo y Mi cuenta. Agente: las 6 secciones de gestión; consulta las oficinas, pero no ve los botones para crearlas o eliminarlas. Admin: además, la pestaña Usuarios en Mantenimiento. La tab bar móvil usa la misma lista filtrada |
| Usuario visible | Avatar con iniciales, nombre y rol en la barra superior (enlace a Mi cuenta) y botón para cerrar sesión |
| Mi cuenta | Perfil (rol, oficina, último acceso, caducidad de la sesión) y cambio de contraseña. Comprueba en el cliente la política y la confirmación; el error «La contraseña actual no es correcta» llega del servidor y se muestra en su campo |
| Usuarios (admin) | Mantenimiento › Usuarios: tabla, alta y edición en línea (rol, oficina, restablecer contraseña), activar o desactivar y eliminar con confirmación. Las acciones sobre el propio usuario aparecen deshabilitadas |
| Datos por rol | Cada rol carga sólo lo que puede ver. El personal carga todas las colecciones; un visitante o un arrendatario, sólo inmuebles y oficinas. Al iniciar o cerrar sesión se vacían los stores y se recargan |
| Catálogo público | Accesible sin sesión. El detalle oculta al público el propietario, las visitas, el historial y la ficha, y ofrece llamar a la oficina responsable |

**Dónde se guarda el token: en memoria y en `sessionStorage`.** El token vive en un *signal* de `AuthService`, que es lo que leen el interceptor y las guardas. Se copia en `sessionStorage` sólo para que la sesión sobreviva a una recarga (F5) de la misma pestaña.

- **Frente a localStorage.** `sessionStorage` se borra al cerrar la pestaña y no se comparte entre pestañas. En un equipo compartido, como el laboratorio o la sustentación, la sesión no queda abierta para el siguiente usuario, y un token robado dura como mucho lo que dura la pestaña (8 h de caducidad del JWT).
- **Frente a una cookie `httpOnly`.** La cookie protegería el token de un XSS, pero obligaría a añadir protección CSRF y a cambiar la configuración de CORS con credenciales en una API que también se consume desde Swagger y Postman. La exposición a XSS se reduce de otra forma: Angular escapa todas las plantillas, no se usa `innerHTML` con datos del usuario y helmet aplica una CSP.
- **Al cerrar sesión** se borran la memoria y `sessionStorage`, y se vacían los datos cargados.
- **Al expirar** el JWT, un temporizador cierra la sesión.
- **Datos del navegador.** No se guarda nada de la sesión en `localStorage`; ahí sólo quedan las preferencias de interfaz, los favoritos y los filtros.

**Tecnologías añadidas.**

| Tecnología | Versión | Por qué |
|---|---|---|
| `@nestjs/jwt` | 12.0.5 | Firma y verificación de JWT integradas en la inyección de dependencias de Nest |
| `@nestjs/passport` + `passport-jwt` | 12.0.2 / 4.0.1 | Estrategia estándar para extraer y validar el Bearer, pedida por el enunciado |
| `bcrypt` | 6.0.0 | Hash adaptativo con sal para las contraseñas; trae binarios precompilados para Windows |
| `@nestjs/throttler` | 6.8.0 | Límite de peticiones declarativo, aplicado sólo al login |

**Decisiones de la Fase B.**

- Coste de bcrypt 12.
- Throttler por IP y correo, no sólo por IP.
- El catálogo y las oficinas son públicos de lectura; el propietario se oculta a los visitantes y a los arrendatarios.
- Una ruta protegida sin `@Roles()` queda reservada al personal.
- El usuario se recarga de la BD en cada petición, para que desactivarlo tenga efecto inmediato.
- En `.env`, las contraseñas van **entre comillas**: dotenv trata como comentario todo lo que sigue a un `#` sin comillas. Está documentado en `.env.example`.
- `tsconfig.build.json` sin compilación incremental: con `deleteOutDir`, un `.tsbuildinfo` desfasado dejaba `dist/` vacío.

**Verificación de la Fase B.** e2e de NestJS (Vitest + supertest) **27/27**: 11 de la Fase A, ahora con token, y 16 de autenticación. Estas 16 cubren:

- login correcto con el contenido del JWT;
- contraseña incorrecta y correo inexistente con el mismo 401;
- 429 al 6.º intento;
- 401 sin token o con un token inválido;
- `/auth/me`;
- 403 por rol para el agente y el arrendatario;
- catálogo público sin propietario;
- CRUD de usuarios sin `passwordHash`, con política de contraseñas;
- cambio de contraseña;
- usuario desactivado → 401;
- protección del propio usuario;
- candados de Swagger.

Prueba de humo de la API: 74 OK, con un bloque de autenticación. Suite E2E de Playwright `faseB-auth`: 48 OK (visitante, validaciones del login, `returnUrl`, sesión en `sessionStorage` y F5, gestión de usuarios, cierre de sesión, agente, arrendatario, tab bar móvil y 401 → login). `npm run pruebas`: prueba de humo 74 · fase2-4 45 · fase5 51 · fase6 55 · fase7 45 · fase8 54 · faseB-auth 48 → **372 OK · 0 fallidas**. Las suites de la Fase 1 se ejecutan con la sesión del administrador (`tests/e2e/sesion.mjs`, que lee la contraseña de `.env`).

**Ajustes del frontend que salieron al probar la Fase B.** Los datos llegan un poco más tarde que en la Fase 1, porque los stores se recargan al restaurar la sesión y cada petición verifica al usuario. Eso destapó tres carreras latentes:

- **Selector con búsqueda.** Un Enter pulsado antes de que lleguen las opciones elige la primera coincidencia cuando llegan.
- **Validadores de unicidad (cédula, código).** Se revalidan cuando el store termina de cargar.
- **Botón «Abrir ficha» de Reportes.** Lee el valor como *signal*, para que la plantilla OnPush se actualice aunque el cambio no venga de un evento.

Además, la prueba de la hoja inferior móvil (fase6) espera a que el panel termine de colocarse antes de medirlo.

## 1. Arquitectura

| Capa | Tecnología (versión instalada) | Responsabilidad |
|---|---|---|
| Base de datos | MongoDB Atlas (base `inmogestion360`) | Fuente de verdad: colecciones `oficinas`, `propietarios`, `clientes`, `inmuebles`, `visitas` |
| Backend | Node.js 24 · Express 5.3.0 · TypeScript 7.0.2 · Mongoose 8.24.10 · zod 4.6.7 · helmet 8.3.0 · cors 2.8.6 · morgan 1.12.1 · dotenv 18.0.10 | API REST, validación y **todas** las reglas de negocio |
| Frontend | Angular 22.2.6 (standalone, signals, zoneless) · TypeScript 6.0.3 (el del CLI) · Chart.js 4.6.1 · RxJS 7.8.2 · Inter Variable 5.3.0 | Interfaz responsive; replica las validaciones para dar respuesta inmediata |
| Herramientas | concurrently 10.0.7 · playwright-core 1.65.1 (con el Edge instalado) · tsx 4.23.15 | `npm run dev`, pruebas E2E, capturas, PDF de ejemplo y diagrama |

**Backend por capas** (`backend/src`): `config` (entorno y conexión) → `models` (Mongoose, discriminators, índices) → `schemas` (zod) → `services` (lógica y reglas) → `controllers` → `routes`, con `middlewares` para validación zod, `ObjectId` en params, 404 y errores. `HttpError` + middleware central: 400 validación, 404 no existe, **409 conflicto** (duplicados, integridad, horario, estado), 500. Respuestas uniformes `{ data, meta? }` / `{ error: { code, message, details? } }`. CORS sólo para `http://localhost:4200`; la URI de Atlas nunca se imprime completa (se enmascara usuario y contraseña).

**Frontend por responsabilidades** (`frontend/src/app`):

```
core/     models (dominio tipado) · api (HTTP puro, uno por recurso) · state (stores con signals)
          services (localStorage, toasts, confirmación, filtros, tema, exportación…) · interceptors · utils (funciones puras)
shared/   UI reutilizable (icon, chart, combo de búsqueda, paginación, diálogos…), formularios, directivas, pipes, layout
features/ dashboard · catalogo · mantenimiento · visitas · consultas · reportes · not-found   (todas con lazy loading)
```

Las vistas no filtran ni contienen reglas: leen `computed()` de stores y servicios. El proxy de desarrollo (`proxy.conf.json`) envía `/api` a `http://localhost:3000`.

## 2. Matriz de cumplimiento

Cómo leerla: **dónde** = archivo, componente o endpoint principal; **cómo se demuestra** = pasos en la app (detalle en `GUIA_DEMO.md`), captura (`docs/capturas/NN-…`) y prueba automática (`tests/e2e/…`, `backend/scripts/smoke-test.sh`). Todas las pruebas se ejecutan con `npm run pruebas` (§10).

### 2.1 Requisitos funcionales

| RF | Requisito | Dónde se cumple | Cómo se demuestra |
|---|---|---|---|
| RF-01 | Modelo de dominio: oficinas, propietarios, clientes, inmueble base + 5 subclases, precio e imagen embebidos, visitas con historial | `backend/src/models/*` (discriminators sobre `inmuebles`), `frontend/src/app/core/models/entidades.ts` (unión discriminada por `tipo`), `docs/diagrama-clases.*` | Diagrama con herencia, composición y cardinalidades; smoke «villa sin campos propios → 400»; §3 |
| RF-02 | CRUD de inmuebles, propietarios, oficinas y clientes | `features/mantenimiento/*` (listas + formularios), `EntityStore`, `/api/{recurso}` GET/POST/PUT/DELETE | Mantenimiento; capturas 10–13; `fase2-4-base` (alta/edición/baja de oficina) y smoke |
| RF-03 | Catálogo: tarjetas/tabla, búsqueda con debounce, orden por precio y superficie, paginación 6/12/24, vacío | `features/catalogo/catalogo.*`, `CatalogoStore`, `InmueblesResultados`, `OrdenVista`, `Paginacion` | Capturas 04–06 y 25; `fase2-4-base` (paginación, orden con «sin precio» al final, vista recordada, búsqueda, vacío) |
| RF-04 | Formularios con validaciones (requeridas, numéricas, patrones, condicionales, referencia única asíncrona, URLs), mensajes bajo cada campo, confirmación de borrado, 409 en toast | `shared/forms/*` (`Campo`, `ResumenErrores`, `V`, `referenciaDisponible`), `InmuebleForm` (secciones por tipo, precios por modalidad), `ConfirmDialog`, `errorInterceptor` | Capturas 10–12; `fase2-4-base` (cédula, correo, teléfono, villa, referencia duplicada, superficie, URL) |
| RF-05 | Tarjeta completa, detalle con galería + visor con teclado, características por tipo, propietario, oficina responsable y llaves, visitas, «Programar visita» y «Ver ficha»; imagen alternativa | `InmuebleCard`, `InmuebleDetalle`, `Lightbox`, `ImgFallback` (`/img/placeholder.svg`) | Capturas 07–09; `fase2-4-base` (llaves, visitas, ← →, fallback) |
| RF-06 | Visitas: programar, reprogramar, cancelar, marcar realizada con impresión; disponibilidad antes de guardar y error claro; historial por inmueble y por cliente | `features/visitas/*` (`VisitaForm`, `FranjasSelector`, `VisitaAccion`, `HistorialVisitas`, `LineaTiempoVisitas`), `AgendaService`, `/api/visitas/*` | Capturas 14–17; `fase5-visitas` (51 comprobaciones) |
| RF-07 | Consultas: filtros combinables, «Limpiar filtros», contador, 6 casos de demostración, filtros guardados | `features/consultas/*`, `ConsultasStore`, `utils/consultas.ts`, `FiltrosService` | Capturas 18–22 y 28; `fase6-consultas` (55) |
| RF-08 | Dashboard: KPI, gráficos por ciudad, tipo, estado de visitas y oficina; todo con `computed()` y actualización instantánea | `features/dashboard/*`, `DashboardService`, `app-chart` (`shared/ui/chart`), `NumeroAnimado` | Capturas 01–03, 26 y 30; `fase7-dashboard` (45, incluye comparación con `/api/estadisticas`) |
| RF-09 | Ficha imprimible A4 y resumen filtrable con exportación CSV/JSON | `features/reportes/ficha.*`, `reportes.*`, `styles/_print.scss`, `ExportacionService`, `GET /api/inmuebles/:id/ficha` | Capturas 23–24; `docs/ejemplos/*`; `fase8-reportes` (54, incluye las 18 fichas ≤ 2 páginas) |
| RF-10 | Rutas (incluidas 404 e id inexistente) y persistencia local (favoritos, filtros, preferencias, caché sin conexión) | `app.routes.ts`, `NotFound`, `StorageService`, `EntityStore` (caché), `PreferenciasService`, `FavoritosService`, `FiltrosService` | Capturas 31–32; `fase2-4-base` (404, id inexistente, tema persistido, modo sin conexión) |

### 2.2 Reglas de negocio

| # | Regla | Backend | Frontend | Demostración |
|---|---|---|---|---|
| 1 | Referencia única; superficie y precios > 0 | zod `inmueble.schema.ts` + `asegurarUnico` + índice único → 409 `DUPLICATE` | `V.referencia()`, validador asíncrono `referenciaDisponible` (debounce 450 ms), `V.positivo()` | Smoke (duplicado 409, negativos 400); `fase2-4-base` |
| 2 | Precios coherentes con la modalidad | `precioCoherente` (zod `superRefine`) → 400 | `InmuebleForm.aplicarModalidad` habilita/deshabilita y limpia el precio | Smoke (precio incompatible 400); `fase2-4-base` |
| 3 | Campos obligatorios según el tipo | unión discriminada zod + validadores por discriminator | un `FormGroup` por subclase (`CARACTERISTICAS`); sólo el del tipo activo valida | Smoke; captura 10; `fase2-4-base` |
| 4 | Visita con cliente e inmueble existentes, fecha/hora válidas, no en el pasado, 08:00–18:00, no a vendidos/inactivos | `visitas.service.ts` (`evaluarFranja`, `franjasDelDia`), `utils/tiempo.ts` | `VisitaForm` (validadores contra los stores, fecha mínima, franjas pasadas no elegibles) | Smoke (pasado, fuera de horario, franja de 15 min, vendido, cliente inexistente); `fase5-visitas` |
| 5 | Sin dos visitas activas en el mismo inmueble, fecha y hora | servicio + **índice único parcial** `{inmuebleId, fecha, hora}` (activas) → 409 `SCHEDULE_CONFLICT` | selector de franjas libres/ocupadas, verificación previa, panel 409 en el formulario | Smoke (conflicto y **2 altas simultáneas → 201 + 409**); captura 16; `fase5-visitas` |
| 6 | No eliminar propietario/oficina con inmuebles, cliente con visitas, inmueble con visitas activas; ofrecer reasignar | `eliminar` de cada servicio → 409 `INTEGRITY` con cuántos y cuáles; `POST /:id/reasignar` | `BajasService` + `ReasignarDialog`; toasts con el motivo | Smoke; captura 13; `fase2-4-base` |
| 7 | Al eliminar un inmueble sin visitas activas, sus visitas históricas se tratan de forma coherente | transacción: se conservan con `inmuebleEliminado` + `inmuebleSnapshot` + entrada en el historial | historial por cliente muestra el snapshot; el dashboard deja de contarlas por oficina | Smoke (snapshot); `fase7-dashboard` (paso «eliminar») |

### 2.3 Requisitos no funcionales

| Requisito | Dónde / cómo | Evidencia |
|---|---|---|
| Stack exigido (Angular 22 standalone, signals, zoneless; Express 5 + TS + Mongoose 8; zod, helmet, cors, morgan, dotenv) | `package.json` de cada proyecto; `app.config.ts` (sin zone.js), `inject()`, control flow `@if/@for` | README (versiones exactas), build sin warnings |
| Arquitectura por capas y separación de responsabilidades | §1; vistas sin lógica de filtrado | Revisión de código; §5 |
| Listas tipadas privadas + signals de solo lectura + `computed()` sobre copias | `EntityStore` (`_items` privada, `items` readonly), `ConsultasStore`, `CatalogoStore` (filter/sort sobre copias) | §5.2; `fase6-consultas` («la lista original no se modifica») |
| Lazy loading por feature | `app.routes.ts` (`loadComponent` / `loadChildren`) | Build: un chunk por feature |
| Typed Reactive Forms | `NonNullableFormBuilder`, `FormControl<T>` en todos los formularios | Formularios de mantenimiento y visitas |
| Validación también en el backend («nunca confiar en el frontend») | zod + servicios; el 409 de horario se puede provocar desde la UI | Smoke (62–63 comprobaciones); captura 16 |
| Manejo global de errores HTTP | `errorInterceptor` → `ApiError` + toast; `SIN_TOAST` cuando el error se muestra en el formulario | Capturas 13 y 16 |
| Diseño Apple/visionOS con liquid glass, paleta y tipografía pedidas | `styles/_tokens.scss`, mixin `glass()`, Inter Variable | Capturas; §9 |
| Navegación: barra flotante glass (escritorio) y tab bar inferior (móvil) | `shared/layout/navbar`, `tab-bar` | Capturas 01 y 26; `fase2-4-base` |
| Responsive 1440 / 1024 / 768 / 390, tablas → tarjetas | mixins `mobile`, `hasta-tablet`; `.data-table` | Capturas 25–29; todas las suites comprueban «sin scroll horizontal» en 390 px |
| Accesibilidad | `aria-label` en botones de icono, `label` en cada input, foco visible, `aria-invalid`/`aria-describedby`, `aria-live`, combobox y radiogroups ARIA, `<dialog>` nativo, gráficos con `aria-label` y «Ver como tabla», `prefers-reduced-motion` y `prefers-reduced-transparency` | §9; `fase7-dashboard` |
| Modo oscuro con toggle persistido | `PreferenciasService` (`data-theme`), tokens oscuros, `ColoresService` para Chart.js | Captura 30; `fase2-4-base` (tema persistido), `fase7-dashboard` |
| Impresión A4 limpia (siempre en claro) | `styles/_print.scss` (`@page`, pie «página N»), `ficha.scss`, `reportes.scss` | `docs/ejemplos/*.pdf`; `fase8-reportes` |
| Persistencia local tolerante a fallos | `StorageService` (todo en `try/catch`, datos saneados al leer) | `fase2-4-base` (modo sin conexión) |
| Seguridad de credenciales | `backend/.env` en `.gitignore`, `.env.example` sin contraseña, URI enmascarada en logs | §10.3: búsqueda en el repositorio y en `git log -p` |
| Rendimiento | Lazy loading; `imgAncho` pide a Unsplash sólo el ancho necesario; Chart.js con registro selectivo; `track` en todos los `@for` | Build: carga inicial 393 kB (105 kB transferidos) |

### 2.4 Casos de demostración (RF-07)

| Caso | Dónde | Resultado con la semilla | Demostración |
|---|---|---|---|
| 1. Casas disponibles en venta en Machala con rango de precio editable | `ConsultasStore.aplicarCaso(1)`, `CasoDetalle` (inputs de precio) | 3 casas ($78.000–$168.000); con mínimo $100.000 → 2 | Captura 18; `fase6-consultas` |
| 2. Villas de una ciudad seleccionable con superficie mínima y equipamiento | `aplicarCaso(2)`, selector de ciudad en el recuadro, panel «Villas» | 2 villas en Guayaquil (≥ 200 m², seguridad 24 h + jardín) | Captura 19; `fase6-consultas` |
| 3. Disponibles en alquiler ordenados por canon ascendente | `aplicarCaso(3)` + tabla del catálogo reutilizada | 11 inmuebles, $380 → $1.800 | Captura 20; `fase6-consultas` |
| 4. Visitas de un inmueble con sus observaciones | `aplicarCaso(4)` + `LineaTiempoVisitas` (Fase 5) | INM-MCH-002: 3 visitas | `fase6-consultas`; captura 17 (misma línea de tiempo) |
| 5. Oficina responsable de un inmueble y ubicación de sus llaves | `aplicarCaso(5)`, tarjetas de oficina con contacto | INM-CUE-002: responsable OF-CUE, llaves en OF-GYE | Captura 21; `fase6-consultas` |
| 6. Estadísticas que cambian tras registrar/modificar/eliminar | `aplicarCaso(6)` → instrucciones + KPI en vivo + enlace al dashboard | — | Capturas 02–03; `fase7-dashboard` (crear → editar → programar → cancelar → eliminar) |

## 3. Modelo de dominio, colecciones e índices

Diagrama: [`diagrama-clases.png`](diagrama-clases.png) (generado de [`diagrama-clases.mmd`](diagrama-clases.mmd) con `npm run diagrama`).

### 3.1 Clases y justificación de las colecciones

| Clase | Persistencia | Justificación |
|---|---|---|
| `Oficina` | colección `oficinas` | Entidad con identidad propia (código único) a la que referencian muchos inmuebles por dos relaciones distintas (responsable y custodia de llaves). |
| `Propietario` | colección `propietarios` | Se consulta y edita por separado y un propietario tiene varios inmuebles: referenciar evita duplicar sus datos en cada inmueble. Cardinalidad de dominio 1..*; operativamente se admite 0 entre el alta del propietario y la de su primer inmueble (o tras una reasignación). |
| `Cliente` | colección `clientes` | Tiene ciclo de vida propio y muchas visitas; las preferencias son un objeto de valor embebido (`Preferencias`). |
| `Inmueble` (abstracta) + `Casa`, `Departamento`, `Villa`, `LocalComercial`, `EspacioOficina` | **una** colección `inmuebles` con **discriminators** por `tipo` | Herencia real: campos comunes en la base y obligatorios propios en cada subclase, validados por Mongoose y zod. Una sola colección permite listar, filtrar y ordenar el catálogo completo con una consulta e índices comunes. |
| `Precio`, `Imagen` | embebidos en el inmueble | Objetos de valor sin identidad ni uso fuera del inmueble; se leen siempre con él. |
| `Visita` | colección `visitas` | Relaciona inmueble y cliente (N..1 con cada uno), crece sin límite y se consulta por cualquiera de los dos (historiales) y por fecha: embebida en uno de ellos dificultaría el otro historial y la regla de franjas. |
| `CambioVisita`, `InmuebleSnapshot` | embebidos en la visita | Historial de cambios (auditoría) y copia mínima del inmueble eliminado (regla 7): pertenecen a la visita. |

Enumeraciones compartidas por backend y frontend: `TipoInmueble`, `EstadoInmueble`, `Modalidad`, `EstadoVisita`, `AccionHistorial`, `EquipamientoVilla`, `Acondicionamiento` (`backend/src/models/constants.ts` ⇄ `frontend/src/app/core/models/catalogos.ts`).

### 3.2 Índices

| Colección | Índice | Para qué |
|---|---|---|
| `inmuebles` | `referencia` **único** | Regla 1 (respaldo del 409 ante carreras) |
| `inmuebles` | `ciudad`, `tipo`, `modalidad`, `estado` y compuesto `{estado, modalidad, ciudad}` | Filtros de `GET /api/inmuebles` y agregaciones de `/api/estadisticas` |
| `inmuebles` | `propietarioId`, `oficinaResponsableId`, `oficinaLlavesId` | Comprobaciones de integridad y reasignación (regla 6), indicadores por oficina |
| `propietarios`, `clientes` | `cedula` **único** | Unicidad de la persona |
| `oficinas` | `codigo` **único**; `ciudad` | Unicidad; listados por ciudad |
| `visitas` | **único parcial** `{inmuebleId, fecha, hora}` con `estado ∈ {programada, reprogramada}` | Regla 5: imposible que existan dos visitas activas en la misma franja, aunque lleguen dos peticiones a la vez; canceladas y realizadas no ocupan la franja |
| `visitas` | `inmuebleId`, `clienteId`, `estado`, `{clienteId, fecha, hora}`, `{fecha, hora}` | Historiales, choque de agenda del cliente y orden cronológico |

## 4. API REST

Base `http://localhost:3000/api`. Todas las rutas con `:id` validan el `ObjectId` (400 si es inválido).

| Método y ruta | Descripción |
|---|---|
| `GET /health` | Estado de la API y de la conexión a MongoDB |
| `GET · POST /oficinas` · `GET · PUT · DELETE /oficinas/:id` | CRUD; DELETE con inmuebles → 409 con cuántos y cuáles (y su relación) |
| `POST /oficinas/:id/reasignar` | Mueve sus inmuebles (como responsable, de llaves o ambas) a otra oficina |
| `GET · POST /propietarios` · `GET · PUT · DELETE /propietarios/:id` · `POST /propietarios/:id/reasignar` | Igual que oficinas |
| `GET · POST /clientes` · `GET · PUT · DELETE /clientes/:id` | CRUD; DELETE con visitas → 409 |
| `GET /inmuebles` | Filtros: `ciudad, canton, zona, tipo, modalidad, estado, precioMin, precioMax, supMin, supMax, q, sort` |
| `GET /inmuebles/:id` | Con `propietario`, `oficinaResponsable` y `oficinaLlaves` poblados |
| `POST /inmuebles` · `PUT · DELETE /inmuebles/:id` | Alta/edición con reglas 1–3 (tipo inmutable en PUT); baja con regla 7 |
| `GET /inmuebles/referencia/:ref/disponible` | Validador asíncrono de referencia única (`excluirId` opcional) |
| `GET /inmuebles/:id/ficha` | Inmueble + propietario + oficinas + visitas con cliente + resumen (ficha imprimible) |
| `GET /visitas` | Filtros: `inmuebleId, clienteId, estado, desde, hasta` |
| `GET /visitas/disponibilidad` | Con `hora`: ¿se puede usar esa franja? Sin `hora`: las 20 franjas del día (libre / ocupada / cliente / actual / pasada / fuera) |
| `POST /visitas` · `GET · DELETE /visitas/:id` | Alta con reglas 4 y 5 |
| `PATCH /visitas/:id/reprogramar` · `/cancelar` · `/estado` | Reprogramar (historial), cancelar con motivo, marcar realizada (impresión obligatoria, fecha y hora alcanzadas) |
| `GET /estadisticas` | Agregación `$facet`: totales, por ciudad, tipo, estado, modalidad, visitas por estado, próximas e indicadores por oficina |

Códigos de error estables: `VALIDATION_ERROR`, `INVALID_ID`, `INVALID_JSON`, `REFERENCE_NOT_FOUND` (400) · `NOT_FOUND`, `ROUTE_NOT_FOUND` (404) · `DUPLICATE`, `CONFLICT`, `INTEGRITY`, `SCHEDULE_CONFLICT`, `INVALID_STATE` (409) · `INTERNAL` (500).

## 5. Frontend

### 5.1 Componentes

| Componente | Ruta / uso | Responsabilidad |
|---|---|---|
| `App` | raíz | Fondo con manchas de color, navbar, `<router-outlet>`, tab bar, toasts, diálogo de confirmación, aviso «Sin conexión» |
| `Navbar`, `TabBar`, `Brand`, `ThemeToggle` | layout | Barra flotante glass con indicador animado (escritorio); tab bar inferior (móvil); tema; corazón de favoritos con contador |
| `Dashboard`, `TarjetaGrafico` | `/dashboard` | 6 KPI, 4 gráficos, próximas visitas, validación con el servidor |
| `Catalogo`, `InmuebleCard`, `InmueblesResultados`, `OrdenVista` | `/catalogo` | Búsqueda, orden, tarjetas/tabla, paginación, «Solo favoritos» |
| `InmuebleDetalle`, `Lightbox` | `/catalogo/:id` | Detalle, galería con visor (teclado), llaves, visitas, acciones |
| `MantenimientoShell`, `InmueblesLista`/`InmuebleForm`, `PropietariosLista`/`PropietarioForm`, `OficinasLista`/`OficinaForm`, `ClientesLista`/`ClienteForm`, `ReasignarDialog` | `/mantenimiento/{inmuebles\|propietarios\|oficinas\|clientes}` (+ `/nuevo`, `/:id/editar`) | CRUD con formularios validados; reasignación ante 409 |
| `VisitasShell`, `VisitasLista`, `HistorialVisitas`, `LineaTiempoVisitas`, `VisitasDialogos`, `VisitaForm`, `FranjasSelector`, `VisitaAccion` | `/visitas`, `/visitas/historial/{inmueble\|cliente}?id=` | Agenda, programar/reprogramar/cancelar/realizar, historiales |
| `Consultas`, `PanelFiltros`, `CasosDemo`, `CasoDetalle`, `FiltrosGuardados` | `/consultas` | Filtros combinables, casos de demostración, filtros guardados, hoja inferior en móvil |
| `Reportes` | `/reportes` | Selector de ficha y resumen filtrable con totales, subtotales, impresión y exportación |
| `Ficha` | `/reportes/ficha/:id` | Ficha imprimible A4 |
| `NotFound` | `**` | Página 404 con regreso |
| Compartidos | `shared/ui`, `shared/forms`, `shared/directives`, `shared/pipes` | `Icon`, `PageHeader`, `EmptyState`, `SearchBox`, `Paginacion`, `ToastContainer`, `ConfirmDialog`, `FavoritoBtn`, `ComboBusqueda`, `ChartComponent` (`app-chart`), `NumeroAnimado`, `Campo`, `ResumenErrores`, `ImgFallback`, `ImgAnchoPipe`, guard `salirSinGuardarGuard` |

### 5.2 Listas tipadas y stores

Patrón común (`core/state/entity-store.ts`): la lista tipada es **privada** (`signal<readonly T[]>`), se expone como **signal de solo lectura** (`items`) más `computed()` derivados; cada operación CRUD llama a la API y, al confirmar el backend, **sustituye la lista por una nueva** (inmutabilidad), con lo que todo lo que depende de ella se recalcula solo.

| Store / servicio de estado | Lista tipada | Derivados principales |
|---|---|---|
| `OficinasStore`, `PropietariosStore`, `ClientesStore` | `Oficina[]`, `Propietario[]`, `Cliente[]` | `porId`, `total`, `filtrarPorTexto`; `reasignar()` |
| `InmueblesStore` | `Inmueble[]` (unión discriminada por `tipo`) | `ciudades`, `conteoPorPropietario`, `conteoPorOficina` |
| `VisitasStore` | `Visita[]` | `activas`, `conteoPorCliente`, `activasPorInmueble`; `programar`, `reprogramar`, `cancelar`, `marcarRealizada`, `franjasDelDia` |
| `DatosService` | — (fachada) | carga paralela, `listo`, `soloLectura` |
| `CatalogoStore` | — (sobre `InmueblesStore`) | búsqueda, orden, página, vista, favoritos |
| `AgendaService` | — (visitas + clientes + inmuebles + reloj) | `filas` (`VisitaVista[]`), filtros de la agenda, historiales, `resumen` |
| `ConsultasStore` | — (sobre `InmueblesStore`) | filtros, opciones dependientes, `resultados`, chips, casos; se instancia también en `Reportes` |
| `DashboardService` | — | KPI y series de los 4 gráficos; `compararConServidor()` |

### 5.3 Servicios

| Tipo | Servicios |
|---|---|
| API (HTTP puro) | `CrudApi<T>` + `OficinasApi`, `PropietariosApi`, `ClientesApi`, `InmueblesApi`, `VisitasApi`, `EstadisticasApi` |
| Estado | los de §5.2 |
| Almacenamiento local | `StorageService`, `PreferenciasService`, `FavoritosService`, `FiltrosService` |
| Interfaz | `ToastService`, `ConfirmService`, `BajasService`, `VisitasUi`, `ViewportService`, `RelojService`, `ColoresService`, `ExportacionService` |
| Interceptores | `errorInterceptor` (+ token `SIN_TOAST`) |
| Utilidades puras | `utils/texto` (normalización), `inmueble-vista`, `agenda` (hora de Ecuador, franjas), `consultas` (filtros, URL), `resumen` (totales) |

## 6. Persistencia

**MongoDB Atlas** es la fuente de verdad: cada alta, edición o baja se confirma en el servidor antes de reflejarse en la interfaz. Además, **localStorage** (siempre mediante `StorageService`, con `try/catch` y datos saneados al leer) guarda:

| Clave | Contenido | Uso |
|---|---|---|
| `ig360:preferencias` | tema, vista del catálogo, tamaño de página | Se aplican al arrancar |
| `ig360:favoritos` | ids de inmuebles | Corazón de las tarjetas, contador de la navbar, «Solo favoritos» |
| `ig360:filtros-guardados` | consultas con nombre (en forma de query params) | Consultas → Consultas guardadas |
| `ig360:cache:{oficinas,propietarios,clientes,inmuebles,visitas}` | última respuesta de cada colección + fecha | Si la API no responde: datos de la copia y **modo solo lectura** con aviso |

## 7. Reglas de negocio y dónde se validan

La matriz de §2.2 resume dónde se cumple cada regla. Detalle de la implementación por capas:

| # | Backend | Frontend |
|---|---|---|
| 1 | zod (`inmueble.schema.ts`) + `asegurarUnico` + índice único → 409 | `V.referencia()` + `referenciaDisponible` (debounce 450 ms) + `V.positivo()` |
| 2 | `precioCoherente` (zod `superRefine`) → 400 | `InmuebleForm.aplicarModalidad`: habilita/deshabilita y **limpia** el precio que deja de aplicar |
| 3 | unión discriminada zod + validadores de cada discriminator | tabla `CARACTERISTICAS` (un `FormGroup` por subclase) |
| 4 | `evaluarFranja`, `franjasDelDia`, `validarFranja` (hora de Ecuador) | `VisitaForm`: cliente/inmueble contra los stores, fecha ≥ hoy, franjas de 30 min; pasadas no seleccionables |
| 5 | servicio + índice único parcial → 409 `SCHEDULE_CONFLICT` | selector de franjas + verificación + panel 409 con alternativas |
| 6 | `eliminar` de cada servicio → 409 `INTEGRITY` con detalle | `BajasService` + `ReasignarDialog`; toasts |
| 7 | `inmuebles.service.ts` (`eliminar`, transacción) | aviso en la confirmación; recarga del store de visitas |

## 8. Decisiones de diseño aprobadas

Decisiones revisadas por el usuario al cerrar cada fase (el detalle y su motivación están en el Anexo):

| Fase | Decisión |
|---|---|
| 1 | Visitas en **franjas de 30 min** (08:00–17:30, hora de Ecuador) para que «misma hora» sea preciso; máx. 365 días de anticipación; un cliente no puede tener dos visitas activas a la misma hora (A.1.1) |
| 1 | **Regla 7**: las visitas históricas de un inmueble eliminado se **conservan** con un snapshot, en una transacción (A.1.2) |
| 1 | El **tipo** de un inmueble es **inmutable** en el PUT: otro tipo = otro inmueble (A.1.3) |
| 1 | El filtro de modalidad **venta/alquiler incluye «ambas»**; «ambas» sólo «ambas» (A.1.4) |
| 1 | Un inmueble con visitas activas no puede pasar a vendido/inactivo; reasignación en bloque `POST /:id/reasignar` (A.1.5) |
| 1/7 | **KPI con etiquetas inequívocas**: Total, Disponibles, Disponibles en venta, Disponibles en alquiler, Visitas registradas, Visitas próximas (A.1.6) |
| 0 | El DNS del adaptador de Windows se corrige en Windows, nunca con parches en código |
| 3 | 409 de integridad → diálogo de **reasignación** (propietarios/oficinas) o toast con el motivo (clientes/inmuebles) |
| 4 | Al ordenar por un precio, los inmuebles **sin ese precio van al final** en ambos sentidos (A.3.2) |
| 4 | Capturas sólo en la Fase 9 (`npm run capturas`) |
| 5 | Las **franjas ocupadas se pueden elegir** a propósito para que el 409 real del backend se vea en el formulario; errores de agenda en el formulario, no en toasts (A.4.2) |
| 5 | **Marcar como realizada** exige que la **fecha y la hora** de la visita hayan llegado (ajuste aprobado al iniciar la Fase 6) e impresión obligatoria |
| 6 | La consulta se refleja en la URL con `Location.replaceState` (sin navegación por cada cambio) (A.5.4) |
| 7 | Gráficos con `chart.update()` sobre el mismo chart (sin recrearlo) y colores leídos de los tokens (claro/oscuro) (A.6.3) |
| 8 | Impresión siempre en claro; el resumen de Reportes reutiliza el panel de Consultas con una instancia propia del store (A.7.1) |

## 9. Diseño visual y accesibilidad

- **Tipografía:** `"SF Pro Display", "SF Pro Text", -apple-system, BlinkMacSystemFont, "Inter Variable", "Segoe UI", system-ui`; títulos 600–700 con `letter-spacing: -0.02em`; cuerpo 15–16 px, interlineado 1.5; números con `tabular-nums`.
- **Paleta** (tokens en `styles/_tokens.scss`): fondo `#F5F5F7`, superficie `#FFFFFF`, texto `#1D1D1F`/`#6E6E73`; acento azul niebla `#6B8CAE`; salvia `#8FA98F`, arena `#D9C9B0`, lavanda `#A9A3C9`; estados éxito `#6BAA8A`, aviso `#D9A55B`, error `#D27C7C`, info `#7FA7C9` con fondos pastel y texto con contraste AA. Tema oscuro equivalente.
- **Formas:** radios 12/18/24 px, botones y chips tipo píldora, sombras suaves, espaciado en múltiplos de 4 px.
- **Liquid glass:** mixin `glass()` (fondo translúcido, `backdrop-filter: blur(24px) saturate(180%)`, borde luminoso y brillo en el borde superior) en navbar, tab bar, paneles de filtros, KPI, modales y toasts, sobre un fondo con tres manchas difuminadas.
- **Microinteracciones:** 200 ms `cubic-bezier(.2,.8,.2,1)`, elevación al pasar el cursor, skeletons de carga, animación de los KPI.
- **Accesibilidad:** foco visible, `label` asociado a cada campo, mensajes de error enlazados (`aria-describedby`, `aria-invalid`), regiones `aria-live`, roles ARIA en combobox, radiogroups y diálogos (`<dialog>` nativo: foco atrapado y Esc), gráficos con descripción textual y tabla, `prefers-reduced-motion` (sin animaciones) y `prefers-reduced-transparency` (superficies sólidas en lugar de vidrio).

## 10. Verificación

### 10.1 Compilación
- `npm run build` del frontend: **sin errores ni warnings** (carga inicial 393 kB, 105 kB transferidos; un chunk perezoso por feature).
- `npx tsc --noEmit` del backend: **0 errores**.

### 10.2 Pruebas automáticas (`npm run pruebas`)
Requiere `npm run dev`. Siembra antes de cada suite y deja la semilla restaurada al terminar.

| Suite | Qué cubre | Comprobaciones |
|---|---|---|
| `backend/scripts/smoke-test.sh` | API con curl: listados, duplicados, precios, tipos, todas las reglas de visitas (incluida la carrera de dos altas simultáneas), integridad, regla 7, estadísticas | 62–63* |
| `tests/e2e/fase2-4-base.mjs` | rutas, 404, tema, modo sin conexión, validaciones, 409 y reasignación, CRUD de oficina, catálogo, detalle, visor, tab bar | 44 |
| `tests/e2e/fase5-visitas.mjs` | programar con franjas, 409 en el formulario, reprogramar, cancelar, realizar, filtros, historiales, KPI, móvil | 51 |
| `tests/e2e/fase6-consultas.mjs` | filtros dependientes y combinados, precio por modalidad, villas, casos 1–6, URL, filtros guardados, hoja inferior | 55 |
| `tests/e2e/fase7-dashboard.mjs` | KPI, gráficos, accesibilidad, comparación con `/api/estadisticas` en cada paso del recorrido crear → editar → programar → cancelar → eliminar, `chart.update()`, modo oscuro | 45 |
| `tests/e2e/fase8-reportes.mjs` | ficha, impresión en claro, 18 fichas ≤ 2 páginas A4, resumen y totales, exportaciones, favoritos | 54 |

\* El smoke incluye «realizada hoy antes de su hora → 409», que sólo se ejecuta si aún quedan franjas en el día (antes de las 16:30); después se omite y se informa.

Resultado de la última ejecución: ver §10.4.

### 10.3 Seguridad de credenciales
Búsqueda de la contraseña de Atlas y de URIs `mongodb(+srv)://usuario:clave@` en **todos los archivos versionados** y en **todo el historial** (`git log --all -p`): ninguna coincidencia; sólo aparece la plantilla `mongodb+srv://<usuario>:<password>@…` de `backend/.env.example`. `backend/.env` está en `.gitignore` y nunca se ha versionado. La API muestra la URI enmascarada (`mongodb+srv://***:***@…`).

### 10.4 Resultado final
Ejecución del 18 de noviembre de 2026 (Edge headless, API y web locales, MongoDB Atlas):

| Suite | OK | Fallidas |
|---|---:|---:|
| humo-api (Fase 1) | 62 | 0 |
| fase2-4-base | 44 | 0 |
| fase5-visitas | 51 | 0 |
| fase6-consultas | 55 | 0 |
| fase7-dashboard | 45 | 0 |
| fase8-reportes | 54 | 0 |
| **Total** | **311** | **0** |

### 10.5 Ajustes hechos en la Fase 9
La revisión visual de las capturas finales encontró y corrigió:
- **Iconos rellenos** (estrellas de calificación, corazón de favoritos): el SVG traía `fill="none"` y el relleno aplicado al componente no le llegaba. `Icon` ahora hereda `fill` de su anfitrión (por defecto, sin relleno).
- **Hojas inferiores en móvil**: el contenido se veía pasar por debajo de la barra de acciones (relleno inferior del panel y fondo translúcido). El panel ya no tiene relleno inferior y la barra es opaca con desenfoque.
- **Resumen de Reportes en escritorio**: la tabla desbordaba junto al panel de filtros. En pantalla la columna «Oficina» muestra el código (nombre completo en el `title`; completo también al imprimir, en CSV y en JSON) y el relleno lateral de las celdas pasa a 8 px.

Además se añadieron al repositorio las pruebas E2E por fase (`tests/e2e/`), el ejecutor `npm run pruebas` y los generadores `npm run diagrama` y `npm run estructura`.

---

# Anexo: detalle por fase

Detalle técnico escrito al cierre de cada fase (se conserva tal cual; las referencias «§A.x» apuntan a este anexo).

## A.1 Backend: decisiones aprobadas (Fase 1)

Estas decisiones fueron revisadas y aprobadas al cerrar la Fase 1.

### A.1.1 Visitas en franjas de 30 minutos (reglas 4 y 5)
- Horario de atención **08:00–18:00** (hora de Ecuador, `America/Guayaquil`, independiente del huso del servidor). La última visita puede iniciar a las **17:30**.
- Las horas deben estar alineadas a franjas de 30 min (`09:00`, `09:30`…). **Motivo:** la regla 5 prohíbe dos visitas activas "a la misma hora"; sin franjas, `10:00` y `10:01` no colisionarían y la regla perdería sentido.
- Además: no se agenda en el pasado ni con más de 365 días de anticipación, y un mismo cliente no puede tener dos visitas activas en la misma franja.
- Implementación: `utils/tiempo.ts` (`validarFranja`) + `services/visitas.service.ts` (`evaluarFranja`), con el **índice único parcial** `{inmuebleId, fecha, hora}` sobre `estado ∈ {programada, reprogramada}` como segunda barrera ante condiciones de carrera (dos altas simultáneas → una 201 y otra 409).

### A.1.2 Regla 7: el borrado de un inmueble conserva sus visitas históricas
- Si el inmueble tiene visitas **activas** → `409 INTEGRITY` (hay que cancelarlas o reprogramarlas antes).
- Si sólo tiene visitas **históricas** (realizadas/canceladas), éstas **no se eliminan**: se marcan `inmuebleEliminado: true`, se guarda un `inmuebleSnapshot` (referencia, tipo, dirección, ciudad) y se añade una entrada `inmueble_eliminado` a su `historialCambios`.
- **Motivo:** el historial pertenece también al cliente; borrarlo destruiría información comercial (impresiones, calificaciones) y dejaría huecos en el historial por cliente.
- Todo ocurre en una **transacción** de MongoDB (comprobación de activas + actualización de visitas + borrado), para que no se cuele una visita nueva entre la comprobación y el borrado.

### A.1.3 El `tipo` de un inmueble es inmutable
- `PUT /api/inmuebles/:id` con un `tipo` distinto al actual → `400 INVALID_STATE`.
- **Motivo:** cada tipo es una subclase (discriminator) con campos obligatorios propios; convertir una casa en local dejaría atributos huérfanos o inválidos. Si cambia la naturaleza del inmueble, se crea uno nuevo. En el formulario de edición el selector de tipo queda deshabilitado.

### A.1.4 El filtro de modalidad "venta"/"alquiler" incluye "ambas"
- Filtrar por `modalidad=venta` devuelve los inmuebles en `venta` **y** en `ambas` (análogo con `alquiler`). Filtrar por `ambas` devuelve sólo los de `ambas`.
- **Motivo:** el usuario que busca "comprar" quiere ver todo lo que se puede comprar; un inmueble en modalidad "ambas" se puede comprar o alquilar.
- Implementación: `modalidadesCompatibles()` en `services/inmuebles.service.ts`; el frontend aplica la misma semántica en sus filtros con `computed()`.

### A.1.5 Otras decisiones
- **Coherencia de estado:** un inmueble con visitas activas no puede pasar a `vendido`/`inactivo` (409), en coherencia con la regla 4.
- **Reasignación antes de borrar (regla 6):** además del PUT de cada inmueble, existen `POST /api/propietarios/:id/reasignar` y `POST /api/oficinas/:id/reasignar` para mover en bloque los inmuebles asociados.
- **Relaciones como virtuals:** `GET /api/inmuebles/:id` devuelve los `*Id` originales **y** los objetos `propietario`, `oficinaResponsable`, `oficinaLlaves` poblados, sin cambiar la forma del documento.
- **Errores consistentes:** `{ error: { code, message, details? } }` con códigos estables (`VALIDATION_ERROR`, `DUPLICATE`, `INTEGRITY`, `SCHEDULE_CONFLICT`, `INVALID_STATE`, `REFERENCE_NOT_FOUND`…) que el frontend traduce a toasts.

### A.1.6 Definición de los indicadores (dashboard y `/api/estadisticas`)
Para que los KPI sean inequívocos se muestran con estas etiquetas:

| Etiqueta | Definición |
|---|---|
| Total inmuebles | Todos los inmuebles registrados |
| Disponibles | `estado = disponible` |
| Disponibles en venta | `estado = disponible` y `modalidad ∈ {venta, ambas}` |
| Disponibles en alquiler | `estado = disponible` y `modalidad ∈ {alquiler, ambas}` |
| Visitas próximas | Visitas activas con fecha/hora ≥ ahora (hora de Ecuador; misma comparación inclusiva en frontend y backend) |
| Visitas registradas | Todas las visitas (cualquier estado); el detalle desglosa realizadas y canceladas |
| Por cerrar *(detalle)* | Visitas activas cuya fecha/hora ya pasó: falta marcarlas como realizadas o cancelarlas |

## A.2 Mantenimiento y formularios (Fase 3)

### A.2.1 Formularios
- **Typed Reactive Forms** con `NonNullableFormBuilder`. Una base común (`FormularioBase`) gestiona alta/edición (`:id` por `withComponentInputBinding`), estado "no encontrado", guardado y errores del servidor.
- **Validadores propios** (`shared/forms/validadores.ts`) que devuelven el mensaje ya redactado (`{ clave: 'mensaje' }`). Replican las reglas zod; el backend vuelve a validarlo todo.
- **Mensajes**: `app-campo` muestra bajo cada input un único mensaje (error › "Verificando…" › confirmación › ayuda) cuando el control está *touched*, y conecta `aria-invalid`/`aria-describedby`.
- **Al guardar**: se marcan todos los campos, se espera a los validadores asíncronos y, si hay errores, aparece un **resumen enlazado** que recibe el foco. Mientras se envía, el botón queda deshabilitado ("Guardando…"). Los 400/409 del backend se asignan al campo correspondiente (`precio.venta`, `referencia`…).
- **Referencia única**: Angular cancela la validación anterior en cada tecla, así que un `timer` de 450 ms actúa como debounce. Verificado: 11 teclas producen **1** petición. En edición, la referencia propia no se consulta.
- **Unicidad de cédula y código de oficina**: se comprueba contra la lista del store y la respalda el 409 `DUPLICATE` del backend.
- **Salir con cambios sin guardar** pide confirmación (guard `salirSinGuardarGuard`).

### A.2.2 Bajas y reasignación (regla 6)
1. Diálogo de confirmación propio, con contexto (número de inmuebles o de visitas).
2. Si el backend responde 409 `INTEGRITY` al borrar un propietario o una oficina, la petición va sin toast y se abre `ReasignarDialog` con los inmuebles que devuelve `details.inmuebles` (para oficinas, con su relación: responsable / llaves).
3. Desde ese diálogo se puede: reasignar todos a otro destino (en oficinas, eligiendo qué relación mover) y opcionalmente completar la baja; o ir a editar cada inmueble por separado.
4. La baja posterior sólo se ofrece si la reasignación cubre todas las relaciones; si no, el backend volvería a responder 409.

### A.2.3 Listados
- La búsqueda vive en el store (`EntityStore.filtrarPorTexto`): índice normalizado sin tildes, todas las palabras deben coincidir y siempre devuelve una copia. La vista sólo aplica un debounce de 250 ms a lo que escribe el usuario.
- Tablas semánticas (`caption`, `scope`) que por debajo de 768 px pasan a tarjetas por CSS (`td[data-label]`).

### A.2.4 Ajuste en el backend
- `textoRequerido` genera mensajes neutros en género ("Campo obligatorio: la dirección"). Antes producía "La dirección es obligatorio".

## A.3 Catálogo y detalle (Fase 4)

### A.3.1 Estado del catálogo en un store
- `CatalogoStore` (`core/state/catalogo.store.ts`) concentra búsqueda, orden, página, tamaño de página y vista; la vista sólo pinta `visibles()`. Todo se calcula con `computed()` sobre una copia de la lista de `InmueblesStore`.
- Buscar, ordenar o cambiar el tamaño de página vuelven a la página 1. Si la lista encoge (bajas, búsqueda), `pagina()` se acota al total de páginas.
- La vista (tarjetas/tabla) y el tamaño de página (6/12/24) se guardan en localStorage mediante `PreferenciasService`; un valor guardado inválido cae al de por defecto.
- El store es `providedIn: 'root'`: al volver del detalle se conservan búsqueda, orden y página.

### A.3.2 Regla de ordenamiento por precio
- Al ordenar por **precio de venta**, los inmuebles que sólo se alquilan (sin precio de venta) van **siempre al final**, tanto en ascendente como en descendente; al ordenar por **canon de alquiler**, los que sólo se venden van al final. Los "ambas" participan en los dos órdenes.
- El precio considerado depende de la modalidad (venta sólo si se vende; canon sólo si se alquila). Los empates se resuelven por referencia, así el orden es estable.
- La interfaz avisa ("7 solo en alquiler … se muestran al final") y en la tabla la celda vacía se muestra como "—".

### A.3.3 Detalle
- Se alimenta de los stores, no de una petición aparte: refleja al instante ediciones y bajas. Si el id no existe (o el inmueble se elimina mientras se ve) se muestra "Inmueble no encontrado".
- El visor reúne la imagen principal y la galería ordenada por `orden`, sin URLs repetidas.
- Llaves: si `oficinaLlavesId` es nulo o igual a la responsable, se indica "en la misma oficina responsable"; si es distinta, se destaca con un aviso.
- "Programar visita" se deshabilita (con motivo) para inmuebles vendidos o inactivos (regla 4) y en modo solo lectura.

### A.3.4 Imágenes
- `appImgFallback` toma el control de `src`: recuerda qué URL falló y muestra `/img/placeholder.svg`. Si el mismo `<img>` recibe otra URL (visor), lo reintenta al instante y retira la marca `is-fallback`.
- La URL rota a propósito de la semilla está en la galería de **INM-MCH-002** (3.ª imagen del visor, "Fachada (imagen no disponible)").
- El pipe `imgAncho` pide a Unsplash sólo el ancho necesario (640 px en tarjetas, 160 px en miniaturas); el visor usa la imagen original.

### A.3.5 Favoritos
- `FavoritosService` guarda los ids en localStorage (`ig360:favoritos`) dentro de un `Set` inmutable en un signal. Sólo se aceptan strings al leer, para tolerar datos corruptos.

### A.3.6 Capturas
- Las capturas por fase se retiraron. `npm run capturas` (`scripts/capturas.mjs`, playwright-core con el Edge instalado) genera el set final en `docs/capturas/` en la Fase 9, con la API y la web en marcha.

## A.4 Gestión de visitas (Fase 5)

### A.4.1 Componentes y servicios
| Pieza | Ruta / ubicación | Responsabilidad |
|---|---|---|
| `VisitasShell` | `/visitas` (contenedor) | Cabecera con el resumen de la agenda (próximas, por cerrar, realizadas, total), pestañas Agenda / Historial por inmueble / Historial por cliente y los diálogos |
| `VisitasLista` | `/visitas` | Lista general: filtros por estado (chips con conteo y color de la paleta), rango de fechas (+ atajos Hoy / 7 días / Desde hoy / Anteriores), texto y orden. Tabla en escritorio, tarjetas en móvil. `?nueva=1&inmuebleId=…` abre el formulario precargado |
| `VisitaForm` | diálogo | Programar / reprogramar con Typed Reactive Forms; selectores con búsqueda; fecha; selector de franjas; panel de error del servidor |
| `FranjasSelector` | `features/visitas` | Grupo de radios accesible (ControlValueAccessor) con las 20 franjas: libre / ocupada / cliente ocupado / actual / pasada |
| `VisitaAccion` | diálogo | Cancelar (confirmación + motivo opcional) y marcar realizada (impresión obligatoria + calificación 1–5 opcional) |
| `HistorialVisitas` | `/visitas/historial/inmueble?id=…`, `/visitas/historial/cliente?id=…` | Selector + resumen + línea de tiempo cronológica (marcador «Hoy», estado, fecha/hora, cliente o inmueble, comentario, calificación, motivo y cambios de horario) |
| `ComboBusqueda` | `shared/ui` | Combobox ARIA reutilizable (↑/↓/Enter/Esc) como ControlValueAccessor: búsqueda sin tildes por nombre/cédula o referencia/dirección |
| `AgendaService` | `core/state` | Lógica de presentación sin estado propio: une visitas + clientes + inmuebles + reloj con `computed()`; filtra (sobre copias), cuenta por estado, arma historiales y el resumen que usan dashboard y cabecera |
| `RelojService` | `core/services` | Hora de Ecuador como signal (cada 30 s): «próximas», «por cerrar» y franjas pasadas se recalculan sin recargar |
| `VisitasUi` | `features/visitas` | Estado de interfaz: diálogo abierto y filtros de la lista (se conservan al ir al historial y volver) |

### A.4.2 Decisiones
- **Disponibilidad por día:** `GET /api/visitas/disponibilidad` sin `hora` devuelve las 20 franjas del día con su estado (`libre`, `ocupada`, `cliente`, `actual`, `pasada`, `fuera`) y los problemas que afectan al día completo. Con `hora` mantiene el comportamiento anterior (una franja). Ambas variantes reutilizan las mismas reglas que el alta (`problemasDeReferencias`, `validarFranja`).
- **Las franjas ocupadas se pueden elegir a propósito:** se marcan en rojo, la verificación avisa del choque y, si se envía igualmente, el backend responde **409 SCHEDULE_CONFLICT**, que se muestra en un panel dentro del formulario (código HTTP, mensaje, visita que ocupa la franja y franjas libres cercanas con un clic). Así se demuestra que la regla 5 se valida en el servidor y no sólo en la interfaz. Las pasadas y la franja actual (al reprogramar) no son seleccionables.
- **Errores en el formulario, no en toasts:** las operaciones de agenda se envían con `SIN_TOAST`; formulario y diálogos presentan el error del backend en su propio panel. El éxito sí se notifica con toast.
- **Marcar como realizada sólo cuando su momento llegó** (fecha + hora de la visita ≤ ahora, hora de Ecuador) y con **impresión obligatoria**; se valida en el frontend (`momentoLlego`: botón deshabilitado con explicación, campo obligatorio) y en el backend (`409 INVALID_STATE` si aún no llega, incluso el mismo día antes de su hora; zod `refine` → 400 sin comentario). *Ajuste al cerrar la Fase 5: antes se comparaba sólo la fecha.*
- **Visitas «por cerrar»:** activas cuyo momento ya pasó. La semilla incluye una (INM-CUE-001, ayer 09:00) para demostrar el cierre; el total sigue siendo 15.
- **Reprogramar** registra en `historialCambios` la franja anterior y el motivo, y deja el estado en `reprogramada`; `AgendaService` reconstruye cada cambio como «de → a» para la línea de tiempo.
- **`?nueva=1`:** el formulario se abre desde la URL (acceso desde el detalle del inmueble) y los parámetros se quitan al cerrarlo con `Location.replaceState` (sin navegación del router): una navegación extra abortaba la transición de vista en curso (`AbortError` de View Transitions, visible en modo desarrollo).
- **Accesos directos:** detalle del inmueble («Ver historial completo» e «Historial de visitas»), lista de clientes (icono de historial) y ficha del cliente en mantenimiento («Historial de visitas» con el número de visitas).

### A.4.3 Reactividad del dashboard
Cada operación (`programar`, `reprogramar`, `cancelar`, `marcarRealizada`) sustituye la visita en la lista del `VisitasStore` por la respuesta del backend. `AgendaService.resumen` es un `computed()` sobre esa lista, y lo leen los KPI «Visitas próximas» y «Visitas registradas» del dashboard y la cabecera de `/visitas`: cambian al instante, sin recargar. Verificado E2E (Edge headless): programar → 15→16 registradas y 7→8 próximas; reprogramar + cancelar + marcar realizada → próximas vuelve a 7 y desaparece «por cerrar».

## A.5 Consultas avanzadas (Fase 6)

### A.5.1 Componentes y servicios
| Pieza | Ubicación | Responsabilidad |
|---|---|---|
| `Consultas` | `/consultas` | Página: casos de demostración, panel lateral (escritorio/tablet) u hoja inferior (móvil), barra con contador «N de 18 inmuebles», chips de filtros activos, resultados y paginación. Sincroniza la URL |
| `PanelFiltros` | `features/consultas` | Filtros combinables (glass): ciudad → cantón → zona dependientes, tipo, modalidad, disponibilidad, rango de precio, rango de superficie y, para villas, habitaciones mínimas y equipamiento requerido |
| `CasosDemo` / `CasoDetalle` | `features/consultas` | 6 botones; cada uno precarga filtros y muestra un recuadro con una frase que explica los criterios y los controles propios del caso |
| `FiltrosGuardados` | `features/consultas` | Guardar la consulta actual con nombre, aplicar, renombrar en línea y eliminar (con confirmación) |
| `InmueblesResultados` | `features/catalogo` | Tarjetas o tabla con cabeceras ordenables; **extraído del catálogo** y reutilizado aquí |
| `OrdenVista` | `features/catalogo` | Selector de orden + conmutador tarjetas/tabla (catálogo y consultas) |
| `LineaTiempoVisitas` | `features/visitas` | Línea de tiempo de la Fase 5, **extraída** y reutilizada en el caso 4 (sin botones de acción) |
| `ConsultasStore` | `core/state` | Estado (filtros, orden, página, caso, inmueble del caso) y todos los `computed()` |
| `FiltrosService` | `core/services` | Filtros guardados en localStorage (`ig360:filtros-guardados`) |
| `ViewportService` | `core/services` | Punto de quiebre móvil como signal (panel lateral ⇄ hoja inferior) |
| `utils/consultas.ts` | `core/utils` | Funciones puras: `filtrarInmuebles`, `filtrosActivos`, `quitarFiltro`, `describirConsulta`, `desdeParams`/`aParams` |

### A.5.2 La lista original no se modifica
`ConsultasStore.resultados` es un `computed()` que lee la lista **de solo lectura** del `InmueblesStore` (`items()`), la filtra con `filtrarInmuebles` —`Array.prototype.filter`, que devuelve un array **nuevo**— y ordena **otra copia** con `ordenarInmuebles` (`[...lista].sort(...)`). Ninguna función de `utils/consultas.ts` escribe sobre su entrada; el comentario de cabecera del archivo y el de `ConsultasStore` lo indican. Verificado E2E: tras filtrar y ordenar en Consultas, el catálogo sigue mostrando los 18 inmuebles en su orden. Al ser `computed()`, cualquier alta/edición/baja recalcula los resultados al instante.

### A.5.3 Reglas de los filtros
- **Combinables (AND).** Modalidad: «venta» incluye «ambas», «alquiler» incluye «ambas», «Sólo venta y alquiler» = sólo «ambas» (criterio aprobado en la Fase 1).
- **Precio según la modalidad:** con modalidad venta/alquiler el rango se aplica al precio de venta o al canon; sin modalidad (o «ambas») el usuario elige a cuál. Un inmueble que no se ofrece en esa operación queda fuera cuando hay rango de precio.
- **Ubicación dependiente:** al elegir ciudad sólo se ofrecen sus cantones; con ciudad/cantón, sólo sus zonas (con número de inmuebles). Si se cambia la ciudad, el cantón o la zona que ya no corresponden se limpian.
- **Villas:** habitaciones mínimas y equipamiento sólo con tipo «Villa»; el equipamiento exige **todos** los marcados. Cambiar el tipo descarta esos filtros.
- Rangos invertidos (mínimo > máximo) se avisan bajo el campo; el resultado vacío muestra un estado vacío con «Limpiar filtros».

### A.5.4 URL y filtros guardados
- La consulta se refleja en query params (`ciudad`, `canton`, `zona`, `tipo`, `modalidad`, `precioDe`, `pmin`, `pmax`, `smin`, `smax`, `estado`, `hab`, `equip`, `orden`, `caso`, `inm`): se puede recargar o compartir. Se escribe con `Location.replaceState` (sin navegación por cada tecla, sin entradas de historial ni transiciones de vista) y se lee de `queryParamMap` (enlace compartido, recarga, atrás/adelante). `desdeParams` **sanea** los valores: lo desconocido o negativo se descarta.
- Los filtros guardados se persisten con la misma forma de query params y se re-sanean al leer; nombres obligatorios, ≤ 40 caracteres y sin repetir (sin distinguir mayúsculas ni tildes).

### A.5.5 Casos de demostración (verificados con la semilla)
| # | Precarga | Resultado con la semilla |
|---|---|---|
| 1 | Machala · casa · venta · disponible · $60.000–$180.000 (editable en el recuadro) · precio de venta ascendente | 3 casas (INM-MCH-001/002/003) |
| 2 | Ciudad con más villas (Guayaquil, elegible en el recuadro) · villa · ≥ 200 m² · seguridad 24 h + jardín · superficie descendente | 2 villas (INM-GYE-001/002) |
| 3 | Alquiler (incluye «ambas») · disponible · canon ascendente | 11 inmuebles, de $380 a $1.800 |
| 4 | Selector de inmueble (por defecto, el de más visitas) + línea de tiempo de la Fase 5 con observaciones | INM-MCH-002: 3 visitas |
| 5 | Selector de inmueble (por defecto, uno con llaves en otra oficina) + tarjetas de oficina responsable y de llaves con su contacto | INM-CUE-002 |
| 6 | Instrucciones + valores actuales de los KPI + enlace al dashboard | — |

No hizo falta modificar la semilla para los casos 1–3.

### A.5.6 Responsive
Escritorio (≥ 1024 px): panel lateral sticky. Tablet: panel encima de los resultados. Móvil (< 768 px): botón «Filtros (n)» que abre el panel como **hoja inferior** (`<dialog>` modal anclado abajo, con «Ver N resultados»); los casos pasan a un carrusel horizontal. Al probarlo se corrigió la barra de acciones sticky de los modales en móvil (con `bottom` negativo quedaba fuera del área visible y no recibía clics; afectaba también a los diálogos de visitas).

## A.6 Dashboard (Fase 7)

### A.6.1 Componentes y servicios
| Pieza | Ubicación | Responsabilidad |
|---|---|---|
| `Dashboard` | `/dashboard` | Vista pura: 6 KPI, 4 gráficos, «Próximas visitas», botón «Actualizar» y validación con el servidor |
| `DashboardService` | `core/state` | KPI y series como `computed()` sobre los stores (inmuebles, oficinas, visitas vía `AgendaService`) + `compararConServidor()` |
| `app-chart` (`ChartComponent`) | `shared/ui/chart` | Envoltorio propio de Chart.js 4 (registro selectivo: barras y dona). Crea el gráfico una vez y luego sólo `chart.update()` |
| `MemoriaGraficos` | `shared/ui/chart` | Último estado mostrado de cada gráfico: al volver al dashboard, el gráfico parte de ahí y anima al valor actual |
| `TarjetaGrafico` | `features/dashboard` | Título, estados «cargando» (skeleton) y «vacío», y botón «Ver como tabla» (`aria-expanded`/`aria-controls`) |
| `NumeroAnimado` | `shared/ui/numero-animado` | Cuenta del valor anterior al nuevo (~0,7 s) con un indicador «+1/−1»; recuerda el último valor visto (`MemoriaNumeros`) |
| `ColoresService` | `core/services` | Lee los tokens CSS de la paleta para el lienzo y los vuelve a leer al cambiar de tema (`data-theme` o `prefers-color-scheme`) |

### A.6.2 KPI
Total inmuebles, Disponibles, Disponibles en venta, Disponibles en alquiler, Visitas registradas y Visitas próximas (definiciones de §A.1.6), cada uno con icono y un subtexto breve («de 18 inmuebles», «de 11 en venta (incl. ambas)», «5 realizadas · 2 canceladas», «de 8 activas · 1 por cerrar»…).

### A.6.3 Gráficos
| Gráfico | Tipo | Colores (paleta) |
|---|---|---|
| Inmuebles por ciudad | Barras agrupadas: total y disponibles | Azul niebla / salvia |
| Inmuebles por tipo | Dona con el total en el centro (plugin propio `textoCentro`) | Azul niebla, salvia, arena, lavanda, info |
| Visitas por estado | Barras horizontales | Los mismos tokens que los chips de estado: programada `--c-info`, reprogramada `--c-warning`, realizada `--c-success`, cancelada `--c-danger` |
| Indicadores por oficina | Barras agrupadas: inmuebles responsables, llaves custodiadas, visitas (y en la tabla: disponibles y visitas activas) | Azul niebla, arena, lavanda |

- **Actualización en sitio:** cada `app-chart` recibe un `computed()`; un `effect()` modifica el dataset existente (`data.splice`, etiquetas, colores) y llama a `chart.update()`. El chart no se destruye ni se recrea; las pruebas lo verifican con `data-chart-id` (constante) y `data-actualizaciones` (aumenta).
- **Modo oscuro:** Chart.js no entiende `var(--…)`; `ColoresService` resuelve los tokens y, al cambiar el tema, los gráficos se re-colorean con `update()`.
- **Accesibilidad:** cada `<canvas>` es `role="img"` con un `aria-label` que describe todos los datos («Gráfico de dona de inmuebles por tipo, 18 en total: Casa 5, …»); «Ver como tabla» muestra los mismos datos en una tabla con `caption`, `th scope` y fila de totales. Con `prefers-reduced-motion` no hay animaciones.
- **Responsive:** 2 columnas en escritorio, 1 en móvil (`minmax(0, 1fr)`: con `1fr` la pista no encogía por debajo del ancho del canvas y la página desbordaba).

### A.6.4 Coherencia con el backend
`DashboardService.compararConServidor()` (botón «Comparar ahora») contrasta 31 indicadores con `GET /api/estadisticas`: KPI, ciudades, tipos, estados de visita e inmuebles/llaves/visitas por oficina. Para que coincidan se alinearon dos definiciones: «llaves custodiadas» = `oficinaLlavesId` o, si no hay, la responsable; las visitas por oficina excluyen las de inmuebles eliminados (regla 7), igual que el `$lookup` del backend; y «visita próxima» pasó a ser inclusiva (≥ ahora) también en el frontend.

### A.6.5 Verificación E2E (Edge headless, sin capturas)
Crear INM-PSJ-099 (casa en Pasaje) → editar su ciudad a Cuenca y su estado a «reservado» (el tipo es inmutable por la decisión de la Fase 1) → programar una visita → cancelarla → eliminar el inmueble. En cada paso, sin recargar, se comprueba el cambio en los KPI y en las tablas de los gráficos, y que el dashboard coincide con `/api/estadisticas` (35 valores). Además: cambio externo + «Actualizar» → mismo chart con más `update()`; cambio a modo oscuro → re-coloreado sin recrear; skeleton al cargar; 2/1 columnas; sin errores de consola. Al terminar se restaura la semilla.

## A.7 Reportes y extras (Fase 8)

### A.7.1 Componentes y servicios
| Pieza | Ubicación | Responsabilidad |
|---|---|---|
| `Ficha` | `/reportes/ficha/:id` | Ficha imprimible a partir de `GET /api/inmuebles/:id/ficha`; «Imprimir / Guardar PDF» (`window.print()`) y «Volver»; id inexistente o inválido → «Inmueble no encontrado» |
| `Reportes` | `/reportes` | Selector de ficha + resumen filtrable con totales, subtotales por ciudad o tipo, impresión y exportación |
| `PanelFiltros` (reutilizado) | `features/consultas` | El mismo panel de Consultas. `Reportes` declara `providers: [ConsultasStore]`, así el panel trabaja con una **instancia propia** y los filtros de ambas páginas no se mezclan; el botón «Usar los filtros de Consultas» copia los de la instancia raíz |
| `utils/resumen.ts` | `core/utils` | Funciones puras: `filasResumen`, `totalesDe`, `agrupar` |
| `ExportacionService` | `core/services` | CSV (BOM UTF-8, `;`, CRLF, comillas cuando hace falta, coma decimal, textos que empiezan por `= + @` neutralizados) y JSON; nombre `inmuebles_AAAA-MM-DD` con la fecha de Ecuador |
| `styles/_print.scss` | global | `@page` A4 con pie «InmoGestión 360 · página N» (`counter(page)` en el margen inferior) y reglas comunes de impresión |
| `scripts/ejemplos.mjs` | raíz (`npm run ejemplos`) | Genera con Playwright `docs/ejemplos/ficha-INM-MCH-001.pdf`, `resumen-machala.pdf` y el CSV, y comprueba que la ficha ocupe ≤ 2 páginas |

### A.7.2 Ficha imprimible
Encabezado con la agencia, la referencia y la fecha de generación; datos generales; precios según la modalidad (venta, canon o ambos); características según el tipo y equipamiento; propietario con contacto; oficina responsable y **oficina de llaves destacada** (borde grueso y aviso si es distinta); imagen principal + galería en cuadrícula (hasta 4 miniaturas, «+N más»; `appImgFallback` pone el placeholder si una URL falla); tabla de visitas con estado, observaciones y calificación. El título del documento («Ficha INM-MCH-001 · InmoGestión 360») es el nombre que propone el navegador al guardar el PDF.

### A.7.3 Impresión
- **Siempre en claro:** en `@media print` se reaplican los tokens claros con `:root:root:root` (más específico que `:root[data-theme='dark']` y que la preferencia del sistema).
- **Limpia:** sin navbar, tab bar, fondo con manchas, avisos ni elementos `.no-print`; sin glass, sombras ni fondos de color (los badges quedan con borde).
- **Sin cortes:** `break-inside: avoid` en secciones, bloques de oficinas, galería, imágenes, tablas y filas; los títulos no quedan al pie (`break-after: avoid`) y la sección de visitas pasa entera a la página siguiente si no cabe. Las tablas largas del resumen se parten entre filas y repiten la cabecera.
- **Ojo con el ancho:** el área imprimible A4 (≈ 703 px) es menor que el corte móvil (768 px), así que en papel también se aplican las reglas «móvil»; la ficha y el resumen las anulan dentro de `@media print` para conservar 2 columnas y la cuadrícula.
- **Verificado:** las 18 fichas de la semilla generan PDF de 1–2 páginas (máximo 2); revisión visual de `INM-MCH-001` y del caso más cargado (`INM-MCH-002`: 3 visitas y una imagen rota): sin elementos cortados.

### A.7.4 Resumen filtrable
Tabla con referencia, tipo, ciudad, modalidad, precio de venta, canon, superficie, estado y oficina. Fila de totales y tarjetas con cantidad, suma y promedio del precio de venta (sobre los que se venden), promedio del canon (sobre los que se alquilan) y superficie total; con «Agrupar por ciudad/tipo», cada grupo lleva título y subtotal. Filtros y agrupación quedan en la URL (`/reportes?ciudad=Machala&agrupar=tipo`). Impreso: encabezado de la agencia con fecha, criterios aplicados, tarjetas y tabla, sin panel ni botones.

### A.7.5 Favoritos
Corazón con contador en la navbar (también en móvil), que abre `/catalogo?favoritos=1`; botón «Solo favoritos (n)» en el catálogo con estado vacío propio. Los ids siguen en localStorage (`ig360:favoritos`).

### A.7.6 Verificación E2E (Edge headless, sin capturas)
54 comprobaciones de la Fase 8 (ficha, impresión en claro con modo oscuro activo, ≤ 2 páginas para las 18 fichas, resumen y totales contra la API, agrupaciones, independencia de filtros, CSV con BOM/`;`/tildes, JSON, favoritos y móvil sin desbordes) y repetición de las pruebas de las fases 5–7.
