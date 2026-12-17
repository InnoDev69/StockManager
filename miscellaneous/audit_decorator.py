from datetime import datetime
from functools import wraps

from flask import g, request, session

from .logger import logger

# ──────────────────────────────────────────────
#  Tablas de traducción para descripciones
# ──────────────────────────────────────────────

ENTITY_LABELS = {
    "user":        "Usuario",
    "product":     "Producto",
    "sale":        "Venta",
    "application": "Aplicación",
    "customer":    "Deudor",
    "approve":     "Aprobación",
}

FIELD_LABELS = {
    # users
    "username":     "Nombre de usuario",
    "email":        "Email",
    "role":         "Rol",
    "status":       "Estado",
    "password":     "Contraseña",
    "phone":        "Teléfono",
    "credit_limit":  "Límite de crédito",
    # items / products
    "name":         "Nombre",
    "price":        "Precio",
    "quantity":     "Cantidad",
    "min_quantity": "Stock mínimo",
    "expiration_date": "Fecha de vencimiento",
    "payment_method": "Método de pago",
    "track_stock":  "Controla stock",
    "allow_custom_price": "Precio libre",
    # sales
    "item_id":      "Producto (ID)",
    "total_price":  "Total",
    "total":        "Total",
    "amount_paid":  "Cobrado",
    "vendor_id":    "Vendedor (ID)",
    "items":        "Productos",
}

_CURRENCY_FIELDS = {"price", "total_price", "total", "amount_paid"}

# Campos que se guardan como 0/1 y se muestran como Sí/No
_BOOLEAN_FIELDS = {"track_stock", "allow_custom_price"}

_SKIP_ON_CREATE = {"password", "id"}

ACTION_LABELS = {
    "create": "Creación",
    "update": "Actualización",
    "delete": "Eliminación",
    "get":    "Consulta",
    "post":   "Acción",
    "login":  "Inicio de sesión",
    "approve": "Aprobación",
}


def _get_db():
    """Importa la instancia de BD en forma diferida para evitar imports circulares."""
    from core.bd.bdInstance import db

    return db


def get_client_ip():
    """Obtiene la IP real del cliente (considerando proxies)."""
    if request.headers.get('X-Forwarded-For'):
        return request.headers.get('X-Forwarded-For').split(',')[0].strip()
    return request.remote_addr or 'Unknown'


def _label(field: str) -> str:
    """Devuelve el label legible de un campo, o el nombre original si no está mapeado."""
    return FIELD_LABELS.get(field, field.replace("_", " ").capitalize())


def _entity_label(entity_type: str) -> str:
    return ENTITY_LABELS.get(entity_type, entity_type.capitalize())


def _format_value(field: str, value) -> str:
    """Formatea un valor según el tipo de campo."""
    if value is None:
        return "—"
    if field in _BOOLEAN_FIELDS:
        return "Sí" if value else "No"
    if field in _CURRENCY_FIELDS:
        try:
            return f"${float(value):,.2f}"
        except (TypeError, ValueError):
            pass
    return f"'{value}'"


def _build_create_description(entity_type: str, data: dict) -> str:
    """
    Genera una descripción de creación mostrando campo: valor para cada campo relevante.
    Ejemplo: "Nuevo Usuario creado — Nombre de usuario: 'jdoe', Email: 'j@doe.com', Rol: 'admin'"
    """
    entity_label = _entity_label(entity_type)
    parts = [
        f"{_label(k)}: {_format_value(k, v)}"
        for k, v in data.items()
        if k not in _SKIP_ON_CREATE
    ]
    detail = ", ".join(parts) if parts else "sin detalle"
    return f"Nuevo {entity_label} creado — {detail}"

def _build_sale_create_description(data):
    items = data.get("items", [])
    payment_method = data.get("payment_method", "No especificado")

    lines = ["Nueva venta registrada"]

    if items:
        lines.append("")
        lines.append("Productos:")

        for item in items:
            product_id = item.get("item_id")
            quantity = item.get("quantity", 0)

            product = _get_db().get_item_by_id(product_id)

            product_name = (
                product["name"]
                if product
                else f"Producto #{product_id}"
            )

            lines.append(
                f"• {product_name} × {quantity}"
            )

    lines.append("|")
    lines.append(f"Método de pago: {payment_method}")

    return "\n".join(lines)


