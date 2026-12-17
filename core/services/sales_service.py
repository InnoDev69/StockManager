"""Casos de uso relacionados con ventas."""

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from miscellaneous.quantities import parse_quantity, to_db

from miscellaneous.local_time import localDate
from miscellaneous.limits import Limits
from miscellaneous import logger
from core.bd.bdErrors import DatabaseError, ItemNotFoundError
from core.config import config

@dataclass(frozen=True)
class SaleLine:
    """Línea de venta normalizada antes de llegar a la base de datos."""

    item_id: int
    quantity: Decimal | int | float | str
    price: Decimal | None = None  # Solo se usa para productos de precio libre.


@dataclass(frozen=True)
class RegisterSaleCommand:
    """Datos necesarios para registrar una venta."""

    date: str
    vendor_id: int
    lines: tuple[SaleLine, ...]
    payment_method: str = "Efectivo"
    customer_id: int | None = None
    amount_paid: Decimal | None = None
    force_credit: bool = False


class SaleService:
    """Coordina venta, inventario y crédito dentro de una transacción."""

    ALLOWED_PAYMENT_METHODS = {"Efectivo", "Tarjeta", "Transferencia", "Fiado", "Mixto"}

    def __init__(self, unit_of_work, sale_repo, inventory_repo, credit_repo,
                 inventory_alert_service=None):
        self.uow = unit_of_work
        self.sale_repo = sale_repo
        self.inventory_repo = inventory_repo
        self.credit_repo = credit_repo
        self.inventory_alert_service = inventory_alert_service

    @staticmethod
    def _money(value) -> Decimal:
        """Convierte y redondea un valor a precisión monetaria."""
        try:
            return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        except (InvalidOperation, ValueError, TypeError):
            raise ValueError("Monto monetario inválido")

    def _validate_command(self, command: RegisterSaleCommand) -> Decimal | None:
        """Valida las reglas del caso de uso antes de iniciar una venta."""
        if not command.lines:
            raise ValueError("La venta necesita al menos un producto")

        for line in command.lines:
            if isinstance(line.item_id, bool) or not isinstance(line.item_id, int):
                raise ValueError("item_id inválido")
            if line.item_id <= 0:
                raise ValueError("item_id inválido")

        if command.payment_method not in self.ALLOWED_PAYMENT_METHODS:
            raise ValueError(f"payment_method inválido: {command.payment_method}")

        if not isinstance(command.force_credit, bool):
            raise ValueError("force_credit debe ser booleano")

        if command.payment_method in ("Fiado", "Mixto"):
            if isinstance(command.customer_id, bool) or not isinstance(command.customer_id, int):
                raise ValueError("Fiado/Mixto requiere un cliente")
            if command.customer_id <= 0:
                raise ValueError("Fiado/Mixto requiere un cliente")

        amount_paid = None if command.amount_paid is None else self._money(command.amount_paid)

        if amount_paid is not None and amount_paid < 0:
            raise ValueError("amount_paid no puede ser negativo")

        if command.payment_method == "Mixto" and (amount_paid is None or amount_paid <= 0):
            raise ValueError("Mixto requiere amount_paid mayor a 0")

        return amount_paid

    def register_sale(self, command: RegisterSaleCommand) -> dict:
        """Registra una venta masiva validada dentro de una transacción."""
        amount_paid = self._validate_command(command)

        with self.uow.start() as cur:
            result = self._register_sale(cur, command, amount_paid)

        self.check_inventory_alerts(command.vendor_id)
        return result

    def _register_sale(self, cur, command: RegisterSaleCommand, amount_paid: Decimal | None) -> dict:
        """Ejecuta el registro usando un cursor que ya pertenece a la transacción."""
        sell_id = self.sale_repo.insert_header(
            cur,
            date=command.date,
            vendor_id=command.vendor_id,
            payment_method=command.payment_method,
            customer_id=command.customer_id,
            amount_paid=float(amount_paid) if amount_paid is not None else None,
        )

        total = Decimal("0.00")
        result_lines = []

        for line in command.lines:
            product = self.inventory_repo.find_unit_product(cur, line.item_id)

            if product is None:
                raise ValueError(f"Producto {line.item_id} no encontrado")

            if product["status"] != 1:
                raise ValueError(f"El producto '{product['name']}' está deshabilitado")

            if product["allow_custom_price"]:
                if line.price is None:
                    raise ValueError(f"El producto '{product['name']}' requiere precio libre")

                custom_price = self._money(line.price)
                if custom_price <= 0:
                    raise ValueError(
                        f"El precio libre de '{product['name']}' debe ser mayor a cero"
                    )
                if custom_price > Decimal(str(Limits.ITEM_PRICE_MAX)):
                    raise ValueError(
                        f"'{product['name']}' requiere un precio entre 0 y {Limits.ITEM_PRICE_MAX}"
                    )
                unit_price = custom_price
            else:
                unit_price = self._money(product["price"])

            quantity = parse_quantity(line.quantity, product["sale_unit"])
            quantity_db = to_db(quantity, product["sale_unit"])

            if product["track_stock"]:
                if Decimal(str(product["quantity"])) < quantity:
                    raise ValueError(
                        f"Stock insuficiente para '{product['name']}': "
                        f"disponible={product['quantity']}, solicitado={quantity_db}"
                    )

                self.inventory_repo.decrease_stock(cur, line.item_id, quantity_db)

            subtotal = self._money(unit_price * quantity)
            total = self._money(total + subtotal)

            self.sale_repo.insert_unit_line(
                cur,
                sell_id=sell_id,
                item_id=line.item_id,
                qty=quantity_db,
                price=float(unit_price),
                vendor_id=command.vendor_id,
                payment_method=command.payment_method,
            )

            result_lines.append({
                "item_id": line.item_id,
                "name": product["name"],
                "quantity": quantity_db,
                "unit_price": float(unit_price),
                "subtotal": float(subtotal),
            })

        if command.payment_method == "Fiado":
            pending = total
        elif command.payment_method == "Mixto":
            if amount_paid >= total:
                raise ValueError("Mixto requiere un amount_paid menor al total")
            pending = self._money(total - amount_paid)
        else:
            pending = Decimal("0.00")

        paid = {"Fiado": Decimal("0.00"), "Mixto": amount_paid}.get(
            command.payment_method,
            total,
        )
        self.sale_repo.update_header(
            cur,
            sell_id=sell_id,
            date=command.date,
            vendor_id=command.vendor_id,
            payment_method=command.payment_method,
            customer_id=command.customer_id,
            amount_paid=float(paid),
        )

        if pending > 0:
            self.credit_repo.create_debt_movement(
                cur,
                customer_id=command.customer_id,
                sell_id=sell_id,
                amount=float(pending),
                user_id=command.vendor_id,
                force=command.force_credit,
            )

        return {
            "sale_id": sell_id,
            "total": float(total),
            "pending": float(pending),
            "items": result_lines,
        }

    def check_inventory_alerts(self, vendor_id):
        """Revisa alertas sin hacer fallar una venta ya confirmada."""
        if self.inventory_alert_service is None:
            return

        try:
            self.inventory_alert_service.check_after_inventory_change(vendor_id)
        except Exception:
            logger.exception("Error al revisar las alertas de stock bajo")

    def register_single_sale(self, barcode, quantity, vendor_id, payment_method,
                             customer_id=None, amount_paid=None, force_credit=False):
        """Busca por código y registra la venta usando una sola transacción."""
        with self.uow.start() as cur:
            product = self.inventory_repo.find_unit_product_by_sku(cur, barcode)
            if product is None:
                raise ItemNotFoundError("Producto no encontrado")

            command = RegisterSaleCommand(
                date=localDate(),
                vendor_id=vendor_id,
                lines=(SaleLine(item_id=product["item_id"], quantity=quantity),),
                payment_method=payment_method,
                customer_id=customer_id,
                amount_paid=amount_paid,
                force_credit=force_credit,
            )
            amount_paid_validated = self._validate_command(command)
            result = self._register_sale(cur, command, amount_paid_validated)

        self.check_inventory_alerts(vendor_id)
        return result

    def update_sale(self, sale_id, items, vendor_id, payment_method, user_id=None):
        """Actualiza una venta y su inventario dentro de una transacción."""
        if not isinstance(items, list) or not items:
            raise ValueError("Items inválidos")

        with self.uow.start() as cur:
            header = self.sale_repo.get_edit_header(cur, sale_id)
            if header is None:
                raise DatabaseError(f"Venta {sale_id} no encontrada")

            old_customer_id, old_amount_paid = header

            for item_id, old_quantity in self.sale_repo.get_tracked_old_lines(cur, sale_id):
                self.inventory_repo.restore_stock(cur, item_id, old_quantity)

            self.sale_repo.delete_unit_lines(cur, sale_id)

            new_total = Decimal("0.00")
            for item in items:
                item_id = int(item["item_id"])
                product = self.inventory_repo.find_unit_product(cur, item_id)
                if product is None:
                    raise ItemNotFoundError(f"Producto con ID {item_id} no encontrado")

                quantity = parse_quantity(item["quantity"], product["sale_unit"])
                quantity_db = to_db(quantity, product["sale_unit"])

                if product["allow_custom_price"]:
                    if item.get("price") is None:
                        raise ValueError(
                            f"'{product['name']}' requiere un precio entre 0 y {Limits.ITEM_PRICE_MAX}"
                        )
                    unit_price = self._money(item["price"])
                    if unit_price <= 0 or unit_price > Decimal(str(Limits.ITEM_PRICE_MAX)):
                        raise ValueError(
                            f"'{product['name']}' requiere un precio entre 0 y {Limits.ITEM_PRICE_MAX}"
                        )
                else:
                    unit_price = self._money(product["price"])

                if product["track_stock"]:
                    if Decimal(str(product["quantity"])) < quantity:
                        raise ValueError(
                            f"Stock insuficiente para producto ID {item_id}"
                        )
                    self.inventory_repo.decrease_stock(cur, item_id, quantity_db)

                subtotal = self._money(unit_price * quantity)
                new_total = self._money(new_total + subtotal)
                self.sale_repo.insert_unit_line(
                    cur,
                    sell_id=sale_id,
                    item_id=item_id,
                    qty=quantity_db,
                    price=float(unit_price),
                    vendor_id=vendor_id,
                    payment_method=payment_method,
                )

            update_amount_paid = old_customer_id is None and old_amount_paid is not None
            self.sale_repo.update_header_edit(
                cur,
                sell_id=sale_id,
                vendor_id=vendor_id,
                payment_method=payment_method,
                amount_paid=float(new_total) if update_amount_paid else None,
                update_amount_paid=update_amount_paid,
            )

            if old_customer_id and config.get(
                "features.RECALCULATE_CREDIT_ON_SALE_EDIT",
                default=False,
            ):
                old_due_recorded = self.credit_repo.get_sale_debt_total(cur, sale_id)
                old_paid = old_amount_paid if old_amount_paid is not None else float(new_total)
                new_due = self._money(new_total - self._money(old_paid))
                diff = self._money(new_due - self._money(old_due_recorded))
                self.credit_repo.adjust_sale_movement(
                    cur,
                    customer_id=old_customer_id,
                    sell_id=sale_id,
                    amount=float(diff),
                    user_id=user_id or vendor_id,
                )

        self.check_inventory_alerts(user_id or vendor_id)
        return {"sale_id": sale_id, "total": float(new_total)}
