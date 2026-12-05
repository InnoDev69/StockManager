"""Casos de uso relacionados con crédito."""


class CreditService:
    """Coordina movimientos de cuenta corriente."""

    def __init__(self, unit_of_work, credits):
        self.unit_of_work = unit_of_work
        self.credits = credits

    def create_movement(self, data):
        raise NotImplementedError
