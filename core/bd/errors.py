"""Errores públicos de la capa de persistencia.

Este módulo es el punto de importación nuevo; las clases se mantienen en
bdErrors.py para conservar compatibilidad con el código existente.
"""

from .bdErrors import (
    BlankUpdateError,
    ConfigurationError,
    CreditLimitExceededError,
    DatabaseError,
    InsufficientBalanceError,
    InsufficientStockError,
    ItemNotFoundError,
    ProductUnavailableError,
    StockError,
    TransactionNotFoundError,
    UserAlreadyExistsError,
)

__all__ = [
    "BlankUpdateError",
    "ConfigurationError",
    "CreditLimitExceededError",
    "DatabaseError",
    "InsufficientBalanceError",
    "InsufficientStockError",
    "ItemNotFoundError",
    "ProductUnavailableError",
    "StockError",
    "TransactionNotFoundError",
    "UserAlreadyExistsError",
]
