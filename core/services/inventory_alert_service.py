"""Caso de uso para gestionar las alertas de stock bajo."""

from miscellaneous.local_time import localDate


class InventoryAlertService:
    """Crea alertas sin duplicarlas y restablece su estado al recuperar stock."""

    def __init__(self, unit_of_work, inventory_repo, notifications_repo):
        self.uow = unit_of_work
        self.inventory_repo = inventory_repo
        self.notifications_repo = notifications_repo

    def check_after_inventory_change(self, user_id):
        """Revisa el inventario y actualiza las alertas dentro de una transacción."""
        created = 0
        reset = 0

        with self.uow.start() as cur:
            low_stock_items = self.inventory_repo.find_low_stock_products(cur)

            for item_id, name, quantity, min_quantity, already_notified in low_stock_items:
                if already_notified:
                    continue

                notification_id = self.notifications_repo.create(
                    cur,
                    {
                        "user_id": user_id,
                        "title": "Stock bajo",
                        "message": (
                            f"El producto {name} (ID: {item_id}) tiene stock bajo "
                            f"({quantity} unidades)."
                        ),
                        "type": "warning",
                        "action_url": None,
                        "created_at": localDate(),
                    },
                )

                if notification_id:
                    self.inventory_repo.mark_low_stock_notified(cur, item_id)
                    created += 1

            recovered_items = self.inventory_repo.find_recovered_stock_products(cur)

            for item_id, _name in recovered_items:
                self.inventory_repo.reset_low_stock_notified(cur, item_id)
                reset += 1

        return {"created": created, "reset": reset}
