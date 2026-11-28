"""SQLite connection configuration.

Enforces foreign keys and WAL mode for every SQLite connection.
"""

from __future__ import annotations

from django.db.backends.signals import connection_created

_REGISTERED = False


def _configure_sqlite_connection(sender, connection, **kwargs):  # noqa: ANN001, ARG001
    if connection.vendor != "sqlite":
        return
    with connection.cursor() as cursor:
        cursor.execute("PRAGMA foreign_keys=ON;")
        # WAL is persistent for file-backed databases; ignored safely for :memory:.
        cursor.execute("PRAGMA journal_mode=WAL;")


def register_sqlite_pragmas() -> None:
    global _REGISTERED  # noqa: PLW0603
    if _REGISTERED:
        return
    connection_created.connect(_configure_sqlite_connection)
    _REGISTERED = True
