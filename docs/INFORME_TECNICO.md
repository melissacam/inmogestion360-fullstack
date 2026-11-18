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
| Visitas próximas | Visitas activas con fecha/hora ≥ ahora (hora de Ecuador; misma comparación inclusiva en frontend y backend) |
| Visitas registradas | Todas las visitas (cualquier estado); el detalle desglosa realizadas y canceladas |
| Por cerrar *(detalle)* | Visitas activas cuya fecha/hora ya pasó: falta marcarlas como realizadas o cancelarlas |

## 3. Reglas de negocio y dónde se validan

| # | Regla | Backend | Frontend |
|---|---|---|---|
| 1 | Referencia única; superficie y precios > 0 | zod (`inmueble.schema.ts`) + `asegurarUnico` + índice único → 409 | `V.referencia()` + validador asíncrono `referenciaDisponible` (debounce 450 ms) + `V.positivo()` |
| 2 | Precios coherentes con la modalidad | `precioCoherente` (zod `superRefine`) → 400 | `InmuebleForm.aplicarModalidad`: habilita/deshabilita y **limpia** el precio que deja de aplicar |
| 3 | Campos obligatorios por tipo | unión discriminada zod + validadores de cada discriminator Mongoose | tabla `CARACTERISTICAS` (un `FormGroup` por subclase; sólo el del tipo activo está habilitado) |
| 4 | Visitas: cliente/inmueble existentes, fecha/hora válidas, futuro, 08:00–18:00, no a vendidos/inactivos | `visitas.service.ts` (`evaluarFranja`, `franjasDelDia`) | `VisitaForm`: validadores de cliente/inmueble contra los stores (vendidos/inactivos deshabilitados en el selector), fecha no pasada (`min` + validador), sólo franjas de 30 min; franjas pasadas no seleccionables |
| 5 | Sin dos visitas activas en el mismo inmueble/fecha/hora | servicio + índice único parcial → 409 | selector de franjas (GET `/visitas/disponibilidad` sin hora) + verificación de la franja elegida; el 409 se muestra en un panel dentro del formulario con franjas alternativas |
| 6 | No borrar propietario/oficina con inmuebles, cliente con visitas, inmueble con visitas activas | servicios (`eliminar`) → 409 con conteo y listado | `BajasService` + `ReasignarDialog` (POST `/:id/reasignar`); 409 de cliente/inmueble → toast con el motivo |
| 7 | Borrado coherente de visitas históricas | `inmuebles.service.ts` (`eliminar`, transacción) | aviso en la confirmación; tras borrar se recarga el store de visitas |

## 4. Mantenimiento y formularios (Fase 3)

### 4.1 Formularios
- **Typed Reactive Forms** con `NonNullableFormBuilder`. Una base común (`FormularioBase`) gestiona alta/edición (`:id` por `withComponentInputBinding`), estado "no encontrado", guardado y errores del servidor.
- **Validadores propios** (`shared/forms/validadores.ts`) que devuelven el mensaje ya redactado (`{ clave: 'mensaje' }`). Replican las reglas zod; el backend vuelve a validarlo todo.
- **Mensajes**: `app-campo` muestra bajo cada input un único mensaje (error › "Verificando…" › confirmación › ayuda) cuando el control está *touched*, y conecta `aria-invalid`/`aria-describedby`.
- **Al guardar**: se marcan todos los campos, se espera a los validadores asíncronos y, si hay errores, aparece un **resumen enlazado** que recibe el foco. Mientras se envía, el botón queda deshabilitado ("Guardando…"). Los 400/409 del backend se asignan al campo correspondiente (`precio.venta`, `referencia`…).
- **Referencia única**: Angular cancela la validación anterior en cada tecla, así que un `timer` de 450 ms actúa como debounce. Verificado: 11 teclas producen **1** petición. En edición, la referencia propia no se consulta.
- **Unicidad de cédula y código de oficina**: se comprueba contra la lista del store y la respalda el 409 `DUPLICATE` del backend.
- **Salir con cambios sin guardar** pide confirmación (guard `salirSinGuardarGuard`).

