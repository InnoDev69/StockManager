"""Persistencia de clientes y movimientos de crédito."""


class CreditsRepository:
    """Acceso SQL de crédito sin reglas de negocio."""

    def create_movement(self, cursor, movement):
        raise NotImplementedError
