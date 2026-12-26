"""Persistencia de inventario."""


class InventoryRepository:
    """Acceso SQL de productos e inventario sin controlar la transacción."""

    def find_unit_product(self, cur, item_id):
        """Busca un producto normal y devuelve sus datos necesarios para una venta."""
        cur.execute(
            """
            SELECT id, name, price, quantity, status, track_stock,
                   allow_custom_price, sale_unit
            FROM items
            WHERE id = ?
            """,
            (item_id,),
        )
        row = cur.fetchone()

        if row is None:
            return None

        return {
            "item_id": row[0],
            "name": row[1],
            "price": row[2],
            "quantity": row[3],
            "status": row[4],
            "track_stock": bool(row[5]),
            "allow_custom_price": bool(row[6]),
            "sale_unit": row[7],
        }

    def find_unit_product_by_sku(self, cur, sku):
        """Busca un producto por código de barras (columna barrs_code). None si no existe."""
        cur.execute("SELECT id FROM items WHERE barrs_code = ?", (str(sku),))
        row = cur.fetchone()
        if row is None:
            return None
        return self.find_unit_product(cur, row[0])

    def decrease_stock(self, cur, item_id, qty):
        """Descuenta stock de un producto que controla cantidades."""
        cur.execute(
            """
            UPDATE items
            SET quantity = ROUND(quantity - ?, 3), updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND track_stock = 1 AND status = 1
            """,
            (qty, item_id),
        )

        if cur.rowcount == 0:
            raise ValueError("No se pudo descontar el stock del producto")

    def restore_stock(self, cur, item_id, qty):
        """Devuelve unidades al stock, por ejemplo al editar una venta."""
        cur.execute(
            """
            UPDATE items
            SET quantity = ROUND(quantity + ?, 3), updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND track_stock = 1 AND status = 1
            """,
            (qty, item_id),
        )

        if cur.rowcount == 0:
            raise ValueError("No se pudo restaurar el stock del producto")

    def find_low_stock_products(self, cur):
        """Devuelve productos cuyo stock esté por debajo del mínimo."""

        cur.execute(
            """
            SELECT id, name, quantity, min_quantity, notified_low_stock
            FROM items
            WHERE track_stock = 1
              AND status = 1
              AND quantity < min_quantity
            """
        )

        return cur.fetchall()


    def find_recovered_stock_products(self, cur):
        """Devuelve productos que habían generado una alerta y ya se recuperaron."""

        cur.execute(
            """
            SELECT id, name
            FROM items
            WHERE track_stock = 1
              AND quantity >= min_quantity
              AND notified_low_stock = 1
            """
        )

        return cur.fetchall()


    def mark_low_stock_notified(self, cur, item_id):
        cur.execute(
            "UPDATE items SET notified_low_stock = 1 WHERE id = ?",
            (item_id,),
        )


    def reset_low_stock_notified(self, cur, item_id):
        cur.execute(
            "UPDATE items SET notified_low_stock = 0 WHERE id = ?",
            (item_id,),
        )

    def set_stock(self, cur, item_id, qty):
        """Asigna el stock absoluto de un producto que controla cantidades."""
        cur.execute(
            """
            UPDATE items
            SET quantity = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND track_stock = 1
            """,
            (qty, item_id),
        )
        if cur.rowcount == 0:
            raise ValueError("No se pudo actualizar el stock del producto")

    def find_inventory_forecast_rows(self, cur, start_date, end_date):
        """Productos activos con control de stock y unidades vendidas del período."""
        cur.execute(
            """
            SELECT
                i.id,
                i.name,
                i.barrs_code,
                i.quantity,
                i.min_quantity,
                i.sale_unit,
                COALESCE(
                    SUM(
                        CASE
                            WHEN DATE(s.date) BETWEEN ? AND ?
                            THEN d.quantity
                            ELSE 0
                        END
                    ),
                    0
                ) AS units_sold
            FROM items i
            LEFT JOIN details d
                ON d.item_id = i.id
            LEFT JOIN sells s
                ON s.id = d.sell_id
            WHERE i.status = 1
              AND i.track_stock = 1
            GROUP BY
                i.id,
                i.name,
                i.barrs_code,
                i.quantity,
                i.min_quantity,
                i.sale_unit
            ORDER BY i.quantity ASC, i.name ASC
            """,
            (start_date, end_date),
        )
        return cur.fetchall()
