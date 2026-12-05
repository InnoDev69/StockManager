"""Migración inicial del esquema actual."""

from ..schema.tables import tables
from ..schema.indexes import indexes
from .registry import register


@register(1)
def apply(cursor):
    for query in tables.values():
        cursor.execute(query)
    for index_name, table_name, columns in indexes:
        cursor.execute(
            f"CREATE INDEX IF NOT EXISTS {index_name} ON {table_name} ({columns})"
        )