### 4.2 Bajas y reasignación (regla 6)
1. Diálogo de confirmación propio, con contexto (número de inmuebles o de visitas).
2. Si el backend responde 409 `INTEGRITY` al borrar un propietario o una oficina, la petición va sin toast y se abre `ReasignarDialog` con los inmuebles que devuelve `details.inmuebles` (para oficinas, con su relación: responsable / llaves).
3. Desde ese diálogo se puede: reasignar todos a otro destino (en oficinas, eligiendo qué relación mover) y opcionalmente completar la baja; o ir a editar cada inmueble por separado.
4. La baja posterior sólo se ofrece si la reasignación cubre todas las relaciones; si no, el backend volvería a responder 409.

### 4.3 Listados
- La búsqueda vive en el store (`EntityStore.filtrarPorTexto`): índice normalizado sin tildes, todas las palabras deben coincidir y siempre devuelve una copia. La vista sólo aplica un debounce de 250 ms a lo que escribe el usuario.
- Tablas semánticas (`caption`, `scope`) que por debajo de 768 px pasan a tarjetas por CSS (`td[data-label]`).

### 4.4 Ajuste en el backend
- `textoRequerido` genera mensajes neutros en género ("Campo obligatorio: la dirección"). Antes producía "La dirección es obligatorio".

## 5. Catálogo y detalle (Fase 4)

### 5.1 Estado del catálogo en un store
- `CatalogoStore` (`core/state/catalogo.store.ts`) concentra búsqueda, orden, página, tamaño de página y vista; la vista sólo pinta `visibles()`. Todo se calcula con `computed()` sobre una copia de la lista de `InmueblesStore`.
- Buscar, ordenar o cambiar el tamaño de página vuelven a la página 1. Si la lista encoge (bajas, búsqueda), `pagina()` se acota al total de páginas.
- La vista (tarjetas/tabla) y el tamaño de página (6/12/24) se guardan en localStorage mediante `PreferenciasService`; un valor guardado inválido cae al de por defecto.
- El store es `providedIn: 'root'`: al volver del detalle se conservan búsqueda, orden y página.

### 5.2 Regla de ordenamiento por precio
- Al ordenar por **precio de venta**, los inmuebles que sólo se alquilan (sin precio de venta) van **siempre al final**, tanto en ascendente como en descendente; al ordenar por **canon de alquiler**, los que sólo se venden van al final. Los "ambas" participan en los dos órdenes.
- El precio considerado depende de la modalidad (venta sólo si se vende; canon sólo si se alquila). Los empates se resuelven por referencia, así el orden es estable.
- La interfaz avisa ("7 solo en alquiler … se muestran al final") y en la tabla la celda vacía se muestra como "—".

### 5.3 Detalle
- Se alimenta de los stores, no de una petición aparte: refleja al instante ediciones y bajas. Si el id no existe (o el inmueble se elimina mientras se ve) se muestra "Inmueble no encontrado".
- El visor reúne la imagen principal y la galería ordenada por `orden`, sin URLs repetidas.
- Llaves: si `oficinaLlavesId` es nulo o igual a la responsable, se indica "en la misma oficina responsable"; si es distinta, se destaca con un aviso.
- "Programar visita" se deshabilita (con motivo) para inmuebles vendidos o inactivos (regla 4) y en modo solo lectura.

### 5.4 Imágenes
- `appImgFallback` toma el control de `src`: recuerda qué URL falló y muestra `/img/placeholder.svg`. Si el mismo `<img>` recibe otra URL (visor), lo reintenta al instante y retira la marca `is-fallback`.
- La URL rota a propósito de la semilla está en la galería de **INM-MCH-002** (3.ª imagen del visor, "Fachada (imagen no disponible)").
- El pipe `imgAncho` pide a Unsplash sólo el ancho necesario (640 px en tarjetas, 160 px en miniaturas); el visor usa la imagen original.

### 5.5 Favoritos
- `FavoritosService` guarda los ids en localStorage (`ig360:favoritos`) dentro de un `Set` inmutable en un signal. Sólo se aceptan strings al leer, para tolerar datos corruptos.

