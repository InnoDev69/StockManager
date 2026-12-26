"""Tests de filtros de inventario, /api/stats y forecast de /api/metrics."""
from datetime import datetime, timedelta

PRODUCTS = "/api/products"
STATS = "/api/stats"
METRICS = "/api/metrics"


def fecha_rel(db, dias):
    """Fecha YYYY-MM-DD relativa al DATE('now') de SQLite."""
    hoy = db.get_single_row("SELECT DATE('now')")[0]
    return (datetime.strptime(hoy, "%Y-%m-%d") + timedelta(days=dias)).strftime("%Y-%m-%d")


def crear(db, codigo, nombre, stock=10, minimo=1, vence=None, track_stock=1):
    db.add_item(codigo, "", nombre, stock, minimo, vence, 10.0, track_stock=track_stock)
    return db.get_single_row("SELECT id FROM items WHERE barrs_code = ?", (codigo,))[0]


def ids(client, **params):
    r = client.get(PRODUCTS, query_string=params)
    assert r.status_code == 200, r.get_json()
    return {p["id"] for p in r.get_json()["data"]}


# ---------------------------------------------------------------- filtros

def test_get_products_filtros_de_inventario_separados(client, db):
    low = crear(db, "LOW", "Stock bajo", stock=2, minimo=5)
    out = crear(db, "OUT", "Agotado", stock=0, minimo=5)
    untracked = crear(db, "UNTR", "Sin control", stock=0, minimo=5, track_stock=0)
    expired = crear(db, "EXP", "Vencido", vence=fecha_rel(db, -1))
    today = crear(db, "TODAY", "Vence hoy", vence=fecha_rel(db, 0))
    soon = crear(db, "SOON", "Vence pronto", vence=fecha_rel(db, 3))
    boundary = crear(db, "BOUND", "Borde 7 días", vence=fecha_rel(db, 7))
    later = crear(db, "LATER", "Vence después", vence=fecha_rel(db, 8))
    off = crear(db, "OFF", "Deshabilitado", stock=2, minimo=5, vence=fecha_rel(db, 2))
    off_out = crear(db, "OFFOUT", "Deshabilitado agotado", stock=0, minimo=5)
    db.disable_item(off)
    db.disable_item(off_out)

    assert ids(client, view_mode="low_stock") == {low}
    assert ids(client, view_mode="out_of_stock") == {out}
    assert ids(client, view_mode="expired") == {expired}
    assert ids(client, view_mode="expiring_soon") == {today, soon, boundary}
    assert ids(client, view_mode="discontinued") == {off, off_out}

    # Los filtros activos nunca devuelven deshabilitados.
    activos = ids(client)
    assert off not in activos and off_out not in activos
    assert {low, out, untracked, expired, today, soon, boundary, later} == activos


def test_get_products_discontinued_requiere_products_manage(vendor_client, monkeypatch):
    monkeypatch.setattr(
        "core.services.permissions_service.has_permission", lambda *a, **k: False
    )

    r = vendor_client.get(PRODUCTS, query_string={"view_mode": "discontinued"})

    assert r.status_code == 403
    assert r.get_json()["error"] == "Permiso denegado"


# ---------------------------------------------------------------- /api/stats

def test_api_stats_alinea_contadores_y_lista(client, db):
    bajos = [crear(db, f"LOW{i:02d}", f"Bajo {i:02d}", stock=1, minimo=2) for i in range(12)]
    agotado = crear(db, "OUT", "Agotado", stock=0, minimo=2)
    sin_control = crear(db, "UNTR", "Sin control", stock=0, minimo=2, track_stock=0)
    deshabilitado = crear(db, "OFF", "Deshabilitado", stock=1, minimo=2)
    db.disable_item(deshabilitado)

    vencido = crear(db, "EXP", "Vencido", vence=fecha_rel(db, -1))
    hoy = crear(db, "HOY", "Vence hoy", vence=fecha_rel(db, 0))
    borde = crear(db, "BORDE", "Vence en 7 días", vence=fecha_rel(db, 7))
    despues = crear(db, "DESP", "Vence en 8 días", vence=fecha_rel(db, 8))
    off_vence = crear(db, "OFFV", "Deshabilitado vence", vence=fecha_rel(db, 2))
    db.disable_item(off_vence)

    r = client.get(STATS)

    assert r.status_code == 200
    data = r.get_json()
    assert data["low_stock"] == 12
    assert len(data["low_stock_list"]) == 10
    listados = {p["id"] for p in data["low_stock_list"]}
    assert listados <= set(bajos)
    assert agotado not in listados
    assert sin_control not in listados
    assert deshabilitado not in listados

    assert data["expire_soon"] == 2
    assert vencido not in listados and hoy not in listados
    assert borde not in listados and despues not in listados
    # Activos: 12 bajos + agotado + sin control + 4 con vencimiento activo.
    assert data["products"] == 18


