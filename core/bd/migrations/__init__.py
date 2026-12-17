"""Migraciones versionadas de la base de datos.

Cada versión vive en su propio archivo y se registra con @register(n).
Agregar un cambio de esquema = crear un archivo nuevo con la siguiente versión.
"""

from . import (
    v001_initial_schema,
    v002_missing_columns,
    v003_nullable_sale_item,
    v004_drop_weight_products,
    v005_sale_unit,
)
from .runner import current_version, run_migrations

__all__ = ["current_version", "run_migrations"]
