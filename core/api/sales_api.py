from decimal import Decimal
from core.services.sales_service import RegisterSaleCommand, SaleLine
from miscellaneous import ROLES, PERMS
from flask import Blueprint, jsonify, request, session
from miscellaneous.local_time import localDate
from core.api.notifications_api import notify_user
from core.bd.bdInstance import db
from core.api.auth_utils import require_auth, require_permission
from miscellaneous import logger
from miscellaneous.audit_decorator import audit_action, set_audit_entity_id
from miscellaneous.quantities import as_decimal, parse_quantity
from core.api.error_handlers import handle_db_error
from core.bd.bdErrors import (
    CreditLimitExceededError,
    DatabaseError,
    InsufficientStockError,
    ItemNotFoundError,
    ProductUnavailableError,
)
import sqlite3

from core.services.factory import build_sale_service

sale_service = build_sale_service()

sales_api = Blueprint("sales_api", __name__)

ALLOWED_PAYMENT_METHODS = {"Efectivo", "Tarjeta", "Transferencia", "Fiado", "Mixto"}


@sales_api.route("/sales", methods=["POST"])
@require_auth
@require_permission(PERMS.SALES_CREATE)
@audit_action("sale", "create")
def create_sale():
    """
    Registra la venta de un producto identificado por su código de barras.

    Request Body (JSON):
        barcode (str): código de barras del producto
        quantity (number|str): cantidad; entera para productos por unidad,
            decimal (hasta 3 decimales, punto o coma) para productos por kilo
        payment_method (str, optional): 'Efectivo' (default), 'Tarjeta', 'Transferencia',
            'Fiado' o 'Mixto'
        customer_id (int, requerido en Fiado y Mixto)
        amount_paid (float, requerido en Mixto)
        force_credit (bool, optional): solo admin/root, permite superar el límite de crédito

    Status Codes:
        201: venta registrada
        400: datos inválidos, stock insuficiente o límite de crédito superado
        403: force_credit solicitado por un usuario que no es admin/root
        404: producto no encontrado
    """
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "JSON inválido"}), 400
    if "barcode" not in data or "quantity" not in data:
        return jsonify({"error": "Faltan campos requeridos"}), 400

    payment_method = data.get("payment_method", "Efectivo")
    if payment_method not in ALLOWED_PAYMENT_METHODS:
        return jsonify({"error": f"payment_method inválido: {payment_method}"}), 400

    customer_id = data.get("customer_id")
    if payment_method in ("Fiado", "Mixto") and not customer_id:
        return jsonify({"error": "Debe seleccionar un cliente para venta fiada"}), 400

    force_credit = bool(data.get("force_credit", False))
    if force_credit and session.get("role") not in (ROLES.ADMIN, ROLES.ROOT):
        return jsonify({"error": "Solo un admin puede forzar el límite de crédito"}), 403

    raw_amount_paid = data.get("amount_paid")
    try:
        amount_paid = None if raw_amount_paid is None else float(raw_amount_paid)
    except (TypeError, ValueError):
        return jsonify({"error": "amount_paid inválido"}), 400

    try:
        result = sale_service.register_single_sale(
            barcode=data["barcode"],
            quantity=data["quantity"],
            vendor_id=session["user_id"],
            payment_method=payment_method,
            customer_id=customer_id,
            amount_paid=amount_paid,
            force_credit=force_credit,
        )
    except CreditLimitExceededError as e:
        return jsonify({"error": str(e), "ok": False, "code": "credit_limit_exceeded"}), 400
    except ItemNotFoundError:
        return jsonify({"error": "Producto no encontrado"}), 404
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except DatabaseError as e:
        return handle_db_error(e, "create_sale")

    set_audit_entity_id(result["sale_id"])

    return jsonify(result), 201

