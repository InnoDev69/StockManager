import os
import tempfile

from flask import Blueprint, jsonify, request, send_file, session
from core.api.notifications_api import notify_user
from core.bd.bdInstance import db
from core.api.auth_utils import require_auth, require_permission
from miscellaneous import ItemValidator, ValidationError
from miscellaneous import logger, localDate
from miscellaneous.audit_decorator import audit_action
from core.bd.bdErrors import DatabaseError, ItemNotFoundError
from core.api.error_handlers import handle_db_error
from sqlite3 import IntegrityError, OperationalError
from miscellaneous import PERMS
from core.services import cache_service, permissions_service
from miscellaneous import Limits
from miscellaneous.quantities import SALE_UNITS, parse_quantity, parse_stock_quantity, to_db
import requests
from core.services.factory import build_inventory_service

from datetime import datetime

ALLOWED_ATTRIBUTE_TYPES = {"text", "number", "date", "bool"}

# Filtros de inventario compartidos por GET /api/products.
# - Los productos sin control de stock (track_stock = 0) nunca figuran como
#   agotados ni con stock bajo.
# - Vencido es estrictamente anterior a hoy; "expira pronto" cubre hoy y los
#   próximos 7 días (sin incluir ya vencidos).
INVENTORY_VIEW_FILTERS = {
    "in_stock": "(track_stock = 0 OR quantity > 0)",
    "low_stock": "track_stock = 1 AND quantity > 0 AND quantity <= min_quantity",
    "out_of_stock": "track_stock = 1 AND quantity = 0",
    "needs_restock": "track_stock = 1 AND quantity <= min_quantity",
    "expired": (
        "expiration_date IS NOT NULL AND TRIM(expiration_date) <> '' "
        "AND DATE(expiration_date) < DATE('now')"
    ),
    "expiring_soon": (
        "expiration_date IS NOT NULL AND TRIM(expiration_date) <> '' "
        "AND DATE(expiration_date) BETWEEN DATE('now') AND DATE('now', '+7 days')"
    ),
}

# Estado visual del inventario calculado en el servidor, alineado con los
# filtros de arriba. Orden: Vencido, Agotado, Stock bajo, En stock.
# Los productos sin control de stock (track_stock = 0) nunca son Agotado ni
# Stock bajo.
INVENTORY_STATE_SQL = """
    CASE
        WHEN expiration_date IS NOT NULL
             AND TRIM(expiration_date) <> ''
             AND DATE(expiration_date) < DATE('now') THEN 'expired'
        WHEN track_stock = 1 AND quantity = 0 THEN 'out_of_stock'
        WHEN track_stock = 1 AND quantity > 0 AND quantity <= min_quantity THEN 'low_stock'
        ELSE 'in_stock'
    END
""".strip()

INVENTORY_STATE_LABELS = {
    "expired": "Vencido",
    "out_of_stock": "Agotado",
    "low_stock": "Stock bajo",
    "in_stock": "En stock",
}


def _inventory_state_fields(state):
    code = state or "in_stock"
    return {
        "inventory_state": code,
        "inventory_state_label": INVENTORY_STATE_LABELS.get(code, "En stock"),
    }

products_api = Blueprint("products_api", __name__)

inventory_service = build_inventory_service()

def _to_flag(value, default=None):
    """Convierte un valor del request (bool, 0/1, '0'/'1', 'true'/'false') a 0 o 1."""
    if value is None:
        if default is None:
            raise ValueError("valor requerido")
        return default
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, int) and value in (0, 1):
        return value
    if isinstance(value, str) and value.strip().lower() in ("0", "1", "true", "false"):
        return 1 if value.strip().lower() in ("1", "true") else 0
    raise ValueError("debe ser 0/1 o true/false")