### 5.6 Capturas
- Las capturas por fase se retiraron. `npm run capturas` (`scripts/capturas.mjs`, playwright-core con el Edge instalado) genera el set final en `docs/capturas/` en la Fase 9, con la API y la web en marcha.

## 6. Gestión de visitas (Fase 5)

### 6.1 Componentes y servicios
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

### 6.2 Decisiones
- **Disponibilidad por día:** `GET /api/visitas/disponibilidad` sin `hora` devuelve las 20 franjas del día con su estado (`libre`, `ocupada`, `cliente`, `actual`, `pasada`, `fuera`) y los problemas que afectan al día completo. Con `hora` mantiene el comportamiento anterior (una franja). Ambas variantes reutilizan las mismas reglas que el alta (`problemasDeReferencias`, `validarFranja`).
- **Las franjas ocupadas se pueden elegir a propósito:** se marcan en rojo, la verificación avisa del choque y, si se envía igualmente, el backend responde **409 SCHEDULE_CONFLICT**, que se muestra en un panel dentro del formulario (código HTTP, mensaje, visita que ocupa la franja y franjas libres cercanas con un clic). Así se demuestra que la regla 5 se valida en el servidor y no sólo en la interfaz. Las pasadas y la franja actual (al reprogramar) no son seleccionables.
- **Errores en el formulario, no en toasts:** las operaciones de agenda se envían con `SIN_TOAST`; formulario y diálogos presentan el error del backend en su propio panel. El éxito sí se notifica con toast.
- **Marcar como realizada sólo cuando su momento llegó** (fecha + hora de la visita ≤ ahora, hora de Ecuador) y con **impresión obligatoria**; se valida en el frontend (`momentoLlego`: botón deshabilitado con explicación, campo obligatorio) y en el backend (`409 INVALID_STATE` si aún no llega, incluso el mismo día antes de su hora; zod `refine` → 400 sin comentario). *Ajuste al cerrar la Fase 5: antes se comparaba sólo la fecha.*
- **Visitas «por cerrar»:** activas cuyo momento ya pasó. La semilla incluye una (INM-CUE-001, ayer 09:00) para demostrar el cierre; el total sigue siendo 15.
- **Reprogramar** registra en `historialCambios` la franja anterior y el motivo, y deja el estado en `reprogramada`; `AgendaService` reconstruye cada cambio como «de → a» para la línea de tiempo.
- **`?nueva=1`:** el formulario se abre desde la URL (acceso desde el detalle del inmueble) y los parámetros se quitan al cerrarlo con `Location.replaceState` (sin navegación del router): una navegación extra abortaba la transición de vista en curso (`AbortError` de View Transitions, visible en modo desarrollo).
- **Accesos directos:** detalle del inmueble («Ver historial completo» e «Historial de visitas»), lista de clientes (icono de historial) y ficha del cliente en mantenimiento («Historial de visitas» con el número de visitas).

### 6.3 Reactividad del dashboard
Cada operación (`programar`, `reprogramar`, `cancelar`, `marcarRealizada`) sustituye la visita en la lista del `VisitasStore` por la respuesta del backend. `AgendaService.resumen` es un `computed()` sobre esa lista, y lo leen los KPI «Visitas próximas» y «Visitas registradas» del dashboard y la cabecera de `/visitas`: cambian al instante, sin recargar. Verificado E2E (Edge headless): programar → 15→16 registradas y 7→8 próximas; reprogramar + cancelar + marcar realizada → próximas vuelve a 7 y desaparece «por cerrar».

## 7. Consultas avanzadas (Fase 6)

### 7.1 Componentes y servicios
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

### 7.2 La lista original no se modifica
`ConsultasStore.resultados` es un `computed()` que lee la lista **de solo lectura** del `InmueblesStore` (`items()`), la filtra con `filtrarInmuebles` —`Array.prototype.filter`, que devuelve un array **nuevo**— y ordena **otra copia** con `ordenarInmuebles` (`[...lista].sort(...)`). Ninguna función de `utils/consultas.ts` escribe sobre su entrada; el comentario de cabecera del archivo y el de `ConsultasStore` lo indican. Verificado E2E: tras filtrar y ordenar en Consultas, el catálogo sigue mostrando los 18 inmuebles en su orden. Al ser `computed()`, cualquier alta/edición/baja recalcula los resultados al instante.

