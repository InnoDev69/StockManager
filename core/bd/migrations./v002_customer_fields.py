"""Migración reservada para campos de clientes y crédito."""

from .registry import register


@register(2)
def apply(cursor):
    # La migración histórica ya se ejecuta desde el conector actual.
    # Este punto queda reservado para consolidarla de forma versionada.
    return None
