"""Persistencia de notificaciones."""

class NotificationsRepository:
    """Acceso SQL de notificaciones."""

    def create(self, cur, notification):
        cur.execute(
            """
            INSERT INTO notifications
                (user_id, title, message, type, action_url, is_read, created_at)
            VALUES (?, ?, ?, ?, ?, 0, ?)
            """,
            (
                notification["user_id"],
                notification["title"],
                notification["message"],
                notification.get("type", "info"),
                notification.get("action_url"),
                notification.get("created_at"),
            ),
        )
        return cur.lastrowid

    def list_for_user(self, cur, user_id):
        raise NotImplementedError