### 7.3 Reglas de los filtros
- **Combinables (AND).** Modalidad: «venta» incluye «ambas», «alquiler» incluye «ambas», «Sólo venta y alquiler» = sólo «ambas» (criterio aprobado en la Fase 1).
- **Precio según la modalidad:** con modalidad venta/alquiler el rango se aplica al precio de venta o al canon; sin modalidad (o «ambas») el usuario elige a cuál. Un inmueble que no se ofrece en esa operación queda fuera cuando hay rango de precio.
- **Ubicación dependiente:** al elegir ciudad sólo se ofrecen sus cantones; con ciudad/cantón, sólo sus zonas (con número de inmuebles). Si se cambia la ciudad, el cantón o la zona que ya no corresponden se limpian.
- **Villas:** habitaciones mínimas y equipamiento sólo con tipo «Villa»; el equipamiento exige **todos** los marcados. Cambiar el tipo descarta esos filtros.
- Rangos invertidos (mínimo > máximo) se avisan bajo el campo; el resultado vacío muestra un estado vacío con «Limpiar filtros».

### 7.4 URL y filtros guardados
- La consulta se refleja en query params (`ciudad`, `canton`, `zona`, `tipo`, `modalidad`, `precioDe`, `pmin`, `pmax`, `smin`, `smax`, `estado`, `hab`, `equip`, `orden`, `caso`, `inm`): se puede recargar o compartir. Se escribe con `Location.replaceState` (sin navegación por cada tecla, sin entradas de historial ni transiciones de vista) y se lee de `queryParamMap` (enlace compartido, recarga, atrás/adelante). `desdeParams` **sanea** los valores: lo desconocido o negativo se descarta.
- Los filtros guardados se persisten con la misma forma de query params y se re-sanean al leer; nombres obligatorios, ≤ 40 caracteres y sin repetir (sin distinguir mayúsculas ni tildes).

### 7.5 Casos de demostración (verificados con la semilla)
| # | Precarga | Resultado con la semilla |
|---|---|---|
| 1 | Machala · casa · venta · disponible · $60.000–$180.000 (editable en el recuadro) · precio de venta ascendente | 3 casas (INM-MCH-001/002/003) |
| 2 | Ciudad con más villas (Guayaquil, elegible en el recuadro) · villa · ≥ 200 m² · seguridad 24 h + jardín · superficie descendente | 2 villas (INM-GYE-001/002) |
| 3 | Alquiler (incluye «ambas») · disponible · canon ascendente | 11 inmuebles, de $380 a $1.800 |
| 4 | Selector de inmueble (por defecto, el de más visitas) + línea de tiempo de la Fase 5 con observaciones | INM-MCH-002: 3 visitas |
| 5 | Selector de inmueble (por defecto, uno con llaves en otra oficina) + tarjetas de oficina responsable y de llaves con su contacto | INM-CUE-002 |
| 6 | Instrucciones + valores actuales de los KPI + enlace al dashboard | — |

No hizo falta modificar la semilla para los casos 1–3.

### 7.6 Responsive
Escritorio (≥ 1024 px): panel lateral sticky. Tablet: panel encima de los resultados. Móvil (< 768 px): botón «Filtros (n)» que abre el panel como **hoja inferior** (`<dialog>` modal anclado abajo, con «Ver N resultados»); los casos pasan a un carrusel horizontal. Al probarlo se corrigió la barra de acciones sticky de los modales en móvil (con `bottom` negativo quedaba fuera del área visible y no recibía clics; afectaba también a los diálogos de visitas).

## 8. Dashboard (Fase 7)

