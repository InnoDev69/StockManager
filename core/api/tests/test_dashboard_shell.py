"""Tests del dashboard (Resumen) y de la app shell: sidebar, menú de usuario y restock."""
import re


def crear(db, codigo, nombre, stock=10, minimo=5, track_stock=1):
    db.add_item(codigo, "", nombre, stock, minimo, None, 10.0, track_stock=track_stock)
    return db.get_single_row("SELECT id FROM items WHERE barrs_code = ?", (codigo,))[0]


def dashboard_html(client):
    r = client.get("/")
    assert r.status_code == 200
    return r.get_data(as_text=True)


def sidebar_html(html):
    match = re.search(r'<aside class="sb".*?</aside>', html, re.S)
    assert match, "no se encontró el sidebar"
    return match.group(0)


def test_dashboard_renderiza_kpis_inventario_y_hooks(client):
    html = dashboard_html(client)

    for hook in (
        'id="productsList"', 'id="search"', 'id="view-mode"', 'id="prod-pagination"',
        'id="prod-page-size"', 'id="prod-page-buttons"', 'id="errorMessage"',
        'id="emptyMessage"', 'id="loadingMessage"', 'id="prod-info-top"',
        'id="products-count-display"', 'id="risk"', 'Reposición prioritaria',
        'data-kpi-filter="expiring_soon"', 'data-kpi-filter="low_stock"',
        'data-kpi-filter="out_of_stock"', 'Resumen',
    ):
        assert hook in html, hook

    assert html.count('id="count"') == 0
    assert 'style="' not in html
    assert 'id="mark-all-read-btn"' not in html
    assert 'id="notif-mark-all-read-btn"' in html


def test_dashboard_reposicion_lista_productos_que_necesitan_reponer(client, db):
    crear(db, "RP-OUT", "Producto agotado", stock=0, minimo=3)
    crear(db, "RP-LOW", "Producto stock bajo", stock=1, minimo=4)
    crear(db, "RP-OK", "Producto suficiente", stock=50, minimo=3)

    html = dashboard_html(client)

    assert "Producto agotado" in html
    assert "Producto stock bajo" in html
    assert "Producto suficiente" not in html
    assert html.index("Producto agotado") < html.index("Producto stock bajo")


def test_root_ve_menu_completo_y_nombre_real(client):
    with client.session_transaction() as sess:
        sess["username"] = "jefe_test"

    html = dashboard_html(client)
    sidebar = sidebar_html(html)

    assert "jefe_test" in sidebar
    assert "Root" in sidebar
    assert 'href="/settings"' in sidebar
    assert "Centro de Ayuda" in sidebar
    assert "Administración" in sidebar


def test_vendedor_solo_ve_dashboard_ayuda_y_menu_de_usuario(vendor_client):
    with vendor_client.session_transaction() as sess:
        sess["username"] = "vende_test"

    html = dashboard_html(vendor_client)
    sidebar = sidebar_html(html)

    assert 'href="/"' in sidebar and "Dashboard" in sidebar
    assert "Centro de Ayuda" in sidebar
    assert "Novedades" in sidebar and "Cerrar sesión" in sidebar
    for oculto in ('href="/sales"', 'href="/product_management"', 'href="/users"',
                   'href="/metrics"', 'href="/settings"', 'href="/import"',
                   'href="/customers"', 'href="/products/barcodes"'):
        assert oculto not in sidebar, oculto
    assert "Configuración" not in sidebar
    assert "Historial" not in sidebar
    assert "vende_test" in sidebar
    assert "Vendedor" in sidebar
    assert "Nueva venta" in html
    assert 'href="/products/new"' not in html


def test_ventas_hoy_sin_permiso_no_es_enlace(vendor_client):
    html = dashboard_html(vendor_client)
    assert 'href="/sales"' not in html
    assert 'class="dash-kpi is-disabled"' in html


def test_needs_restock_api_incluye_agotados_y_bajo_minimo(client, db):
    out = crear(db, "NR-OUT", "Agotado NR", stock=0, minimo=2)
    low = crear(db, "NR-LOW", "Bajo NR", stock=2, minimo=5)
    ok = crear(db, "NR-OK", "Ok NR", stock=20, minimo=5)
    untracked = crear(db, "NR-UNTR", "Sin control NR", stock=0, minimo=5, track_stock=0)

    r = client.get("/api/products", query_string={"view_mode": "needs_restock", "limit": 50})

    assert r.status_code == 200
    ids = {p["id"] for p in r.get_json()["data"]}
    assert {out, low} <= ids
    assert ok not in ids and untracked not in ids


def test_forecast_inventory_state_de_tres_valores(db):
    from core.services.factory import build_inventory_service

    db.add_item("FS-OUT", "", "Forecast agotado", 0, 5, None, 10.0, track_stock=1)
    db.add_item("FS-LOW", "", "Forecast bajo", 3, 5, None, 10.0, track_stock=1)
    db.add_item("FS-OK", "", "Forecast ok", 30, 5, None, 10.0, track_stock=1)

    forecast = build_inventory_service().get_inventory_forecast("2026-10-01", "2026-10-07", limit=None)
    estados = {item["name"]: item["inventoryState"] for item in forecast}

    assert estados["Forecast agotado"] == "out_of_stock"
    assert estados["Forecast bajo"] == "low_stock"
    assert estados["Forecast ok"] == "in_stock"
