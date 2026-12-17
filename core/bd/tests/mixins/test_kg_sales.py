import pytest

from core.bd.bdErrors import InsufficientStockError

ROOT_ID = 1
DATE = "2026-10-16"


@pytest.fixture
def queso(db):
    """Producto por kilo, $1000/kg, stock 5 kg."""
    db.add_item("KG1", "", "Queso", 5, 1, None, 1000.0, sale_unit="kg")
    return db.get_single_row("SELECT id FROM items WHERE barrs_code='KG1'")[0]


@pytest.fixture
def yerba(db):
    db.add_item("111", "", "Yerba", 10, 2, None, 80.0)
    return db.get_single_row("SELECT id FROM items WHERE barrs_code='111'")[0]


def stock(db, item):
    return db.get_single_row("SELECT quantity FROM items WHERE id=?", (item,))[0]


def vender(db, item, cantidad):
    return db.create_sale_detailed(DATE, ROOT_ID, unit_lines=[{"item_id": item, "quantity": cantidad}],
                                   payment_method="Efectivo")


def test_venta_kg_descuenta_decimales_y_cobra_por_kilo(db, queso):
    r = vender(db, queso, "0,500")

    assert r["total"] == 500.0
    assert r["items"][0]["quantity"] == 0.5
    assert stock(db, queso) == 4.5
    assert db.get_single_row("SELECT quantity FROM details WHERE sell_id=?", (r["sale_id"],))[0] == 0.5


def test_kg_sin_stock_suficiente_se_rechaza_y_no_descuenta(db, queso):
    with pytest.raises(InsufficientStockError):
        vender(db, queso, "5.500")
    assert stock(db, queso) == 5


def test_kg_rechaza_mas_de_tres_decimales(db, queso):
    with pytest.raises(ValueError):
        vender(db, queso, "0.1234")


def test_unidad_rechaza_decimales(db, yerba):
    with pytest.raises(ValueError):
        vender(db, yerba, "1.5")
    assert stock(db, yerba) == 10


def test_editar_venta_kg_devuelve_y_descuenta_exacto(db, queso):
    sale = vender(db, queso, "1.250")["sale_id"]
    assert stock(db, queso) == 3.75

    db.update_sale(sale, [{"item_id": queso, "quantity": "0.4"}], ROOT_ID, "Efectivo")

    assert stock(db, queso) == 4.6
    assert db.get_sale_total(sale) == 400.0


def test_alerta_kg_se_crea_una_vez_y_se_reactiva_al_volver_a_bajar(db, queso):
    db.execute_query("UPDATE items SET min_quantity=2 WHERE id=?", (queso,), fetch=False)

    def alertas():
        return db.get_count("SELECT COUNT(*) FROM notifications WHERE title='Stock bajo' AND message LIKE ?",
                            (f"%Queso%",))

    vender(db, queso, 4)
    db.check_and_notify_low_stock(ROOT_ID)
    db.check_and_notify_low_stock(ROOT_ID)
    assert alertas() == 1
    assert db.get_count("SELECT COUNT(*) FROM notifications WHERE message LIKE '%(1,000 kg)%'") == 1

    db.execute_query("UPDATE items SET quantity=5 WHERE id=?", (queso,), fetch=False)
    db.check_and_notify_low_stock(ROOT_ID)
    vender(db, queso, 4)
    db.check_and_notify_low_stock(ROOT_ID)
    assert alertas() == 2


def test_csv_exporta_cantidad_decimal_y_unidad(db, queso, tmp_path):
    ruta = tmp_path / "productos.csv"
    db.export_csv(str(ruta))

    texto = ruta.read_text(encoding="utf-8")
    cabecera, fila = texto.splitlines()[0], [l for l in texto.splitlines() if "Queso" in l][0]
    assert "sale_unit" in cabecera.split(",")
    campos = dict(zip(cabecera.split(","), fila.split(",")))
    assert float(campos["quantity"]) == 5 and campos["sale_unit"] == "kg"


def test_lote_con_kg_y_unidad_sin_stock_revierte_todo(db, queso, yerba):
    with pytest.raises(InsufficientStockError):
        db.create_sale_detailed(
            DATE, ROOT_ID,
            unit_lines=[{"item_id": queso, "quantity": "1,5"}, {"item_id": yerba, "quantity": 99}],
            payment_method="Efectivo",
        )

    assert stock(db, queso) == 5
    assert stock(db, yerba) == 10
    assert db.get_count("SELECT COUNT(*) FROM sells") == 0
    assert db.get_count("SELECT COUNT(*) FROM details") == 0
