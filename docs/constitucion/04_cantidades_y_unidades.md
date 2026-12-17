# 04. Cantidades y unidades

Todo producto tiene una unidad de venta: `unit` (entera) o `kg` (decimal). Esta sección define cómo se leen, validan, guardan y muestran las cantidades.

**CAN-01 — Unidad de venta.** Los valores válidos son exactamente `unit` y `kg`. Cualquier otro valor se rechaza en la API y en la base.

**CAN-02 — Lectura de cantidades en el servidor.** Toda cantidad que entra a la aplicación pasa por `miscellaneous/quantities.py` (`parse_quantity` o `parse_stock_quantity`). Ningún módulo usa `int()`, `float()` o `Decimal()` directamente sobre una cantidad de usuario.

**CAN-03 — Reglas de entrada.**
- `unit`: entero mayor a cero para ventas; entero mayor o igual a cero para stock. Una fracción se rechaza.
- `kg`: decimal mayor a cero para ventas; mayor o igual a cero para stock. Máximo tres decimales. Se acepta punto o coma como separador.
- Un valor negativo, cero donde no corresponde, texto no numérico o con más de tres decimales se rechaza con un mensaje explícito.

**CAN-04 — Redondeo y almacenamiento.** Una cantidad `kg` se redondea a tres decimales antes de guardarse (`to_db`). Las operaciones de stock (`subtract`, `add`) usan esa misma función. No se acumulan errores de punto flotante en la base.

**CAN-05 — Prohibido truncar.** Está prohibido aplicar `parseInt`, `Math.floor`, `Math.trunc`, `int()` o `|int` de plantilla a una cantidad que pueda ser `kg`. Solo se permiten en cantidades que son `unit` por definición y que ya pasaron por la validación de `CAN-03`.

**CAN-06 — Formato de visualización.** Toda cantidad mostrada al usuario lleva su unidad.
- `unit`: entero sin sufijo, por ejemplo `3`. En mensajes, `3 unidades` o `1 unidad`.
- `kg`: tres decimales con coma y sufijo `kg`, con ceros finales, por ejemplo `0,500 kg` o `4,500 kg`.

**CAN-07 — Un solo formateador por lenguaje.** El formato de `CAN-06` se implementa una vez en el backend (`_format_quantity` o equivalente) y una vez en el frontend (`formatQuantityByUnit`, `formatStockQty` o equivalente). Cualquier otra copia es una violación de `PRI-02`. Excepción conocida: hoy existen varias copias del formateador en el frontend (ver "Excepciones conocidas").

**CAN-08 — Exportaciones.** Un CSV o reporte que contenga cantidades incluye la columna `sale_unit` (o una columna de unidad equivalente) junto a la cantidad. La cantidad se exporta como número sin separador de miles y con punto decimal, para que pueda leerse en otras herramientas.

**CAN-09 — Stock mínimo.** El stock mínimo sigue la misma unidad que el stock.

**CAN-10 — Ventas por lote.** Cada línea de una venta lleva la unidad de su producto. Una venta mixta de `unit` y `kg` se valida línea por línea.

## Excepciones conocidas

- `CAN-06` y `CAN-08` no estaban aplicados de forma uniforme en la versión 1.0; la auditoría de cumplimiento lo registrará.
