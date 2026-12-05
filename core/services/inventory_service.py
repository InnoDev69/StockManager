"""Casos de uso relacionados con inventario."""


class InventoryService:
    """Coordina operaciones de inventario."""

    def __init__(self, unit_of_work, inventory):
        self.unit_of_work = unit_of_work
        self.inventory = inventory

    def decrease_stock(self, item_id, quantity):
        raise NotImplementedError
