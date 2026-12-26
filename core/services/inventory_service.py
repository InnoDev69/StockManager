"""Casos de uso relacionados con inventario."""

from datetime import datetime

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

    def get_inventory_forecast(
        self,
        start_date,
        end_date,
        *,
        order="days",
        only_needs_restock=False,
        limit=20,
    ):
        """Calcula días restantes estimados según las ventas del período.

        Incluye productos sin ventas en el período con daysRemaining=None:
        solo los que tuvieron ventas reciben una estimación de días.
        `order="priority"` ordena agotados primero y luego menor stock, para
        la reposición prioritaria del dashboard; `order="days"` conserva el
        orden histórico de métricas (0 días primero, sin ventas al final).
        """
        with self.uow.start() as cur:
            items = self.inventory_repository.find_inventory_forecast_rows(
                cur, start_date, end_date
            )

        period_days = (
            datetime.strptime(end_date, "%Y-%m-%d")
            - datetime.strptime(start_date, "%Y-%m-%d")
        ).days + 1

        forecast = []
        for (item_id, name, sku, stock, min_qty, sale_unit, units_sold) in items:
            if only_needs_restock and stock > min_qty:
                continue

            daily_avg = units_sold / period_days if units_sold else 0

            days_left = (
                int(stock / daily_avg)
                if daily_avg
                else None
            )

            rotation = (
                round(units_sold / stock, 2)
                if stock
                else 0
            )

            if days_left is None:
                status = "normal"
            elif days_left <= 3:
                status = "danger"
            elif days_left <= 7:
                status = "warning"
            else:
                status = "normal"

            unit = sale_unit or "unit"
            forecast.append({
                "id": item_id,
                "name": name,
                "sku": sku or "Sin SKU",
                "currentStock": stock,
                "minStock": min_qty,
                "unitsSold": units_sold,
                "dailyAverage": round(daily_avg, 2),
                "daysRemaining": days_left,
                "rotation": rotation,
                "status": status,
                "saleUnit": unit,
                "sale_unit": unit,
                "inventoryState": (
                    "out_of_stock" if stock == 0
                    else "low_stock" if stock <= min_qty
                    else "in_stock"
                ),
            })

        if order == "priority":
            # Agotados primero; dentro de cada grupo, menor stock primero.
            forecast.sort(
                key=lambda item: (
                    item["currentStock"] > 0,
                    item["currentStock"],
                    item["name"],
                )
            )
        else:
            # Primero los que se agotan antes (0 días incluido), luego los que
            # no tienen ventas en el período (daysRemaining=None).
            forecast.sort(
                key=lambda item: (
                    item["daysRemaining"] is None,
                    item["daysRemaining"] if item["daysRemaining"] is not None else 0,
                    item["currentStock"],
                    item["name"],
                )
            )

        if limit is not None:
            return forecast[:limit]
        return forecast
