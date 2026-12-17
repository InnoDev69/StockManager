"""Persistencia de ventas."""


class SaleRepository:
    """Acceso SQL de ventas sin controlar la transacción."""

    def insert_header(self, cur, date, vendor_id, payment_method, customer_id=None, amount_paid=None):
        cur.execute(
            """
            INSERT INTO sells
                (item_id, date, vendor_id, payment_method, customer_id, amount_paid)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (None, date, vendor_id, payment_method, customer_id, amount_paid),
        )
        return cur.lastrowid

    def insert_unit_line(
        self,
        cur,
        sell_id,
        item_id,
        qty,
        price,
        vendor_id,
        payment_method,
    ):
        cur.execute(
            """
            INSERT INTO details
                (sell_id, item_id, quantity, price, vendor_id, payment_method)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (sell_id, item_id, qty, price, vendor_id, payment_method),
        )
        return cur.lastrowid

    def get_sale(self, cur, sell_id):
        cur.execute(
            """
            SELECT id, date, vendor_id, payment_method, customer_id, amount_paid
            FROM sells
            WHERE id = ?
            """,
            (sell_id,),
        )
        return cur.fetchone()

    def get_unit_lines(self, cur, sell_id):
        cur.execute(
            """
            SELECT id, sell_id, item_id, quantity, price, vendor_id, payment_method
            FROM details
            WHERE sell_id = ?
            """,
            (sell_id,),
        )
        return cur.fetchall()

    def delete_unit_lines(self, cur, sell_id):
        cur.execute("DELETE FROM details WHERE sell_id = ?", (sell_id,))
        return cur.rowcount

    def update_header(
        self,
        cur,
        sell_id,
        date,
        vendor_id,
        payment_method,
        customer_id=None,
        amount_paid=None,
    ):
        cur.execute(
            """
            UPDATE sells
            SET date = ?, vendor_id = ?, payment_method = ?,
                customer_id = ?, amount_paid = ?
            WHERE id = ?
            """,
            (date, vendor_id, payment_method, customer_id, amount_paid, sell_id),
        )
        return cur.rowcount

    def sale_exists(self, cur, sell_id):
        cur.execute("SELECT 1 FROM sells WHERE id = ?", (sell_id,))
        return cur.fetchone() is not None

    def get_edit_header(self, cur, sell_id):
        """Obtiene los datos de cabecera necesarios para editar una venta."""
        cur.execute(
            "SELECT customer_id, amount_paid FROM sells WHERE id = ?",
            (sell_id,),
        )
        return cur.fetchone()

    def get_tracked_old_lines(self, cur, sell_id):
        """Obtiene las líneas antiguas cuyo producto controla stock."""
        cur.execute(
            """
            SELECT d.item_id, d.quantity
            FROM details d
            JOIN items i ON i.id = d.item_id
            WHERE d.sell_id = ? AND i.track_stock = 1
            """,
            (sell_id,),
        )
        return cur.fetchall()

    def update_header_edit(self, cur, sell_id, vendor_id, payment_method, amount_paid=None,
                           update_amount_paid=False):
        """Actualiza la cabecera de una venta durante una edición."""
        if update_amount_paid:
            cur.execute(
                """
                UPDATE sells
                SET vendor_id = ?, payment_method = ?, amount_paid = ?
                WHERE id = ?
                """,
                (vendor_id, payment_method, amount_paid, sell_id),
            )
        else:
            cur.execute(
                """
                UPDATE sells
                SET vendor_id = ?, payment_method = ?
                WHERE id = ?
                """,
                (vendor_id, payment_method, sell_id),
            )