### 8.1 Componentes y servicios
| Pieza | Ubicación | Responsabilidad |
|---|---|---|
| `Dashboard` | `/dashboard` | Vista pura: 6 KPI, 4 gráficos, «Próximas visitas», botón «Actualizar» y validación con el servidor |
| `DashboardService` | `core/state` | KPI y series como `computed()` sobre los stores (inmuebles, oficinas, visitas vía `AgendaService`) + `compararConServidor()` |
| `app-chart` (`ChartComponent`) | `shared/ui/chart` | Envoltorio propio de Chart.js 4 (registro selectivo: barras y dona). Crea el gráfico una vez y luego sólo `chart.update()` |
| `MemoriaGraficos` | `shared/ui/chart` | Último estado mostrado de cada gráfico: al volver al dashboard, el gráfico parte de ahí y anima al valor actual |
| `TarjetaGrafico` | `features/dashboard` | Título, estados «cargando» (skeleton) y «vacío», y botón «Ver como tabla» (`aria-expanded`/`aria-controls`) |
| `NumeroAnimado` | `shared/ui/numero-animado` | Cuenta del valor anterior al nuevo (~0,7 s) con un indicador «+1/−1»; recuerda el último valor visto (`MemoriaNumeros`) |
| `ColoresService` | `core/services` | Lee los tokens CSS de la paleta para el lienzo y los vuelve a leer al cambiar de tema (`data-theme` o `prefers-color-scheme`) |

### 8.2 KPI
Total inmuebles, Disponibles, Disponibles en venta, Disponibles en alquiler, Visitas registradas y Visitas próximas (definiciones de §2.6), cada uno con icono y un subtexto breve («de 18 inmuebles», «de 11 en venta (incl. ambas)», «5 realizadas · 2 canceladas», «de 8 activas · 1 por cerrar»…).

### 8.3 Gráficos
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

### 8.4 Coherencia con el backend
`DashboardService.compararConServidor()` (botón «Comparar ahora») contrasta 31 indicadores con `GET /api/estadisticas`: KPI, ciudades, tipos, estados de visita e inmuebles/llaves/visitas por oficina. Para que coincidan se alinearon dos definiciones: «llaves custodiadas» = `oficinaLlavesId` o, si no hay, la responsable; las visitas por oficina excluyen las de inmuebles eliminados (regla 7), igual que el `$lookup` del backend; y «visita próxima» pasó a ser inclusiva (≥ ahora) también en el frontend.

### 8.5 Verificación E2E (Edge headless, sin capturas)
Crear INM-PSJ-099 (casa en Pasaje) → editar su ciudad a Cuenca y su estado a «reservado» (el tipo es inmutable por la decisión de la Fase 1) → programar una visita → cancelarla → eliminar el inmueble. En cada paso, sin recargar, se comprueba el cambio en los KPI y en las tablas de los gráficos, y que el dashboard coincide con `/api/estadisticas` (35 valores). Además: cambio externo + «Actualizar» → mismo chart con más `update()`; cambio a modo oscuro → re-coloreado sin recrear; skeleton al cargar; 2/1 columnas; sin errores de consola. Al terminar se restaura la semilla.

## 9. Reportes y extras (Fase 8)

### 9.1 Componentes y servicios
| Pieza | Ubicación | Responsabilidad |
|---|---|---|
| `Ficha` | `/reportes/ficha/:id` | Ficha imprimible a partir de `GET /api/inmuebles/:id/ficha`; «Imprimir / Guardar PDF» (`window.print()`) y «Volver»; id inexistente o inválido → «Inmueble no encontrado» |
| `Reportes` | `/reportes` | Selector de ficha + resumen filtrable con totales, subtotales por ciudad o tipo, impresión y exportación |
| `PanelFiltros` (reutilizado) | `features/consultas` | El mismo panel de Consultas. `Reportes` declara `providers: [ConsultasStore]`, así el panel trabaja con una **instancia propia** y los filtros de ambas páginas no se mezclan; el botón «Usar los filtros de Consultas» copia los de la instancia raíz |
| `utils/resumen.ts` | `core/utils` | Funciones puras: `filasResumen`, `totalesDe`, `agrupar` |
| `ExportacionService` | `core/services` | CSV (BOM UTF-8, `;`, CRLF, comillas cuando hace falta, coma decimal, textos que empiezan por `= + @` neutralizados) y JSON; nombre `inmuebles_AAAA-MM-DD` con la fecha de Ecuador |
| `styles/_print.scss` | global | `@page` A4 con pie «InmoGestión 360 · página N» (`counter(page)` en el margen inferior) y reglas comunes de impresión |
| `scripts/ejemplos.mjs` | raíz (`npm run ejemplos`) | Genera con Playwright `docs/ejemplos/ficha-INM-MCH-001.pdf`, `resumen-machala.pdf` y el CSV, y comprueba que la ficha ocupe ≤ 2 páginas |

