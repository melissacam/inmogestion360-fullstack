# Capturas — índice

Generadas con `npm run capturas` (`scripts/capturas.mjs`, Edge headless) sobre los datos de la semilla cargada el 18 de noviembre de 2026. Escritorio a 1440 px salvo indicación; tablet 768 px; móvil 390 px a 2×.

Notas de la captura: los avisos transitorios (toasts) se ocultan; en las capturas de página completa, los paneles que en pantalla son *sticky* (filtros, barra «Registrar» del formulario) se muestran en su posición natural, porque una imagen estática no tiene scroll. Las de móvil (26–29) y las de diálogos muestran la pantalla visible.

| # | Captura | Qué muestra | Requisito que evidencia |
|---|---|---|---|
| 01 | [01-dashboard.png](01-dashboard.png) | Dashboard completo: 6 KPI con icono y subtexto, barras por ciudad, dona por tipo con total al centro, visitas por estado, próximas visitas, indicadores por oficina y validación con el servidor | RF-08 (KPI y gráficos con Chart.js, colores de la paleta) |
| 02 | [02-dashboard-antes.png](02-dashboard-antes.png) | KPI iniciales con la semilla (18 inmuebles, 14 disponibles, 8 en venta) | RF-08 / caso 6: estado inicial |
| 03 | [03-dashboard-despues.png](03-dashboard-despues.png) | Mismo dashboard tras registrar INM-PSJ-099 desde Mantenimiento, sin recargar: 19 / 15 / 9 con el indicador «+1» y la dona en 19 | RF-08 / caso 6: actualización instantánea con `computed()` |
| 04 | [04-catalogo-tarjetas.png](04-catalogo-tarjetas.png) | Catálogo en tarjetas: imagen, referencia, tipo, ubicación, superficie, modalidad, precios, estado y favorito; paginación de 12 | RF-03, RF-05 (tarjeta) |
| 05 | [05-catalogo-tabla-orden-precio.png](05-catalogo-tabla-orden-precio.png) | Vista tabla ordenada por precio de venta ascendente; los 7 de sólo alquiler al final, con aviso | RF-03 (tabla, orden, paginación 24) |
| 06 | [06-catalogo-sin-resultados.png](06-catalogo-sin-resultados.png) | Búsqueda sin coincidencias: estado vacío con ilustración y «Limpiar filtros» | RF-03 (estado vacío) |
| 07 | [07-detalle-inmueble.png](07-detalle-inmueble.png) | Detalle de INM-CUE-002: galería, características por tipo, precios, visitas, propietario, oficina responsable y recuadro «¿Dónde están las llaves?» (en otra oficina, con aviso) | RF-05 (detalle, llaves, acciones) |
| 08 | [08-galeria-lightbox.png](08-galeria-lightbox.png) | Visor de la galería (1/5) con navegación y miniaturas | RF-05 (lightbox con teclado) |
| 09 | [09-imagen-placeholder.png](09-imagen-placeholder.png) | Imagen con URL rota sustituida por el placeholder de la paleta | RF-05 (`appImgFallback`) |
| 10 | [10-form-villa-errores.png](10-form-villa-errores.png) | Alta de una villa sin datos: resumen de 15 errores y mensaje bajo cada campo, incluidos los propios de la villa | RF-04, reglas 1–3 |
| 11 | [11-form-local-comercial.png](11-form-local-comercial.png) | Alta de un local comercial: sección condicional del tipo, precios habilitados según la modalidad (alquiler), referencia verificada en el servidor, vista previa de la imagen | RF-04 (secciones por tipo, validador asíncrono), regla 2 |
| 12 | [12-confirmar-borrado.png](12-confirmar-borrado.png) | Diálogo de confirmación propio antes de eliminar un inmueble | RF-04 (confirmación, no `window.confirm`) |
| 13 | [13-409-reasignacion.png](13-409-reasignacion.png) | 409 al eliminar un propietario con 4 inmuebles: lista de inmuebles y reasignación a otro propietario | Regla 6 (integridad y reasignación) |
| 14 | [14-visitas-lista.png](14-visitas-lista.png) | Agenda: resumen, filtros por estado (chips de colores) y fechas, tabla con estado, observaciones, calificación, «Por cerrar» y acciones | RF-06 (lista general, filtros) |
| 15 | [15-visita-programar-franjas.png](15-visita-programar-franjas.png) | Programar visita: cliente e inmueble con búsqueda, fecha y franjas de 30 min libres/ocupadas; franja verificada | RF-06, reglas 4 y 5 (disponibilidad antes de guardar) |
| 16 | [16-visita-conflicto-409.png](16-visita-conflicto-409.png) | Franja ocupada enviada al servidor: panel «HTTP 409 · SCHEDULE_CONFLICT» en el formulario con la visita que la ocupa y franjas libres cercanas | Regla 5 (conflicto de horario mostrado en el formulario) |
| 17 | [17-historial-inmueble.png](17-historial-inmueble.png) | Historial de INM-MCH-002: resumen por estado y línea de tiempo con marcador «Hoy», cliente, observaciones y calificación | RF-06 (historial por inmueble) |
| 18 | [18-consulta-caso1.png](18-consulta-caso1.png) | Caso 1: casas disponibles en venta en Machala, $60.000–$180.000 (editable) → 3 resultados; frase de criterios y chips | RF-07 (caso 1, filtros combinables) |
| 19 | [19-consulta-caso2.png](19-consulta-caso2.png) | Caso 2: villas de Guayaquil ≥ 200 m² con seguridad 24 h y jardín → 2 resultados | RF-07 (caso 2, equipamiento: todos los marcados) |
| 20 | [20-consulta-caso3.png](20-consulta-caso3.png) | Caso 3: 11 inmuebles disponibles en alquiler, tabla ordenada por canon ascendente ($380 → $1.800) | RF-07 (caso 3) |
| 21 | [21-consulta-caso5-llaves.png](21-consulta-caso5-llaves.png) | Caso 5: oficina responsable (OF-CUE) y ubicación de las llaves (OF-GYE) de INM-CUE-002, con el contacto de cada una | RF-07 (caso 5) |
| 22 | [22-filtros-guardados.png](22-filtros-guardados.png) | Tres consultas guardadas con nombre (localStorage); la activa resaltada | RF-07 (filtros guardados), RF-10 |
| 23 | [23-reporte-resumen-subtotales.png](23-reporte-resumen-subtotales.png) | Resumen de los 18 inmuebles agrupado por ciudad: subtotales, fila de totales (cantidad, suma y promedio de venta, canon promedio, superficie), exportación CSV/JSON | RF-09 (resumen filtrable y exportación) |
| 24 | [24-ficha-imprimible.png](24-ficha-imprimible.png) | Ficha de INM-MCH-002 (vista previa A4): encabezado, datos, precios, características, propietario, oficinas con llaves destacadas, imágenes con placeholder y visitas | RF-09 (ficha imprimible; el PDF real está en `docs/ejemplos/`) |
| 25 | [25-tablet-768-catalogo.png](25-tablet-768-catalogo.png) | Catálogo a 768 px: 2 columnas, barra de herramientas reorganizada, navegación compacta | Responsive (tablet) |
| 26 | [26-movil-390-dashboard.png](26-movil-390-dashboard.png) | Dashboard a 390 px con la tab bar inferior glass | Responsive (móvil), navegación móvil |
| 27 | [27-movil-390-catalogo.png](27-movil-390-catalogo.png) | Catálogo a 390 px: tarjetas en una columna y tab bar | Responsive (móvil) |
| 28 | [28-movil-390-filtros-bottomsheet.png](28-movil-390-filtros-bottomsheet.png) | Panel de filtros de Consultas como hoja inferior con «Ver N resultados» | RF-07 + responsive (bottom sheet) |
| 29 | [29-movil-390-formulario.png](29-movil-390-formulario.png) | Formulario de visita en móvil: una columna, hoja inferior con acciones fijas | RF-06 + responsive (formulario en una columna) |
| 30 | [30-dashboard-oscuro.png](30-dashboard-oscuro.png) | Dashboard en modo oscuro: tokens oscuros y gráficos re-coloreados | Modo oscuro (extra) |
| 31 | [31-pagina-404.png](31-pagina-404.png) | Página 404 amigable con «Ir al inicio» y «Volver atrás» | RF-10 (ruta `**`) |
| 32 | [32-modo-sin-conexion.png](32-modo-sin-conexion.png) | API inaccesible: aviso «Sin conexión», datos de la copia local y modo solo lectura | RF-10 (caché en localStorage) |
