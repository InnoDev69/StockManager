"""Columnas agregadas al esquema después de la primera versión bajo ALTER TABLE.

Antes esto era una lista suelta en core/bd/migrations.py que se aplicaba
atrapando errores de "columna duplicada". Ahora se comprueba el esquema real
antes de agregar cada columna.
"""

from .registry import register

COLUMNS = [
    ("sells", "vendedor", "TEXT NOT NULL DEFAULT 'unknown'"),
    ("sells", "payment_method", "TEXT NOT NULL DEFAULT 'Efectivo'"),
    ("details", "vendedor", "TEXT NOT NULL DEFAULT 'unknown'"),
    ("details", "payment_method", "TEXT NOT NULL DEFAULT 'Efectivo'"),
    ("users", "status", "INTEGER NOT NULL DEFAULT 1"),
    ("users", "created_at", "TEXT DEFAULT NULL"),
    ("items", "expiration_date", "TEXT"),
    ("items", "notified_low_stock", "INTEGER NOT NULL DEFAULT 0"),
    ("items", "created_at", "TEXT"),
    ("items", "updated_at", "TEXT"),
    ("sells", "vendor_id", "INTEGER DEFAULT NULL"),
    ("details", "vendor_id", "INTEGER DEFAULT NULL"),
    ("users", "history", "TEXT"),
    ("users", "application", "TEXT NOT NULL DEFAULT 'accepted'"),
    ("sells", "customer_id", "INTEGER DEFAULT NULL"),
    ("sells", "amount_paid", "REAL DEFAULT NULL"),
    ("items", "track_stock", "INTEGER NOT NULL DEFAULT 1"),
    ("items", "allow_custom_price", "INTEGER NOT NULL DEFAULT 0"),
]


def _columns(cursor, table):
    cursor.execute(f"PRAGMA table_info({table})")
    return {row[1] for row in cursor.fetchall()}


@register(2)
def apply(cursor):
    for table, column, definition in COLUMNS:
        if column not in _columns(cursor, table):
            cursor.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")
