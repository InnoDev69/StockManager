"""Persistencia de notificaciones."""


class NotificationsRepository:
    """Acceso SQL de notificaciones."""

    def create(self, cursor, notification):
        raise NotImplementedError

    def list_for_user(self, cursor, user_id):
        raise NotImplementedError
