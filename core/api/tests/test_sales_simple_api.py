"""Tests de POST /api/sales (venta simple por código de barras)."""

URL = "/api/sales"


def vender(client, **body):
    return client.post(URL, json=body)


def stock(db, barcode):
    return db.get_single_row("SELECT quantity FROM items WHERE barrs_code = ?", (barcode,))[0]


def producto_kg(db, barcode="KG5", cantidad=5):
    db.add_item(barcode, "", "Queso", cantidad, 1, None, 1000.0, sale_unit="kg")


def test_venta_valida_descuenta_stock_y_devuelve_la_venta(client, db, item):
    r = vender(client, barcode="111", quantity=2)

    assert r.status_code == 201
    body = r.get_json()
    assert body["total"] == 160.0
    assert body["items"][0]["quantity"] == 2
    assert stock(db, "111") == 8
    assert db.get_sale_total(body["sale_id"]) == 160.0


def test_codigo_inexistente_devuelve_404(client, db, item):
    r = vender(client, barcode="NO-EXISTE", quantity=1)

    assert r.status_code == 404
    assert stock(db, "111") == 10


def test_stock_insuficiente_devuelve_400_y_no_registra(client, db, item):
    r = vender(client, barcode="111", quantity=99)

    assert r.status_code == 400
    assert "Stock insuficiente" in r.get_json()["error"]
    assert stock(db, "111") == 10
    assert db.get_count("SELECT COUNT(*) FROM sells") == 0


def test_falta_quantity_devuelve_400(client, db, item):
    r = client.post(URL, json={"barcode": "111"})
    assert r.status_code == 400


def test_falta_barcode_devuelve_400(client, db, item):
    r = client.post(URL, json={"quantity": 1})
    assert r.status_code == 400


def test_body_que_no_es_json_devuelve_400(client, db, item):
    r = client.post(URL, data="no json", content_type="text/plain")
    assert r.status_code == 400


def test_fiado_con_cliente_deja_deuda_por_el_total(client, db, item):
    cliente = db.create_customer("Ana")

    r = vender(client, barcode="111", quantity=2, payment_method="Fiado", customer_id=cliente)

    assert r.status_code == 201
    assert r.get_json()["pending"] == 160.0
    assert db.get_customer_balance(cliente) == 160.0


def test_fiado_sin_cliente_devuelve_400(client, db, item):
    r = vender(client, barcode="111", quantity=1, payment_method="Fiado")

    assert r.status_code == 400
    assert stock(db, "111") == 10


def test_mixto_deja_deuda_por_la_diferencia(client, db, item):
    cliente = db.create_customer("Luis")

    r = vender(client, barcode="111", quantity=2, payment_method="Mixto",
               customer_id=cliente, amount_paid=100)

    assert r.status_code == 201
    assert r.get_json()["pending"] == 60.0
    assert db.get_customer_balance(cliente) == 60.0


def test_mixto_sin_amount_paid_devuelve_400_y_no_registra(client, db, item):
    cliente = db.create_customer("Luis")

    r = vender(client, barcode="111", quantity=1, payment_method="Mixto", customer_id=cliente)

    assert r.status_code == 400
    assert stock(db, "111") == 10
    assert db.get_count("SELECT COUNT(*) FROM sells") == 0


def test_limite_de_credito_superado_devuelve_400_con_codigo(client, db, item):
    cliente = db.create_customer("Ana", credit_limit=100.0)

    r = vender(client, barcode="111", quantity=2, payment_method="Fiado", customer_id=cliente)

    assert r.status_code == 400
    assert r.get_json()["code"] == "credit_limit_exceeded"
    assert stock(db, "111") == 10
    assert db.get_count("SELECT COUNT(*) FROM sells") == 0


def test_force_credit_lo_puede_usar_root(client, db, item):
    cliente = db.create_customer("Ana", credit_limit=100.0)

    r = vender(client, barcode="111", quantity=2, payment_method="Fiado",
               customer_id=cliente, force_credit=True)

    assert r.status_code == 201


def test_force_credit_a_un_vendedor_devuelve_403(vendor_client, db, item):
    cliente = db.create_customer("Ana", credit_limit=100.0)

    r = vender(vendor_client, barcode="111", quantity=2, payment_method="Fiado",
               customer_id=cliente, force_credit=True)

    assert r.status_code == 403
    assert stock(db, "111") == 10


def test_producto_kg_acepta_decimales_con_coma(client, db):
    producto_kg(db)

    r = vender(client, barcode="KG5", quantity="0,5")

    assert r.status_code == 201
    assert stock(db, "KG5") == 4.5
    assert r.get_json()["total"] == 500.0


def test_producto_unidad_rechaza_decimales(client, db, item):
    r = vender(client, barcode="111", quantity=1.5)

    assert r.status_code == 400
    assert stock(db, "111") == 10


def test_la_auditoria_guarda_el_id_de_la_venta_simple(client, db, item):
    r = vender(client, barcode="111", quantity=1)
    sale_id = r.get_json()["sale_id"]

    fila = db.get_single_row(
        "SELECT entity_id, status FROM audit_log "
        "WHERE entity_type = 'sale' AND action = 'create' ORDER BY id DESC LIMIT 1"
    )
    assert fila == (sale_id, "success")
