# 02. Arquitectura

## Capas

El backend se organiza en capas. Cada capa solo depende de las que están por debajo.

| Capa | Ubicación | Responsabilidad |
|---|---|---|
| Rutas HTML | `core/routes/` | Renderizar páginas y recibir formularios. |
| API HTTP | `core/api/` | Contrato JSON, validación de formato, códigos de estado, auditoría. |
| Servicios | `core/services/` | Casos de uso con reglas de negocio (camino nuevo). |
| Repositorios | `core/bd/repositories/` | SQL puro dentro de una transacción recibida por parámetro. |
| Mixins (camino antiguo) | `core/bd/mixins/` | Operaciones de la base, expuestas por `db.<metodo>()`. |
| Conector y esquema | `core/bd/bdConector.py`, `core/bd/schema/`, `core/bd/migrations/` | Conexión, transacciones y estructura de tablas. |
| Utilidades | `miscellaneous/` | Reglas reutilizables sin dependencias de la capa web (cantidades, validadores, límites, roles). |

**ARQ-01 — Las rutas no contienen reglas de negocio.** Una ruta valida formato, llama a un servicio o a la base, y traduce el resultado a HTTP. Una regla como "no vender más stock del disponible" vive en el servicio o en la capa de datos, nunca en la ruta.

**ARQ-02 — Una regla de negocio nueva se escribe en el camino nuevo.** Las funciones nuevas que escriben en la base usan `core/services/` y `core/bd/repositories/`, dentro de `UnitOfWork`. El camino antiguo (`mixins`) se mantiene y se migra según `docs/migracion_ventas_nuevo_codigo.md`; no se agregan reglas nuevas ahí salvo que la migración lo requiera.

**ARQ-03 — Los repositorios no controlan transacciones.** Reciben el cursor como primer argumento y no hacen `commit` ni `rollback`.

**ARQ-04 — Los servicios no abren conexiones.** Trabajan siempre dentro de `uow.start()`. No llaman a `db.transaction()` ni a `sqlite3.connect()` directamente.

**ARQ-05 — Ningún módulo importa hacia arriba.** `miscellaneous/` no importa de `core/`. Los repositorios no importan de `core/api/` ni `core/routes/`.

**ARQ-06 — Nombres.** Funciones, variables y archivos nuevos usan `snake_case` en Python. En JavaScript se usa `camelCase` para funciones y variables, y `kebab-case` para archivos. Se respetan los nombres ya establecidos en el módulo (por ejemplo `localDate`, `bdConector.py`), sin renombrarlos por estética.

**ARQ-07 — Un solo punto de creación de ventas.** Una venta se crea a través de un único camino por operación. Si existen dos caminos paralelos, la documentación de migración debe indicar cuál es el vigente.

**ARQ-08 — Los decoradores de auditoría y permisos se mantienen en las rutas que escriben.** Al migrar un endpoint al camino nuevo, el decorador se conserva.

## Reglas de dependencia

**ARQ-09 — Una dependencia nueva requiere justificación.** Se agrega a `requirements.txt` con versión fijada y se explica en el pull request por qué no alcanza con la biblioteca estándar o una dependencia existente.

**ARQ-10 — La aplicación de escritorio y el actualizador son módulos independientes.** `stockly_updater/` no importa de `core/`. Los tests del actualizador no dependen de la base de datos de la aplicación.

## Configuración

**ARQ-11 — Los valores configurables viven en `miscellaneous/variables.py` o en la configuración persistida.** No se escriben rutas, URLs ni números mágicos dentro de la lógica.

**ARQ-12 — Los límites numéricos se leen de `miscellaneous/limits.py`.** Ejemplo: el precio máximo de un producto es `Limits.ITEM_PRICE_MAX`. Ningún módulo repite el valor.

## Excepciones conocidas

- Las rutas de `core/routes/` mezclan lógica de HTML y de formularios. Se acepta mientras no contengan reglas de negocio nuevas (`ARQ-01`).
