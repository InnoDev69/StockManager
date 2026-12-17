# 09. Calidad y pruebas

**QA-01 — La suite completa pasa antes de terminar un cambio.** Se ejecuta `venv/bin/pytest` desde la raíz. Un cambio no se da por terminado con fallos conocidos sin registrarlos.

**QA-02 — Cada regla de negocio nueva tiene prueba.** Como mínimo: caso válido, caso inválido, y que un fallo no deja datos escritos.

**QA-03 — Cada migración tiene prueba.** Se prueba la base nueva, la base previa conservando datos, la ejecución repetida (idempotencia) y el fallo a mitad.

**QA-04 — Las pruebas de cantidades cubren `unit` y `kg`.** Un cambio en `miscellaneous/quantities.py` o en el formato de cantidades exige pruebas para ambas unidades, incluyendo los casos de rechazo de `CAN-03`.

**QA-05 — Los `xfail` son documentación de un problema real.** Un `xfail(strict=True)` describe un defecto conocido con su motivo. No se usa para ocultar una prueba que se quiere saltear. Cuando el defecto se corrige, el `xfail` se quita.

**QA-06 — Prohibido borrar pruebas para hacer pasar la suite.** Si una prueba falla, se corrige el código o se cambia la expectativa con un motivo escrito. Una expectativa de regresión funcional no se relaja.

**QA-07 — Diferencias de contrato y regresiones se separan.** Un cambio de mensaje o de formato de error se documenta como cambio de contrato. Un comportamiento incorrecto (por ejemplo aceptar un precio fuera de rango) se documenta como regresión y se corrige.

**QA-08 — Verificación de JavaScript.** Todo archivo `.js` y todo script inline extraído se valida con `node --check`. Si `node` no está disponible en el entorno, se declara explícitamente como no verificado.

**QA-09 — Verificación de Python.** Todo archivo `.py` modificado compila (`python -m py_compile` o equivalente).

**QA-10 — Pruebas en base temporal.** Las pruebas no escriben en la base de desarrollo ni en `data/`. Usan fixtures con archivos temporales.

**QA-11 — Un cambio declara qué verificó.** El cierre de un cambio indica: pruebas ejecutadas, resultado, y lo que no se pudo verificar.

**QA-12 — Revisión de cambios.** Un cambio que toca venta, stock, cantidades, migraciones o seguridad requiere revisión de una segunda persona antes de integrarse.

## Excepciones conocidas

- Existen módulos del frontend sin pruebas automatizadas. Se verifican con `node --check` y revisión manual hasta que se agregue una herramienta de pruebas de JavaScript.
