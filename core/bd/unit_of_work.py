"""Unidad de trabajo para delimitar transacciones de aplicación."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from typing import Iterator

from .connection import DatabaseConnection


class UnitOfWork:
    """Abre una conexión por operación y controla commit/rollback."""

    def __init__(self, database: DatabaseConnection):
        self.database = database

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Cursor]:
        connection = self.database.connect()
        cursor = connection.cursor()
        try:
            yield cursor
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            cursor.close()
            connection.close()
