# 05. Ventas, stock y crédito

Las ventas son mutaciones de inventario. Estas reglas describen lo que una venta garantiza.

**VEN-01 — Una venta es todo o nada.** Crear o editar una venta confirma la cabecera, las líneas, el stock, la deuda y el registro de auditoría en una sola transacción (`DAT-01`).

**VEN-02 — El stock se valida y descuenta dentro de la transacción.** La disponibilidad se lee de la base dentro de la misma transacción que descuenta. Un valor de stock enviado por el cliente se ignora.

**VEN-03 — Productos sin control de stock.** Un producto con `track_stock = 0` se vende sin límite de stock y no genera alertas. Su stock no se descuenta.

**VEN-04 — Precio.** El precio de un producto normal se toma de la base. El precio enviado por el cliente se ignora, salvo en productos con `allow_custom_price = 1`.

**VEN-05 — Precio libre.** Un producto de precio libre exige un precio mayor a cero y menor o igual a `Limits.ITEM_PRICE_MAX`. Un precio fuera de ese rango se rechaza, sin excepciones. Este límite debe aplicarse en el servicio, no solo en la ruta (ver `ARQ-01`).

**VEN-06 — Método de pago.** Los valores válidos son `Efectivo`, `Tarjeta`, `Transferencia`, `Fiado` y `Mixto`. Se valida en el servicio.

**VEN-07 — Fiado y mixto.**
- `Fiado` y `Mixto` exigen cliente.
- `Mixto` exige un `amount_paid` mayor a cero y menor al total.
- La deuda registrada es el total menos lo pagado. Una venta de contado no genera deuda.

**VEN-08 — Límite de crédito.** Si la deuda supera el límite del cliente, la venta se rechaza y no se escribe nada. Solo `admin` o `root` pueden forzar el límite (`force_credit`), y el forzado queda en la auditoría.

**VEN-09 — Ediciones y correcciones.** Editar una venta devuelve el stock de las líneas anteriores y descuenta las nuevas. Los movimientos de cuenta corriente se registran como ajuste, no como reemplazo del movimiento original.

**VEN-10 — Alertas de stock bajo.**
- Se genera una alerta cuando un producto con control de stock baja por debajo de su mínimo.
- Mientras la alerta esté activa, no se crea otra igual para el mismo producto.
- La alerta se reactiva solo si el stock vuelve a bajar después de haberse recuperado. Un stock que sigue bajo no vuelve a notificar.
- El mensaje indica la cantidad con su unidad (`CAN-06`).

**VEN-11 — Auditoría de ventas.** Toda venta creada o editada deja un registro en `audit_log` con el identificador de la venta (`entity_id`) y el estado (`success` o fallo).

**VEN-12 — Notificaciones.** Una venta exitosa notifica al usuario que la registró. Un fallo de venta no crea notificaciones de éxito; si se notifica el fallo al usuario, el mensaje no expone datos técnicos.

**VEN-13 — Mensajes de error de negocio.** Un rechazo por regla de negocio (stock, crédito, precio, cliente faltante) responde con `400` y un mensaje que nombra el producto o el dato involucrado.

**VEN-14 — Pruebas de los caminos de venta.** Todo cambio en venta exige pruebas de: éxito, fallo a mitad de lote con rollback completo, y el caso de crédito o precio que corresponda (ver `QA-02`).

## Excepciones conocidas

- Un error de venta no siempre crea notificación de error; la regla de `VEN-12` se verifica en la auditoría.
- La anulación de una venta no está definida (ver `docs/migracion_ventas_nuevo_codigo.md`, sección 7.2). Hasta que se defina, no existe en el sistema.