@products_api.route("/products_all", methods=["GET"])
@require_auth
def get_all_products():
    """
    Obtiene productos del inventario con paginacion server-side.

    Requiere login: True.

    Query Parameters:
        search      (str, optional) : Busqueda por nombre, codigo de barras o descripcion
        view_mode   (str, optional) : "all" | "in_stock" | "low_stock" | "out_of_stock" |
                                      "expired" | "expiring_soon"
        sort        (str, optional) : Campo de orden: "name" | "stock" | "price"  (default: "name")
        order       (str, optional) : "asc" | "desc"  (default: "asc")
        page        (int, optional) : Numero de pagina, 1-based  (default: 1)
        limit       (int, optional) : Registros por pagina, max 250  (default: 50)

    Returns:
        JSON:
            data   (list) : Productos de la pagina actual
            total  (int)  : Total de registros que coinciden con los filtros
            page   (int)  : Pagina actual
            pages  (int)  : Total de paginas
            limit  (int)  : Registros por pagina usados

    Status Codes:
        200: Exito
        401: No autorizado
    """

    # ── Parametros ────────────────────────────────────────────
    search    = request.args.get("search", "").strip()
    view_mode = request.args.get("view_mode", "all")
    sort      = request.args.get("sort", "name")
    order     = request.args.get("order", "asc").lower()
    page      = max(1, request.args.get("page", 1, type=int))
    limit     = min(250, max(1, request.args.get("limit", 50, type=int)))
    offset    = (page - 1) * limit

    # Whitelist para evitar SQL injection en ORDER BY
    allowed_sort  = {"name", "stock", "price"}
    allowed_order = {"asc", "desc"}
    sort  = sort  if sort  in allowed_sort  else "name"
    order = order if order in allowed_order else "asc"

    # Mapeo campo logico -> columna real
    sort_column = {"name": "name", "stock": "quantity", "price": "price"}[sort]

    # ── Filtros WHERE ─────────────────────────────────────────
    where  = ["1=1"]
    params = []

    if search:
        where.append("(name LIKE ? OR barrs_code LIKE ? OR description LIKE ?)")
        params.extend([f"%{search}%", f"%{search}%", f"%{search}%"])

    # Los productos sin control de stock (track_stock = 0) no entran en estos filtros
    if view_mode == "in_stock":
        where.append("track_stock = 1 AND quantity > min_quantity")
    elif view_mode == "low_stock":
        where.append("track_stock = 1 AND quantity > 0 AND quantity <= min_quantity")
    elif view_mode == "out_of_stock":
        where.append("track_stock = 1 AND quantity = 0")
    elif view_mode in ("expired", "expiring_soon"):
        where.append(INVENTORY_VIEW_FILTERS[view_mode])

    where_clause = " AND ".join(where)

    with db.transaction() as cur:
        # ── COUNT total ───────────────────────────────────────────
        count_query = f"SELECT COUNT(*) FROM items WHERE {where_clause}"
        total = cur.execute(count_query, tuple(params)).fetchone()[0]
        pages = max(1, -(-total // limit))  # ceil division

        # ── Pagina actual ─────────────────────────────────────────
        data_query = f"""
            SELECT id, barrs_code, name, description, quantity, min_quantity, price, status, expiration_date, created_at, updated_at,
                   track_stock, allow_custom_price, sale_unit,
                   {INVENTORY_STATE_SQL} AS inventory_state,
                   CAST(julianday(DATE(expiration_date)) - julianday(DATE('now')) AS INTEGER) AS days_to_expiry
            FROM items
            WHERE {where_clause}
            ORDER BY {sort_column} {order}
            LIMIT ? OFFSET ?
        """
        rows = cur.execute(data_query, tuple(params) + (limit, offset)).fetchall()

        products = [
            {
                "id":          row[0],
                "barcode":     row[1],
                "name":        row[2],
                "description": row[3],
                "stock":       row[4],
                "min_stock":   row[5],
                "price":       row[6],
                "status":      row[7],
                "expiration_date": row[8],
                "created_at": row[9],
                "updated_at": row[10],
                "track_stock": bool(row[11]),
                "allow_custom_price": bool(row[12]),
                "sale_unit": row[13],
                **_inventory_state_fields(row[14]),
                "days_to_expiry": row[15],
            }
            for row in rows
        ]

    return jsonify({
        "data":  products,
        "total": total,
        "page":  page,
        "pages": pages,
        "limit": limit,
    }), 200
    
@products_api.route("/products", methods=["GET"])
@require_auth
def get_products():
    """
    Obtiene productos activos del inventario con paginacion server-side.

    Requiere login: True.

    Query Parameters:
        search      (str, optional) : Busqueda por nombre o codigo de barras
        view_mode   (str, optional) : "all" | "in_stock" | "low_stock" |
                                      "out_of_stock" | "needs_restock" | "expired" |
                                      "expiring_soon" | "discontinued" (requiere PRODUCTS_MANAGE)
        sort        (str, optional) : "name" | "stock" | "price"  (default: "name")
        order       (str, optional) : "asc" | "desc"  (default: "asc")
        page        (int, optional) : Pagina, 1-based  (default: 1)
        limit       (int, optional) : Registros por pagina, max 250  (default: 24)

    Returns:
        JSON:
            data   (list) : Productos de la pagina actual
            total  (int)  : Total de registros con los filtros
            page   (int)  : Pagina actual
            pages  (int)  : Total de paginas
            limit  (int)  : Registros por pagina usados

    Status Codes:
        200: Exito
        401: No autorizado
        403: view_mode=discontinued sin PRODUCTS_MANAGE
    """

    search    = request.args.get("search", "").strip()
    view_mode = request.args.get("view_mode", "all")
    sort      = request.args.get("sort", "name")
    order     = request.args.get("order", "asc").lower()
    page      = max(1, request.args.get("page", 1, type=int))
    limit     = min(250, max(1, request.args.get("limit", 24, type=int)))
    offset    = (page - 1) * limit

    allowed_sort  = {"name", "stock", "price"}
    allowed_order = {"asc", "desc"}
    sort  = sort  if sort  in allowed_sort  else "name"
    order = order if order in allowed_order else "asc"
    sort_column = {"name": "name", "stock": "quantity", "price": "price"}[sort]

    if view_mode == "discontinued":
        if not permissions_service.has_permission(session.get("role"), PERMS.PRODUCTS_MANAGE):
            return jsonify({"error": "Permiso denegado"}), 403
        where = ["status = 0"]
    else:
        where = ["status = 1"]
        if view_mode in INVENTORY_VIEW_FILTERS:
            where.append(INVENTORY_VIEW_FILTERS[view_mode])
    params = []

    if search:
        where.append("(name LIKE ? OR barrs_code LIKE ?)")
        params.extend([f"%{search}%", f"%{search}%"])

    where_clause = " AND ".join(where)

    total = db.get_count(
        f"SELECT COUNT(*) FROM items WHERE {where_clause}", tuple(params)
    )
    pages = max(1, -(-total // limit))

    rows = db.get_all_rows(
        f"""
        SELECT id, barrs_code, name, description, quantity, min_quantity, price, status, expiration_date, created_at, updated_at,
               track_stock, allow_custom_price, sale_unit,
               {INVENTORY_STATE_SQL} AS inventory_state
        FROM items
        WHERE {where_clause}
        ORDER BY {sort_column} {order}
        LIMIT ? OFFSET ?
        """,
        tuple(params) + (limit, offset)
    )

    products = [
        {
            "id":          row[0],
            "barcode":     row[1],
            "name":        row[2],
            "description": row[3],
            "stock":       row[4],
            "min_stock":   row[5],
            "price":       row[6],
            "status":      row[7],
            "expiration_date": row[8],
            "created_at": row[9],
            "updated_at": row[10],
            "track_stock": bool(row[11]),
            "allow_custom_price": bool(row[12]),
            "sale_unit": row[13],
            **_inventory_state_fields(row[14]),
        }
        for row in rows
    ]

    return jsonify({
        "data":  products,
        "total": total,
        "page":  page,
        "pages": pages,
        "limit": limit,
    }), 200

@products_api.route("/products/<int:product_id>", methods=["GET"])
@require_auth
def get_product(product_id):
    """
    Obtiene un producto específico por su ID (No muestra los deshabilitados).
    
    Requiere login: True.
    
    Args:
        product_id (int): ID del producto a buscar
    
    Returns:
        JSON: Detalles completos del producto
        - id (int): ID del producto
        - barcode (str): Código de barras
        - name (str): Nombre
        - description (str): Descripción
        - stock (int): Cantidad disponible
        - min_stock (int): Stock mínimo
        - price (float): Precio
        - expiration_date (str): Fecha de expiración
        
    Status Codes:
        200: Producto encontrado
        401: No autorizado
        404: Producto no encontrado
    """
    
    rows = db.execute_query(
        f"""SELECT id, barrs_code, name, description, quantity, min_quantity, price, expiration_date, created_at, updated_at,
                   track_stock, allow_custom_price, sale_unit,
                   {INVENTORY_STATE_SQL} AS inventory_state
            FROM items WHERE id = ?""",
        (product_id,)
    )
    
    if not rows:
        return jsonify({"error": "Producto no encontrado"}), 404
    
    row = rows[0]
    product = {
        "id": row[0],
        "barcode": row[1],
        "name": row[2],
        "description": row[3],
        "stock": row[4],
        "min_stock": row[5],
        "price": row[6],
        "expiration_date": row[7],
        "created_at": row[8],
        "updated_at": row[9],
        "track_stock": bool(row[10]),
        "allow_custom_price": bool(row[11]),
        "sale_unit": row[12],
        **_inventory_state_fields(row[13]),
    }
    
    return jsonify(product), 200

@products_api.route("/products", methods=["POST"])
@require_permission(PERMS.PRODUCTS_MANAGE)
@audit_action("product", "create")
def create_product():
    """
    Crea un nuevo producto en el inventario.
    
    Requiere login: True.
    Requiere rol: admin.
    
    Request Body (JSON):
        barcode (str): Código de barras del producto
        name (str): Nombre del producto
        description (str, optional): Descripción detallada
        quantity (int): Cantidad inicial en stock
        min_quantity (int): Stock mínimo de alerta
        price (float): Precio de venta
        expiration_date (str, optional): Fecha de expiración
        track_stock (bool, optional): Controla stock (default: true). Si es false,
            quantity y min_quantity son opcionales (se guardan en 0).
        allow_custom_price (bool, optional): Precio libre, se define en cada venta
            (default: false). Si es true, price es opcional (se guarda en 0).
    
    Returns:
        JSON: {"message": "Producto creado exitosamente"}
    
    Status Codes:
        201: Producto creado exitosamente
        400: Faltan campos requeridos
        401: No autorizado
        403: Permiso denegado (no es admin)
        500: Error en la base de datos
    """
    
    data = request.get_json()
    
    data = data or {}

    try:
        track_stock = _to_flag(data.get("track_stock"), default=1)
        allow_custom_price = _to_flag(data.get("allow_custom_price"), default=0)
    except ValueError as e:
        return jsonify({"error": f"track_stock/allow_custom_price inválido: {e}"}), 400

    # Sin control de stock no hay cantidades que pedir; con precio libre tampoco hay precio fijo
    if not track_stock:
        data.setdefault("quantity", 0)
        data.setdefault("min_quantity", 0)
    if allow_custom_price:
        data.setdefault("price", 0)

    required_fields = ["barcode", "name", "quantity", "min_quantity", "price"]
    if not all(field in data for field in required_fields):
        return jsonify({"error": "Faltan campos requeridos"}), 400

    sale_unit = data.get("sale_unit", "unit")
    if sale_unit not in SALE_UNITS:
        return jsonify({"error": "sale_unit inválido: use 'unit' o 'kg'"}), 400
    if track_stock:
        try:
            data["quantity"] = to_db(parse_stock_quantity(data["quantity"], sale_unit), sale_unit)
            data["min_quantity"] = to_db(parse_stock_quantity(data["min_quantity"], sale_unit), sale_unit)
        except ValueError as e:
            return jsonify({"error": f"quantity/min_quantity: {e}"}), 400
    
    try:
        data = ItemValidator.validate(data.get("barcode", ""), data.get("description", ""), data.get("name", ""), 
                                    data.get("quantity"), data.get("min_quantity"), 
                                    data.get("price"), data.get("expiration_date"), 1,
                                    sale_unit=sale_unit)
    except ValidationError as e:
        return jsonify({"error": e.field + ": " + e.message}), 400
    
    try:
        db.add_item(
            data.get("barrs_code", ""),
            data.get("description", ""),
            data["name"],
            data["quantity"],
            data["min_quantity"],
            data["expiration_date"],
            data["price"],
            track_stock=track_stock,
            allow_custom_price=allow_custom_price,
            sale_unit=sale_unit,
        )
        logger.info(f"Producto '{data['name']}' creado por {session.get('user_id')}")
        db.create_notification(user_id=session.get('user_id'), title="Producto agregado", message=f"El producto '{data['name']}' ha sido agregado al inventario.", notification_type='success')
        notify_user(session.get('user_id'))
        return jsonify({"message": "Producto creado exitosamente"}), 201
    
    except ValidationError as e:
        return jsonify({"error": f"{e.field}: {e.message}"}), 400
    except (IntegrityError, OperationalError, DatabaseError) as e:
        return handle_db_error(e, f"create_product")
    except Exception as e:
        logger.exception("Unexpected error in create_product")
        return jsonify({"error": "Error interno"}), 500

@products_api.route("/products/<int:product_id>", methods=["PUT"])
@require_permission(PERMS.PRODUCTS_MANAGE)
@audit_action("product", "update", "product_id")
def update_product(product_id):
    """
    Actualiza un producto existente.
    
    Requiere login: True.
    Requiere rol: admin.
    
    Args:
        product_id (int): ID del producto a actualizar
    
    Request Body (JSON):
        name (str, optional): Nuevo nombre
        description (str, optional): Nueva descripción
        quantity (int, optional): Nueva cantidad en stock
        min_quantity (int, optional): Nuevo stock mínimo
        price (float, optional): Nuevo precio
        expiration_date (str, optional): Nueva fecha de expiración
        status (int, optional): Nuevo estado (1=activo, 0=deshabilitado)
    
    Returns:
        JSON: {"message": "Producto actualizado"}
    
    Status Codes:
        200: Producto actualizado exitosamente
        400: No hay datos para actualizar
        401: No autorizado
        403: Permiso denegado (no es admin)
    """
    
    data = request.get_json()
    
    updates = []
    params = []
    
    rows = db.execute_query(
        "SELECT name, description, quantity, min_quantity, price, expiration_date, status, track_stock, allow_custom_price, sale_unit FROM items WHERE id = ?",
        (product_id,)
    )
    if not rows:
        return jsonify({"error": "Producto no encontrado"}), 404
    current = rows[0]
    
    current_values = {
        "name": current[0],
        "description": current[1],
        "quantity": current[2],
        "min_quantity": current[3],
        "price": current[4],
        "expiration_date": current[5],
        "status": current[6],
        "track_stock": current[7],
        "allow_custom_price": current[8],
        "sale_unit": current[9],
    }
        
    field_mapping = {
        "name": "name",
        "description": "description",
        "quantity": "quantity",
        "min_quantity": "min_quantity",
        "price": "price",
        "expiration_date": "expiration_date",
        "status": "status",
        "track_stock": "track_stock",
        "allow_custom_price": "allow_custom_price",
        "sale_unit": "sale_unit",
    }

    # Normalizar los flags a 0/1 para compararlos bien con lo guardado
    data = data or {}
    for flag in ("track_stock", "allow_custom_price"):
        if flag in data:
            try:
                data[flag] = _to_flag(data[flag])
            except ValueError as e:
                return jsonify({"error": f"{flag} inválido: {e}"}), 400
    
    if "sale_unit" in data and data["sale_unit"] not in SALE_UNITS:
        return jsonify({"error": "sale_unit inválido: use 'unit' o 'kg'"}), 400
    unit = data.get("sale_unit", current_values["sale_unit"])
    tracked = data.get("track_stock", current_values["track_stock"])

    if unit == "unit" and "sale_unit" in data and float(current_values["quantity"]) != int(current_values["quantity"]):
        return jsonify({"error": "El stock tiene decimales: ajustalo a un entero antes de pasar el producto a unidad"}), 400

    if tracked:
        for field in ("quantity", "min_quantity"):
            if field not in data:
                continue
            try:
                data[field] = to_db(parse_stock_quantity(data[field], unit), unit)
            except ValueError as e:
                return jsonify({"error": f"{field}: {e}"}), 400
    elif unit == "unit" and "sale_unit" in data and float(current_values["quantity"]) != int(current_values["quantity"]):
        return jsonify({"error": "El stock tiene decimales: ajustalo a un entero antes de pasar el producto a unidad"}), 400

    for key, db_field in field_mapping.items():
        if key in data and data[key] != current_values.get(key):
            updates.append(f"{db_field} = ?")
            params.append(data[key])
    
    if not updates:
        return jsonify({"error": "No hay datos para actualizar"}), 400
    
    updates.append("updated_at = ?")
    params.append(localDate())
    params.append(product_id)
    query = f"UPDATE items SET {', '.join(updates)} WHERE id = ?"
    
    db.execute_query(query, tuple(params), fetch=False)
    
    db.check_and_notify_low_stock(session.get('user_id'))
    
    db.create_notification(user_id=session.get('user_id'), title="Producto actualizado", message=f"El producto '{data.get('name') if data.get('name') else db.get_item_name(product_id)}' ha sido actualizado.", notification_type='success')
    notify_user(session.get('user_id'))
    
    return jsonify({"message": "Producto actualizado"}), 200

@products_api.route("/products/<int:product_id>", methods=["DELETE"])
@require_permission(PERMS.PRODUCTS_MANAGE)
@audit_action("product", "delete", "product_id")
def delete_product(product_id):
    """
    Deshabilita un producto del inventario.
    
    Requiere login: True.
    Requiere rol: admin.
    
    Args:
        product_id (int): ID del producto a deshabilitar
    
    Returns:
        JSON: {"message": "Producto deshabilitado"}
    
    Status Codes:
        200: Producto deshabilitado exitosamente
        401: No autorizado
        403: Permiso denegado (no es admin)
    """
    try:
        db.disable_item(product_id)
        db.create_notification(user_id=session.get('user_id'), title="Producto deshabilitado", message=f"El producto ha sido deshabilitado.", notification_type='warning')
        notify_user(session.get('user_id'))
        return jsonify({"message": "Producto deshabilitado"}), 200
    except ItemNotFoundError:
        return jsonify({"error": "Producto no encontrado"}), 404
    except Exception as e:
        logger.exception(f"Error al deshabilitar producto {product_id}: {str(e)}")
        return jsonify({"error": "Error interno"}), 500

@products_api.route("/items", methods=["GET"])
@require_auth
def search_items():
    """
    Busca productos para autocompletado.
    
    Requiere login: True.
    
    Query Parameters:
        q (str): Término de búsqueda (nombre o código de barras)
    
    Returns:
        JSON: Lista de hasta 10 productos coincidentes
        - id (int): ID del producto
        - barcode (str): Código de barras
        - name (str): Nombre
        - description (str): Descripción
        - stock (int): Cantidad disponible
        - price (float): Precio
    
    Status Codes:
        200: Búsqueda exitosa (puede retornar array vacío)
        401: No autorizado
    """
    
    query_param = request.args.get("q", "").strip()
    if not query_param:
        return jsonify([]), 200
    
    rows = db.execute_query(
        "SELECT id, barrs_code, name, description, quantity, price, track_stock, allow_custom_price, sale_unit FROM items WHERE barrs_code LIKE ? AND status = 1 OR name LIKE ? AND status = 1 LIMIT 10",
        (f"%{query_param}%", f"%{query_param}%")
    )

    items = [
        {
            "id": row[0],
            "barcode": row[1],
            "name": row[2],
            "description": row[3],
            "stock": row[4],
            "price": row[5],
            "track_stock": bool(row[6]),
            "allow_custom_price": bool(row[7]),
            "sale_unit": row[8],
        }
        for row in rows
    ]
    
    return jsonify(items), 200
        
@products_api.route("/products/<int:product_id>/activate", methods=["POST"])
@require_permission(PERMS.PRODUCTS_MANAGE)
@audit_action("product", "activate", "product_id")
def activate_product(product_id):
    """
    Activa un producto previamente deshabilitado.
    
    Requiere login: True.
    Requiere rol: admin.
    
    Args:
        product_id (int): ID del producto a activar
    
    Returns:
        JSON: {"message": "Producto activado"}
    
    Status Codes:
        200: Producto activado exitosamente
        401: No autorizado
        403: Permiso denegado (no es admin)
    """
    try:
        
        db.activate_item(product_id)
        db.create_notification(user_id=session.get('user_id'), title="Producto activado", message=f"El producto {db.get_item_name(product_id)} ha sido activado.", notification_type='success')
        notify_user(session.get('user_id'))
        
        return jsonify({"message": "Producto activado"}), 200
    
    except ItemNotFoundError:
        return jsonify({"error": "Producto no encontrado"}), 404
    
    except Exception as e:
        logger.exception(f"Error al activar producto {product_id}: {str(e)}")
        return jsonify({"error": "Error interno"}), 500
    
@products_api.route("/products/update_price_bulk", methods=["POST"])
@require_permission(PERMS.PRODUCTS_MANAGE)
@audit_action("product", "update")
def update_price_bulk():
    """
    Actualiza el precio de múltiples productos en una sola operación.
    
    Requiere login: True.
    Requiere rol: admin.
    
    Request Body (JSON):
        products (list): Lista de objetos con 'id' y 'new_price'
            - id (int): ID del producto
            - new_price (float): Nuevo precio
    
    Returns:
        JSON: {"message": "Precios actualizados exitosamente"}
    
    Status Codes:
        200: Precios actualizados exitosamente
        400: Datos inválidos
        401: No autorizado
        403: Permiso denegado (no es admin)
        500: Error en la base de datos
    """
    
    data = request.get_json()
    
    if not data or "products" not in data or not isinstance(data["products"], list):
        return jsonify({"error": "Datos inválidos"}), 400
    
    try:
        params_list = []

        for item in data["products"]:
            product_id = item.get("id")
            new_price = item.get("new_price")

            if product_id is None:
                return jsonify({"error": "Cada producto requiere id"}), 400

            if not isinstance(new_price, (int, float)):
                return jsonify({"error": "Cada producto requiere un precio numérico"}), 400

            if new_price < 0 or new_price > Limits.ITEM_PRICE_MAX:
                return jsonify({
                    "error": f"El precio debe estar entre 0 y {Limits.ITEM_PRICE_MAX}"
                }), 400
            
            params_list.append((new_price, localDate(), product_id))

        if params_list:
            query = "UPDATE items SET price = ?, updated_at = ? WHERE id = ?"
            db.execute_many(query, params_list)
        
        db.create_notification(user_id=session.get('user_id'), title="Precios actualizados", message=f"Los precios de los productos han sido actualizados.", notification_type='success')
        notify_user(session.get('user_id'))
        
        return jsonify({"message": "Precios actualizados exitosamente"}), 200
    
    except Exception as e:
        logger.exception(f"Error al actualizar precios en bulk: {str(e)}")
        return jsonify({"error": "Error interno"}), 500
    
OFF_DOMAINS = {
    "food": "world.openfoodfacts.org",
    "beauty": "world.openbeautyfacts.org",
    "petfood": "world.openpetfoodfacts.org",
    "product": "world.openproductsfacts.org",
}

HEADERS = {"User-Agent": "Stockly - Python - Version 1.0"}

def fetch_off_product(barcode, domain="world.openfoodfacts.org"):
    url = f"https://{domain}/api/v0/product/{barcode}.json"
    return requests.get(url, timeout=5, headers=HEADERS)

@products_api.route("/products/info/<string:barcode>", methods=["GET"])
@require_auth
def get_product_info(barcode):
    """
    Obtiene información de un producto por su código de barras a través de la API de OpenFoodFacts.
    """
    # Primero intenta obtener el producto del cache
    cached_data = cache_service.get(f"product:{barcode}")
    if cached_data:
        cached_payload = dict(cached_data)
        cached_status = cached_payload.pop("_status", None)
        if cached_status is None:
            cached_status = 404 if cached_payload.get("error") else 200
        return jsonify(cached_payload), cached_status

    try:
        response = fetch_off_product(barcode)
    except requests.RequestException:
        return jsonify({"error": "No se pudo conectar con OpenFoodFacts"}), 502

    data = response.json() if response.content else {}

    if response.status_code == 404 and "different product type" in data.get("status_verbose", ""):
        other_type = data["status_verbose"].split(":")[-1].strip()
        other_domain = OFF_DOMAINS.get(other_type)
        if other_domain:
            try:
                response = fetch_off_product(barcode, domain=other_domain)
                data = response.json() if response.content else {}
            except requests.RequestException:
                return jsonify({"error": "No se pudo conectar con OpenFoodFacts"}), 502

    if response.status_code != 200:
        return jsonify({"error": "Error al consultar OpenFoodFacts"}), 500

    if data.get("status") != 1:
        cache_service.set(
            f"product:{barcode}",
            {"_status": 404, "error": "Producto no encontrado en OpenFoodFacts"},
            ttl=3600,
        )  # Cache para 1 hora
        return jsonify({"error": "Producto no encontrado en OpenFoodFacts"}), 404

    product_data = data.get("product", {})
    product_json = {
        "barcode": barcode,
        "name": product_data.get("product_name", ""),
        "description": product_data.get("generic_name", ""),
        "brands": product_data.get("brands", ""),
        "categories": product_data.get("categories", ""),
        "image_url": product_data.get("image_url", "")
    }
    cache_service.set(
        f"product:{barcode}",
        {"_status": 200, **product_json},
        ttl=3600,
    )  # Cache para 1 hora
    return jsonify(product_json), 200 

@products_api.route("/products/stock_update_bulk", methods=["POST"])
@require_permission(PERMS.PRODUCTS_MANAGE)
@audit_action("product", "stock_update_bulk")
def stock_update_bulk():
    """
    Actualiza el stock de múltiples productos en una sola operación.
    
    Requiere login: True.
    Requiere rol: admin.
    
    Request Body (JSON):
        products (list): Lista de objetos con 'id' y 'new_stock'
            - id (int): ID del producto
            - new_stock (int): Nuevo stock
    
    Returns:
        JSON: {"message": "Stock actualizado exitosamente"}
    
    Status Codes:
        200: Stock actualizado exitosamente
        400: Datos inválidos
        401: No autorizado
        403: Permiso denegado (no es admin)
        500: Error en la base de datos
    """
    
    data = request.get_json()
    
    if not data or "products" not in data or not isinstance(data["products"], list):
        return jsonify({"error": "Datos inválidos"}), 400
    
    try:
        active_inventory_service = build_inventory_service()
        active_inventory_service.update_stock_bulk(
            products=data["products"],
            user_id=session.get("user_id"),
        )

        db.create_notification(
            user_id=session.get("user_id"),
            title="Stock actualizado",
            message="El stock de los productos ha sido actualizado.",
            notification_type="success",
        )
        notify_user(session.get('user_id'))
        
        return jsonify({"message": "Stock actualizado exitosamente"}), 200
    
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.exception(f"Error al actualizar stock en bulk: {str(e)}")
        return jsonify({"error": "Error interno"}), 500

@products_api.route("/products/export", methods=["GET", "POST"])
@require_permission(PERMS.PRODUCTS_MANAGE)
@audit_action("product", "export")
def export_products():
    """
    Exporta todos los productos del inventario en formato CSV para su descarga.
 
    POST: guarda los filtros elegidos en sesión (para la descarga que sigue).
    GET: genera el CSV y lo devuelve como attachment — el navegador/webview
         dispara su propio diálogo nativo de "guardar como", sin usar
         tkinter desde el backend.
    """
    if request.method == "POST":
        filters = request.get_json() or {}
        session['export_filters'] = filters
        return jsonify({"message": "Filtros guardados para exportación"}), 200
 
    tmp_path = None
    try:
        fd, tmp_path = tempfile.mkstemp(suffix=".csv")
        os.close(fd)
 
        filters = session.get('export_filters', {})
        db.export_csv(
            tmp_path,
            filter=filters.get('exclude_fields'),
            search=filters.get('search'),
            view_mode=filters.get('view_mode'),
            sort=filters.get('sort'),
            order=filters.get('order', 'asc'),
        )
 
        filename = f"stockly_productos_{datetime.now().strftime('%Y%m%d_%H%M')}.csv"
 
        response = send_file(
            tmp_path,
            mimetype="text/csv",
            as_attachment=True,
            download_name=filename,  # Flask >= 2.0. En versiones viejas: attachment_filename=filename
        )
        # Borra el temporal recién cuando Flask terminó de mandar la
        # respuesta, no antes (si lo borrás antes de send_file terminar
        # de leerlo, la descarga sale vacía o falla).
        response.call_on_close(lambda: os.path.exists(tmp_path) and os.remove(tmp_path))
        return response
 
    except Exception as e:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)
        logger.exception(f"Error al exportar productos: {str(e)}")
        return jsonify({"error": "Error interno"}), 500