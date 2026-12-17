"""Registro ordenado de migraciones."""

from collections.abc import Callable
import sqlite3

Migration = Callable[[sqlite3.Cursor], None]

MIGRATIONS: list[tuple[int, Migration]] = []


def register(version: int):
    """Registra una función de migración con una versión única."""
    def decorator(migration: Migration) -> Migration:
        MIGRATIONS.append((version, migration))
        MIGRATIONS.sort(key=lambda item: item[0])
        return migration

    return decorator