def _build_delete_description(entity_type: str, entity_id, old_value: dict | None) -> str:
    """
    Genera una descripción de eliminación con el identificador principal de la entidad.
    Ejemplo: "Usuario eliminado — Nombre de usuario: 'jdoe' (ID: 5)"
    """
    entity_label = _entity_label(entity_type)
    id_str = f" (ID: {entity_id})" if entity_id is not None else ""

    if old_value:
        name_field = next(
            (f for f in ("username", "name", "email") if f in old_value),
            None
        )
        if name_field:
            name_display = _format_value(name_field, old_value[name_field])
            return f"{entity_label} eliminado — {_label(name_field)}: {name_display}{id_str}"

    return f"{entity_label} eliminado{id_str}"


def _build_default_description(action: str, entity_type: str, entity_id=None) -> str:
    """Descripción genérica de fallback con contexto real."""
    action_label = ACTION_LABELS.get(action, action.capitalize())
    entity_label = _entity_label(entity_type)
    id_str = f" #{entity_id}" if entity_id is not None else ""
    return f"{action_label} de {entity_label}{id_str}"


def _compare_changes(old_value: dict | None, new_value: dict | None) -> str:
    """
    Compara dos snapshots y devuelve una descripción legible de los cambios.
    Ejemplo: "Cambios: Rol: 'viewer' → 'admin'; Estado: 'active' → 'inactive'"
    """
    if not old_value or not new_value:
        return "Cambios registrados (snapshot parcial)"

    changes = []
    for key in new_value:
        label = _label(key)
        old_v = old_value.get(key)
        new_v = new_value[key]

        if key not in old_value:
            changes.append(f"{label}: {_format_value(key, new_v)} (campo nuevo)")
        elif old_v != new_v:
            changes.append(
                f"{label}: {_format_value(key, old_v)} → {_format_value(key, new_v)}"
            )

    if not changes:
        return "Sin cambios detectados"

    return "Cambios: " + "; ".join(changes)


def _safe_log_audit(**kwargs):
    """
    Registra en auditoría sin dejar nunca que una falla de la auditoría rompa
    la petición: si la operación ya se hizo, el usuario no debe ver un error
    solo porque no se pudo escribir el registro.
    """
    try:
        _get_db().log_audit(**kwargs)
    except Exception as e:
        logger.error(f"[Audit] No se pudo registrar la auditoría: {e}")


def set_audit_entity_id(entity_id):
    """
    Para creaciones: la vista llama a esto con el ID nuevo cuando la operación
    tuvo éxito, y el decorador lo usa en el registro de auditoría.
    """
    g.audit_entity_id = entity_id