# ---------------------------------------------------------------- forecast

def test_metrics_forecast_ordena_cero_primero_e_incluye_sin_ventas(client, db):
    cero = crear(db, "CERO", "Se agota hoy", stock=5, minimo=1)
    largo = crear(db, "LARGO", "Se agota lejos", stock=10, minimo=1)
    sin_ventas = crear(db, "SINV", "Sin ventas", stock=10, minimo=1)

    db.create_mixed_sale(
        "2026-10-03", 1,
        unit_lines=[{"item_id": cero, "quantity": 5}],
        payment_method="Efectivo",
    )
    db.create_mixed_sale(
        "2026-10-03", 1,
        unit_lines=[{"item_id": largo, "quantity": 1}],
        payment_method="Efectivo",
    )

    r = client.get(METRICS, query_string={"from": "2026-10-01", "to": "2026-10-07"})

    assert r.status_code == 200
    forecast = r.get_json()["inventoryForecast"]
    por_id = {item["id"]: item for item in forecast}
    assert {cero, largo, sin_ventas} <= set(por_id)
    assert [item["id"] for item in forecast] == [cero, largo, sin_ventas]
    assert por_id[cero]["daysRemaining"] == 0
    assert por_id[largo]["daysRemaining"] == 63
    assert por_id[sin_ventas]["daysRemaining"] is None
    assert por_id[sin_ventas]["unitsSold"] == 0
    assert por_id[sin_ventas]["dailyAverage"] == 0


# ---------------------------------------------------------------- inventory_state

def test_get_products_inventory_state_calculado_en_servidor(client, db):
    expired = crear(db, "STEXP", "Vencido y bajo", stock=1, minimo=5, vence=fecha_rel(db, -1))
    out = crear(db, "STOUT", "Agotado", stock=0, minimo=5)
    low = crear(db, "STLOW", "Stock bajo", stock=2, minimo=5)
    ok = crear(db, "STOK", "En stock", stock=9, minimo=5)
    untracked_zero = crear(db, "STU0", "Sin control cero", stock=0, minimo=5, track_stock=0)
    untracked_low = crear(db, "STU1", "Sin control bajo", stock=1, minimo=5, track_stock=0)

    r = client.get(PRODUCTS, query_string={"limit": 50})
    assert r.status_code == 200
    por_id = {p["id"]: p for p in r.get_json()["data"]}

    esperados = {
        expired: ("expired", "Vencido"),
        out: ("out_of_stock", "Agotado"),
        low: ("low_stock", "Stock bajo"),
        ok: ("in_stock", "En stock"),
        untracked_zero: ("in_stock", "En stock"),
        untracked_low: ("in_stock", "En stock"),
    }
    for item_id, (code, label) in esperados.items():
        assert por_id[item_id]["inventory_state"] == code
        assert por_id[item_id]["inventory_state_label"] == label

    # También en /products_all y en el detalle de un producto.
    r_all = client.get("/api/products_all", query_string={"limit": 50})
    assert r_all.status_code == 200
    por_id_all = {p["id"]: p for p in r_all.get_json()["data"]}
    assert por_id_all[out]["inventory_state"] == "out_of_stock"

    detalle = client.get(f"{PRODUCTS}/{low}").get_json()
    assert detalle["inventory_state"] == "low_stock"
    assert detalle["inventory_state_label"] == "Stock bajo"


def test_inventory_forecast_prioridad_y_sale_unit(db):
    from core.services.factory import build_inventory_service

    db.add_item("F_OUT", "", "Agotado", 0, 5, None, 10.0, track_stock=1)
    db.add_item("F_KG", "", "Queso", 1.5, 2, None, 1000.0, track_stock=1, sale_unit="kg")
    db.add_item("F_LOW", "", "Bajo", 2, 5, None, 10.0, track_stock=1)
    db.add_item("F_OK", "", "Suficiente", 20, 5, None, 10.0, track_stock=1)
    db.add_item("F_UNTR", "", "Sin control", 0, 5, None, 10.0, track_stock=0)

    forecast = build_inventory_service().get_inventory_forecast(
        "2026-10-01", "2026-10-07",
        order="priority",
        only_needs_restock=True,
        limit=20,
    )

    assert [item["name"] for item in forecast] == ["Agotado", "Queso", "Bajo"]
    assert all(item["daysRemaining"] is None for item in forecast)
    queso = next(item for item in forecast if item["name"] == "Queso")
    assert queso["saleUnit"] == "kg"
    assert queso["sale_unit"] == "kg"
    assert next(item for item in forecast if item["name"] == "Bajo")["saleUnit"] == "unit"
