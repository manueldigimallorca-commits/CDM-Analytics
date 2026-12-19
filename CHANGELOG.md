# Changelog · CDM Analytics

## v0.1.0 — 2026-12-19

Primera entrega (MVP) del visor de escritorio del CDM, en HTML/CSS/JS clásico para abrir en Chrome sin instalación.

- **Carga del CDM**: selector de archivo y arrastrar/soltar; lectura local con SheetJS (sin CDN).
- **Portada**: periodo del CDM (fecha de modificación del Excel), comercial/coordinador, tarjetas por producto (ACT, Proyección, Objetivo, % objetivo, YTD, Cumpl. YTD, vs MA, vs LY), resumen de cartera (activos, bonos, aperturas/cierres, dealers efectivos 3m) y gráfica de evolución mensual por producto.
- **Cartera**: tabla de dealers con búsqueda, filtros por subzona/municipio/huella/estado, ordenación por columnas, ceros en rojo/gris y avisos.
- **Ficha del dealer**: identidad y badges, bonos, bloque de avisos, tarjetas por producto con ACT/PROY/Objetivo/% Obj./M-1/M-2/M-3/LY, píldora de objetivo y gráfica de evolución de 20 meses por producto.
- **Soporte**: CDM completo (`Base General` + `Portada`) y formato antiguo (`CDM Movil`, sin histórico/objetivos).
- Librerías locales: SheetJS 0.20.3, Chart.js 4.4.7 y fuente Public Sans.
- Datos de prueba y Excel ignorados por Git (`datos/`, `*.xlsx`).