### 9.2 Ficha imprimible
Encabezado con la agencia, la referencia y la fecha de generación; datos generales; precios según la modalidad (venta, canon o ambos); características según el tipo y equipamiento; propietario con contacto; oficina responsable y **oficina de llaves destacada** (borde grueso y aviso si es distinta); imagen principal + galería en cuadrícula (hasta 4 miniaturas, «+N más»; `appImgFallback` pone el placeholder si una URL falla); tabla de visitas con estado, observaciones y calificación. El título del documento («Ficha INM-MCH-001 · InmoGestión 360») es el nombre que propone el navegador al guardar el PDF.

### 9.3 Impresión
- **Siempre en claro:** en `@media print` se reaplican los tokens claros con `:root:root:root` (más específico que `:root[data-theme='dark']` y que la preferencia del sistema).
- **Limpia:** sin navbar, tab bar, fondo con manchas, avisos ni elementos `.no-print`; sin glass, sombras ni fondos de color (los badges quedan con borde).
- **Sin cortes:** `break-inside: avoid` en secciones, bloques de oficinas, galería, imágenes, tablas y filas; los títulos no quedan al pie (`break-after: avoid`) y la sección de visitas pasa entera a la página siguiente si no cabe. Las tablas largas del resumen se parten entre filas y repiten la cabecera.
- **Ojo con el ancho:** el área imprimible A4 (≈ 703 px) es menor que el corte móvil (768 px), así que en papel también se aplican las reglas «móvil»; la ficha y el resumen las anulan dentro de `@media print` para conservar 2 columnas y la cuadrícula.
- **Verificado:** las 18 fichas de la semilla generan PDF de 1–2 páginas (máximo 2); revisión visual de `INM-MCH-001` y del caso más cargado (`INM-MCH-002`: 3 visitas y una imagen rota): sin elementos cortados.

### 9.4 Resumen filtrable
Tabla con referencia, tipo, ciudad, modalidad, precio de venta, canon, superficie, estado y oficina. Fila de totales y tarjetas con cantidad, suma y promedio del precio de venta (sobre los que se venden), promedio del canon (sobre los que se alquilan) y superficie total; con «Agrupar por ciudad/tipo», cada grupo lleva título y subtotal. Filtros y agrupación quedan en la URL (`/reportes?ciudad=Machala&agrupar=tipo`). Impreso: encabezado de la agencia con fecha, criterios aplicados, tarjetas y tabla, sin panel ni botones.

### 9.5 Favoritos
Corazón con contador en la navbar (también en móvil), que abre `/catalogo?favoritos=1`; botón «Solo favoritos (n)» en el catálogo con estado vacío propio. Los ids siguen en localStorage (`ig360:favoritos`).

### 9.6 Verificación E2E (Edge headless, sin capturas)
54 comprobaciones de la Fase 8 (ficha, impresión en claro con modo oscuro activo, ≤ 2 páginas para las 18 fichas, resumen y totales contra la API, agrupaciones, independencia de filtros, CSV con BOM/`;`/tildes, JSON, favoritos y móvil sin desbordes) y repetición de las pruebas de las fases 5–7.

## 10. Pendiente de documentar (fases siguientes)
Componentes, listas tipadas y stores, servicios del frontend, persistencia local (localStorage), endpoints completos, decisiones de UI (glass, paleta, tipografía) y justificación de clases y colecciones.
