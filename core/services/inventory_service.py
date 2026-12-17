"""Casos de uso relacionados con inventario."""

from miscellaneous.quantities import parse_stock_quantity, to_db
from miscellaneous import logger


class InventoryService:
    """Coordina operaciones de inventario."""

    def __init__(self, unit_of_work, inventory_repository, inventory_alert_service=None):
        self.uow = unit_of_work
        self.inventory_repository = inventory_repository
        self.inventory_alert_service = inventory_alert_service

    def find_unit_product(self, item_id):
        with self.uow.start() as cur:
            return self.inventory_repository.find_unit_product(cur, item_id)

    def decrease_stock(self, item_id, quantity):
        with self.uow.start() as cur:
            product = self.inventory_repository.find_unit_product(cur, item_id)

            if not product or product["status"] != 1:
                raise ValueError("Producto inexistente o deshabilitado")

            if product["track_stock"]:
                if product["quantity"] < quantity:
                    raise ValueError("Stock insuficiente")
                self.inventory_repository.decrease_stock(cur, item_id, quantity)

    def restore_stock(self, item_id, quantity):
        with self.uow.start() as cur:
            self.inventory_repository.restore_stock(cur, item_id, quantity)

    def update_stock_bulk(self, products, user_id):
        """Actualiza stocks absolutos y revisa las alertas al finalizar."""
        if not isinstance(products, list) or not products:
            raise ValueError("Datos inválidos")

        with self.uow.start() as cur:
            for item in products:
                product_id = item.get("id")
                new_stock = item.get("new_stock")
                if product_id is None:
                    raise ValueError("Cada producto requiere id")

                product = self.inventory_repository.find_unit_product(cur, int(product_id))
                if product is None:
                    raise ValueError(f"Producto {product_id} no encontrado")

                if product["track_stock"]:
                    if product["sale_unit"] == "unit":
                        if isinstance(new_stock, bool) or not isinstance(new_stock, int) or new_stock < 0:
                            raise ValueError("Cada producto requiere un stock entero no negativo")
                    else:
                        if isinstance(new_stock, bool) or new_stock is None:
                            raise ValueError("Cada producto requiere un stock válido no negativo")
                    quantity = parse_stock_quantity(new_stock, product["sale_unit"])
                    quantity_db = to_db(quantity, product["sale_unit"])
                    self.inventory_repository.set_stock(cur, int(product_id), quantity_db)

        if self.inventory_alert_service is not None:
            try:
                self.inventory_alert_service.check_after_inventory_change(user_id)
            except Exception:
                logger.exception("Error al revisar las alertas de stock bajo")
                pass

        return {"updated": len(products)}
