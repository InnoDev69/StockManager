# 01. Principios

Principios generales que sostienen el resto de la constitución.

**PRI-01 — La base de datos es la fuente de verdad del stock.** Ningún valor de stock, precio o total se calcula en el cliente y se confía luego al servidor. El servidor recalcula con los datos guardados dentro de la misma transacción.

**PRI-02 — Una regla vive en un solo lugar.** Cada regla de negocio, formato o límite se define una vez (una función, una constante, un macro) y se reutiliza. Duplicarla es una violación, aunque el código hoy funcione.

**PRI-03 — Ante la duda, no se pierde dato.** Si una entrada no se puede interpretar sin perder información (por ejemplo `"0,5"` leído como `0`), se rechaza con un mensaje claro. Nunca se convierte silenciosamente a otro valor.

**PRI-04 — Errores explícitos.** Un fallo se informa al usuario o al llamador con un mensaje que describe el problema. No se traga con `except` vacío ni con un valor por defecto que oculte el error.

**PRI-05 — Los cambios de negocio son atómicos.** Una operación que toca varias tablas (venta, líneas, stock, deuda, auditoría) confirma todo o no confirma nada.

**PRI-06 — El código existente manda sobre el estilo.** Un cambio sigue la estructura, nombres y patrones del archivo y del módulo donde se hace. No se introducen estilos nuevos en paralelo.

**PRI-07 — Lo no pedido no se toca.** Un cambio acotado no refactoriza módulos vecinos, no reformatea archivos y no elimina código ajeno sin confirmar que no es trabajo de otra persona.

**PRI-08 — Idioma.** La interfaz, los mensajes al usuario, la documentación y los comentarios se escriben en español. Los identificadores del código siguen la convención de `ARQ-06`.

**PRI-09 — Comentarios con criterio.** Un comentario explica algo que el código no dice por sí mismo (un porqué, una restricción). No describe lo que el código ya muestra.
