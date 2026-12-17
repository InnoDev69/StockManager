PRODUCTS = "/api/products"
BULK = "/api/sales/bulk"


def crear_kg(client, db, codigo="KG9", cantidad=5):
    r = client.post(PRODUCTS, json={"barcode": codigo, "name": "Queso", "quantity": cantidad,
                                    "min_quantity": 1, "price": 1000, "sale_unit": "kg"})
    assert r.status_code == 201, r.get_json()
    return db.get_single_row("SELECT id FROM items WHERE barrs_code=?", (codigo,))[0]


def test_alta_de_producto_kg_guarda_unidad_y_decimales(client, db):
    item = crear_kg(client, db, cantidad=2.5)

    detalle = client.get(f"{PRODUCTS}/{item}").get_json()
    assert detalle["sale_unit"] == "kg"
    assert detalle["stock"] == 2.5


def test_alta_con_unidad_invalida_se_rechaza(client):
    r = client.post(PRODUCTS, json={"barcode": "X1", "name": "X", "quantity": 1,
                                    "min_quantity": 1, "price": 1, "sale_unit": "g"})
    assert r.status_code == 400


def test_alta_kg_con_mas_de_tres_decimales_se_rechaza(client):
    r = client.post(PRODUCTS, json={"barcode": "X2", "name": "X", "quantity": 1.2345,
                                    "min_quantity": 1, "price": 1, "sale_unit": "kg"})
    assert r.status_code == 400


def test_venta_por_lote_kg_con_coma_y_con_punto(client, db):
    item = crear_kg(client, db, cantidad=5)

    r1 = client.post(BULK, json={"items": [{"item_id": item, "quantity": 0.5}], "payment_method": "Efectivo"})
    r2 = client.post(BULK, json={"items": [{"item_id": item, "quantity": "0,250"}], "payment_method": "Efectivo"})

    assert r1.status_code == 201 and r2.status_code == 201
    assert db.get_item_stock(item) == 4.25
    assert r2.get_json()["total"] == 250.0


def test_venta_por_lote_unidad_con_decimal_se_rechaza(client, db):
    db.add_item("111", "", "Yerba", 10, 2, None, 80.0)
    yerba = db.get_single_row("SELECT id FROM items WHERE barrs_code='111'")[0]

    r = client.post(BULK, json={"items": [{"item_id": yerba, "quantity": 1.5}], "payment_method": "Efectivo"})

    assert r.status_code == 400
    assert db.get_item_stock(yerba) == 10


def test_editar_producto_a_kg_acepta_decimales(client, db):
    db.add_item("111", "", "Yerba", 10, 2, None, 80.0)
    yerba = db.get_single_row("SELECT id FROM items WHERE barrs_code='111'")[0]

    r = client.put(f"{PRODUCTS}/{yerba}", json={"sale_unit": "kg", "quantity": 3.5})

    assert r.status_code == 200
    detalle = client.get(f"{PRODUCTS}/{yerba}").get_json()
    assert detalle["sale_unit"] == "kg" and detalle["stock"] == 3.5


def test_pasar_a_unidad_con_stock_decimal_se_rechaza(client, db):
    item = crear_kg(client, db, codigo="KG8", cantidad=2.5)

    r = client.put(f"{PRODUCTS}/{item}", json={"sale_unit": "unit"})

    assert r.status_code == 400


def test_fiado_y_mixto_con_producto_kg(client, db):
    item = crear_kg(client, db, cantidad=5)
    cliente = db.create_customer("Ana", None, 10000)

    r1 = client.post(BULK, json={"items": [{"item_id": item, "quantity": "0,5"}],
                                 "payment_method": "Fiado", "customer_id": cliente})
    r2 = client.post(BULK, json={"items": [{"item_id": item, "quantity": 1.25}],
                                 "payment_method": "Mixto", "customer_id": cliente, "amount_paid": 500})

    assert r1.status_code == 201 and r2.status_code == 201
    assert db.get_customer_balance(cliente) == 1250.0
    assert db.get_single_row("SELECT quantity FROM items WHERE id=?", (item,))[0] == 3.25


def test_fiado_kg_sobre_limite_no_descuenta_stock(client, db):
    item = crear_kg(client, db, cantidad=5)
    cliente = db.create_customer("Ana", None, 100)

    r = client.post(BULK, json={"items": [{"item_id": item, "quantity": "0,5"}],
                                "payment_method": "Fiado", "customer_id": cliente})

    assert r.status_code == 400
    assert r.get_json()["code"] == "credit_limit_exceeded"
    assert db.get_single_row("SELECT quantity FROM items WHERE id=?", (item,))[0] == 5
    assert db.get_count("SELECT COUNT(*) FROM sells") == 0
