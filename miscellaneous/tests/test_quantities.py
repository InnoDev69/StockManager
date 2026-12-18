from decimal import Decimal

import pytest

from miscellaneous.quantities import (
    add,
    format_quantity,
    parse_quantity,
    subtract,
    to_db,
)


@pytest.mark.parametrize("valor, esperado", [("0.500", "0.5"), ("0,5", "0.5"), (2, "2"), ("1.250", "1.250")])
def test_kg_acepta_decimales_con_punto_o_coma(valor, esperado):
    assert parse_quantity(valor, "kg") == Decimal(esperado)


@pytest.mark.parametrize("valor", ["0", "-1", "0.0001", "abc", None, True, "nan", "inf"])
def test_kg_rechaza_valores_invalidos(valor):
    with pytest.raises(ValueError):
        parse_quantity(valor, "kg")


def test_unit_solo_acepta_enteros_positivos():
    assert parse_quantity("3", "unit") == Decimal("3")
    with pytest.raises(ValueError):
        parse_quantity("0.5", "unit")
    with pytest.raises(ValueError):
        parse_quantity(0, "unit")


def test_unidad_desconocida_se_rechaza():
    with pytest.raises(ValueError):
        parse_quantity(1, "g")


def test_stock_kg_queda_exacto_con_decimales():
    assert subtract(5, Decimal("0.5"), "kg") == 4.5
    assert add(4.5, Decimal("0.5"), "kg") == 5.0
    assert subtract(0.3, Decimal("0.1"), "kg") == 0.2


def test_to_db_devuelve_entero_para_unidades():
    assert to_db(Decimal("4"), "unit") == 4
    assert isinstance(to_db(Decimal("4"), "unit"), int)


@pytest.mark.parametrize(
    "valor, unidad, esperado",
    [
        (3, "kg", "3 kg"),
        (3.5, "kg", "3,5 kg"),
        (0.125, "kg", "0,125 kg"),
        (1, "unit", "1 unidad"),
        (4, "unit", "4 unidades"),
    ],
)
def test_format_quantity_presenta_solo_decimales_necesarios(valor, unidad, esperado):
    assert format_quantity(valor, unidad) == esperado
