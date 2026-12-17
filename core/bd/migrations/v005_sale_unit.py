"""Unidad de venta por producto: 'unit' (cantidad entera, valor por defecto) o 'kg'
(cantidad decimal de hasta 3 decimales, precio por kilo).

Las cantidades de 'items' y 'details' siguen declaradas como INTEGER: SQLite
guarda igual los valores decimales (la afinidad sólo convierte los enteros),
así que no hace falta reconstruir tablas.
"""

from .registry import register


def _columns(cursor, table):
    cursor.execute(f"PRAGMA table_info({table})")
    return {row[1] for row in cursor.fetchall()}


@register(5)
def apply(cursor):
    if "sale_unit" not in _columns(cursor, "items"):
        cursor.execute(
            "ALTER TABLE items ADD COLUMN sale_unit TEXT NOT NULL DEFAULT 'unit' "
            "CHECK (sale_unit IN ('unit', 'kg'))"
        )
