from django.apps import AppConfig
from django.db.models.signals import post_migrate


def enable_pgvector(sender, **kwargs):
  from django.db import connection

  with connection.cursor() as cursor:
    cursor.execute("CREATE EXTENSION IF NOT EXISTS vector;")


class CoreConfig(AppConfig):
  default_auto_field = "django.db.models.BigAutoField"
  name = "core"

  def ready(self):
    post_migrate.connect(enable_pgvector, sender=self)
