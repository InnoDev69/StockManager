"""Elimina lo que quedó de la funcionalidad de productos por peso.

Las tablas estaban vacías en todas las bases conocidas (la funcionalidad nunca
se habilitó), pero se comprueba igual antes de borrar.
"""

import sqlite3

from core.bd.bdErrors import DatabaseError

from .registry import register

WEIGHT_TABLES = ["weight_details", "weight_items"]
WEIGHT_COLUMNS = [
    ("items", "sale_type"),
    ("items", "price_per_gram"),
    ("details", "sale_type"),
]


def _columns(cursor, table):
    cursor.execute(f"PRAGMA table_info({table})")
    return {row[1] for row in cursor.fetchall()}


@register(4)
def apply(cursor):
    for table in WEIGHT_TABLES:
        cursor.execute(f"DROP TABLE IF EXISTS {table}")

    to_drop = [(t, c) for t, c in WEIGHT_COLUMNS if c in _columns(cursor, t)]
    if not to_drop:
        return
    if sqlite3.sqlite_version_info < (3, 35, 0):
        raise DatabaseError(
            f"Se requiere SQLite 3.35 o superior para quitar columnas "
            f"(versión actual {sqlite3.sqlite_version})"
        )
    for table, column in to_drop:
        cursor.execute(f"ALTER TABLE {table} DROP COLUMN {column}")
