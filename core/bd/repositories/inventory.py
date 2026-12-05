"""Persistencia de inventario."""


class InventoryRepository:
    """Acceso SQL de productos e inventario."""

    def find_by_id(self, cursor, item_id):
        raise NotImplementedError

    def decrease_stock(self, cursor, item_id, quantity):
        raise NotImplementedError
