# Migración de procesos de venta al nuevo código

Este documento explica cómo usar la capa nueva de ventas (repositorios, unidad de trabajo, servicios y fábrica) y cómo migrar, uno por uno, los procesos del código antiguo (por ejemplo `db.create_sale_detailed`) hacia ella.

Estado al día de hoy: sólo la creación de ventas tiene equivalente en la capa nueva. La API no la usa todavía; sigue llamando al código antiguo.

---

## 1. Resumen

El sistema tiene dos caminos para escribir en la base:

- **Camino antiguo**: métodos del mixin `SalesMixin` y `CreditMixin` dentro de `BDConector` (archivo `core/bd/bdConector.py` y carpeta `core/bd/mixins/`). La API los llama directamente con `db.<metodo>()`. Es el camino en uso.
- **Camino nuevo**: carpeta `core/bd/repositories/` (SQL sin transacción propia), `core/bd/unit_of_work.py` (transacción), `core/services/` (reglas y casos de uso) y `core/services/factory.py` (armado de los servicios). Es el camino a donde hay que migrar.

Regla general: el camino nuevo **no abre conexiones ni transacciones por su cuenta**. Toda la escritura de un caso de uso ocurre dentro de una única transacción abierta por la unidad de trabajo, de modo que la venta, sus líneas, el stock y la deuda se confirman o se revierten juntos.

---

## 2. Piezas del camino nuevo

### 2.1 Unidad de trabajo (`UnitOfWork`)

- Recibe el conector de base (`BDConector`).
- Expone un único método, `start`, que abre una transacción y entrega el cursor. Si el bloque termina bien hace commit; si lanza una excepción hace rollback y la relanza.
- Todo servicio debe trabajar dentro de `start`. No llamar a `db.transaction()` directamente desde un servicio.

### 2.2 Repositorios (SQL sin reglas de negocio, salvo lo indicado)

Todos reciben el cursor de la transacción como primer argumento. No hacen commit.

| Repositorio | Clase | Métodos disponibles | Uso actual |
|---|---|---|---|
| `core/bd/repositories/sales.py` | `SaleRepository` | `insert_header`, `insert_unit_line`, `get_sale`, `get_unit_lines`, `delete_unit_lines`, `update_header`, `sale_exists` | `insert_header`, `insert_unit_line` y `update_header` los usa `SaleService`. El resto queda listo para migrar la edición y las lecturas. |
| `core/bd/repositories/inventory.py` | `InventoryRepository` | `find_unit_product`, `decrease_stock`, `restore_stock` | Lo usan `SaleService` e `InventoryService`. |
| `core/bd/repositories/credits.py` | `CreditsRepository` | `create_debt_movement` | Lo usa `SaleService` cuando una venta deja deuda. Valida que el cliente exista y que no supere su límite (salvo que se fuerce). |

Detalles de los repositorios:

- `find_unit_product` devuelve un diccionario con: nombre, precio, cantidad, estado (status), si controla stock (track_stock), si permite precio libre (allow_custom_price). Devuelve nada si el producto no existe.
- `decrease_stock` y `restore_stock` sólo actúan sobre productos que controlan stock y están habilitados. Si no afectan ninguna fila, lanzan `ValueError`.
- `insert_header` guarda `sells.item_id` como NULL. Ver sección 6.

### 2.3 Servicios

- `SaleService` (`core/services/sales_service.py`): caso de uso "registrar venta". Recibe la unidad de trabajo y los tres repositorios (ventas, inventario, crédito).
- `InventoryService` (`core/services/inventory_service.py`): descontar y restaurar stock de forma aislada, y buscar un producto. Sirve para operaciones de inventario fuera de una venta.

### 2.4 Comandos y líneas (datos de entrada)

- `SaleLine`: una línea de venta. Campos: identificador del producto, cantidad entera, y precio (opcional; sólo se usa en productos de precio libre).
- `RegisterSaleCommand`: la venta completa. Campos: fecha (texto con formato fecha y hora), identificador del vendedor, tupla de líneas, método de pago (`Efectivo`, `Fiado` o `Mixto`; por defecto `Efectivo`), identificador del cliente (obligatorio en Fiado y Mixto), monto abonado (sólo Mixto), y bandera de forzar crédito.

Ambos son objetos inmutables. Se construyen antes de llamar al servicio.

### 2.5 Fábrica (`core/services/factory.py`)

- Expone una función que arma un `SaleService` ya conectado con la base de la aplicación (la instancia global `db`).
- Atención: importar ese módulo importa `core/bd/bdInstance.py`, que ejecuta `init_db()` sobre la base configurada. Es lo mismo que pasa al iniciar la app, pero conviene saberlo si se importa desde scripts o pruebas.

### 2.6 Errores

