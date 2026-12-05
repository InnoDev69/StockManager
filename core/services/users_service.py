"""Casos de uso relacionados con usuarios."""


class UsersService:
    """Coordina creación, consulta y cambios de usuarios."""

    def __init__(self, unit_of_work, users):
        self.unit_of_work = unit_of_work
        self.users = users

    def create_user(self, data):
        raise NotImplementedError