def build_bulk_command(data, vendor_id):
    """Construye y valida el comando de una venta masiva.

    Convierte el JSON recibido en líneas de venta con cantidades y precios
    normalizados, además de validar el método de pago y los datos de crédito.

    Args:
        data (dict): Datos JSON de la venta masiva.
        vendor_id (int): Identificador del usuario que registra la venta.

    Returns:
        RegisterSaleCommand: Comando listo para procesar por el servicio de ventas.

    Raises:
        ValueError: Si la estructura o algún campo de la solicitud es inválido.
    """
    raw_items = data.get("items")

    if not isinstance(raw_items, list) or not raw_items:
        raise ValueError("La venta necesita una lista de productos")

    lines = []
    for index, item in enumerate(raw_items):
        if not isinstance(item, dict):
            raise ValueError(f"items[{index}] debe ser un objeto")

        try:
            item_id = int(item["item_id"])
            quantity = as_decimal(item["quantity"])
            price = (
                as_decimal(item["price"])
                if item.get("price") is not None
                else None
            )
        except (KeyError, TypeError, ValueError):
            raise ValueError(f"item_id, quantity o price inválido en items[{index}]")

        lines.append(SaleLine(
            item_id=item_id,
            quantity=quantity,
            price=price,
        ))

    method = data.get("payment_method", "Efectivo")
    if method not in ALLOWED_PAYMENT_METHODS:
        raise ValueError(f"payment_method inválido: {method}")

    customer_id = data.get("customer_id")
    if customer_id is not None:
        customer_id = int(customer_id)

    amount_paid = data.get("amount_paid")
    if amount_paid is not None:
        amount_paid = as_decimal(amount_paid)

    force_credit = data.get("force_credit", False)
    if not isinstance(force_credit, bool):
        raise ValueError("force_credit debe ser booleano")

    return RegisterSaleCommand(
        date=localDate(),
        vendor_id=vendor_id,
        lines=tuple(lines),
        payment_method=method,
        customer_id=customer_id,
        amount_paid=amount_paid,
        force_credit=force_credit,
    )

@sales_api.route("/sales/bulk", methods=["POST"])
@require_auth
@audit_action("sale", "create")
def create_sales_bulk():
    """Registra una venta con uno o varios productos en una sola operación.

    Valida y convierte la solicitud JSON en un comando de venta, procesa la
    operación a través del servicio de ventas y notifica al usuario registrado.

    Request JSON:
        items (list): Productos vendidos; cada elemento contiene ``item_id``,
            ``quantity`` y, opcionalmente, ``price``.
        payment_method (str, optional): Método de pago de la venta.
        customer_id (int, optional): Cliente asociado a ventas fiadas o mixtas.
        amount_paid (number, optional): Importe abonado en una venta mixta.
        force_credit (bool, optional): Permite superar el límite de crédito;
            solo disponible para administradores y usuarios root.

    Returns:
        Response: JSON con el identificador y el detalle de la venta creada.

    Status Codes:
        201: Venta registrada correctamente.
        400: Datos inválidos, stock insuficiente o límite de crédito excedido.
        403: El usuario no tiene permisos para forzar el límite de crédito.
        500: Error interno de la base de datos.
    """
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "JSON inválido"}), 400

    if data.get("force_credit") and session.get("role") not in (ROLES.ADMIN, ROLES.ROOT):
        return jsonify({
            "error": "Solo un admin puede forzar el límite de crédito"
        }), 403

    try:
        command = build_bulk_command(data, session["user_id"])
        result = sale_service.register_sale(command)

    except CreditLimitExceededError as e:
        return jsonify({
            "error": str(e),
            "ok": False,
            "code": "credit_limit_exceeded",
        }), 400
    except InsufficientStockError as e:
        return jsonify({
            "error": "Stock insuficiente",
            "product": e.product,
            "requested": e.requested,
            "available": e.available,
        }), 400
    except (ItemNotFoundError, ProductUnavailableError, ValueError) as e:
        return jsonify({"error": str(e), "ok": False}), 400
    except DatabaseError as e:
        return handle_db_error(e, "bulk_sale")

    set_audit_entity_id(result["sale_id"])

    names = [line["name"] for line in result["items"]]
    db.create_notification(
        user_id=session["user_id"],
        title="Venta registrada",
        message=f"Venta registrada de los productos {', '.join(names)}.",
        notification_type="success",
    )
    notify_user(session["user_id"])

    return jsonify({
        "ok": True,
        "sale_id": result["sale_id"],
        "items": result["items"],
        "total": result["total"],
    }), 201

