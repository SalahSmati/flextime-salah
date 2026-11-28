from django.apps import AppConfig


class CommonConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "common"

    def ready(self) -> None:
        # Register SQLite pragmas for every DB connection.
        from common.sqlite import register_sqlite_pragmas  # noqa: PLC0415

        register_sqlite_pragmas()