def audit_action(entity_type, action_name=None, id_param=None):
    """
    Decorator para registrar automáticamente acciones en auditoría.

    Args:
        entity_type: "user" | "product" | "sale" | "application"
        action_name: "create" | "update" | "delete" (default: método HTTP)
        id_param: nombre del parámetro con el ID (ej: 'user_id', 'product_id')

    Ejemplo:
        @audit_action("user", "update", "target_user_id")
        def update_user(target_user_id):
            ...

    Si la vista lanza una excepción, se registra un evento de error y se
    re-lanza. Si la vista termina bien, el registro de auditoría se hace
    aparte y nunca puede romper la respuesta.
    """
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            actor_id = session.get('user_id')
            ip_address = get_client_ip()
            action = action_name or request.method.lower()

            entity_id = kwargs.get(id_param) if id_param else None

            old_value = None
            new_value = None
            changes_description = ""

            if action in ("update", "delete") and entity_id and id_param:
                old_value = _get_entity_before(entity_type, entity_id)

            # 1. Ejecutar la vista: si falla, se audita el error y se re-lanza
            try:
                response = func(*args, **kwargs)
            except Exception as e:
                entity_label = _entity_label(entity_type)
                _safe_log_audit(
                    actor_id=actor_id,
                    action=action,
                    entity_type=entity_type,
                    entity_id=entity_id,
                    description=f"Error al ejecutar {ACTION_LABELS.get(action, action).lower()} de {entity_label}: {str(e)[:120]}",
                    ip_address=ip_address,
                    status='error'
                )
                logger.error(f"[Audit] Error en {func.__name__}: {str(e)}")
                raise

            # 2. La vista terminó: registrar la auditoría sin afectar la respuesta
            try:
                status_code = response[1] if isinstance(response, tuple) else 200

                if action == "update" and entity_id and id_param:
                    new_value = _get_entity_before(entity_type, entity_id)
                    changes_description = _compare_changes(old_value, new_value)

                if action == "create":
                    if entity_id is None:
                        entity_id = getattr(g, "audit_entity_id", None)
                    data = request.get_json(silent=True) or {}

                    if entity_type == "sale":
                        changes_description = _build_sale_create_description(data)
                    else:
                        changes_description = _build_create_description(entity_type, data)

                if action == "delete":
                    changes_description = _build_delete_description(entity_type, entity_id, old_value)

                if action == "login":
                    actor_id = session.get('user_id')

                    if not actor_id:
                        return response

                    changes_description = f"Usuario {_get_db().get_username_by_id(actor_id)} inició sesión a las {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}"

                status = 'success' if status_code < 400 else 'error'

                _safe_log_audit(
                    actor_id=actor_id,
                    action=action,
                    entity_type=entity_type,
                    entity_id=entity_id,
                    old_value=old_value,
                    new_value=new_value,
                    description=changes_description or _build_default_description(action, entity_type, entity_id),
                    ip_address=ip_address,
                    status=status
                )
            except Exception as e:
                logger.error(f"[Audit] No se pudo armar el registro de {func.__name__}: {e}")

            return response

        return wrapper
    return decorator


def _format_sale_lines(sale: dict) -> tuple[str, float]:
    """Resume las líneas de una venta en un texto legible y devuelve también el total."""
    parts = []
    total = 0.0

    for item in sale.get("items", []):
        parts.append(f"{item['name']} × {item['quantity']} a ${item['price']:,.2f}")
        total += item["quantity"] * item["price"]

    return "; ".join(parts), round(total, 2)


def _get_entity_before(entity_type, entity_id):
    """Obtiene los datos actuales de una entidad ANTES de ser modificada."""
    try:
        db = _get_db()

        if entity_type == "user":
            rows = db.execute_query(
                "SELECT id, username, email, role, status FROM users WHERE id = ?",
                (entity_id,)
            )
            if rows:
                r = rows[0]
                return {
                    "id": r[0],
                    "username": r[1],
                    "email": r[2],
                    "role": r[3],
                    "status": r[4]
                }

        elif entity_type == "product":
            rows = db.execute_query(
                "SELECT id, name, price, quantity, min_quantity, track_stock, allow_custom_price "
                "FROM items WHERE id = ?",
                (entity_id,)
            )
            if rows:
                r = rows[0]
                return {
                    "id": r[0],
                    "name": r[1],
                    "price": r[2],
                    "quantity": r[3],
                    "min_quantity": r[4],
                    "track_stock": r[5],
                    "allow_custom_price": r[6],
                }

        elif entity_type == "sale":
            # La venta vive en 'sells' (cabecera) y 'details' (líneas).
            # get_sale_by_id ya arma todo eso junto.
            # Issue URL: https://github.com/InnoDev69/StockManager/issues/55
            sale = db.get_sale_by_id(entity_id)
            if sale:
                lines, total = _format_sale_lines(sale)
                return {
                    "id": sale["id"],
                    "payment_method": sale["payment_method"],
                    "vendor_id": sale["vendor_id"],
                    "amount_paid": sale["amount_paid"],
                    "total": total,
                    "items": lines,
                }

    except Exception as e:
        logger.error(f"Error getting entity {entity_type}:{entity_id} - {e}")

    return None