"""Formato de fechas para mostrar al usuario: DD/MM/YYYY HH:MM."""

from datetime import date, datetime


def format_datetime(value):
    """Convierte una fecha ISO ("2026-12-17 00:45:33") a "17/12/2026 00:45"."""
    if value is None or value == "":
        return "—"
    if isinstance(value, datetime):
        return value.strftime("%d/%m/%Y %H:%M")
    if isinstance(value, date):
        return value.strftime("%d/%m/%Y")
    text = str(value).strip()
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return text
    return parsed.strftime("%d/%m/%Y %H:%M")
