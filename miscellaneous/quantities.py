"""Regla única de cantidades de venta.

- Producto 'unit': cantidad entera mayor a cero.
- Producto 'kg': cantidad decimal mayor a cero, con hasta 3 decimales.

Acepta punto o coma decimal (0.500, 0,5, 2). Toda cantidad que entra a la
aplicación pasa por parse_quantity, y toda cantidad que se guarda pasa por
to_db, para que el stock no acumule errores de punto flotante.
"""

from decimal import Decimal, InvalidOperation

SALE_UNITS = ("unit", "kg")
KG_DECIMALS = 3


def as_decimal(value) -> Decimal:
    """Convierte un número o texto numérico (punto o coma) en Decimal, sin validar unidad ni signo.

    Raises:
        ValueError: si no es un número finito.
    """
    if isinstance(value, bool) or value is None:
        raise ValueError("La cantidad debe ser un número")
    try:
        number = Decimal(str(value).strip().replace(",", "."))
    except (InvalidOperation, ValueError):
        raise ValueError("La cantidad debe ser un número")
    if not number.is_finite():
        raise ValueError("La cantidad debe ser un número")
    return number


def parse_quantity(value, sale_unit="unit") -> Decimal:
    """
    Convierte la cantidad pedida en Decimal y valida que sea aceptable para la unidad.

    Raises:
        ValueError: cantidad no numérica, no positiva, con decimales no permitidos
            para la unidad, o unidad desconocida.
    """
    if sale_unit not in SALE_UNITS:
        raise ValueError(f"Unidad de venta inválida: {sale_unit}")
    quantity = as_decimal(value)
    if quantity <= 0:
        raise ValueError("La cantidad debe ser mayor a 0")

    if sale_unit == "unit":
        if quantity != quantity.to_integral_value():
            raise ValueError("Este producto se vende por unidad: la cantidad debe ser entera")
        return quantity

    if quantity != quantity.quantize(Decimal(1).scaleb(-KG_DECIMALS)):
        raise ValueError(f"La cantidad admite como máximo {KG_DECIMALS} decimales")
    return quantity


def to_db(quantity: Decimal, sale_unit="unit"):
    """Valor a guardar en la base: entero para 'unit', float redondeado a 3 decimales para 'kg'."""
    if sale_unit == "unit":
        return int(quantity)
    return float(quantity.quantize(Decimal(1).scaleb(-KG_DECIMALS)))


def subtract(stock, quantity: Decimal, sale_unit="unit"):
    """Stock menos cantidad, redondeado igual que se guarda."""
    result = Decimal(str(stock)) - quantity
    return to_db(result, sale_unit)


def add(stock, quantity: Decimal, sale_unit="unit"):
    """Stock más cantidad, redondeado igual que se guarda."""
    result = Decimal(str(stock)) + quantity
    return to_db(result, sale_unit)


def parse_stock_quantity(value, sale_unit="unit") -> Decimal:
    """Normaliza stock o stock mínimo, permitiendo cero según la unidad."""
    if sale_unit not in SALE_UNITS:
        raise ValueError(f"Unidad de venta inválida: {sale_unit}")

    quantity = as_decimal(value)
    if quantity < 0:
        raise ValueError("La cantidad no puede ser negativa")

    if sale_unit == "unit":
        if quantity != quantity.to_integral_value():
            raise ValueError("Este producto se vende por unidad: la cantidad debe ser entera")
        return quantity

    if quantity != quantity.quantize(Decimal(1).scaleb(-KG_DECIMALS)):
        raise ValueError(f"La cantidad admite como máximo {KG_DECIMALS} decimales")
    return quantity

def format_quantity(value, sale_unit="unit"):
    """Formatea una cantidad para mostrarla, sin modificar su valor almacenado."""
    if sale_unit == "kg":
        quantity = as_decimal(value if value is not None else 0)
        quantity = quantity.quantize(Decimal(1).scaleb(-KG_DECIMALS))
        number = format(quantity.normalize(), "f").replace(".", ",")
        return f"{number} kg"

    quantity = int(as_decimal(value if value is not None else 0))
    unit = "unidad" if quantity == 1 else "unidades"
    return f"{quantity} {unit}"