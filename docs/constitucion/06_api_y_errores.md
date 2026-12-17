# 06. API y errores

**API-01 — Los estados HTTP son el contrato estable.**
- `200` lectura o actualización exitosa.
- `201` creación exitosa.
- `400` datos inválidos o regla de negocio violada.
- `401` sin sesión.
- `403` sesión válida sin permiso.
- `404` recurso inexistente.
- `409` conflicto de unicidad.
- `500` error interno o de base de datos, sin detalle técnico al cliente.

**API-02 — Las rutas de `/api/` responden JSON siempre.** Incluidos los errores. Un error nunca devuelve HTML a un cliente de API.

**API-03 — Clave `error`.** Toda respuesta de error tiene la clave `error` con un mensaje en español. Los textos pueden cambiar; los estados HTTP y la presencia de `error` no.

**API-04 — Un código estable para errores de negocio.** Los rechazos que la interfaz necesita distinguir llevan además una clave `code` (por ejemplo `credit_limit_exceeded`, `insufficient_stock`). Un código, una vez publicado, no se renombra.

**API-05 — Errores de base de datos.** Se traducen con `handle_db_error` (`core/api/error_handlers.py`). Ningún `sqlite3` error llega crudo al cliente. Un error de unicidad es `409`, de clave foránea es `400`, y el resto es `500`.

**API-06 — Autenticación y roles.** Toda ruta que lee o escribe datos de negocio usa `@require_auth` o `@require_role`/`@require_permission`. Una ruta sin decorador de acceso es una excepción documentada, no un descuido.

**API-07 — Permisos por permiso, no por nombre de rol.** Un control nuevo usa `PERMS` de `miscellaneous/permissions.py`. No se compara el rol con cadenas sueltas en el código de rutas nuevas.

**API-08 — Auditoría en las escrituras.** Toda ruta que crea, modifica o elimina datos de negocio lleva `@audit_action`. Un intento fallido también se audita con su estado.

**API-09 — Validación de entrada en la frontera.** La API valida tipos y presencia de campos antes de llamar a la lógica (`isinstance`, campos requeridos). Los valores de cantidad se validan con `CAN-02`.

**API-10 — Paginación.** Los listados aceptan `page` y `limit`. `limit` tiene un máximo fijo documentado. Un valor no numérico responde `400`, no `500`.

**API-11 — Respuestas de éxito.** Una venta devuelve `ok`, `sale_id` y el detalle de líneas. Los campos existentes no se quitan sin una versión anterior de transición.

**API-12 — Documentación de endpoints.** Cada ruta nueva se documenta en su docstring con parámetros, respuestas y códigos de estado, y se refleja en `docs/api_reference.md`.

**API-13 — Idempotencia donde el usuario puede reintentar.** Un reenvío de formulario o de venta no debe duplicar datos. Hoy esta regla no está implementada para ventas; ver excepciones.

## Excepciones conocidas

- `API-13` no está implementada para ventas. Un doble clic puede registrar dos ventas.
- Algunas rutas devuelven `500` con mensajes de error interno (por ejemplo validaciones de `page` y `limit` en solicitudes). Se corrige al auditar.