- `core/bd/errors.py` es el punto de importación recomendado para las excepciones. Re-exporta las clases de `core/bd/bdErrors.py`, que siguen siendo la definición real.
- Jerarquía que conviene recordar (en el camino nuevo y en el antiguo):
  - `CreditLimitExceededError` y `InsufficientBalanceError` heredan de `DatabaseError` **pero no de `ValueError`**. Hay que capturarlas por separado.
  - `InsufficientStockError` hereda de `StockError`, que hereda de `DatabaseError` y de `ValueError`.
  - `ItemNotFoundError` y `ProductUnavailableError` heredan de `DatabaseError` y de `ValueError`.
- En el camino nuevo, las validaciones de producto, stock, precio libre y método de pago lanzan `ValueError` con mensaje de texto. No devuelven el dato estructurado (producto, pedido, disponible) que sí devuelve la excepción del camino antiguo.

---

## 3. Cómo usar `SaleService` para registrar una venta

Pasos (sin código):

1. Obtener el servicio desde la fábrica. No crearlo a mano salvo en pruebas, donde se inyectan repositorios y una unidad de trabajo sobre una base temporal.
2. Armar la lista de líneas. Cada línea lleva el identificador del producto y una cantidad entera mayor que cero. Si el producto es de precio libre, agregar el precio por unidad; si no, omitirlo (el precio se lee de la base).
3. Armar el comando con fecha, vendedor, líneas y datos de pago. Para Fiado y Mixto, el cliente es obligatorio. Para Mixto, el monto abonado es obligatorio y debe ser mayor que cero y menor que el total (el servicio lo valida contra el total calculado).
4. Llamar al registro de venta. El servicio:
   - valida los datos de entrada (líneas no vacías, identificadores positivos, cantidades positivas, cliente en Fiado/Mixto, monto en Mixto);
   - abre una transacción;
   - inserta la cabecera de la venta;
   - por cada línea: busca el producto, valida que exista y esté habilitado, resuelve el precio (base o libre), valida stock si el producto lo controla, descuenta stock, e inserta la línea;
   - calcula lo pagado (todo el total en Efectivo, cero en Fiado, el monto abonado en Mixto) y lo guarda en la cabecera;
   - si queda saldo pendiente, registra un movimiento de deuda para el cliente (si supera el límite y no se forzó, lanza `CreditLimitExceededError` y toda la venta se revierte);
   - devuelve el resultado.
5. Interpretar el resultado: identificador de la venta, total, pendiente (saldo que queda como deuda) y la lista de líneas con identificador de producto, nombre, cantidad, precio unitario y subtotal. Los importes llegan como números de punto flotante.
6. Manejar errores: capturar `ValueError` para datos inválidos y falta de stock, y `CreditLimitExceededError` para crédito por separado. Ante cualquier error no queda nada escrito.

Qué **no** hace el servicio (lo tiene que hacer quien lo llama):

- No registra auditoría. Hoy la auditoría la hace el decorador de la ruta de la API. Al migrar un endpoint, mantener el decorador.
- No valida permisos. En particular, la bandera de forzar crédito debe venir habilitada sólo para roles autorizados (la API lo controla con los roles).
- No envía notificaciones ni revisa stock bajo. Eso se sigue haciendo después de la venta, en la API.

---

## 4. Mapa de procesos antiguos → camino nuevo

| Proceso antiguo | Dónde está hoy | Estado en el camino nuevo | Qué hacer para migrarlo |
|---|---|---|---|
| `create_sale_detailed` (venta con líneas por unidad, fiado y mixto) | `core/bd/mixins/sales.py` | **Migrado** a `SaleService.register_sale`. Falta conectarlo a la API y cerrar las diferencias de la sección 5. | Reemplazar en la API la llamada directa por la construcción del comando y la llamada al servicio. Mantener el mismo formato de respuesta de la API. |
| `create_mixed_sale` | `core/bd/mixins/sales.py` | Envoltorio de `create_sale_detailed` que devuelve sólo el identificador. | Llamar a `SaleService` en su lugar y devolver el identificador desde el resultado. Después eliminar el envoltorio. |
| `record_bulk_sale` | `core/bd/mixins/sales.py` (marcado deprecated) | Envoltorio de `create_mixed_sale`. | Igual que el anterior. Eliminar cuando no queden llamadas. |
| `record_product_sale` | `core/bd/mixins/sales.py` | Envoltorio que llama a `create_mixed_sale` y convierte cualquier error en `DatabaseError`. | Reemplazar por una llamada directa al servicio con una sola línea. Cuidado: el envoltorio tapa el tipo de error original. |
| `record_credit_sale` | `core/bd/mixins/credit.py` | Equivalente en `CreditsRepository.create_debt_movement`. | Ya lo usa `SaleService`. Migrar también las demás llamadas (por ejemplo, desde edición de venta) a ese repositorio. |
| `update_sale` (edición de venta) | `core/bd/mixins/sales.py` | **No migrado.** | Ver sección 7.1. |
| `get_sale_by_id`, `get_sale_lines`, `get_sale_total`, `sale_exists` | `core/bd/mixins/sales.py` | Lecturas. `SaleRepository` tiene `get_sale`, `get_unit_lines` y `sale_exists`, pero nada las usa todavía. | Migrar las lecturas a repositorios y luego apuntar la API y los reportes a ellos. |
| `register_payment`, `get_customer_balance` | `core/bd/mixins/credit.py` | **No migrado.** | Crear un servicio de crédito que use el repositorio de crédito. Hoy `CreditService` está vacío (lanza `NotImplementedError`). |
| Descuento y restauración de stock | Dentro de cada mixin | Equivalente en `InventoryService` y `InventoryRepository`. | Reemplazar los `UPDATE` directos de los mixins por las llamadas del repositorio dentro de la misma transacción. |

