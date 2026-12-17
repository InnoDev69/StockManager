# Constitución de Stockly

Este conjunto de documentos define las reglas que rigen el proyecto. Cada regla tiene un identificador (por ejemplo `ARQ-03`) para poder referenciarla en revisiones, pull requests y auditorías.

## Jerarquía

1. **Constitución** (esta carpeta): reglas obligatorias del proyecto.
2. **`docs/design_rules.md` y `docs/design_doc.md`**: reglas de diseño visual y de componentes. Complementan a la constitución en el área de frontend.
3. **Documentación técnica por módulo** (`docs/*_docs.md`, `docs/api_reference.md`, `docs/database.md`, `docs/migracion_ventas_nuevo_codigo.md`): describen cómo funciona cada parte. Si contradicen una regla de la constitución, la regla manda y el documento debe corregirse.

## Índice

| Archivo | Área | Prefijo |
|---|---|---|
| [01_principios.md](01_principios.md) | Principios generales y forma de decidir | `PRI` |
| [02_arquitectura.md](02_arquitectura.md) | Capas, dependencias y responsabilidades | `ARQ` |
| [03_datos_y_transacciones.md](03_datos_y_transacciones.md) | Base de datos, transacciones, migraciones y respaldos | `DAT` |
| [04_cantidades_y_unidades.md](04_cantidades_y_unidades.md) | Unidades de venta (`unit` / `kg`), parseo y formato | `CAN` |
| [05_ventas_stock_y_credito.md](05_ventas_stock_y_credito.md) | Invariantes de ventas, stock, alertas y cuenta corriente | `VEN` |
| [06_api_y_errores.md](06_api_y_errores.md) | Contratos HTTP, autenticación, auditoría y errores | `API` |
| [07_frontend_y_ui.md](07_frontend_y_ui.md) | JavaScript, plantillas, formato en pantalla y accesibilidad | `UI` |
| [08_seguridad_y_licencias.md](08_seguridad_y_licencias.md) | Secretos, contraseñas, sesiones, licencias y actualizaciones | `SEG` |
| [09_calidad_y_pruebas.md](09_calidad_y_pruebas.md) | Pruebas, criterios de terminado y revisión de cambios | `QA` |
| [10_documentacion_y_cambios.md](10_documentacion_y_cambios.md) | Documentación, idioma, convenciones de cambios | `DOC` |

## Cómo usar la constitución

- Al revisar un cambio, citar el ID de la regla incumplida (por ejemplo: "incumple `UI-02`").
- Una regla se cambia solo con una modificación explícita de este directorio, aprobada por quien define el proyecto. No se cambia una regla para acomodar un cambio puntual.
- Una excepción temporal debe quedar escrita en la sección "Excepciones conocidas" del archivo correspondiente, con motivo y fecha.

## Estado

Versión 1.0. Las reglas están redactadas pero **aún no auditadas**: la verificación de cumplimiento en el código es un paso posterior.
