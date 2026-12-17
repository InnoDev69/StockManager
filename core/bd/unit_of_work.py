"""Unidad de trabajo para delimitar transacciones de aplicación."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from typing import Iterator


class UnitOfWork:
    """Delimita transacciones usando el BDConector recibido."""

    def __init__(self, db_conector):
        self._db = db_conector

    @contextmanager
    def start(self) -> Iterator[sqlite3.Cursor]:
        with self._db.transaction() as cur:
            yield cur
