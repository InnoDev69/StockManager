"""Línea base: tablas del esquema inicial. Idempotente (IF NOT EXISTS).

Las bases ya existentes no se modifican aquí; sólo se registra su versión.
Los índices se crean al final de init_db, cuando todas las columnas existen.
"""

from ..schema.tables import tables
from .registry import register


@register(1)
def apply(cursor):
    for query in tables.values():
        cursor.execute(query)