Orden recomendado para seguir la migración:

1. Conectar `SaleService` a la ruta de venta por lote (`POST /sales/bulk`) detrás de una bandera de configuración, y comparar resultados con el camino antiguo.
2. Migrar la ruta de venta simple (`POST /sales`), que hoy usa el mismo código.
3. Migrar la edición de venta (sección 7.1).
4. Migrar lecturas y reportes.
5. Migrar créditos (pagos, saldos, ajustes).
6. Borrar los envoltorios y los métodos antiguos que queden sin llamadas.

---

## 5. Diferencias de comportamiento entre el camino antiguo y el nuevo

Antes de cambiar una ruta de la API al camino nuevo, hay que tener en cuenta estas diferencias:

1. **Precio libre, tope máximo**: el camino antiguo rechaza precios por encima del límite de precio (1 000 000). El servicio nuevo sólo rechaza precios menores o iguales a cero. Hay que agregar la validación del tope antes de migrar.
2. **Redondeo**: el camino antiguo usa la función `round` de Python sobre números de punto flotante. El servicio nuevo usa decimales con redondeo "mitad hacia arriba" a centavos. En casos límite (por ejemplo, 0,125) pueden diferir los centavos. Conviene comparar con un juego de ventas reales antes de cambiar.
3. **Identificador en la cabecera de la venta**: el camino antiguo guarda en `sells.item_id` el producto de la primera línea. El nuevo guarda NULL. La columna ya admite NULL en las bases creadas o migradas por el conector actual. Cualquier reporte que lea `sells.item_id` debe leer `details` en su lugar.
4. **Validación de productos**: el camino antiguo valida primero todos los productos (existencia y habilitación) y lista todos los deshabilitados en un solo error. El nuevo valida línea por línea y se detiene en el primero.
5. **Errores estructurados**: el camino antiguo lanza `InsufficientStockError` con producto, pedido y disponible. El nuevo lanza `ValueError` con el mensaje formateado. Si la API necesita esos datos en la respuesta, hay que agregarlos al servicio.
6. **Monto abonado en efectivo**: ambos caminos guardan en la cabecera el total como monto abonado. El nuevo lo escribe al final, con la misma regla.
7. **Mixto con monto igual o mayor al total**: ambos rechazan la venta.
8. **Fiado y Mixto sin cliente**: ambos rechazan la venta con `ValueError`.
9. **Vendedor en el detalle**: ninguno de los dos caminos escribe la columna de texto `vendedor` de `sells` y `details`; queda con su valor por defecto ("unknown"). No es un cambio de comportamiento, pero no hay que usar esa columna para reportes.
10. **Cantidades**: el nuevo exige enteros. El antiguo acepta cualquier número. La API ya envía enteros.

---

## 6. Esquema de base de datos relevante

- Las tablas de peso (`weight_items`, `weight_details`) y sus índices fueron eliminadas. Ninguna parte del código las usa.
- Se quitaron las columnas nuevas que sólo servían para productos por peso: `items.sale_type`, `items.price_per_gram` y `details.sale_type`. `items.quantity` y `details.quantity` siguen siendo enteros.
- `sells.item_id` es nullable. Lo corrige `init_db` en cada arranque, de forma idempotente.
- Las migraciones de columnas viven en `core/bd/migrations.py` (lista de columnas que se agregan si faltan). La carpeta `core/bd/migrations.` (con punto final en el nombre) no está conectada; ver sección 9.

---

## 7. Procesos pendientes con su plan

### 7.1 Edición de venta (`update_sale`)

El orden actual del camino antiguo, que hay que respetar al migrar, dentro de una única transacción:

