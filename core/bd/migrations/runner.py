"""Ejecución transaccional de migraciones pendientes, con respaldo previo."""

from __future__ import annotations

import os
import sqlite3
from datetime import datetime
from pathlib import Path

from core.bd.bdErrors import DatabaseError
from miscellaneous import logger

from .registry import MIGRATIONS

SCHEMA_VERSION_TABLE = """
    CREATE TABLE IF NOT EXISTS schema_version (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
"""


def current_version(conn: sqlite3.Connection) -> int:
    conn.execute(SCHEMA_VERSION_TABLE)
    return conn.execute("SELECT COALESCE(MAX(version), 0) FROM schema_version").fetchone()[0]


def run_migrations(db_path: str, backup_dir: str | Path, fresh_database: bool) -> list[int]:
    """
    Aplica las migraciones con versión mayor a la registrada en 'schema_version'.

    - Si hay pendientes y la base ya tenía datos (fresh_database=False), antes
      de tocar nada se guarda una copia completa en backup_dir.
    - Cada migración corre en su propia transacción junto con su registro en
      'schema_version'. Si falla, se hace rollback y se lanza DatabaseError:
      la base queda en la versión anterior y el respaldo sigue disponible.

    Returns:
        list[int]: versiones aplicadas en esta corrida (vacía si ya estaba al día).
    """
    conn = sqlite3.connect(db_path, isolation_level=None, check_same_thread=False)
    try:
        conn.execute("PRAGMA foreign_keys = OFF")
        current = current_version(conn)
        pending = [(v, fn) for v, fn in MIGRATIONS if v > current]
        if not pending:
            return []

        if not fresh_database:
            _backup(conn, db_path, backup_dir, pending[-1][0])

        applied = []
        for version, migration in pending:
            _apply(conn, version, migration)
            applied.append(version)

        if conn.execute("PRAGMA foreign_key_check").fetchall():
            raise DatabaseError("Migraciones dejaron claves foráneas inconsistentes")
        logger.info(f"[Migration] Versiones aplicadas: {applied}", source="DB")
        return applied
    finally:
        conn.close()


def _backup(conn: sqlite3.Connection, db_path: str, backup_dir: str | Path, target: int) -> Path:
    folder = Path(backup_dir)
    folder.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    dest = folder / f"{Path(db_path).stem}-antes-v{target:03d}-{stamp}.db"
    target_conn = sqlite3.connect(dest)
    try:
        conn.backup(target_conn)
    finally:
        target_conn.close()
    os.chmod(dest, 0o600)
    logger.info(f"[Migration] Respaldo previo creado en {dest}", source="DB")
    return dest


def _apply(conn: sqlite3.Connection, version: int, migration) -> None:
    conn.execute("BEGIN IMMEDIATE")
    try:
        migration(conn.cursor())
        conn.execute("INSERT INTO schema_version (version) VALUES (?)", (version,))
        conn.execute("COMMIT")
        logger.info(f"[Migration] v{version:03d} aplicada", source="DB")
    except Exception as e:
        conn.execute("ROLLBACK")
        logger.error(f"[Migration] v{version:03d} falló, rollback: {e}", source="DB", exc_info=True)
        raise DatabaseError(f"Migración v{version:03d} falló: {e}") from e
