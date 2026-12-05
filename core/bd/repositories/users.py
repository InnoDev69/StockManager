"""Persistencia de usuarios."""


class UsersRepository:
    """Acceso SQL de usuarios; las reglas viven en UsersService."""

    def find_by_id(self, cursor, user_id):
        raise NotImplementedError

    def find_by_email(self, cursor, email):
        raise NotImplementedError
