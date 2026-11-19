# InmoGestión 360 — Guía de demostración

Pasos exactos para demostrar los **6 casos de consulta** y la **actualización en vivo del dashboard**, más los puntos que suelen pedirse en la revisión (conflicto de horario, integridad, reportes).

> **Fechas de esta guía.** La semilla calcula las fechas de las visitas **respecto al día en que se ejecuta** (`dia: +3` = dentro de 3 días). Las fechas de abajo corresponden a una semilla cargada el **miércoles 18 de noviembre de 2026**. Si se vuelve a ejecutar `npm run seed` otro día, **todas las fechas se desplazan** en la misma cantidad de días; los inmuebles, clientes, horas y resultados no cambian. Para ver las fechas vigentes: `/visitas` (lista general).

## 0. Preparación (2 minutos)

```bash
cd inmogestion360
npm run seed      # datos de demostración: 4 oficinas, 6 propietarios, 8 clientes, 18 inmuebles, 15 visitas
npm run dev       # API http://localhost:3000/api · web http://localhost:4200
```

Abrir **http://localhost:4200** (Edge o Chrome, ventana ≥ 1280 px). Si en el navegador quedaron datos de otra sesión (favoritos, filtros guardados, tema), se limpian con *F12 → Aplicación → Almacenamiento local → borrar* las claves `ig360:*`.

Valores iniciales del dashboard con la semilla:

| Total inmuebles | Disponibles | Disponibles en venta | Disponibles en alquiler | Visitas registradas | Visitas próximas |
|---:|---:|---:|---:|---:|---:|
| 18 | 14 | 8 | 11 | 15 | 7 |

*(«Visitas próximas» = activas con fecha y hora ≥ ahora; si la demostración se hace después de alguna hora de visita del día, puede bajar.)*

---

## 1. Los 6 casos de demostración (menú **Consultas**)

Cada caso es un botón en la parte superior de **Consultas**. Al pulsarlo se precargan los filtros, aparece un recuadro azul con **una frase que explica los criterios** y la URL refleja la consulta (se puede recargar o copiar).

### Caso 1 — Casas disponibles en venta en Machala con rango de precio
1. **Consultas** → botón **«1. Casas en venta en Machala»**.
2. Resultado: **3 casas** ordenadas por precio de venta ascendente: INM-MCH-001 ($78.000), INM-MCH-002 ($125.000) e INM-MCH-003 ($168.000, venta y alquiler). La vendida INM-MCH-004 no aparece (filtro «disponible»).
3. **Editar el rango:** en el recuadro, cambiar *Precio de venta mínimo* a **100000** → quedan **2** (MCH-002 y MCH-003). Los chips de filtros activos y la URL (`…&pmin=100000…`) se actualizan.
4. Opcional: quitar el chip **«Disponibilidad»** con su ✕ → aparece también la vendida.

### Caso 2 — Villas de una ciudad con superficie mínima y equipamiento
1. Botón **«2. Villas con equipamiento»**.
2. Precarga: ciudad **Guayaquil** (seleccionable en el recuadro), superficie **≥ 200 m²**, equipamiento **seguridad 24 h + jardín** (deben cumplirse **todos** los marcados), orden por superficie descendente.
3. Resultado: **2 villas**: INM-GYE-001 (320 m², Puerto Azul) e INM-GYE-002 (240 m², Los Ceibos Norte).
4. Para mostrar el «todos los marcados»: en el panel de filtros (sección *Villas*) marcar además **Piscina** → queda sólo INM-GYE-001. Bajar la superficie mínima a 150 → aparece también INM-GYE-003 si se desmarca *Jardín*.

### Caso 3 — Inmuebles disponibles en alquiler, de menor a mayor canon
1. Botón **«3. Alquileres por canon»**.
2. Resultado: **11 inmuebles** (alquiler y «venta y alquiler»), de **$380** (INM-PSJ-001) a **$1.800** (INM-GYE-005).
3. Pulsar **Tabla** (arriba a la derecha) para ver la columna *Alquiler* ordenada; la cabecera *Alquiler* alterna asc/desc.

### Caso 4 — Todas las visitas de un inmueble con sus observaciones
1. Botón **«4. Visitas de un inmueble»** → se elige automáticamente el inmueble con más visitas: **INM-MCH-002**.
2. Línea de tiempo (la misma de *Visitas → Historial por inmueble*) con el marcador **Hoy**:
   - **dom 8 nov 2026, 09:30** · Realizada · Luis Alberto Romero Pineda · «Le gustó la distribución y el estudio; pide revisar el precio» · ★★★★☆
   - **sáb 21 nov 2026, 10:00** · Programada · Luis Alberto Romero Pineda · «Segunda visita, viene con su esposa»
   - **sáb 21 nov 2026, 11:00** · Programada · Daniela Patricia Sánchez Feijóo
3. Cambiar el inmueble en el selector (escribir **GYE-001** + Enter) → 2 visitas (una realizada con 5★ y una programada el **mié 25 nov 2026, 10:30**).

### Caso 5 — Oficina responsable de un inmueble y ubicación de sus llaves
1. Botón **«5. Oficina y llaves»** → se elige un inmueble con llaves en otra oficina: **INM-CUE-002** (departamento en Cuenca).
2. Se ven dos tarjetas con el contacto de cada oficina: **responsable OF-CUE (Cuenca)** y **llaves en OF-GYE (Guayaquil)**, con el aviso «Las llaves están en una oficina distinta de la responsable».
3. Otros ejemplos para el selector: INM-MCH-003 (OF-MCH → llaves OF-PSJ), INM-GYE-003 (OF-GYE → OF-MCH). Un caso «normal»: INM-MCH-001 (llaves en la misma oficina).
4. El mismo dato aparece destacado en el **detalle** del inmueble (*Catálogo → tarjeta → «¿Dónde están las llaves?»*) y en su **ficha imprimible**.

