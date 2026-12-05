"""Casos de uso relacionados con ventas."""


class SalesService:
    """Coordina venta, inventario y crédito dentro de una transacción."""

    def __init__(self, unit_of_work, sales, inventory, credits=None):
        self.unit_of_work = unit_of_work
        self.sales = sales
        self.inventory = inventory
        self.credits = credits

    def register_sale(self, command):
        raise NotImplementedError