1. Verificar que la venta exista y leer si tiene cliente y el monto abonado original.
2. Devolver al stock las cantidades de las líneas viejas de productos que controlan stock.
3. Borrar las líneas viejas.
4. Validar y resolver cada línea nueva (precio y stock), insertar la línea y descontar stock.
5. Actualizar la cabecera (vendedor, método de pago y, si era al contado, el monto abonado con el nuevo total).
6. Si la venta tiene cliente y la configuración `RECALCULATE_CREDIT_ON_SALE_EDIT` está activa, registrar un ajuste en cuenta corriente por la diferencia. Si no, el saldo original queda fijo.

Piezas ya disponibles en el camino nuevo: `SaleRepository.get_sale`, `get_unit_lines`, `delete_unit_lines` y `update_header`; `InventoryService.restore_stock` y `decrease_stock`; `CreditsRepository`. Falta un método de servicio que las ordene como arriba y el movimiento de ajuste en cuenta corriente (hoy el repositorio de crédito sólo inserta deudas).

### 7.2 Anulación o eliminación de venta

No existe en la API ni en el camino antiguo. Si se pide, hay que definirla antes: revertir stock, borrar líneas, y decidir qué pasa con la deuda y los movimientos de cuenta corriente (no se deberían borrar, sino compensar).

### 7.3 Pagos y saldos de cuenta corriente

`register_payment` y `get_customer_balance` siguen en el mixin de crédito. Migrarlos requiere implementar `CreditService` (hoy sólo tiene un método que lanza `NotImplementedError`) y agregar al repositorio de crédito las lecturas de saldo y la inserción de pagos.

---

## 8. Cómo comprobar una migración

Lista mínima antes de cambiar una ruta de la API:

1. La suite de pruebas completa pasa (`pytest` desde la raíz del proyecto).
2. Para la ruta migrada, existen pruebas que comparan el resultado del camino antiguo con el del nuevo sobre los mismos datos: mismo total, mismo stock final, mismas líneas, mismo movimiento de deuda.
3. Casos de error con verificación de que **no quedó nada escrito**: stock insuficiente en la segunda línea, producto deshabilitado, cliente inexistente, límite de crédito superado, monto Mixto inválido.
4. Auditoría: el endpoint conserva su decorador y el registro de auditoría sigue apareciendo en la tabla correspondiente, incluyendo los intentos fallidos.
5. Prueba manual desde la interfaz: venta en efectivo, fiado, mixto, y edición de una venta existente.

Pruebas del camino nuevo que se usaron para verificar este trabajo (fuera del repositorio, en una base temporal): venta en efectivo con dos líneas y verificación de stock y detalle; rollback cuando falla la segunda línea; fiado con límite de crédito; mixto con deuda parcial; precio libre y producto deshabilitado; descuento y restauración de stock desde el servicio de inventario. Las seis pasaron después de corregir los problemas listados en la sección 9.

---

## 9. Pendientes y riesgos conocidos

1. **Carpeta `core/bd/migrations.` (con punto final)**: contiene un sistema de migraciones versionadas (`registry`, `runner`, y versiones 1 a 3) que nada invoca. Además, el nombre termina en punto, que Windows elimina al clonar; en ese caso quedaría una carpeta `migrations` que oculta el módulo `migrations.py` y rompería el arranque. Decidir si se adopta (renombrar y conectar) o se elimina.
2. **Auditoría de creación de venta**: el registro `create` de `sale` guarda `entity_id` vacío, porque el decorador sólo toma el identificador de los parámetros de la ruta y en la creación el identificador existe sólo en la respuesta. Así no se puede vincular la auditoría con la venta. Para corregirlo hay que permitir que el decorador lea el identificador del resultado.
3. **Error de consola en la pantalla de ventas**: `static/js/core/chat-widget.js` intenta usar un elemento inexistente (línea 43) y lanza un error en cada carga de `/sales/new`. Es anterior a este trabajo y no afecta la venta.
4. **Tabla `role_permissions`** existe en la base real pero ningún código Python la referencia. No se tocó.
5. **Servicios vacíos**: `CreditService` y `UsersService` tienen métodos que lanzan `NotImplementedError`. No se usan todavía.
6. **Historial de novedades en caché**: `data/cache.json` guarda una nota de versión anterior que menciona "venta de productos por peso". Es texto descargado de una versión publicada; se corrige al refrescar la caché, no se edita a mano.
7. **Unidades en el asistente**: `stockbot/nlu.py` reconoce abreviaturas como g, kg o ml para leer nombres de productos. No es venta por peso y se dejó como está.
8. **Bases de clientes ya instaladas**: las bases creadas con la versión anterior siguen teniendo las tablas de peso (vacías en la base de desarrollo) y las columnas `items.sale_type`, `items.price_per_gram` y `details.sale_type`. El código nuevo no las usa, así que no causan errores. Para limpiarlas en las bases de clientes hace falta una migración idempotente que las elimine al arrancar, con respaldo previo. Pendiente de decisión.
