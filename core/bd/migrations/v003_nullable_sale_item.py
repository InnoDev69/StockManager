"""sells.item_id deja de ser NOT NULL: la información de qué se vendió vive en 'details'.

SQLite no permite quitar NOT NULL con ALTER TABLE, así que se reconstruye la
tabla usando su propia definición (sqlite_master), cambiando sólo esa columna.
Así se conservan todas las demás columnas, incluidas las agregadas por v002.
Los índices de 'sells' se recrean en init_db después de las migraciones.
"""

import re

from .registry import register


def _item_id_is_not_null(cursor):
    cursor.execute("PRAGMA table_info(sells)")
    return any(row[1] == "item_id" and row[3] == 1 for row in cursor.fetchall())


@register(3)
def apply(cursor):
    if not _item_id_is_not_null(cursor):
        return

    cursor.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='sells'")
    original_sql = cursor.fetchone()[0]
    new_sql = re.sub(
        r'CREATE TABLE (IF NOT EXISTS )?["\[`]?sells["\]`]?(?=\s|\()',
        "CREATE TABLE sells_new",
        original_sql,
        count=1,
        flags=re.IGNORECASE,
    )
    new_sql = re.sub(r"(\bitem_id\s+INTEGER)\s+NOT\s+NULL", r"\1", new_sql, count=1, flags=re.IGNORECASE)

    cursor.execute("PRAGMA table_info(sells)")
    columns = ", ".join(row[1] for row in cursor.fetchall())

    cursor.execute(new_sql)
    cursor.execute(f"INSERT INTO sells_new ({columns}) SELECT {columns} FROM sells")
    cursor.execute("DROP TABLE sells")
    cursor.execute("ALTER TABLE sells_new RENAME TO sells")
