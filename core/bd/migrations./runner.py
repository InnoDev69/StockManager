"""Ejecución transaccional de migraciones pendientes."""

from __future__ import annotations

import sqlite3

from .registry import MIGRATIONS


class MigrationRunner:
    """Aplica migraciones en orden y registra la versión instalada."""

    def upgrade(self, cursor: sqlite3.Cursor) -> None:
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_version (
                version INTEGER PRIMARY KEY,
                applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        cursor.execute("SELECT COALESCE(MAX(version), 0) FROM schema_version")
        current_version = cursor.fetchone()[0]

        for version, migration in MIGRATIONS:
            if version <= current_version:
                continue
            migration(cursor)
            cursor.execute(
                "INSERT INTO schema_version (version) VALUES (?)",
                (version,),
            )
