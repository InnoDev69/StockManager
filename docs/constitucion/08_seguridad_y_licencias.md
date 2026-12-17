# 08. Seguridad, licencias y actualizaciones

**SEG-01 — Ningún secreto en el repositorio.** Claves privadas, tokens, contraseñas y `.env` no se suben a Git. `private.key` nunca se versiona.

**SEG-02 — Contraseñas con hash.** Las contraseñas se guardan con hash (werkzeug). Nunca en texto plano, ni en logs, ni en respuestas de API.

**SEG-03 — Recuperación de contraseña.** Los códigos de recuperación expiran y se usan una sola vez.

**SEG-04 — Sesiones.** La autenticación es por sesión del servidor. El rol y el identificador de usuario se leen de la sesión, nunca de un campo del cuerpo de la petición.

**SEG-05 — Usuarios dados de baja.** Un usuario con `status = 0` no puede iniciar sesión, aunque tenga contraseña correcta.

**SEG-06 — Ofuscación no es cifrado.** `miscellaneous/security.py` ofusca texto; no protege datos sensibles. No se usa para guardar secretos.

**SEG-07 — Logs sin datos sensibles.** Los logs no contienen contraseñas, tokens, claves de licencia completas ni datos personales innecesarios.

**SEG-08 — Licencias.** El estado de licencia y de prueba se calcula en el servidor (`core/licensing/`). Las funciones restringidas se protegen con `has_feature` en el backend, no solo ocultando botones.

**SEG-09 — Relojes.** Retroceder el reloj del sistema no extiende el período de prueba (`test_clock_rollback_does_not_extend_trial`).

**SEG-10 — Firma de actualizaciones.** Un paquete de actualización se instala solo si su manifiesto está firmado con la clave del proyecto y el hash coincide. El actualizador no instala nada sin verificar.

**SEG-11 — Rollback de actualización.** Una actualización que falla deja la versión anterior operativa.

**SEG-12 — Entrada no confiable.** Todo dato que llega del navegador, de un CSV importado o de una integración se trata como no confiable: se valida y se limita su tamaño.

**SEG-13 — Carga de archivos.** Un CSV o archivo subido tiene tamaño máximo y se elimina del disco temporal al terminar o expirar (`TEMP_IMPORT_MAX_AGE`).

## Excepciones conocidas

- Algunas rutas de depuración (`debug_bp`) requieren revisión de permisos antes de cualquier despliegue.
