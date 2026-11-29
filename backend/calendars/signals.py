from __future__ import annotations

from django.conf import settings
from django.db.models.signals import post_save
from django.dispatch import receiver

from calendars.services import get_or_create_calendar_for_user


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def ensure_calendar_exists(sender, instance, created, **kwargs):  # noqa: ANN001, ARG001
    if created:
        get_or_create_calendar_for_user(instance)
