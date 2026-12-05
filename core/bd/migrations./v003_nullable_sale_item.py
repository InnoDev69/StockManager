"""Migración reservada para hacer nullable sells.item_id."""

from .registry import register


@register(3)
def apply(cursor):
    # Se implementará aquí el reemplazo transaccional de sells, preservando
    # columnas, índices, claves foráneas y datos existentes.
    return None
