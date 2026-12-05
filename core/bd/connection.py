"""Creación y configuración de conexiones SQLite."""

from __future__ import annotations

import sqlite3
from pathlib import Path


class DatabaseConnection:
    """Proporciona conexiones SQLite configuradas para una base concreta."""

    def __init__(self, db_path: str | Path):
        self.db_path = str(db_path)

    def connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.db_path)
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute("PRAGMA synchronous = NORMAL")
        connection.execute("PRAGMA cache_size = -8000")
        connection.execute("PRAGMA temp_store = MEMORY")
        return connection

    def close(self, connection: sqlite3.Connection) -> None:
        connection.close()