@sales_api.route("/sales", methods=["GET"])
@require_auth
def list_sales():
    """
    Lista ventas con paginacion server-side.

    Requiere login: True.

    Query Parameters:
        from    (str, optional) : Fecha inicial YYYY-MM-DD
        to      (str, optional) : Fecha final   YYYY-MM-DD
        product (str, optional) : Filtro por nombre de producto
        vendedor(str, optional) : Filtro por nombre de vendedor
        page    (int, optional) : Pagina, 1-based  (default: 1)
        limit   (int, optional) : Ventas por pagina, max 100  (default: 10)

    Returns:
        JSON:
            data   (list) : Ventas de la pagina actual, cada una con:
                            id, date, products[] (con 'type': 'unit'),
                            total_quantity, total, customer_id, customer_name,
                            amount_paid, pending
            total  (int)  : Total de ventas que coinciden con los filtros
            page   (int)  : Pagina actual
            pages  (int)  : Total de paginas
            limit  (int)  : Registros por pagina usados

    Status Codes:
        200: Exito
        401: No autorizado
    """

    date_from   = request.args.get("from")
    date_to     = request.args.get("to")
    product_q   = request.args.get("product", "").strip()
    vendedor_q = request.args.get("vendedor", "").strip()
    page        = max(1, request.args.get("page", 1, type=int))
    limit       = min(100, max(1, request.args.get("limit", 10, type=int)))
    offset      = (page - 1) * limit

    sell_where  = ["1=1"]
    sell_params = []

    if date_from:
        sell_where.append("DATE(s.date) >= ?")
        sell_params.append(date_from)
    if date_to:
        sell_where.append("DATE(s.date) <= ?")
        sell_params.append(date_to)
    if product_q:
        sell_where.append("""(
            s.id IN (SELECT d2.sell_id FROM details d2 JOIN items i2 ON d2.item_id = i2.id WHERE i2.name LIKE ?)
        )""")
        sell_params.append(f"%{product_q}%")
        sell_params.append(f"%{product_q}%")
    if vendedor_q:
        sell_where.append("s.vendor_id IN (SELECT id FROM users WHERE username LIKE ? OR email LIKE ?)")
        sell_params.append(f"%{vendedor_q}%")
        sell_params.append(f"%{vendedor_q}%")

    sell_where_clause = " AND ".join(sell_where)

    count_query = f"""
        SELECT COUNT(DISTINCT s.id)
        FROM sells s
        WHERE {sell_where_clause}
    """
    with db.transaction() as cur:
        total = cur.execute(count_query, tuple(sell_params)).fetchone()[0]
        pages = max(1, -(-total // limit))

        ids_query = f"""
            SELECT DISTINCT s.id
            FROM sells s
            WHERE {sell_where_clause}
            ORDER BY s.date DESC, s.id DESC
            LIMIT ? OFFSET ?
        """
        id_rows = cur.execute(ids_query, tuple(sell_params) + (limit, offset)).fetchall()

        if not id_rows:
            return jsonify({
                "data":  [],
                "total": total,
                "page":  page,
                "pages": pages,
                "limit": limit,
            }), 200

        sale_ids = [row[0] for row in id_rows]
        placeholders = ",".join("?" * len(sale_ids))

        def _new_sale_entry(date, username, vendor_id, payment_method, customer_id, amount_paid, customer_name):
            return {
                "date":           date,
                "products":       [],
                "total_quantity": 0,
                "total":          0.0,
                "vendedor":       username,
                "vendor_id":      vendor_id,
                "payment_method": payment_method,
                "customer_id":    customer_id,
                "customer_name":  customer_name,
                "amount_paid":    amount_paid,
            }

        sales_dict = {}

        # --- Líneas por unidad ---
        unit_detail_query = f"""
            SELECT s.id, s.date, i.name, d.quantity, d.price, u.username, s.vendor_id,
                   s.payment_method, s.customer_id, s.amount_paid, c.name
            FROM sells s
            JOIN details d ON s.id = d.sell_id
            JOIN items  i ON d.item_id = i.id
            LEFT JOIN users u ON s.vendor_id = u.id
            LEFT JOIN customers c ON s.customer_id = c.id
            WHERE s.id IN ({placeholders})
            ORDER BY s.date DESC, s.id DESC
        """
        for sale_id, date, name, quantity, price, username, vendor_id, payment_method, customer_id, amount_paid, customer_name in cur.execute(unit_detail_query, tuple(sale_ids)).fetchall():
            entry = sales_dict.setdefault(
                sale_id,
                {"id": sale_id, **_new_sale_entry(date, username, vendor_id, payment_method, customer_id, amount_paid, customer_name)},
            )
            entry["products"].append({
                "type":     "unit",
                "name":     name,
                "quantity": quantity,
                "price":    float(price),
            })
            entry["total_quantity"] += quantity
            entry["total"] += quantity * float(price)

    sales = []
    for sid in sale_ids:
        if sid in sales_dict:
            s = sales_dict[sid]
            s["total"] = round(s["total"], 2)
            paid = s["amount_paid"] if s["amount_paid"] is not None else s["total"]
            s["pending"] = round(s["total"] - paid, 2)
            sales.append(s)

    return jsonify({
        "data":  sales,
        "total": total,
        "page":  page,
        "pages": pages,
        "limit": limit,
    }), 200


@sales_api.route("/sales/<int:sale_id>", methods=["GET"])
@require_auth
def get_sale_detail(sale_id):
    """
    Obtiene los detalles de una venta específica (líneas por unidad).

    Requiere login: True.

    Args:
        sale_id (int): ID de la venta a consultar

    Returns:
        JSON: Detalles completos de la venta
        - id (int): ID de la venta
        - date (str): Fecha y hora de la venta
        - products (array): Lista de productos vendidos
          - type (str): 'unit'
          - name (str): Nombre del producto
          - quantity (int, solo type='unit')
          - price (float)
        - total (float): Total de la venta
        - customer_id, customer_name, amount_paid, pending

    Status Codes:
        200: Venta encontrada
        401: No autorizado
        404: Venta no encontrada
    """
    unit_rows = db.execute_query(
        """
        SELECT s.id, s.date, i.name, d.quantity, d.price, u.username, s.vendor_id,
               s.payment_method, s.customer_id, s.amount_paid, c.name, i.sale_unit
        FROM sells s
        JOIN details d ON s.id = d.sell_id
        JOIN items i ON d.item_id = i.id
        LEFT JOIN users u ON s.vendor_id = u.id
        LEFT JOIN customers c ON s.customer_id = c.id
        WHERE s.id = ?
        """,
        (sale_id,)
    )

    if not unit_rows:
        return jsonify({"error": "Sale not found"}), 404

    header_row = unit_rows[0]
    sale = {
        "id":             header_row[0],
        "date":           header_row[1],
        "products":       [],
        "total":          0.0,
        "vendedor":       header_row[5],
        "vendor_id":      header_row[6],
        "payment_method": header_row[7],
        "customer_id":    header_row[8],
        "amount_paid":    header_row[9],
        "customer_name":  header_row[10],
    }

    for row in unit_rows:
        product = {
            "type":      "unit",
            "name":      row[2],
            "quantity":  row[3],
            "price":     float(row[4]),
            "sale_unit": row[11] or "unit",
        }
        sale["products"].append(product)
        sale["total"] += product["quantity"] * product["price"]

    sale["total"] = round(sale["total"], 2)
    paid = sale["amount_paid"] if sale["amount_paid"] is not None else sale["total"]
    sale["pending"] = round(sale["total"] - paid, 2)

    return jsonify(sale), 200, {'Content-Type': 'application/json'}


@sales_api.route("/sales/<int:sale_id>/edit", methods=["GET"])
@require_permission(PERMS.SALES_EDIT)
def get_sale_for_edit(sale_id):
    """Obtiene detalles de una venta para editar (solo admins)"""
    try:
        sale = db.get_sale_by_id(sale_id)
        if not sale:
            return jsonify({"error": "Venta no encontrada"}), 404
        return jsonify(sale), 200
    except Exception as e:
        logger.exception("Error en get_sale_for_edit")
        return jsonify({"error": "Error interno"}), 500


@sales_api.route("/sales/<int:sale_id>", methods=["PUT"])
@require_permission(PERMS.SALES_EDIT)
@audit_action("sale", "update", "sale_id")
def update_sale(sale_id):
    """Actualiza una venta existente"""
    try:
        if not db.sale_exists(sale_id):
            return jsonify({"error": "Venta no encontrada"}), 404
        
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify({"error": "JSON inválido"}), 400

        if "items" not in data or not isinstance(data["items"], list):
            return jsonify({"error": "Items inválidos"}), 400

        if not data.get("vendor_id") or not data.get("payment_method"):
            return jsonify({"error": "Faltan campos requeridos"}), 400

        # Normalizar items. 'price' solo importa para productos con precio libre
        # (para el resto la DB usa siempre su propio precio).
        items = []
        for idx, it in enumerate(data["items"]):
            try:
                line = {
                    "item_id": int(it.get("item_id")),
                    "quantity": as_decimal(it.get("quantity")),
                }
                if it.get("price") is not None:
                    line["price"] = float(it["price"])
            except (AttributeError, TypeError, ValueError):
                return jsonify({"error": f"item_id/cantidad/precio inválidos en items[{idx}]"}), 400
            if line["quantity"] <= 0:
                return jsonify({"error": f"La cantidad debe ser mayor a 0 en items[{idx}]"}), 400
            items.append(line)

        sale_service.update_sale(
            sale_id=sale_id,
            items=items,
            vendor_id=data["vendor_id"],
            payment_method=data["payment_method"],
            user_id=session.get("user_id"),
        )

        db.create_notification(user_id=session.get('user_id'), title="Venta actualizada", message=f"Venta #{sale_id} ha sido actualizada exitosamente", notification_type='success')
        notify_user(session.get('user_id'))

        return jsonify({"message": "Venta actualizada exitosamente"}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.exception("Error en update_sale")
        return jsonify({"error": "Error interno"}), 500