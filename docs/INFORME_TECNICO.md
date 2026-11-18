# InmoGestión 360 — Informe técnico

> Documento vivo: se completa al cierre de cada fase. Estado actual: **backend (Fase 1) documentado**; las secciones de frontend se completan en las Fases 2–9.

## 1. Arquitectura general

| Capa | Tecnología | Responsabilidad |
|---|---|---|
| Base de datos | MongoDB Atlas 8.0 | Fuente de verdad (colecciones `oficinas`, `propietarios`, `clientes`, `inmuebles`, `visitas`) |
| Backend | Node.js + Express 5 + TypeScript 7 + Mongoose 8 + zod 4 | API REST, validación y **todas** las reglas de negocio |
| Frontend | Angular 22 (standalone, signals, zoneless) | Interfaz responsive; replica las validaciones para dar feedback inmediato |

El backend está organizado en capas: `config` → `models` → `schemas` (zod) → `services` (reglas) → `controllers` → `routes`, más `middlewares` (validación, ObjectId, 404, errores).

## 2. Decisiones de diseño del backend (Fase 1)

Estas decisiones fueron revisadas y aprobadas al cerrar la Fase 1.

### 2.1 Visitas en franjas de 30 minutos (reglas 4 y 5)
- Horario de atención **08:00–18:00** (hora de Ecuador, `America/Guayaquil`, independiente del huso del servidor). La última visita puede iniciar a las **17:30**.
- Las horas deben estar alineadas a franjas de 30 min (`09:00`, `09:30`…). **Motivo:** la regla 5 prohíbe dos visitas activas "a la misma hora"; sin franjas, `10:00` y `10:01` no colisionarían y la regla perdería sentido.
- Además: no se agenda en el pasado ni con más de 365 días de anticipación, y un mismo cliente no puede tener dos visitas activas en la misma franja.
- Implementación: `utils/tiempo.ts` (`validarFranja`) + `services/visitas.service.ts` (`evaluarFranja`), con el **índice único parcial** `{inmuebleId, fecha, hora}` sobre `estado ∈ {programada, reprogramada}` como segunda barrera ante condiciones de carrera (dos altas simultáneas → una 201 y otra 409).

### 2.2 Regla 7: el borrado de un inmueble conserva sus visitas históricas
- Si el inmueble tiene visitas **activas** → `409 INTEGRITY` (hay que cancelarlas o reprogramarlas antes).
- Si sólo tiene visitas **históricas** (realizadas/canceladas), éstas **no se eliminan**: se marcan `inmuebleEliminado: true`, se guarda un `inmuebleSnapshot` (referencia, tipo, dirección, ciudad) y se añade una entrada `inmueble_eliminado` a su `historialCambios`.
- **Motivo:** el historial pertenece también al cliente; borrarlo destruiría información comercial (impresiones, calificaciones) y dejaría huecos en el historial por cliente.
- Todo ocurre en una **transacción** de MongoDB (comprobación de activas + actualización de visitas + borrado), para que no se cuele una visita nueva entre la comprobación y el borrado.

### 2.3 El `tipo` de un inmueble es inmutable
- `PUT /api/inmuebles/:id` con un `tipo` distinto al actual → `400 INVALID_STATE`.
- **Motivo:** cada tipo es una subclase (discriminator) con campos obligatorios propios; convertir una casa en local dejaría atributos huérfanos o inválidos. Si cambia la naturaleza del inmueble, se crea uno nuevo. En el formulario de edición el selector de tipo queda deshabilitado.

### 2.4 El filtro de modalidad "venta"/"alquiler" incluye "ambas"
- Filtrar por `modalidad=venta` devuelve los inmuebles en `venta` **y** en `ambas` (análogo con `alquiler`). Filtrar por `ambas` devuelve sólo los de `ambas`.
- **Motivo:** el usuario que busca "comprar" quiere ver todo lo que se puede comprar; un inmueble en modalidad "ambas" se puede comprar o alquilar.
- Implementación: `modalidadesCompatibles()` en `services/inmuebles.service.ts`; el frontend aplica la misma semántica en sus filtros con `computed()`.

### 2.5 Otras decisiones
- **Coherencia de estado:** un inmueble con visitas activas no puede pasar a `vendido`/`inactivo` (409), en coherencia con la regla 4.
- **Reasignación antes de borrar (regla 6):** además del PUT de cada inmueble, existen `POST /api/propietarios/:id/reasignar` y `POST /api/oficinas/:id/reasignar` para mover en bloque los inmuebles asociados.
- **Relaciones como virtuals:** `GET /api/inmuebles/:id` devuelve los `*Id` originales **y** los objetos `propietario`, `oficinaResponsable`, `oficinaLlaves` poblados, sin cambiar la forma del documento.
- **Errores consistentes:** `{ error: { code, message, details? } }` con códigos estables (`VALIDATION_ERROR`, `DUPLICATE`, `INTEGRITY`, `SCHEDULE_CONFLICT`, `INVALID_STATE`, `REFERENCE_NOT_FOUND`…) que el frontend traduce a toasts.

### 2.6 Definición de los indicadores (dashboard y `/api/estadisticas`)
Para que los KPI sean inequívocos se muestran con estas etiquetas:

| Etiqueta | Definición |
|---|---|
| Total inmuebles | Todos los inmuebles registrados |
| Disponibles | `estado = disponible` |
| Disponibles en venta | `estado = disponible` y `modalidad ∈ {venta, ambas}` |
| Disponibles en alquiler | `estado = disponible` y `modalidad ∈ {alquiler, ambas}` |
| Visitas próximas | Visitas activas con fecha/hora ≥ ahora (hora de Ecuador) |

## 3. Reglas de negocio y dónde se validan (backend)

| # | Regla | Backend |
|---|---|---|
| 1 | Referencia única; superficie y precios > 0 | zod (`inmueble.schema.ts`) + `asegurarUnico` + índice único → 409 |
| 2 | Precios coherentes con la modalidad | `precioCoherente` (zod `superRefine`) → 400 |
| 3 | Campos obligatorios por tipo | unión discriminada zod + validadores de cada discriminator Mongoose |
| 4 | Visitas: cliente/inmueble existentes, fecha/hora válidas, futuro, 08:00–18:00, no a vendidos/inactivos | `visitas.service.ts` (`evaluarFranja`) |
| 5 | Sin dos visitas activas en el mismo inmueble/fecha/hora | servicio + índice único parcial → 409 |
| 6 | No borrar propietario/oficina con inmuebles, cliente con visitas, inmueble con visitas activas | servicios (`eliminar`) → 409 con conteo y listado |
| 7 | Borrado coherente de visitas históricas | `inmuebles.service.ts` (`eliminar`, transacción) |

*(La columna "Frontend" se completa en las fases de formularios.)*

## 4. Pendiente de documentar (fases siguientes)
Componentes, listas tipadas y stores, servicios del frontend, persistencia local (localStorage), endpoints completos, decisiones de UI (glass, paleta, tipografía) y justificación de clases y colecciones.
