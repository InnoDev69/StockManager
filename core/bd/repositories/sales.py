"""Persistencia de ventas."""


class SalesRepository:
    """Acceso SQL de ventas sin controlar la transacción."""

    def create(self, cursor, sale):
        raise NotImplementedError

    def find_by_id(self, cursor, sale_id):
        raise NotImplementedError
