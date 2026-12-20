# CDM Analytics

👉 **[Abrir la app CDM Analytics](https://manueldigimallorca-commits.github.io/CDM-Analytics/)**

Visor de escritorio para exprimir el **CDM** (Excel de cartera de distribuidores). Se abre directamente en **Google Chrome** (o Edge) sin instalación, sin servidor y sin conexión a Internet: son solo archivos HTML, CSS y JavaScript.

> Los datos del CDM se leen y analizan **solo en el equipo**. El Excel no se sube a ningún servidor ni se guarda en el repositorio.

---

## Cómo abrirla

### Desde cualquier equipo con Chrome (GitHub Pages)
- URL de la app: **https://manueldigimallorca-commits.github.io/CDM-Analytics/** (no confundir con `github.com/...`, que es el repositorio de código)
- QR para compartir: ![QR CDM Analytics](qr-cdm-analytics.png)
- Abre el enlace (o escanea el QR), pulsa **Abrir CDM** y selecciona tu Excel local.

### En local, sin conexión
1. Abre `index.html` con doble clic (se abrirá en Chrome; si no, clic derecho → Abrir con → Google Chrome).
2. Pulsa **Abrir CDM** (o arrastra el Excel a la ventana).
3. Selecciona el archivo `.xlsx` del CDM.

No hay que instalar nada, ni ejecutar ningún `.exe`, ni instalar Python/Node. En portátiles corporativos no salta Defender porque no hay binarios.

- **Recomendado:** CDM completo con hojas `Base General` y `Portada` (formato 2026).
- También admite el formato antiguo de una sola hoja `CDM Movil` (sin histórico `*.YYMM`; usa M-3/M-2/M-1 para los últimos meses cerrados, sin objetivos ni avisos de objetivo/bonos).

---

## Qué incluye (Entrega 4 · v0.4.4)

### Portada
- Periodo del CDM (fecha de modificación del Excel), comercial, coordinador, nº de activos y fecha de importación.
- **Tarjetas por producto** (Fibra, Móvil pospago, Prepago, TV):
  - Ventas actuales (ACT), Proyección y Objetivo.
  - % objetivo (Cump de `Portada`), YTD, Cumplimiento YTD, vs MA y vs LY.
- **Resumen de cartera**: dealers activos, bonos activados, aperturas/cierres 3m y dealers efectivos 3m.
- **Banner de avisos globales** con acceso directo a la sección de Alertas.
- **Gráfica de evolución mensual** de la cartera activa (suma de los 20 meses disponibles, con pestañas por producto).

### Evolutivos
- Agregación mensual de la cartera activa por **subzona**, **municipio**, **huella**, **categoría Fibra** y **categoría Prepago**, con pestañas por producto (Fibra, Pospago, Prepago, TV).
- Gráfica multilínea de los **20 meses de histórico** por grupo (los grupos con más peso y «Otros» si hay muchos).
- **Tabla comparativa por grupo** ordenable: dealers, ACT, proyección, objetivo, % objetivo, M-1, M-3, LY, variaciones vs M-1/LY, cuota sobre la cartera activa y fila total.

### Rankings y comparativas
- Top 10 y Dealers a vigilar de distribuidores activos por producto y métrica: **ventas ACT**, **crecimiento vs M-1**, **crecimiento vs LY** y **cumplimiento de objetivo**.
- Barras proporcionales, comparación con la media/cartera y resumen de indicadores (dealers con dato, total, media, en positivo/negativo, ≥100 %, <60 %).
- Clic en cualquier dealer para abrir su ficha y volver al ranking.

### Alertas globales
- Resumen de los avisos de todos los distribuidores activos: dealers con avisos, **ventas a cero**, **objetivo bajo** y **bonos altos con Prepago bajo**.
- Filtros por tipo de aviso y buscador por dealer, ID, subzona, municipio o huella.
- Listado de dealers con detalle de cada aviso, acceso directo a su ficha y desglose de avisos por subzona.
- **Avisos de Backoffice**: pedidos sin validar, pendientes de instalación e instalaciones fallidas, con acceso directo al dealer.

### Backoffice
- Lectura local de la hoja `Backoffice` (pedidos e instalaciones). Si el CDM no la incluye, la sección queda desactivada.
- **KPIs**: pedidos, validados, instalados, pendientes de instalación, fallidos y tiempo medio de validación.
- **Tabla de pedidos** con filtros por validez (válidos por defecto, excluyendo duplicados y cancelados), producto, estado del pedido, estado de instalación, subzona y rango de fechas; buscador libre y ordenación por columnas.
- Clic en un pedido para abrir la **Ficha del dealer**, que incluye un bloque con sus pedidos e instalaciones de Backoffice.

### Exportaciones e informes
- **Exportar CSV** en Cartera, Evolutivos, Rankings, Alertas y Backoffice, respetando los filtros activos.
- **Imprimir / PDF** en la Portada y en la Ficha del dealer (estilos de impresión sin menús ni botones).

### Comparar CDMs
- Sección independiente para cargar **dos CDM cerrados/definitivos** (**CDM 1 · más antiguo** y **CDM 2 · más reciente**) y compararlos sin subir archivos.
- **KPIs comparativos por producto**: ACT CDM 1, ACT CDM 2, diferencia, variación %, dealers activos y altas/salidas de dealers activos.
- **Gráfica de barras y tabla por grupo** (subzona, municipio, huella, categoría Fibra o categoría Prepago) con dealers y ventas de cada CDM.
- **Tabla por dealer** con ACT anterior/actual, diferencia, variación %, estado (Nuevo, Sube, Baja, Igual, Cae a 0, Sale) y filtros por búsqueda, subzona, huella y tipo de cambio; columnas ordenables.
- **Avisos entre CDM**: avisos nuevos en el CDM actual y avisos resueltos respecto al anterior.
- **Backoffice entre CDM**: comparativa de pedidos válidos, validados, instalados, pendientes, fallidos y tiempo medio de validación.
- Exportación CSV de la comparativa de dealers.
- El periodo del CDM se detecta primero por el contenido del Excel (hoja `Evolutivo` o histórico de `Base General`) y, como respaldo, por el mes del nombre del archivo y la fecha de modificación. Así funciona también con CDM de otros compañeros aunque el archivo se haya renombrado.

### Cartera (explorador de dealers)
- Tabla de todos los distribuidores con filtros por **subzona**, **municipio**, **huella** y **estado** (Activos / Inactivos / Todos), buscador libre y ordenación por cualquier columna.
- Columnas: ID, nombre, subzona, municipio, huella, estado, ACT de Fibra/Pospago/Prepago/TV, bonos activados y nº de avisos.
- Ceros en rojo si el producto tiene actividad en otro periodo; en gris si no tiene actividad.

### Ficha del dealer
- Datos de identidad, badges (estado, acceso a Fibra, huella, categorías, alta, franquicia), bonos activados y avisos.
- **Avisos** (mismos criterios que GPV):
  1. Ventas a cero con actividad previa: ACT = 0 y M-1 > 0.
  2. Objetivo bajo: < 60 % con proyección > 0.
  3. Bonos altos con Prepago bajo: Bonos ≥ 100 y Prepago ≤ 5.
- Tarjetas por producto con **ACT, PROY, Objetivo, % Objetivo, M-1, M-2, M-3 y LY**, y píldora `Objetivo X · Y %` cuando el dealer tiene objetivo.
- **Gráfica de evolución mensual** del dealer (20 meses: Ene 2025 – Ago 2026) con pestañas por producto.

---

## Datos que usa del Excel

| Hoja | Uso |
|---|---|
| `Base General` | Cartera, ventas, objetivos, bonos (`Recuento`) e histórico mensual (`Fibra.2501…2608`, `Pospago/Posp.…`, `Prepago/Prep.…`, `Digi Tv.…`). Si faltan columnas `*.YYMM` de los últimos meses cerrados, se completan con `M-3`, `M-2` y `M-1`; la serie termina en el último mes completo (no incluye el ACT del mes en curso) |
| `Portada` | Cump, YTD, vs MA/LY, aperturas/cierres y dealers efectivos |
| `Backoffice` | Pedidos e instalaciones: `Order Id`, `Order Status`, `Dealer Id`, `Insert Date`, `Validation Date`, `Installation Status`, `Tipo Producto`, `Package Template` y flags de duplicado/cancelado |

Columnas destacadas de `Base General`: `Status Dealer`, `Acceso a Fibra`, `MUNICIPIO`, `Nombre Subzona`, `Tipo huella.1`, `Categoría Fibra/Prepago 2026`, `Fibra`, `Movil`, `Prepago`, `Digi Tv`, `Proy …`, `Obj …`, `… M-1/M-2/M-3/LY`, `Recuento` (bonos).

---

## Estructura

```
CDM-Analytics/
├── index.html
├── assets/
│   ├── app.css
│   ├── app.js
│   ├── fonts/public-sans-variable.ttf (+ licencia)
│   └── vendor/
│       ├── xlsx.full.min.js      SheetJS local (sin CDN)
│       ├── chart.umd.min.js      Chart.js local (sin CDN)
│       └── xlsx-LICENSE.txt
├── icons/
├── datos/                        (solo local, ignorado por git)
├── qr-cdm-analytics.png          QR con la URL pública de la app
├── .nojekyll                     Para servir el HTML estático en GitHub Pages
├── .opencode/
├── README.md
├── CHANGELOG.md
└── .gitignore
```

No hay dependencias externas ni CDN: todo se carga desde la propia carpeta.

---

## Privacidad y seguridad

- El Excel se lee en el navegador con la API `File` + SheetJS; el archivo del CDM no se envía a ningún servidor.
- No se guarda nada en servidores; no hay cuentas ni sincronización.
- Los archivos de `datos/` y cualquier `*.xlsx`, `*.xls`, `*.csv` están en `.gitignore`: **nunca se suben al repositorio**.
- Repositorio público en GitHub: `https://github.com/manueldigimallorca-commits/CDM-Analytics` (sin datos reales).
- App publicada con GitHub Pages: `https://manueldigimallorca-commits.github.io/CDM-Analytics/`.

---

## Roadmap

- **Entrega 2 (v0.2.x):** evolutivos agregados por subzona/municipio/huella/categoría, rankings y comparativas, alertas globales. ✅
- **Entrega 3 (v0.3.0):** Backoffice (pedidos e instalaciones), exportaciones CSV e informes imprimibles. ✅
- **Entrega 4 (v0.4.0):** comparativa entre dos CDM cerrados (ventas, dealers, grupos, avisos y Backoffice). ✅

## Actualización

Sustituye los archivos por los nuevos manteniendo la estructura (o `git pull`). No hay instalador ni caché que limpiar.
