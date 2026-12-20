# Changelog · CDM Analytics

## v0.4.4 — 2026-12-20

- **Acceso desde cualquier equipo**: repositorio publicado como público y app disponible en GitHub Pages: https://manueldigimallorca-commits.github.io/CDM-Analytics/
- **QR de acceso** (`qr-cdm-analytics.png`) para compartir con los compañeros.
- Añadido `.nojekyll` para servir el HTML/CSS/JS estático directamente en GitHub Pages.
- El Excel del CDM se sigue leyendo únicamente en el navegador del usuario.

## v0.4.3 — 2026-12-20

- **Periodo del CDM**: se infiere del contenido del propio Excel (último mes de la hoja `Evolutivo` o del histórico `*.YYMM` de `Base General`) antes de usar el nombre del archivo o la fecha de modificación. Un CDM de otro compañero renombrado sin mes sigue mostrando el periodo correcto.
- Probado con `CDM Nov` renombrado como `CDM Manuel.xlsx`: detecta **Nov 2026** y 22 meses de histórico hasta Oct 26.

## v0.4.2 — 2026-12-20

- **Backoffice**: al filtrar por `Cancelled` con «Pedidos válidos» se activa automáticamente «Todos» para mostrar resultados; al volver a válidos se limpia el filtro de estado incompatible.
- **Rankings**: mensaje específico cuando se consulta crecimiento vs LY en TV (el CDM no incluye dato LY de TV).
- **Comparar CDMs**: corregido el color de las diferencias positivas/negativas en los KPIs.
- Revisión final de IDs del DOM, navegación, filtros y consola sin errores.

## v0.4.1 — 2026-12-20

- **Comparar CDMs**: terminología actualizada a **CDM 1 · más antiguo** y **CDM 2 · más reciente** en tarjetas, botones, KPIs, gráfica, tablas, avisos, Backoffice y exportación CSV, evitando referencias a un «CDM actual».

## v0.4.0 — 2026-12-20

Entrega 4: comparativa entre dos CDM cerrados.

- **Comparar CDMs**: nueva sección para cargar dos CDM cerrados/definitivos (anterior y actual) de forma local e independiente.
- **KPIs por producto**: ACT anterior/actual, diferencia, variación %, dealers activos y altas/salidas.
- **Gráfica de barras y tabla comparativa por grupo** (subzona, municipio, huella, categoría Fibra/Prepago).
- **Tabla comparativa por dealer** con filtros, ordenación, estados de cambio y búsqueda.
- **Avisos entre CDM**: nuevos y resueltos.
- **Backoffice entre CDM**: comparativa de pedidos e instalaciones.
- Exportación CSV de la comparativa de dealers.
- **Periodo del CDM**: se detecta por el mes del nombre del archivo (con ajuste de año), corrigiendo el desfase en CDM cerrados descargados al mes siguiente.

## v0.3.0 — 2026-12-20

Entrega 3: Backoffice, exportaciones e informes.

- **Backoffice**: nueva sección alimentada por la hoja `Backoffice` del CDM, con KPIs (pedidos, validados, instalados, pendientes, fallidos y tiempo medio de validación), tabla filtrable y ordenable, y filtro de pedidos válidos (sin duplicados ni cancelados).
- **Ficha del dealer**: bloque de pedidos e instalaciones de Backoffice asociados al distribuidor.
- **Alertas globales**: panel de avisos de Backoffice (pedidos sin validar, pendientes de instalación e instalaciones fallidas) con acceso directo al dealer.
- **Exportaciones CSV** en Cartera, Evolutivos, Rankings, Alertas y Backoffice respetando filtros activos.
- **Informe imprimible / PDF** en Portada y Ficha del dealer con estilos `@media print`.
- El formato antiguo sin hoja `Backoffice` sigue funcionando y desactiva la sección.

## v0.2.2 — 2026-12-20

- **Rankings**: renombrado el bloque «Fondo 10» a «Dealers a vigilar» y actualizado el texto de la vista.

## v0.2.1 — 2026-12-19

- **Histórico completado hasta el último mes cerrado**: si `Base General` no incluye las columnas `*.YYMM` de los meses recientes (por ejemplo, un CDM de diciembre con histórico hasta agosto), se completan por dealer con `M-3`, `M-2` y `M-1`. La serie se detiene en el último mes finalizado y no añade el ACT del mes en curso.
- Afecta automáticamente a Portada, Ficha del dealer, Evolutivos, Rankings y totales.
- El formato antiguo `CDM Movil` también muestra los últimos 3 meses cerrados si tiene M-3/M-2/M-1.

## v0.2.0 — 2026-12-19

Entrega 2: análisis agregado, rankings y alertas globales.

- **Evolutivos**: evolución mensual de la cartera activa por subzona, municipio, huella, categoría Fibra y categoría Prepago, con pestañas por producto y gráfica multilínea de 20 meses (top grupos + «Otros» si hay más de 9).
- **Tabla comparativa por grupo**: dealers, ACT, proyección, objetivo, % objetivo, M-1, M-3, LY, var. M-1, var. LY, cuota y fila total; columnas ordenables.
- **Rankings y comparativas**: Top 10 y Fondo 10 por producto y métrica (ACT, vs M-1, vs LY, % objetivo), barras proporcionales, resumen comparativo y acceso a la ficha del dealer conservando el origen.
- **Alertas globales**: KPIs de avisos en activos (ventas a cero, objetivo bajo, bonos altos con Prepago bajo), filtros por tipo, buscador, listado con detalle y desglose por subzona.
- **Portada**: banner de avisos globales con acceso a Alertas; contador de avisos en el menú lateral.
- **Navegación**: nuevas secciones Evolutivos, Rankings y Alertas; botón «Volver» de la ficha adaptado a la vista de origen.
- Compatibilidad mantenida con el formato antiguo `CDM Movil` (sin histórico: Evolutivos muestra aviso y el resto de vistas sigue funcionando).

## v0.1.0 — 2026-12-19

Primera entrega (MVP) del visor de escritorio del CDM, en HTML/CSS/JS clásico para abrir en Chrome sin instalación.

- **Carga del CDM**: selector de archivo y arrastrar/soltar; lectura local con SheetJS (sin CDN).
- **Portada**: periodo del CDM (fecha de modificación del Excel), comercial/coordinador, tarjetas por producto (ACT, Proyección, Objetivo, % objetivo, YTD, Cumpl. YTD, vs MA, vs LY), resumen de cartera (activos, bonos, aperturas/cierres, dealers efectivos 3m) y gráfica de evolución mensual por producto.
- **Cartera**: tabla de dealers con búsqueda, filtros por subzona/municipio/huella/estado, ordenación por columnas, ceros en rojo/gris y avisos.
- **Ficha del dealer**: identidad y badges, bonos, bloque de avisos, tarjetas por producto con ACT/PROY/Objetivo/% Obj./M-1/M-2/M-3/LY, píldora de objetivo y gráfica de evolución de 20 meses por producto.
- **Soporte**: CDM completo (`Base General` + `Portada`) y formato antiguo (`CDM Movil`, sin histórico/objetivos).
- Librerías locales: SheetJS 0.20.3, Chart.js 4.4.7 y fuente Public Sans.
- Datos de prueba y Excel ignorados por Git (`datos/`, `*.xlsx`).
