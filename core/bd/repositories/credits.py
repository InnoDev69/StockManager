"""Persistencia de clientes y movimientos de crédito."""

from core.bd.bdErrors import CreditLimitExceededError, DatabaseError
from miscellaneous import localDate


class CreditsRepository:
    """Acceso SQL de crédito sin controlar la transacción."""

    def create_debt_movement(self, cur, customer_id, sell_id, amount, user_id, force=False):
        """
        Inserta un movimiento DEBT para la parte fiada de una venta.
        Valida que el cliente exista y que no supere su límite de crédito
        (salvo force=True), igual que CreditMixin.record_credit_sale.
        """
        cur.execute(
            "SELECT credit_limit FROM customers WHERE id = ?",
            (customer_id,),
        )
        row = cur.fetchone()
        if row is None:
            raise DatabaseError(f"Cliente {customer_id} no existe")

        credit_limit = row[0]
        if credit_limit is not None and not force:
            cur.execute(
                """
                SELECT COALESCE(SUM(
                    CASE
                        WHEN type = 'DEBT' THEN amount
                        WHEN type = 'PAYMENT' THEN -amount
                        WHEN type = 'ADJUSTMENT' THEN amount
                    END
                ), 0)
                FROM account_movements
                WHERE customer_id = ?
                """,
                (customer_id,),
            )
            balance = cur.fetchone()[0]
            if balance + amount > credit_limit:
                raise CreditLimitExceededError(
                    f"Cliente {customer_id} supera el límite de crédito "
                    f"({balance + amount:.2f} > {credit_limit:.2f})"
                )

        cur.execute(
            """
            INSERT INTO account_movements (customer_id, sell_id, type, amount, user_id, date)
            VALUES (?, ?, 'DEBT', ?, ?, ?)
            """,
            (customer_id, sell_id, amount, user_id, localDate()),
        )
        return cur.lastrowid

    def adjust_sale_movement(self, cur, customer_id, sell_id, amount, user_id):
        """Inserta un ajuste de cuenta corriente por la edición de una venta."""
        if amount == 0:
            return None

        cur.execute(
            """
            INSERT INTO account_movements
                (customer_id, sell_id, type, amount, user_id, date, note)
            VALUES (?, ?, 'ADJUSTMENT', ?, ?, ?, ?)
            """,
            (
                customer_id,
                sell_id,
                amount,
                user_id,
                localDate(),
                f"Ajuste automático por edición de venta #{sell_id}",
            ),
        )
        return cur.lastrowid

    def get_sale_debt_total(self, cur, sell_id):
        """Obtiene el total registrado como deuda para una venta."""
        cur.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM account_movements "
            "WHERE sell_id = ? AND type = 'DEBT'",
            (sell_id,),
        )
        return cur.fetchone()[0]