### Caso 6 — Estadísticas que cambian al registrar, modificar o eliminar
El botón **«6. Dashboard en vivo»** muestra las instrucciones y los valores actuales. El recorrido completo está en la sección 2.

---

## 2. Dashboard que se actualiza sin recargar

Todos los indicadores y gráficos son `computed()` sobre los stores: cambian **al instante** y el número del KPI anima con un indicador **+1 / −1**. No hace falta recargar la página en ningún paso.

| Paso | Acción | Qué cambia en el **Dashboard** |
|---|---|---|
| 0 | Abrir **Dashboard** y anotar los valores (tabla de la sección 0). | — |
| 1 | **Mantenimiento → Inmuebles → Nuevo inmueble**: tipo *Casa*, referencia **INM-PSJ-099**, dirección *Av. 25 de Junio y Bolívar*, ciudad/cantón **Pasaje**, zona *Centro*, superficie 110, modalidad *Venta*, precio 70000, habitaciones 3, baños 2, plantas 1, cualquier propietario, oficina **OF-PSJ**, imagen `https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=1200&q=80` → **Registrar**. | Total **19 (+1)**, Disponibles **15**, Disponibles en venta **9**; barras *Pasaje* +1; dona *Casa* +1 (total al centro 19); OF-PSJ +1 inmueble y +1 llave. |
| 2 | Editar INM-PSJ-099: ciudad/cantón **Cuenca**, zona *El Ejido*, estado **Reservado** → **Guardar cambios**. *(El tipo no se puede cambiar: decisión aprobada en la Fase 1.)* | Disponibles **14 (−1)**, venta **8**; barras: Pasaje −1, Cuenca +1. |
| 3 | **Visitas → Programar visita**: cliente (escribir **0934567896**), inmueble **PSJ-099**, fecha **jue 19 nov 2026**, franja **08:00** → **Programar visita**. | Visitas registradas **16**, Visitas próximas **8**; barra *Programada* +1; aparece primera en «Próximas visitas». |
| 4 | En la lista de visitas, **Cancelar** esa visita (motivo opcional) → **Cancelar visita**. | Próximas **7 (−1)**; Programada −1, Cancelada +1. |
| 5 | **Mantenimiento → Inmuebles → Eliminar INM-PSJ-099** → confirmar. | Total vuelve a **18**; la visita cancelada se conserva como histórica (regla 7): Visitas registradas sigue en **16**. |
| 6 | En el dashboard, **Comparar ahora** (tarjeta *Validación con el servidor*). | «Los 31 indicadores coinciden con el servidor» (`GET /api/estadisticas`, agregación `$facet`). |

Extras del dashboard: **Ver como tabla** en cada gráfico; el **tema oscuro** (icono de la navbar) re-colorea los gráficos sin recrearlos; **Actualizar** vuelve a pedir los datos (útil si otro usuario cambió algo).

---

## 3. Otros puntos rápidos

**Conflicto de horario (409, regla 5).** *Visitas → Programar visita* → inmueble **MCH-002**, cualquier cliente, fecha **sáb 21 nov 2026**. Las franjas **10:00** y **11:00** salen *Ocupadas*. Elegir **10:00** y pulsar *Programar visita* → panel rojo **«HTTP 409 · SCHEDULE_CONFLICT — Conflicto de horario»** dentro del formulario con las franjas libres más cercanas (un clic para elegir una).

**Marcar como realizada.** En *Visitas* la fila de **INM-CUE-001** (**mar 17 nov 2026, 09:00**, Gabriela Sofía Jaramillo Ruiz) aparece como **«Por cerrar»**: *Realizada* → impresión obligatoria + estrellas. En las visitas futuras el botón está deshabilitado (la fecha y la hora deben haber llegado).

**Reprogramar.** Cualquier visita activa → *Reprogramar* → nueva fecha/franja + motivo → queda **«Reprogramada»** con el cambio en su historial (*Visitas → Historial por inmueble*).

**Integridad (regla 6).** *Mantenimiento → Propietarios → Eliminar* a **Carlos Andrés Espinoza Loayza** (4 inmuebles) → **409** → diálogo para **reasignar** sus inmuebles a otro propietario y eliminarlo después. *Clientes → Eliminar* a un cliente con visitas → toast con el motivo del 409.

**Validaciones.** *Nuevo inmueble* → tipo **Villa** → *Registrar* sin datos: errores bajo cada campo y resumen; escribir la referencia **INM-MCH-001** → «Ya existe…» (validador asíncrono); cambiar la modalidad habilita/deshabilita los precios.

**Catálogo.** Tarjetas/tabla, búsqueda, orden por precio (los que no tienen ese precio van al final), paginación 6/12/24, favoritos (♥, contador en la navbar, filtro «Solo favoritos»). En el detalle de **INM-MCH-002**, la tercera miniatura es una URL rota a propósito → imagen alternativa.

**Reportes.** *Reportes* → selector de ficha (**MCH-001**) → *Abrir ficha* → *Imprimir / Guardar PDF* (A4, siempre en claro, ≤ 2 páginas). Resumen: filtrar **Machala** + *Agrupar por tipo* → totales y subtotales; **CSV** (se abre bien en Excel en español) y **JSON**. Ejemplos ya generados en `docs/ejemplos/`.

**Sin conexión.** Con la app abierta, detener la API (Ctrl+C en `npm run dev` sólo del backend, o desconectar la red) y recargar: aviso «Sin conexión», datos desde la copia local y modo solo lectura.

**Al terminar:** `npm run seed` deja los datos como al principio.
