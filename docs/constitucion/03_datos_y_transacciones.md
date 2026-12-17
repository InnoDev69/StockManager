# 03. Datos y transacciones

**DAT-01 — Toda escritura que afecte a más de una tabla va en una transacción.** Venta, líneas, stock, deuda y auditoría son una unidad. Si una falla, nada queda escrito.

**DAT-02 — Consultas parametrizadas siempre.** Ningún valor del usuario se concatena en SQL. Los nombres de columna o tabla dinámicos se validan contra una lista cerrada antes de usarse.

**DAT-03 — Los cambios de esquema son migraciones versionadas.** Un cambio de tabla o columna se agrega como migración numerada en `core/bd/migrations/`, registrada en `registry`, idempotente, y con prueba (ver `QA-03`). No se modifica `schema/tables.py` como único mecanismo para bases ya instaladas.

**DAT-04 — Una migración que falla no deja el esquema a medias.** Se aplica dentro de una transacción o con un mecanismo equivalente, y se prueba el caso de fallo.

**DAT-05 — Respaldo antes de cambios destructivos.** Antes de eliminar tablas, columnas o datos en una base existente, se crea un respaldo del archivo de base de datos. El respaldo se registra en el log.

**DAT-06 — Las restricciones viven en la base.** Valores permitidos (por ejemplo `sale_unit IN ('unit', 'kg')`), claves foráneas y `NOT NULL` se declaran en el esquema. La validación en Python complementa, no reemplaza, esas restricciones.

**DAT-07 — Las columnas de cantidad se guardan con el tipo de su unidad.** Las cantidades de productos `unit` son enteras. Las de `kg` son reales con máximo tres decimales, redondeadas antes de guardar (ver `CAN-04`).

**DAT-08 — Los datos históricos no se borran por la lógica de negocio.** Una venta no se elimina ni se reescribe al cambiar un precio o un producto. Una corrección se registra como movimiento o ajuste (ver `VEN-09`).

**DAT-09 — `sells.item_id` es informativo.** Desde la migración de ventas, la cabecera no identifica un producto. Los reportes leen las líneas de `details`, nunca `sells.item_id`.

**DAT-10 — Las lecturas para reportes no modifican datos.** Un reporte no crea, corrige ni "repara" registros.

## Excepciones conocidas

- La carpeta `core/bd/migrations.` (con punto final) no está conectada y debe resolverse (ver `docs/migracion_ventas_nuevo_codigo.md`, sección 9).
- Las bases instaladas con versiones anteriores conservan tablas y columnas de productos por peso. La limpieza requiere respaldo previo (`DAT-05`) y todavía no está decidida.
