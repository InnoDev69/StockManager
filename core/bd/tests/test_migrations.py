import sqlite3

import pytest

from core.bd import bdConector as bd_module
from core.bd.bdConector import BDConector
from core.bd.bdErrors import DatabaseError
from core.bd.migrations import runner

ROOT_ID = 1
DATE = "2026-10-16"


def _versiones(db):
    return [r[0] for r in db.execute_query("SELECT version FROM schema_version ORDER BY version")]


def _backups(tmp_path):
    folder = tmp_path / "migration_backups"
    return sorted(folder.glob("*.db")) if folder.exists() else []


def _abrir(path):
    conn = BDConector(db_path=str(path))
    conn.init_db()
    conn.close_conn()
    return conn


def _simular_base_antigua(db):
    """Deja la base con el esquema anterior: sells.item_id NOT NULL, tablas y columnas de peso."""
    conn = sqlite3.connect(db.db_path, isolation_level=None)
    conn.execute("PRAGMA foreign_keys = OFF")
    conn.execute("DELETE FROM schema_version WHERE version >= 3")
    conn.execute("""
        CREATE TABLE sells_nn (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            item_id INTEGER NOT NULL,
            date TEXT NOT NULL,
            vendor_id INTEGER NOT NULL REFERENCES users(id),
            payment_method TEXT NOT NULL DEFAULT 'Efectivo',
            customer_id INTEGER DEFAULT NULL,
            amount_paid REAL DEFAULT NULL,
            vendedor TEXT NOT NULL DEFAULT 'unknown',
            FOREIGN KEY (item_id) REFERENCES items (id)
        )
    """)
    conn.execute("INSERT INTO sells_nn SELECT id, item_id, date, vendor_id, payment_method, customer_id, amount_paid, vendedor FROM sells")
    conn.execute("DROP TABLE sells")
    conn.execute("ALTER TABLE sells_nn RENAME TO sells")
    conn.execute("ALTER TABLE items ADD COLUMN sale_type TEXT NOT NULL DEFAULT 'unit'")
    conn.execute("ALTER TABLE items ADD COLUMN price_per_gram REAL NOT NULL DEFAULT 0")
    conn.execute("ALTER TABLE details ADD COLUMN sale_type TEXT NOT NULL DEFAULT 'unit'")
    conn.execute("""
        CREATE TABLE weight_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, weight REAL NOT NULL,
            price REAL NOT NULL, price_per_gram REAL NOT NULL, description TEXT,
            status INTEGER NOT NULL DEFAULT 1, created_at TEXT, updated_at TEXT)
    """)
    conn.execute("""
        CREATE TABLE weight_details (
            id INTEGER PRIMARY KEY AUTOINCREMENT, sell_id INTEGER NOT NULL,
            weight_item_id INTEGER NOT NULL, weight REAL NOT NULL, price REAL NOT NULL,
            vendor_id INTEGER NOT NULL REFERENCES users(id),
            payment_method TEXT NOT NULL DEFAULT 'Efectivo',
            FOREIGN KEY (sell_id) REFERENCES sells (id),
            FOREIGN KEY (weight_item_id) REFERENCES weight_items (id))
    """)
    conn.close()


def test_base_nueva_queda_en_la_ultima_version_sin_respaldo(tmp_path):
    db = _abrir(tmp_path / "nueva.db")

    assert _versiones(db) == [1, 2, 3, 4, 5]
    assert _backups(tmp_path) == []
    assert db.get_single_row("SELECT name FROM sqlite_master WHERE name LIKE 'weight%'") is None
    assert [r[1] for r in db.execute_query("PRAGMA table_info(sells)") if r[1] == "item_id" and r[3] == 0] == ["item_id"]
    db.close_conn()


def test_base_vieja_se_migra_con_respaldo_y_conserva_datos(tmp_path):
    path = tmp_path / "vieja.db"
    db = _abrir(path)
    db.add_item("111", "", "Yerba", 10, 2, None, 80.0)
    item = db.get_single_row("SELECT id FROM items WHERE barrs_code='111'")[0]
    sale_id = db.create_mixed_sale(DATE, ROOT_ID, unit_lines=[{"item_id": item, "quantity": 2}], payment_method="Efectivo")
    _simular_base_antigua(db)
    total_antes = db.get_sale_total(sale_id)
    db.close_conn()

    db = BDConector(db_path=str(path))
    db.init_db()

    assert _versiones(db) == [1, 2, 3, 4, 5]
    assert len(_backups(tmp_path)) == 1
    assert db.get_single_row("SELECT name FROM sqlite_master WHERE name LIKE 'weight%'") is None
    assert "sale_type" not in [r[1] for r in db.execute_query("PRAGMA table_info(items)")]
    assert db.get_sale_total(sale_id) == total_antes
    assert db.get_single_row("SELECT vendedor FROM sells WHERE id=?", (sale_id,))[0] == "unknown"
    assert db.get_single_row("SELECT quantity FROM items WHERE id=?", (item,))[0] == 8
    db.close_conn()


def test_volver_a_iniciar_no_migra_ni_respalda_de_nuevo(tmp_path):
    path = tmp_path / "estable.db"
    _abrir(path)
    _abrir(path)
    db = BDConector(db_path=str(path))
    db.init_db()

    assert _versiones(db) == [1, 2, 3, 4, 5]
    assert _backups(tmp_path) == []
    db.close_conn()


def test_una_migracion_que_falla_no_deja_esquema_a_medias(tmp_path, monkeypatch):
    path = tmp_path / "falla.db"
    db = _abrir(path)
    _simular_base_antigua(db)
    db.close_conn()

    def romper(cursor):
        cursor.execute("CREATE TABLE tabla_que_no_debe_quedar (x INTEGER)")
        raise RuntimeError("fallo simulado")

    monkeypatch.setattr(runner, "MIGRATIONS", runner.MIGRATIONS + [(6, romper)])

    db = BDConector(db_path=str(path))
    with pytest.raises(DatabaseError):
        db.init_db()
    db.close_conn()

    monkeypatch.setattr(runner, "MIGRATIONS", runner.MIGRATIONS[:-1])
    db = BDConector(db_path=str(path))
    assert _versiones(db) == [1, 2, 3, 4, 5]
    assert db.get_single_row("SELECT name FROM sqlite_master WHERE name='tabla_que_no_debe_quedar'") is None
    db.close_conn()
