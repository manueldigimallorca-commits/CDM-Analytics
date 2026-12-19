# CDM Analytics

Visor de escritorio para exprimir el **CDM** (Excel de cartera de distribuidores). Se abre directamente en **Google Chrome** (o Edge) sin instalación, sin servidor y sin conexión a Internet: son solo archivos HTML, CSS y JavaScript.

> Los datos del CDM se leen y analizan **solo en el equipo**. El Excel no se sube a ningún servidor ni se guarda en el repositorio.

---

## Cómo abrirla

1. Abre `index.html` con doble clic (se abrirá en Chrome; si no, clic derecho → Abrir con → Google Chrome).
2. Pulsa **Abrir CDM** (o arrastra el Excel a la ventana).
3. Selecciona el archivo `.xlsx` del CDM.

No hay que instalar nada, ni ejecutar ningún `.exe`, ni instalar Python/Node. En portátiles corporativos no salta Defender porque no hay binarios.

- **Recomendado:** CDM completo con hojas `Base General` y `Portada` (formato 2026).
- También admite el formato antiguo de una sola hoja `CDM Movil` (sin histórico, sin objetivos ni avisos de objetivo/bonos).

---

## Qué incluye (Entrega 1 · v0.1.0)

### Portada
- Periodo del CDM (fecha de modificación del Excel), comercial, coordinador, nº de activos y fecha de importación.
- **Tarjetas por producto** (Fibra, Móvil pospago, Prepago, TV):
  - Ventas actuales (ACT), Proyección y Objetivo.
  - % objetivo (Cump de `Portada`), YTD, Cumplimiento YTD, vs MA y vs LY.
- **Resumen de cartera**: dealers activos, bonos activados, aperturas/cierres 3m y dealers efectivos 3m.
- **Gráfica de evolución mensual** de la cartera activa (suma de los 20 meses disponibles, con pestañas por producto).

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
| `Base General` | Cartera, ventas, objetivos, bonos (`Recuento`) e histórico mensual (`Fibra.2501…2608`, `Pospago/Posp.…`, `Prepago/Prep.…`, `Digi Tv.…`) |
| `Portada` | Cump, YTD, vs MA/LY, aperturas/cierres y dealers efectivos |
| `Backoffice` | Pendiente para la Entrega 3 |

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
├── .opencode/
├── README.md
├── CHANGELOG.md
└── .gitignore
```

No hay dependencias externas ni CDN: todo se carga desde la propia carpeta.

---

## Privacidad y seguridad

- El Excel se lee en el navegador con la API `File` + SheetJS; no hay peticiones de red.
- No se guarda nada en servidores; no hay cuentas ni sincronización.
- Los archivos de `datos/` y cualquier `*.xlsx`, `*.xls`, `*.csv` están en `.gitignore`: **nunca se suben al repositorio**.
- Repositorio privado en GitHub: `manueldigimallorca-commits/CDM-Analytics`.

---

## Roadmap

- **Entrega 2:** evolutivos agregados por subzona/municipio/huella/categoría, rankings y comparativas, alertas globales.
- **Entrega 3:** Backoffice (pedidos e instalaciones), exportaciones e informes.

## Actualización

Sustituye los archivos por los nuevos manteniendo la estructura (o `git pull`). No hay instalador ni caché que limpiar.
